import "server-only";
import { createClient } from "@/lib/supabase/server";

export type FieldLocation = { latitude: number; longitude: number; accuracy: number | null };

// From a request or a form: null unless it is a real place on the map.
export function readLocation(lat: unknown, lng: unknown, accuracy: unknown): FieldLocation | null {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  const acc = Number(accuracy);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude, accuracy: accuracy !== null && accuracy !== undefined && accuracy !== "" && Number.isFinite(acc) ? Math.min(Math.round(acc), 1_000_000) : null };
}

// Keeps where an order was taken or handed over, for the ERP's Field check-ins. It must never
// stop the order or the delivery, so a failure is only logged.
// `mocked`: the Android app says the place came from a fake-location app.
export async function recordFieldLocation(kind: "order" | "delivery", orderId: string, at: FieldLocation | null, mocked = false): Promise<void> {
  if (!at) return;
  try {
    const supabase = await createClient();
    const { error } = await supabase.schema("erp").rpc("record_field_location", {
      p_kind: kind,
      p_order_id: orderId,
      p_lat: at.latitude,
      p_lng: at.longitude,
      p_accuracy: at.accuracy,
      ...(mocked ? { p_mocked: true } : {}),
    });
    if (error) console.error("[location] not saved:", error.message);
  } catch (err) {
    console.error("[location] not saved:", err);
  }
}
