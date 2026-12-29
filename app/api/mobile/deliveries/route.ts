import { listMyDeliveredToday, listMyDeliveries } from "@/lib/deliveries";
import { mobileRoute } from "@/lib/mobile-api";

export async function GET(request: Request) {
  return mobileRoute(request, "rider", async () => {
    const [deliveries, completed] = await Promise.all([listMyDeliveries(), listMyDeliveredToday()]);
    return { deliveries, completed };
  });
}
