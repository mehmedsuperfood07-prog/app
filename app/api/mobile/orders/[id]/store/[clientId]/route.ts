import { mobileRoute } from "@/lib/mobile-api";
import { getOrderForEditing, getStoreForOrder } from "@/lib/orders";

// Another store's terms and prices, for moving the order to it.
export async function GET(request: Request, { params }: { params: Promise<{ id: string; clientId: string }> }) {
  const { id, clientId } = await params;
  return mobileRoute(request, "salesman", async () => {
    if (!(await getOrderForEditing(id))) throw new Error("Order not found.");
    return getStoreForOrder(id, clientId);
  });
}
