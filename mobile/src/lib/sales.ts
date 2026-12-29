import { api } from "@/lib/api";
import { newId } from "@/lib/device";
import { isOnline, NoConnection } from "@/lib/net";
import { currentUser } from "@/lib/session";
import { read, readAll, remove, write } from "@/lib/store";
import type { OrderProduct, PendingOrder, Place, SalesCopy } from "@/lib/types";

// The salesman's shops, prices and orders, kept on the phone so orders can be taken with no
// internet; and the orders taken here, until the server has them.
export const copyKey = (userId: string) => `sales:${userId}`;
export const PENDING_ORDER = "order:";

let pulling: Promise<void> | null = null;
export function pullSalesCopy(): Promise<void> {
  const user = currentUser();
  if (user?.role !== "salesman") return Promise.resolve();
  pulling ??= api<Omit<SalesCopy, "fetched_at">>("/api/salesman/bootstrap")
    .then((copy) => write(copyKey(user.id), { ...copy, fetched_at: new Date().toISOString() }))
    .finally(() => {
      pulling = null;
    });
  return pulling;
}

// What each product costs this shop: its special price, else the product's own (the TP rate).
export function productsFor(copy: SalesCopy, clientId: string): OrderProduct[] {
  const special = new Map(copy.priceOverrides.filter((o) => o.client_id === clientId).map((o) => [o.product_id, Number(o.special_price)]));
  return copy.products
    .filter((p) => p.active)
    .map((p) => ({ id: p.id, name: p.name, variant: p.variant, unit: p.unit, pack_size: p.pack_size, price: special.get(p.id) ?? Number(p.default_price) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function queueOrder(order: { client: { id: string; name: string }; items: PendingOrder["items"]; deliveryDate: string; location: Place | null }): void {
  const user = currentUser();
  if (!user) throw new Error("You are signed out. Sign in again.");
  // The server knows an order sent twice by the moment it was taken, so no two may share one.
  const taken = new Set(readAll<PendingOrder>(PENDING_ORDER).map((o) => o.created_offline_at));
  let at = Date.now();
  while (taken.has(new Date(at).toISOString())) at += 1;
  const doc: PendingOrder = {
    id: newId(),
    user_id: user.id,
    client_id: order.client.id,
    client_name: order.client.name,
    items: order.items,
    expected_delivery_date: order.deliveryDate,
    location: order.location,
    created_offline_at: new Date(at).toISOString(),
  };
  write(PENDING_ORDER + doc.id, doc);
}

export const orderTotal = (o: PendingOrder) => o.items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);

let sending: Promise<void> | null = null;
// Sends what is waiting, oldest first. `retry` also sends again what the server refused.
export function sendOrders(retry = false): Promise<void> {
  sending ??= send(retry).finally(() => {
    sending = null;
  });
  return sending;
}

async function send(retry: boolean): Promise<void> {
  const user = currentUser();
  if (!user || !isOnline()) return;
  const waiting = readAll<PendingOrder>(PENDING_ORDER)
    .filter((o) => o.user_id === user.id && (retry || !o.error))
    .sort((a, b) => a.created_offline_at.localeCompare(b.created_offline_at));
  let sent = 0;
  for (const order of waiting) {
    try {
      const { orderId } = await api<{ orderId: string }>("/api/salesman/orders", {
        method: "POST",
        body: {
          client_id: order.client_id,
          items: order.items.map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price })),
          created_offline_at: order.created_offline_at,
          expected_delivery_date: order.expected_delivery_date,
          location: order.location,
        },
      });
      // Into the list first, then out of the queue: it must never vanish in between.
      const copy = read<SalesCopy>(copyKey(user.id));
      if (copy && !copy.orders.some((o) => o.id === orderId)) {
        write(copyKey(user.id), {
          ...copy,
          orders: [
            {
              id: orderId,
              status: "placed",
              created_at: order.created_offline_at,
              client_id: order.client_id,
              client_name: order.client_name,
              total: orderTotal(order),
              expected_delivery_date: order.expected_delivery_date,
            },
            ...copy.orders,
          ],
        });
      }
      remove(PENDING_ORDER + order.id);
      sent += 1;
    } catch (err) {
      if (err instanceof NoConnection) break;
      write(PENDING_ORDER + order.id, { ...order, error: err instanceof Error ? err.message : "The server refused it." });
    }
  }
  if (sent > 0) await pullSalesCopy().catch(() => {});
}
