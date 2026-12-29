import "server-only";
import { createSign } from "node:crypto";

// Alerts to the Android app, straight through Firebase (HTTP v1). FIREBASE_SERVICE_ACCOUNT holds
// the company project's service account key as JSON; while it isn't set, nothing is sent.
type Account = { client_email: string; private_key: string; project_id: string };

function account(): Account | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Account;
  } catch {
    console.error("[fcm] FIREBASE_SERVICE_ACCOUNT isn't valid JSON.");
    return null;
  }
}

export const fcmReady = () => account() !== null;

let saved: { value: string; until: number } | null = null;

async function accessToken(a: Account): Promise<string> {
  if (saved && saved.until > Date.now()) return saved.value;
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: a.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(a.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Google refused the service account (${res.status}).`);
  const { access_token, expires_in } = (await res.json()) as { access_token: string; expires_in: number };
  saved = { value: access_token, until: Date.now() + (expires_in - 120) * 1000 };
  return access_token;
}

// "gone": the app was removed from that phone, so its row can be deleted.
export async function sendToDevice(token: string, message: { title: string; body: string; url?: string }): Promise<"sent" | "gone" | "failed"> {
  const a = account();
  if (!a) return "failed";
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: message.title, body: message.body },
          data: { url: message.url ?? "" },
          // Nothing undelivered after 6 hours: an alert about yesterday is worse than none.
          android: { priority: "HIGH", ttl: "21600s", notification: { channel_id: "orders", sound: "default" } },
        },
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) return "sent";
    const detail = await res.text();
    if (res.status === 404 || detail.includes("UNREGISTERED")) return "gone";
    console.error("[fcm] send failed:", res.status, detail.slice(0, 300));
  } catch (err) {
    console.error("[fcm] send failed:", err);
  }
  return "failed";
}
