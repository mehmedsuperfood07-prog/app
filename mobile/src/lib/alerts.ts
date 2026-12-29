import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { read, remove, write } from "@/lib/store";

// Alerts: a new delivery for a rider, an order changed by the office for a salesman. They come
// through Google's Firebase; a copy of the app built without its file simply has none.
const KEY = "alertToken";
export const ALERTS_BUILT_IN = Platform.OS === "android" && process.env.EXPO_PUBLIC_ALERTS === "1";

if (Platform.OS === "android") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

// Runs `work` when an alert arrives while the app is open. Returns what stops it.
export function onAlert(work: () => void): () => void {
  if (Platform.OS !== "android") return () => {};
  const sub = Notifications.addNotificationReceivedListener(work);
  return () => sub.remove();
}

export type AlertsState = "on" | "ask" | "blocked" | "none";
export async function alertsState(): Promise<AlertsState> {
  if (!ALERTS_BUILT_IN) return "none";
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? "on" : p.canAskAgain ? "ask" : "blocked";
}

// Registers this phone for whoever is signed in. Only `ask` shows Android's question.
export async function startAlerts(ask: boolean): Promise<AlertsState> {
  if (!ALERTS_BUILT_IN || !currentUser()) return "none";
  await Notifications.setNotificationChannelAsync("orders", {
    name: "Orders and deliveries",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 200, 250],
  });
  if (ask) await Notifications.requestPermissionsAsync();
  const state = await alertsState();
  if (state !== "on") return state;
  const { data: token } = await Notifications.getDevicePushTokenAsync();
  const mark = `${currentUser()!.id}:${token}:${Application.nativeBuildVersion}`;
  if (read<string>(KEY) !== mark) {
    await api("/api/mobile/push", { method: "POST", body: { token } });
    write(KEY, mark);
  }
  return "on";
}

// Signing out: the next person on this phone mustn't get this one's alerts.
export async function stopAlerts(): Promise<void> {
  const mark = read<string>(KEY);
  if (!mark) return;
  remove(KEY);
  const token = mark.slice(37, mark.lastIndexOf(":"));
  await api("/api/mobile/push", { method: "DELETE", body: { token } }).catch(() => Notifications.unregisterForNotificationsAsync().catch(() => {}));
}

// The website's address in an alert, as this app's screen.
export function screenFor(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const role = currentUser()?.role;
  const order = /^\/salesman\/orders\/([0-9a-f-]{36})$/.exec(url)?.[1];
  if (role === "salesman") return order ? `/order/${order}` : url === "/salesman/orders" ? "/salesman/orders" : null;
  if (role === "rider") return /^\/rider(\/[0-9a-f-]{36})?$/.test(url) ? url : null;
  return null;
}
