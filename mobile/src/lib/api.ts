import { fetchWithTimeout, NoConnection } from "@/lib/net";
import { accessToken, supabase } from "@/lib/supabase";

// The order app's own server, which the website uses too.
const BASE = process.env.EXPO_PUBLIC_API_URL!.replace(/\/$/, "");

let onRefused: (() => void) | null = null;
// Called when the server says this login may not do that: it was switched off, or its role changed.
export function whenLoginRefused(work: () => void) {
  onRefused = work;
}

export async function api<T>(path: string, options: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown } = {}): Promise<T> {
  const token = await accessToken();
  let res: Response;
  try {
    res = await fetchWithTimeout(`${BASE}${path}`, {
      method: options.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(options.body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new NoConnection();
  }
  const answer = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.status >= 500 || answer === null) throw new NoConnection("The server didn't answer. Try again in a minute.");
  if (!res.ok) {
    if (res.status === 401) {
      // The sign-in ran out on the way: renew it, and whatever was being sent waits its turn.
      void supabase.auth.refreshSession();
      throw new NoConnection("Your sign-in is being renewed. Try again.");
    }
    if (res.status === 403) onRefused?.();
    throw new Error(answer.error ?? "Something went wrong. Try again.");
  }
  return answer;
}

export async function publicApi<T>(path: string): Promise<T> {
  const res = await fetchWithTimeout(`${BASE}${path}`);
  if (!res.ok) throw new NoConnection();
  return (await res.json()) as T;
}
