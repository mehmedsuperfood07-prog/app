import { listMyAreas } from "@/lib/areas";
import { mobileRoute } from "@/lib/mobile-api";

export async function GET(request: Request) {
  return mobileRoute(request, "salesman", () => listMyAreas());
}
