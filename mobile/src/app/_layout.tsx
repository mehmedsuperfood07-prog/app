import { Stack, useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { LucideProvider } from "lucide-react-native";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { screenFor, startAlerts } from "@/lib/alerts";
import { homeFor, useProfile } from "@/lib/session";
import { keepInSync } from "@/lib/sync";
import { UpdateNotice } from "@/ui/update";
import { ToastHost } from "@/ui/dialogs";
import { useColors } from "@/ui/theme";

export default function Layout() {
  const c = useColors();
  const router = useRouter();
  const user = useProfile();
  const userId = user?.id;
  const role = user?.role;

  // Signed in, signed out, or the office changed the login's role: go where that person belongs.
  // A moment later than the change, once the screens they may open are unlocked.
  const was = useRef(role);
  useEffect(() => {
    if (was.current === role) return;
    was.current = role;
    const timer = setTimeout(() => router.replace(role ? homeFor(role) : "/login"), 0);
    return () => clearTimeout(timer);
  }, [role, router]);

  useEffect(() => {
    if (!userId) return;
    void startAlerts(false).catch(() => {});
    return keepInSync();
  }, [userId]);

  return (
    <LucideProvider size={24} strokeWidth={1.5} absoluteStrokeWidth>
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.canvas }, animation: "slide_from_right" }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" options={{ animation: "none" }} />
        </Stack.Protected>
        <Stack.Protected guard={role === "salesman"}>
          <Stack.Screen name="salesman" options={{ animation: "none" }} />
          <Stack.Screen name="order/new" />
          <Stack.Screen name="order/[id]/index" />
          <Stack.Screen name="order/[id]/edit" />
          <Stack.Screen name="client/new" />
          <Stack.Screen name="client/[id]" />
          <Stack.Screen name="shops" />
          <Stack.Screen name="prospect/[id]" />
          <Stack.Screen name="prospect/visit" />
        </Stack.Protected>
        <Stack.Protected guard={role === "rider"}>
          <Stack.Screen name="rider/index" options={{ animation: "none" }} />
          <Stack.Screen name="rider/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={role === "assistant"}>
          <Stack.Screen name="assistant" options={{ animation: "none" }} />
        </Stack.Protected>
        <Stack.Protected guard={role === "admin" || role === "office"}>
          <Stack.Screen name="office" options={{ animation: "none" }} />
        </Stack.Protected>
      </Stack>
      {Platform.OS === "android" && user && <OpenFromAlert />}
      <UpdateNotice />
      <ToastHost />
    </SafeAreaProvider>
    </LucideProvider>
  );
}

// Tapping an alert opens the order or delivery it is about.
function OpenFromAlert() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const url = response?.notification.request.content.data?.url;
  const id = response?.notification.request.identifier;
  useEffect(() => {
    const screen = screenFor(url);
    if (!screen) return;
    Notifications.clearLastNotificationResponse();
    router.push(screen as never);
  }, [id, url, router]);
  return null;
}
