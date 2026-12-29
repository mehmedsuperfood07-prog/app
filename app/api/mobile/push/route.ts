import { mobileRoute, readBody, text } from "@/lib/mobile-api";
import { createAdminClient } from "@/lib/supabase/admin";

const readToken = async (request: Request) => {
  const token = text((await readBody(request)).token);
  if (token.length < 20 || token.length > 4096) throw new Error("Malformed request.");
  return token;
};

// This phone's alerts go to whoever is signed in on it now, so the row is taken over from any
// earlier login (service role: that row is theirs). The token is known only to the phone.
export async function POST(request: Request) {
  return mobileRoute(request, null, async (profile) => {
    const token = await readToken(request);
    const { error } = await createAdminClient()
      .from("app_devices")
      .upsert({ token, user_id: profile.id, updated_at: new Date().toISOString() }, { onConflict: "token" });
    if (error) throw new Error("Alerts couldn't be turned on. Try again.");
  });
}

export async function DELETE(request: Request) {
  return mobileRoute(request, null, async (profile) => {
    const token = await readToken(request);
    await createAdminClient().from("app_devices").delete().eq("token", token).eq("user_id", profile.id);
  });
}
