import { todayPakistanISO } from "@shared/format";
import { deviceId, newId } from "@/lib/device";
import { isOnline, NoConnection } from "@/lib/net";
import { dropPhoto, keepPhoto, photoBytes } from "@/lib/photos";
import { FAKE_LOCATION, metersBetween } from "@/lib/position";
import { currentUser } from "@/lib/session";
import { readAll, remove, write } from "@/lib/store";
import { erp, refusal, supabase } from "@/lib/supabase";
import type { Place } from "@/lib/types";

// Field staff marking their own attendance: anywhere for a salesman, at their shop for a
// business assistant. The server checks everything again (erp.field_check_in); the checks here
// are so nobody takes a photo for nothing, and so the phone can answer with no internet.

export type CheckInInfo = {
  linked: boolean;
  must_be_at_shop?: boolean;
  radius_m?: number;
  max_accuracy_m?: number;
  places?: { client_id: string; name: string; address: string | null; lat: number; lng: number }[];
  today?: { time: string; place: string | null; review?: "ok" | "waiting" | "accepted" | "refused" } | null;
  fetched_day?: string;
};
export type PendingCheckIn = { id: string; user_id: string; place: Place; photo: string; created_at: string; error?: string };
type FakeTry = { id: string; user_id: string; place: Place };

export const PENDING_CHECK_IN = "checkin:";
const FAKE_TRY = "faketry:";
export const checkInKey = (userId: string) => `checkInInfo:${userId}`;

export async function pullCheckInInfo(): Promise<void> {
  const user = currentUser();
  if (user?.role !== "salesman" && user?.role !== "assistant") return;
  const info = await erp<CheckInInfo>("my_check_in_places");
  write(checkInKey(user.id), { ...info, fetched_day: todayPakistanISO() });
}

// Yesterday's copy doesn't say anything about today.
export const markedToday = (info: CheckInInfo) => (info.fetched_day === todayPakistanISO() ? info.today ?? null : null);

// Null when this place is good enough to go on; otherwise what to tell the person.
export function problemWithPlace(info: CheckInInfo, at: Place): string | null {
  if (at.mocked) return FAKE_LOCATION;
  if (at.accuracy > (info.max_accuracy_m ?? 100)) {
    return `Your location isn't exact enough right now (about ${Math.round(at.accuracy)} metres). Step outside and try again.`;
  }
  if (!info.must_be_at_shop) return null;
  const nearest = (info.places ?? [])
    .map((p) => ({ ...p, d: metersBetween(at.latitude, at.longitude, p.lat, p.lng) }))
    .sort((a, b) => a.d - b.d)[0];
  if (!nearest) return "Your shop has no confirmed location yet. Ask the office.";
  const radius = info.radius_m ?? 150;
  return nearest.d > radius
    ? `You are about ${nearest.d} metres from ${nearest.name}. You need to be within ${radius} metres to mark attendance.`
    : null;
}

type Answer = { time?: string; place?: string | null; review?: string; refused?: string };

const checkIn = async (id: string, userId: string, at: Place, offlineAt: string | null) =>
  erp<Answer>("field_check_in", {
    p_id: id,
    p_lat: at.latitude,
    p_lng: at.longitude,
    p_accuracy: Math.round(at.accuracy),
    p_selfie_path: `${userId}/${id}.jpg`,
    p_offline_at: offlineAt,
    p_device_id: await deviceId(),
    p_mocked: at.mocked === true,
  });

async function send(doc: PendingCheckIn, offlineAt: string | null): Promise<Answer> {
  const upload = await supabase.storage
    .from("field-attendance")
    .upload(`${doc.user_id}/${doc.id}.jpg`, await photoBytes(doc.photo), { contentType: "image/jpeg", upsert: true });
  if (upload.error) throw new NoConnection();
  const answer = await checkIn(doc.id, doc.user_id, doc.place, offlineAt);
  if (answer.refused) throw new Error(answer.refused);
  return answer;
}

// A fake-location app never gets as far as the photo; the office is told of the try, now or
// when the internet is back.
export function reportFakeTry(place: Place): void {
  const user = currentUser();
  if (!user) return;
  const id = newId();
  write(FAKE_TRY + id, { id, user_id: user.id, place });
  void sendCheckIns();
}

export type MarkResult = { state: "done"; time: string; waiting: boolean } | { state: "saved" };

// Marks attendance, or keeps it on the phone until the internet is back. A refusal is thrown
// with the server's own words.
export async function markAttendance(place: Place, takenPhoto: string): Promise<MarkResult> {
  const user = currentUser();
  if (!user) throw new Error("You are signed out. Sign in again.");
  const id = newId();
  const doc: PendingCheckIn = { id, user_id: user.id, place, photo: await keepPhoto(id, takenPhoto), created_at: new Date().toISOString() };
  if (isOnline()) {
    try {
      const r = await send(doc, null);
      dropPhoto(doc.photo);
      return { state: "done", time: r.time ?? "", waiting: r.review === "waiting" };
    } catch (err) {
      if (!(err instanceof NoConnection)) {
        dropPhoto(doc.photo);
        throw err;
      }
    }
  }
  write(PENDING_CHECK_IN + id, doc);
  return { state: "saved" };
}

let sending: Promise<void> | null = null;
export function sendCheckIns(): Promise<void> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

async function sendAll(): Promise<void> {
  const user = currentUser();
  if (!user || !isOnline()) return;
  for (const t of readAll<FakeTry>(FAKE_TRY).filter((d) => d.user_id === user.id)) {
    try {
      await checkIn(t.id, user.id, t.place, null);
    } catch (err) {
      if (err instanceof NoConnection) return;
    }
    remove(FAKE_TRY + t.id);
  }
  let sent = false;
  for (const doc of readAll<PendingCheckIn>(PENDING_CHECK_IN).filter((d) => d.user_id === user.id && !d.error)) {
    try {
      await send(doc, doc.created_at);
      sent = true;
      remove(PENDING_CHECK_IN + doc.id);
      dropPhoto(doc.photo);
    } catch (err) {
      if (err instanceof NoConnection) break;
      write(PENDING_CHECK_IN + doc.id, { ...doc, error: err instanceof Error ? err.message : "The server refused it." });
    }
  }
  if (sent) await pullCheckInInfo().catch(() => {});
}

export function dismissCheckIn(doc: PendingCheckIn): void {
  dropPhoto(doc.photo);
  remove(PENDING_CHECK_IN + doc.id);
}

// A salesman saves a shop's place while standing in it; the office then confirms it.
export async function saveShopLocation(clientId: string, at: Place): Promise<void> {
  const { error } = await supabase.rpc("save_client_location", {
    p_client: clientId,
    p_lat: at.latitude,
    p_lng: at.longitude,
    p_accuracy: Math.round(at.accuracy),
  });
  if (error) throw refusal(error);
}

export async function shopLocationStatus(): Promise<Record<string, "pending" | "confirmed">> {
  const { data, error } = await supabase.from("client_locations").select("client_id, status");
  if (error) throw refusal(error);
  return Object.fromEntries((data ?? []).map((r) => [r.client_id, r.status]));
}

