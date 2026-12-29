import { revalidatePath } from "next/cache";
import { advanceDelivery, DELIVERY_STATUSES, getDeliveryDetail, type DeliveryStatus } from "@/lib/deliveries";
import { readLocation, recordFieldLocation } from "@/lib/field-location";
import { mobileRoute, readBody } from "@/lib/mobile-api";

type Params = { params: Promise<{ id: string }> };

async function detail(id: string) {
  const delivery = await getDeliveryDetail(id);
  if (!delivery) throw new Error("This delivery isn't on your list any more.");
  return delivery;
}

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "rider", () => detail(id));
}

// The next step. `from` is the step the rider was looking at: if the delivery has already
// moved past it (his first tap worked but the answer was lost), nothing moves twice.
export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "rider", async () => {
    const body = await readBody(request);
    const from = body.from as DeliveryStatus;
    if (!DELIVERY_STATUSES.includes(from)) throw new Error("Malformed request.");
    const before = await detail(id);
    if (before.delivery_status !== from) return before;
    const next = await advanceDelivery(id);
    if (next === "delivered") {
      const at = body.location as { latitude?: unknown; longitude?: unknown; accuracy?: unknown; mocked?: unknown } | null | undefined;
      await recordFieldLocation("delivery", id, readLocation(at?.latitude, at?.longitude, at?.accuracy), at?.mocked === true);
    }
    revalidatePath("/rider");
    return { ...before, delivery_status: next };
  });
}
