import { NextResponse } from "next/server";

// What the Android app compares itself with, because it isn't installed from the Play Store
// yet: `latest` offers an update, below `minimum` the app asks for one before going on. Set in
// Vercel, so a new app file needs no change here.
export function GET() {
  return NextResponse.json(
    {
      latest: Number(process.env.ANDROID_APP_LATEST ?? 0),
      minimum: Number(process.env.ANDROID_APP_MINIMUM ?? 0),
      url: process.env.ANDROID_APP_URL ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
