import "server-only";
import { NextResponse } from "next/server";
import { getCurrentProfile, type Profile, type Role } from "@/lib/auth";

// The Android app's requests (app/api/mobile). Each checks who is asking, then calls the same
// functions the website uses, so both follow one set of rules.
export async function mobileRoute(
  request: Request,
  role: Role | null,
  work: (profile: Profile) => Promise<unknown>,
): Promise<NextResponse> {
  // Only the app's token opens these, never a browser's cookie: no other site can use them.
  if (!/^Bearer\s+\S+$/i.test(request.headers.get("authorization") ?? "")) {
    return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  }
  try {
    const profile = await getCurrentProfile();
    if (!profile) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
    if (!profile.active) return NextResponse.json({ error: "This account has been deactivated." }, { status: 403 });
    if (role && profile.role !== role) {
      return NextResponse.json({ error: "Your login can't do this." }, { status: 403 });
    }
    return NextResponse.json((await work(profile)) ?? { ok: true });
  } catch (err) {
    const message = err instanceof Error && err.message ? err.message : "Something went wrong. Try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("Malformed request.");
  return body as Record<string, unknown>;
}

export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
export const textOrNull = (value: unknown) => text(value) || null;
