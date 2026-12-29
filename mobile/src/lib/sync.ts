import { AppState } from "react-native";
import { whenLoginRefused } from "@/lib/api";
import { pullCheckInInfo, sendCheckIns } from "@/lib/attendance";
import { onAlert } from "@/lib/alerts";
import { pullDeliveries } from "@/lib/deliveries";
import { checkConnection, onReconnect } from "@/lib/net";
import { pullProspects, sendVisits } from "@/lib/prospects";
import { pullSalesCopy, sendOrders } from "@/lib/sales";
import { currentUser, refreshProfile } from "@/lib/session";

// Sends whatever this phone is holding.
export async function sendAll(): Promise<void> {
  if (!currentUser() || !(await checkConnection())) return;
  await Promise.all([sendOrders(), sendCheckIns(), sendVisits()]);
}

// Fresh copies of everything the person's screens show, so all of them open with no internet,
// even ones never opened before.
export async function refreshCopies(): Promise<void> {
  if (!currentUser()) return;
  await Promise.allSettled([refreshProfile(), pullSalesCopy(), pullCheckInInfo(), pullProspects(), pullDeliveries()]);
}

const EVERY_MS = 30_000;
const FRESH_MS = 10 * 60_000;

// While someone is signed in: when the app opens or comes back to the front, when the internet
// returns, and every half minute. Returns what stops it.
export function keepInSync(): () => void {
  let refreshed = 0;
  const work = async (fresh: boolean) => {
    await sendAll();
    if (fresh || Date.now() - refreshed > FRESH_MS) {
      refreshed = Date.now();
      await refreshCopies();
    }
  };
  whenLoginRefused(() => void refreshProfile());
  void work(true);
  const timer = setInterval(() => {
    if (AppState.currentState === "active") void work(false);
  }, EVERY_MS);
  const back = onReconnect(() => void work(true));
  const front = AppState.addEventListener("change", (state) => {
    if (state === "active") void work(false);
  });
  // An alert means the office changed something: show it without waiting.
  const alert = onAlert(() => void refreshCopies());
  return () => {
    alert();
    clearInterval(timer);
    back();
    front.remove();
  };
}
