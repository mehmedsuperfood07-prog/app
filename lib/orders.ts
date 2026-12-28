import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { createInvoiceForOrder } from "@/lib/invoices";
import { assertNotInvoicedBeforeLink, isErpLinked } from "@/lib/erp";
import { dbErrorMessage } from "@/lib/errors";
import { deferPush, sendPushToRole, sendPushToUser } from "@/lib/push";
import { addDaysToISODate, formatDeliveryDate, formatRs, todayPakistanISO } from "@/lib/format";

export type OrderProduct = {
  id: string;
  name: string;
  variant: string | null;
  unit: string;
  pack_size: string;
  price: number;
};

// Effective price = the client's negotiated override if one exists,
// otherwise the catalog default. Never the other way around.
export async function listProductsWithPricingForClient(
  clientId: string,
): Promise<OrderProduct[]> {
  const supabase = await createClient();
  const [{ data: products }, { data: overrides }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, variant, unit, pack_size, default_price")
      .eq("active", true)
      .order("name"),
    supabase
      .from("price_overrides")
      .select("product_id, special_price")
      .eq("client_id", clientId),
  ]);

  const overrideMap = new Map(
    (overrides ?? []).map((o) => [o.product_id, o.special_price]),
  );

  return (products ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    variant: p.variant,
    unit: p.unit,
    pack_size: p.pack_size,
    price: overrideMap.get(p.id) ?? p.default_price,
  }));
}

export type OrderLineInput = {
  product_id: string;
  quantity: number;
  unit_price: number;
};

const MAX_LINE_QUANTITY = 100_000;

// Drops empty or nonsensical lines; throws if nothing is left to order.
export function usableLineItems(items: OrderLineInput[]): OrderLineInput[] {
  const lineItems = items.filter(
    (i) =>
      Number.isFinite(i.quantity) &&
      i.quantity > 0 &&
      i.quantity <= MAX_LINE_QUANTITY &&
      Number.isFinite(i.unit_price) &&
      i.unit_price >= 0,
  );
  if (lineItems.length === 0) {
    throw new Error("Add at least one product with a quantity.");
  }
  return lineItems;
}

// The date the salesman promised the client ("YYYY-MM-DD"). The order form
// won't submit without one, but an order queued on a phone before the field
// existed still reaches us without it, so a missing date is accepted here and
// stored as null. A real date only has to be a real calendar day and not wildly
// off: an offline order can reach the server days after it was taken, so
// recent past dates are fine.
export function parseExpectedDeliveryDate(value: string | null | undefined): string | null {
  if (value == null || value === "") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const asDate = match && new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  if (
    !match ||
    !asDate ||
    asDate.getUTCFullYear() !== +match[1] ||
    asDate.getUTCMonth() !== +match[2] - 1 ||
    asDate.getUTCDate() !== +match[3]
  ) {
    throw new Error("The delivery date isn't a valid date.");
  }
  const today = todayPakistanISO();
  if (value < addDaysToISODate(today, -30) || value > addDaysToISODate(today, 366)) {
    throw new Error("The delivery date is too far from today.");
  }
  return value;
}

// unit_price comes from the salesman now, not the catalog — on-the-spot
// discounts are a normal part of how this business sells, so whatever
// the salesman enters at order time is what actually gets charged, as long
// as it isn't above the TP rate (the catalog/override price): the TP rate is
// locked since 2026-11-14, and the database refuses a higher rate
// (order_items_tp_rate_lock; an offline order is brought down to it).
// What's still never trusted from the client is which PRODUCT is being
// sold: every product_id below is checked against the real, active
// catalog for this client, so a tampered/unknown id can't slip through
// even though the price itself now can be anything non-negative.
//
// createdOfflineAt, when set, records that this order was actually built
// on the device at that earlier time even though it's only reaching the
// server now — see orders.created_offline_at / synced_at in the schema.
export async function createOrder(
  clientId: string,
  items: OrderLineInput[],
  createdOfflineAt?: string,
  expectedDeliveryDate?: string | null,
) {
  const deliveryDate = parseExpectedDeliveryDate(expectedDeliveryDate);
  const lineItems = usableLineItems(items);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");

  // Replay-safe: an offline order that reached the server but whose
  // response never made it back gets re-sent by the device. The moment it
  // was taken on the device (created_offline_at) is unique per queued
  // order, so if we've already stored one for this salesman and client we
  // hand back that order instead of creating a second, double-billed one.
  // The database function also finds one whose store was changed meanwhile.
  if (createdOfflineAt) {
    const { data: existing, error: lookupError } = await supabase.rpc("order_sent_from_phone", {
      p_client_id: clientId,
      p_created_offline_at: createdOfflineAt,
    });
    // Never guess: an order that can't be checked waits on the phone and is sent again.
    if (lookupError) throw new Error(dbErrorMessage(lookupError));
    if (existing) return existing as string;
  }

  const validProducts = await listProductsWithPricingForClient(clientId);
  const validIds = new Set(validProducts.map((p) => p.id));

  for (const item of lineItems) {
    if (!validIds.has(item.product_id)) {
      throw new Error("One of the selected products is no longer available.");
    }
  }

  // One atomic RPC (order + order_items + order_status_history) rather
  // than three separate inserts — see the migration that introduced
  // create_order_with_items for why: a concurrent reader could otherwise
  // catch the order between steps and see a real order with zero items.
  const { data: orderId, error: rpcError } = await supabase.rpc("create_order_with_items", {
    p_client_id: clientId,
    p_salesman_id: user.id,
    p_items: lineItems.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      unit_price: i.unit_price,
    })),
    p_created_offline_at: createdOfflineAt ?? null,
    p_expected_delivery_date: deliveryDate,
  });

  if (rpcError || !orderId) {
    throw new Error(rpcError?.message ?? "Could not create order.");
  }

  const total = lineItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);

  // Sent after the response goes back, so the salesman's order confirms
  // immediately instead of waiting on the push services.
  deferPush(async () => {
    const admin = createAdminClient();
    const { data: client } = await admin
      .from("clients")
      .select("name")
      .eq("id", clientId)
      .single();
    await sendPushToRole("admin", {
      title: "New order placed",
      body: `${client?.name ?? "A client"} · ${formatRs(total)}${
        deliveryDate ? ` · deliver ${formatDeliveryDate(deliveryDate)}` : ""
      }`,
      url: "/admin/orders",
    });
  });

  return orderId as string;
}

export type OrderDetail = {
  id: string;
  status: string;
  created_at: string;
  expected_delivery_date: string | null;
  client: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
  } | null;
  order_items: {
    id: string;
    quantity: number;
    unit_price_at_order_time: number;
    product: {
      id: string;
      name: string;
      variant: string | null;
      unit: string;
      pack_size: string;
    } | null;
  }[];
};

export async function getOrderDetail(
  orderId: string,
): Promise<OrderDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "id, status, created_at, expected_delivery_date, client:clients(id, name, address, phone), order_items(id, quantity, unit_price_at_order_time, product:products(id, name, variant, unit, pack_size))",
    )
    .eq("id", orderId)
    .single();
  return data as unknown as OrderDetail | null;
}

// ------------------------------------------------------------------
// Editing an order (the salesman until a rider is assigned, the office
// until it is delivered — the edit_order database function decides)
// ------------------------------------------------------------------

export type OrderForEditing = {
  id: string;
  status: string;
  expectedDeliveryDate: string | null;
  salesmanId: string;
  client: { id: string; name: string; balance: number; creditLimit: number };
  // Every product the form should offer: the client's active catalog, plus any
  // product already on the order that has since been switched off.
  products: OrderProduct[];
  lines: { productId: string; quantity: number; unitPrice: number }[];
  // The live invoice, if the order has one (only an admin can see invoices;
  // a salesman's editable orders never have one yet).
  invoice: { number: string; amount: number } | null;
};

type OrderedProduct = {
  id: string;
  name: string;
  variant: string | null;
  unit: string;
  pack_size: string;
  default_price: number;
};

// A store's catalog and prices, plus the order's own products that have since been switched
// off (they can stay on it), at that store's TP rate too.
async function productsForOrder(clientId: string, ordered: (OrderedProduct | null)[]): Promise<OrderProduct[]> {
  const catalog = await listProductsWithPricingForClient(clientId);
  const inCatalog = new Set(catalog.map((p) => p.id));
  const switchedOff = ordered.filter((p): p is OrderedProduct => !!p && !inCatalog.has(p.id));
  if (switchedOff.length === 0) return catalog;
  const supabase = await createClient();
  const { data: overrides } = await supabase
    .from("price_overrides")
    .select("product_id, special_price")
    .eq("client_id", clientId)
    .in("product_id", switchedOff.map((p) => p.id));
  const special = new Map((overrides ?? []).map((o) => [o.product_id, o.special_price]));
  return [
    ...catalog,
    ...switchedOff.map((p) => ({
      id: p.id,
      name: p.name,
      variant: p.variant,
      unit: p.unit,
      pack_size: p.pack_size,
      price: special.get(p.id) ?? p.default_price,
    })),
  ];
}

export async function getOrderForEditing(orderId: string): Promise<OrderForEditing | null> {
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, status, salesman_id, expected_delivery_date, client:clients(id, name, current_balance, credit_limit), order_items(quantity, unit_price_at_order_time, product:products(id, name, variant, unit, pack_size, default_price))",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;

  type Row = {
    id: string;
    status: string;
    salesman_id: string;
    expected_delivery_date: string | null;
    client: { id: string; name: string; current_balance: number; credit_limit: number } | null;
    order_items: { quantity: number; unit_price_at_order_time: number; product: OrderedProduct | null }[];
  };
  const o = order as unknown as Row;
  if (!o.client) return null;

  const [products, { data: invoice }] = await Promise.all([
    productsForOrder(o.client.id, o.order_items.map((i) => i.product)),
    supabase
      .from("invoices")
      .select("invoice_number, amount")
      .eq("order_id", orderId)
      .is("voided_at", null)
      .maybeSingle(),
  ]);

  return {
    id: o.id,
    status: o.status,
    salesmanId: o.salesman_id,
    expectedDeliveryDate: o.expected_delivery_date,
    client: {
      id: o.client.id,
      name: o.client.name,
      balance: o.client.current_balance,
      creditLimit: o.client.credit_limit,
    },
    products,
    lines: o.order_items
      .filter((i) => i.product)
      .map((i) => ({
        productId: i.product!.id,
        quantity: i.quantity,
        unitPrice: i.unit_price_at_order_time,
      })),
    invoice: invoice ? { number: invoice.invoice_number, amount: invoice.amount } : null,
  };
}

// Another store, for moving an undelivered order to it: its terms and its prices for the
// products. Row-level security keeps a salesman to his own stores.
export type StoreForOrder = {
  client: { id: string; name: string; balance: number; creditLimit: number; salesmanId: string | null };
  products: OrderProduct[];
};

export async function getStoreForOrder(orderId: string, clientId: string): Promise<StoreForOrder> {
  const supabase = await createClient();
  const [{ data: client }, { data: items }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, name, current_balance, credit_limit, assigned_salesman_id")
      .eq("id", clientId)
      .eq("active", true)
      .maybeSingle(),
    supabase
      .from("order_items")
      .select("product:products(id, name, variant, unit, pack_size, default_price)")
      .eq("order_id", orderId),
  ]);
  if (!client) throw new Error("Choose an active store.");
  const ordered = ((items ?? []) as unknown as { product: OrderedProduct | null }[]).map((i) => i.product);
  return {
    client: {
      id: client.id,
      name: client.name,
      balance: client.current_balance,
      creditLimit: client.credit_limit,
      salesmanId: client.assigned_salesman_id,
    },
    products: await productsForOrder(client.id, ordered),
  };
}

type EditResult = {
  status: string;
  client_id: string;
  salesman_id: string;
  before_salesman_id: string;
  store_changed: boolean;
  rider_id: string | null;
  before_total: number;
  after_total: number;
  lines_changed: boolean;
  voided_invoice: { invoice_number: string; amount: number } | null;
};

// Same checks as placing an order, then the edit_order database function,
// which decides who may edit what and, for an invoiced order, voids the old
// invoice and takes it off the balance. A fresh invoice for the new lines is
// raised straight after. If that fails the edit still stands and the order
// simply has no invoice until the office presses "Generate invoice" on it
// (marking it delivered raises one too), so the caller gets a warning, not an
// error.
export async function editOrder(
  orderId: string,
  input: {
    items: OrderLineInput[];
    expectedDeliveryDate: string;
    // Moves the order to this store (the wrong one was chosen); left out, the store stays.
    clientId?: string;
    // The office only: who the moved order counts for. Left out, the new store's own salesman.
    salesmanId?: string;
  },
): Promise<{ invoiceWarning: string | null; newInvoice: boolean; movedTo: string | null }> {
  const caller = await getCurrentProfile();
  if (!caller) throw new Error("Not signed in.");
  const deliveryDate = parseExpectedDeliveryDate(input.expectedDeliveryDate);
  if (!deliveryDate) throw new Error("Choose a delivery date.");
  const lineItems = usableLineItems(input.items);

  const current = await getOrderForEditing(orderId);
  if (!current) throw new Error("Order not found.");
  await assertNotInvoicedBeforeLink(orderId, "change");
  const moveTo =
    input.clientId && input.clientId !== current.client.id ? await getStoreForOrder(orderId, input.clientId) : null;
  const allowed = new Set((moveTo ?? current).products.map((p) => p.id));
  if (lineItems.some((i) => !allowed.has(i.product_id))) {
    throw new Error("One of the selected products is no longer available.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("edit_order", {
    p_order_id: orderId,
    p_items: lineItems.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      unit_price: i.unit_price,
    })),
    p_expected_delivery_date: deliveryDate,
    ...(moveTo ? { p_client_id: moveTo.client.id, p_salesman_id: input.salesmanId || null } : {}),
  });
  if (error) throw new Error(dbErrorMessage(error));
  const result = data as EditResult;

  let invoiceWarning: string | null = null;
  // Once the ERP is linked, an order out for delivery has the ERP's challan,
  // remade by the edit (order_edits_erp_link), and no invoice of the app's.
  if (result.voided_invoice && !(await isErpLinked())) {
    try {
      await createInvoiceForOrder(orderId);
    } catch (err) {
      invoiceWarning = `The order was changed, but the new invoice could not be generated${
        err instanceof Error && err.message ? ` (${err.message})` : ""
      }. Open the order and tap "Generate invoice".`;
    }
  }

  const clientName = moveTo ? `${current.client.name} → ${moveTo.client.name}` : current.client.name;
  const change = `${formatRs(Number(result.before_total))} → ${formatRs(Number(result.after_total))}`;
  deferPush(async () => {
    if (caller.role === "admin") {
      if (result.salesman_id) {
        await sendPushToUser(result.salesman_id, {
          title: moveTo ? "Order moved to the right store" : "Order changed by the office",
          body: `${clientName} · ${change}`,
          url: `/salesman/orders/${orderId}`,
        });
      }
      // It now counts for another salesman: the one who had it is told it left his list.
      if (moveTo && result.before_salesman_id && result.before_salesman_id !== result.salesman_id) {
        await sendPushToUser(result.before_salesman_id, {
          title: "Order moved to another salesman's store",
          body: clientName,
          url: "/salesman/orders",
        });
      }
    } else {
      await sendPushToRole("admin", {
        title: moveTo ? "Order moved to another store" : "Order edited",
        body: `${clientName} · ${change}`,
        url: `/admin/orders/${orderId}`,
      });
    }
    if (result.status === "out_for_delivery" && result.rider_id) {
      await sendPushToUser(result.rider_id, {
        title: moveTo ? "Store changed" : "Order changed",
        body: moveTo
          ? `Deliver to ${moveTo.client.name}, not ${current.client.name}. Get the new challan.`
          : `${clientName} — check the items before you deliver.`,
        url: `/rider/${orderId}`,
      });
    }
  });

  return { invoiceWarning, newInvoice: !!result.voided_invoice && !invoiceWarning, movedTo: moveTo?.client.name ?? null };
}
