import { createClient } from "@supabase/supabase-js";
import { kv } from "@/lib/kv";
import { checkConnection, fetchWithTimeout, NoConnection } from "@/lib/net";

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_KEY!, {
  auth: {
    storage: { getItem: kv.get, setItem: kv.set, removeItem: kv.remove },
    storageKey: "auth",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithTimeout as typeof fetch },
});

export async function accessToken(): Promise<string> {
  // Without this, renewing a sign-in that ran out keeps trying for 25 seconds before giving up.
  if (!(await checkConnection())) throw new NoConnection();
  const { data, error } = await supabase.auth.getSession();
  if (data.session) return data.session.access_token;
  // An expired sign-in renews itself once the internet is back.
  if (error) throw new NoConnection();
  throw new Error("You are signed out. Sign in again.");
}

// A database function in the erp schema. The database's own refusals keep their words; anything
// else means it wasn't reached.
export async function erp<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  await accessToken();
  const { data, error } = await supabase.schema("erp").rpc(name, args);
  if (error) throw refusal(error);
  return data as T;
}

export function refusal(error: { code?: string; message: string }): Error {
  return /^(22|23|42|P0)/.test(error.code ?? "") ? new Error(error.message) : new NoConnection();
}
