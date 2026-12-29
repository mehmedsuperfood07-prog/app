import { api } from "@/lib/api";
import { NoConnection } from "@/lib/net";
import { quickPosition } from "@/lib/position";
import { pageKey } from "@/lib/server-copy";
import { currentUser } from "@/lib/session";
import { write } from "@/lib/store";
import type { DeliveryDetail, DeliveryList, DeliveryStatus } from "@/lib/types";

export const loadDeliveries = () => api<DeliveryList>("/api/mobile/deliveries");
export const loadDelivery = (id: string) => api<DeliveryDetail>(`/api/mobile/deliveries/${id}`);

// The rider's list with every delivery in it, so addresses and items open with no internet.
export async function pullDeliveries(): Promise<void> {
  if (currentUser()?.role !== "rider") return;
  const list = await loadDeliveries();
  write(pageKey("deliveries"), list);
  await Promise.allSettled(list.deliveries.map(async (d) => write(pageKey(`delivery:${d.id}`), await loadDelivery(d.id))));
}

export const NEXT_STEP: Record<DeliveryStatus, string | null> = {
  assigned: "Mark picked up",
  picked_up: "Mark on the way",
  on_the_way: "Mark delivered",
  delivered: null,
};

// `from` is the step on the rider's screen: a tap repeated after a lost answer moves nothing twice.
export async function advance(delivery: DeliveryDetail): Promise<DeliveryDetail> {
  const from = delivery.delivery_status;
  const location = from === "on_the_way" ? await quickPosition(4000) : null;
  const next = await api<DeliveryDetail>(`/api/mobile/deliveries/${delivery.id}`, { method: "POST", body: { from, location } }).catch((err) => {
    throw err instanceof NoConnection ? new Error("No internet, so this step isn't saved yet. Tap again when you are connected.") : err;
  });
  write(pageKey(`delivery:${delivery.id}`), next);
  void pullDeliveries().catch(() => {});
  return next;
}
