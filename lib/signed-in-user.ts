import { createClient } from "@/lib/supabase/client";

const KEY = "signedInUser";

// Who is signed in on this phone. A sign-in runs out after an hour and can't be renewed without
// internet; the person is still the same, so remember them and let them go on working.
export async function currentUserId(): Promise<string | null> {
  const kept = localStorage.getItem(KEY);
  if (!navigator.onLine && kept) return kept;
  const { data, error } = await createClient().auth.getSession();
  if (data.session) {
    localStorage.setItem(KEY, data.session.user.id);
    return data.session.user.id;
  }
  if (error && kept && (error.name === "AuthRetryableFetchError" || !navigator.onLine)) return kept;
  localStorage.removeItem(KEY);
  return null;
}

// At sign-out: the next person on this phone must not see this one's copies.
export function forgetSignedInUser() {
  localStorage.removeItem(KEY);
}
