import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

// Signed in by cookie (the website) or, for the Android app, by the access token it sends as
// "Authorization: Bearer …". Either way the database sees that person and its own rules
// (row-level security) decide what they may do, so every function works for both.
export async function createClient() {
  const token = /^Bearer\s+(\S+)$/i.exec((await headers()).get("authorization") ?? "")?.[1];
  if (token) return clientForToken(token);

  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component with no request/response to
            // write to — safe to ignore as long as middleware refreshes
            // the session (see middleware.ts).
          }
        },
      },
    },
  );
}

function clientForToken(token: string) {
  const client = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
  // There is no stored session here, so getUser() has to be told which token to check.
  const getUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = (jwt?: string) => getUser(jwt ?? token);
  return client;
}
