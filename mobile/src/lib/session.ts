import { AppState, Platform } from "react-native";
import { NoConnection } from "@/lib/net";
import { read, remove, useStored, write } from "@/lib/store";
import { refusal, supabase } from "@/lib/supabase";

export type Role = "admin" | "salesman" | "rider" | "office" | "assistant";
export type Profile = { id: string; full_name: string; role: Role };

// Who is signed in, kept on the phone: with no internet the sign-in can't be renewed, and the
// person must still be able to work.
const KEY = "profile";
const NOTICE = "signedOutBecause";

export const currentUser = () => read<Profile>(KEY) ?? null;
export const useProfile = () => useStored<Profile>(KEY) ?? null;
export const useSignedOutNotice = () => useStored<string>(NOTICE) ?? null;

export function homeFor(role: Role) {
  if (role === "salesman") return "/salesman" as const;
  if (role === "rider") return "/rider" as const;
  if (role === "assistant") return "/assistant" as const;
  return "/office" as const;
}

async function fetchProfile(id: string): Promise<(Profile & { active: boolean }) | null> {
  const { data, error } = await supabase.from("profiles").select("id, full_name, role, active").eq("id", id).maybeSingle();
  if (error) throw refusal(error);
  return data as (Profile & { active: boolean }) | null;
}

const keep = (p: Profile) => write(KEY, { id: p.id, full_name: p.full_name, role: p.role });

export async function signIn(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) {
    if (error && (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500 || !error.status)) throw new NoConnection();
    if (error?.status === 429) throw new Error("Too many tries. Wait a minute, then try again.");
    throw new Error("Incorrect email or password.");
  }
  const profile = await fetchProfile(data.user.id).catch(async (err) => {
    await supabase.auth.signOut({ scope: "local" });
    throw err;
  });
  if (!profile?.active) {
    await supabase.auth.signOut({ scope: "local" });
    throw new Error("This account has been deactivated.");
  }
  remove(NOTICE);
  keep(profile);
}

// Work not yet sent stays on the phone, under the person who made it.
export async function endSession(because?: string): Promise<void> {
  if (because) write(NOTICE, because);
  remove(KEY);
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}

// The office may have switched the login off, renamed it or changed its role.
export async function refreshProfile(): Promise<void> {
  const user = currentUser();
  if (!user) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const profile = await fetchProfile(user.id);
    if (!profile?.active) await endSession("This account has been deactivated.");
    else if (profile.role !== user.role || profile.full_name !== user.full_name) keep(profile);
  } catch {
    // Not reached: ask again later.
  }
}

supabase.auth.onAuthStateChange((event) => {
  // The server ended this sign-in (for example, the password was changed).
  if (event === "SIGNED_OUT" && currentUser()) {
    write(NOTICE, "You were signed out. Sign in again: your saved work is still on this phone.");
    remove(KEY);
  }
});

if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
