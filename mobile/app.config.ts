import { existsSync } from "node:fs";
import type { ExpoConfig } from "expo/config";

// Two copies of the app, which can sit side by side on one phone:
//   test  "Mehmed TEST"    the ERP's dev database, fake data
//   live  "Mehmed Orders"  the database staff use. Same package name and signing key as the
//                          October app (a shell around the website), so it installs over it.
// The settings come from environment variables; see README.md.
const live = process.env.APP_VARIANT === "live";
const LIVE_REF = "rwiniskoapgdazevxckc";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "";
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "";
if (process.env.APP_VARIANT) {
  if (!supabaseUrl || !supabaseKey || !apiUrl) throw new Error("The app's settings are missing (EXPO_PUBLIC_…).");
  if (live !== supabaseUrl.includes(LIVE_REF)) throw new Error("This copy of the app points at the wrong database. Stopping.");
}

// Firebase's file for the alerts. Without it the app works, with no alerts.
const googleServices = live ? "./google-services.live.json" : "./google-services.test.json";

const config: ExpoConfig = {
  name: live ? "Mehmed Orders" : "Mehmed TEST",
  slug: "mehmed-orders",
  scheme: live ? "mehmedorders" : "mehmedorderstest",
  version: "2.0.0",
  orientation: "portrait",
  icon: "../public/icons/icon-512.png",
  userInterfaceStyle: "automatic",
  platforms: ["android", "web"],
  android: {
    package: live ? "pk.mehmedsuperfood.order" : "pk.mehmedsuperfood.order.test",
    // The October app was 2; Android refuses anything that isn't higher.
    versionCode: Number(process.env.APP_VERSION_CODE ?? 3),
    adaptiveIcon: {
      foregroundImage: "../public/icons/icon-maskable-512.png",
      monochromeImage: "../public/icons/icon-monochrome-512.png",
      backgroundColor: "#ffffff",
    },
    // Android's own backup would copy this phone's saved work and sign-in to another phone.
    allowBackup: false,
    permissions: ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "CAMERA", "POST_NOTIFICATIONS"],
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ],
    ...(existsSync(new URL(googleServices, `file://${process.cwd().replace(/\\/g, "/")}/`)) ? { googleServicesFile: googleServices } : {}),
  },
  web: { bundler: "metro", output: "single" },
  plugins: [
    "expo-router",
    "expo-sqlite",
    ["expo-location", { isAndroidBackgroundLocationEnabled: false }],
    // The barcode scanner isn't used. Leaving it out saves 4 MB, and works only because
    // package.json has expo-camera built from its source: the ready-made one contains it.
    ["expo-camera", { recordAudioAndroid: false, barcodeScannerEnabled: false }],
    ["expo-notifications", { icon: "../public/icons/badge-96.png", color: "#1b7a3e", defaultChannel: "orders" }],
    ["expo-splash-screen", { image: "../public/brand/logo.png", imageWidth: 200, backgroundColor: "#ffffff" }],
  ],
  extra: { variant: live ? "live" : "test" },
};

export default config;
