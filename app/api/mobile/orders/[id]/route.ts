import { editOrderAction } from "@/lib/actions/orders";
import { listMyClients } from "@/lib/clients";
import { mobileRoute, readBody, text } from "@/lib/mobile-api";
import { getOrderDetail, getOrderForEditing, type OrderLineInput } from "@/lib/orders";

type Params = { params: Promise<{ id: string }> };

// One of the salesman's orders; with ?edit=1, what the edit form needs (prices, his stores).
export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "salesman", async () => {
    if (new URL(request.url).searchParams.get("edit") !== "1") {
      const order = await getOrderDetail(id);
      if (!order) throw new Error("Order not found.");
      return order;
    }
    const [order, stores] = await Promise.all([getOrderForEditing(id), listMyClients({})]);
    if (!order) throw new Error("Order not found.");
    return {
      order,
      stores: stores.map((c) => ({ id: c.id, name: c.name, areaName: c.area?.name ?? null, address: c.address, phone: c.phone })),
    };
  });
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "salesman", async () => {
    const body = await readBody(request);
    const items: OrderLineInput[] = (Array.isArray(body.items) ? body.items : []).map((i) => ({
      product_id: String(i?.product_id ?? ""),
      quantity: Number(i?.quantity),
      unit_price: Number(i?.unit_price),
    }));
    // { ok: false, duplicate: true } is a question for the salesman, not a failure.
    return editOrderAction(id, {
      items,
      expectedDeliveryDate: text(body.expectedDeliveryDate),
      clientId: text(body.clientId) || undefined,
      allowDuplicate: body.allowDuplicate === true,
    });
  });
}
