"use server";

import { revalidatePath } from "next/cache";
import { assignRiderToOrder, advanceDelivery, changeOrderRider } from "@/lib/deliveries";
import { ok, fail, type ActionResult } from "@/lib/actions/result";
import { isErpLinked } from "@/lib/erp";
import { readLocation, recordFieldLocation } from "@/lib/field-location";

const ADVANCE_MESSAGES = {
  picked_up: "Marked as picked up.",
  on_the_way: "Marked as on the way.",
  delivered: "Marked as delivered.",
} as const;

export async function assignRiderAction(formData: FormData): Promise<ActionResult> {
  const orderId = String(formData.get("order_id") ?? "");
  const riderId = String(formData.get("rider_id") ?? "");

  try {
    await assignRiderToOrder(orderId, riderId);
  } catch (err) {
    return fail(err, "Could not assign rider.");
  }

  revalidatePath("/admin/orders");
  revalidatePath("/admin/invoices");
  revalidatePath("/admin");
  return ok((await isErpLinked()) ? "Rider assigned — delivery challan made in the ERP." : "Rider assigned — invoice generated.");
}

export async function changeRiderAction(formData: FormData): Promise<ActionResult> {
  const orderId = String(formData.get("order_id") ?? "");
  const riderId = String(formData.get("rider_id") ?? "");

  try {
    await changeOrderRider(orderId, riderId);
  } catch (err) {
    return fail(err, "Could not change the rider.");
  }

  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/rider");
  return ok("Rider changed.");
}

export async function advanceDeliveryAction(formData: FormData): Promise<ActionResult> {
  const orderId = String(formData.get("order_id") ?? "");

  let next: keyof typeof ADVANCE_MESSAGES;
  try {
    next = await advanceDelivery(orderId);
  } catch (err) {
    return fail(err, "Could not update status.");
  }
  if (next === "delivered") {
    await recordFieldLocation("delivery", orderId, readLocation(formData.get("latitude"), formData.get("longitude"), formData.get("accuracy")));
  }

  revalidatePath(`/rider/${orderId}`);
  revalidatePath("/rider");
  return ok(ADVANCE_MESSAGES[next]);
}
