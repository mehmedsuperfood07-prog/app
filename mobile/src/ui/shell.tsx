import { CloudOff, LogOut, RefreshCw } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { checkInKey, PENDING_CHECK_IN, type PendingCheckIn } from "@/lib/attendance";
import { useOnline } from "@/lib/net";
import { PENDING_VISIT, prospectsKey, type PendingVisit } from "@/lib/prospects";
import { stopAlerts } from "@/lib/alerts";
import { copyKey, PENDING_ORDER } from "@/lib/sales";
import { endSession, useProfile } from "@/lib/session";
import { PAGE_COPY } from "@/lib/server-copy";
import { remove, removeAll, useStoredAll } from "@/lib/store";
import { sendAll } from "@/lib/sync";
import type { PendingOrder } from "@/lib/types";
import { confirm } from "@/ui/dialogs";
import { Ico, Row, Txt } from "@/ui/kit";
import { Sheet, SheetRow } from "@/ui/sheet";
import { radius, space, TOUCH, useColors } from "@/ui/theme";

export const TEST_COPY = !process.env.EXPO_PUBLIC_SUPABASE_URL!.includes("rwiniskoapgdazevxckc");

// How much of this person's work is still on the phone, and of what kind.
export function useWaiting() {
  const user = useProfile();
  const mine = <T extends { user_id: string; error?: string | null }>(all: T[]) => all.filter((d) => d.user_id === user?.id);
  const orders = mine(useStoredAll<PendingOrder>(PENDING_ORDER));
  const checkIns = mine(useStoredAll<PendingCheckIn>(PENDING_CHECK_IN));
  const visits = mine(useStoredAll<PendingVisit>(PENDING_VISIT));
  const all = [...orders, ...checkIns, ...visits];
  return { waiting: all.filter((d) => !d.error).length, refused: all.filter((d) => d.error).length, orders: orders.length, checkIns: checkIns.length, visits: visits.length };
}

function SyncStatus() {
  const c = useColors();
  const online = useOnline();
  const { waiting, refused } = useWaiting();
  if (online && waiting + refused === 0) return null;
  const words = [waiting > 0 && `${waiting} to send`, refused > 0 && `${refused} not sent`].filter(Boolean).join(", ") || "No internet";
  const tone = refused ? "late" : "text";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${words}. Send now`}
      onPress={() => void sendAll()}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.s,
        borderRadius: radius.full,
        minHeight: TOUCH,
        paddingHorizontal: space.m,
        backgroundColor: refused ? c.lateTint : c.sunk,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ico of={online ? RefreshCw : CloudOff} size={16} tone={tone} />
      <Txt kind="caption" bold tone={tone}>
        {words}
      </Txt>
    </Pressable>
  );
}

export async function signOutOfPhone(userId: string | undefined, waiting: number) {
  const yes = await confirm(
    "Sign out of this phone?",
    "Sign out",
    waiting > 0 ? `${waiting} saved ${waiting === 1 ? "item hasn't" : "items haven't"} been sent yet. They stay on this phone and are sent when you sign in here again.` : undefined,
  );
  if (!yes) return;
  await stopAlerts();
  if (userId) {
    // What this person made stays until it is sent; the copies of the server's lists go.
    remove(copyKey(userId));
    remove(prospectsKey(userId));
    remove(checkInKey(userId));
    removeAll(`${PAGE_COPY}${userId}`);
  }
  await endSession();
}

function Account() {
  const c = useColors();
  const user = useProfile();
  const { waiting, refused } = useWaiting();
  const [open, setOpen] = useState(false);
  const role = user?.role ?? "";
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Your account"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: radius.full, backgroundColor: c.sunk, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
      >
        <Txt bold>{user?.full_name.trim().charAt(0).toUpperCase() ?? "?"}</Txt>
      </Pressable>
      <Sheet open={open} title={user?.full_name ?? ""} subtitle={role.charAt(0).toUpperCase() + role.slice(1)} onClose={() => setOpen(false)}>
        <SheetRow
          icon={LogOut}
          onPress={() => {
            setOpen(false);
            void signOutOfPhone(user?.id, waiting + refused);
          }}
        >
          Sign out
        </SheetRow>
      </Sheet>
    </>
  );
}

// The top of a main page: its one headline, work still to send, and the person's account.
export function MainTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View>
      {TEST_COPY && (
        <Txt kind="caption" bold tone="late">
          TEST COPY · not real orders
        </Txt>
      )}
      <Row style={{ minHeight: TOUCH }}>
        <Txt kind="title" style={{ flex: 1 }}>
          {title}
        </Txt>
        <SyncStatus />
        <Account />
      </Row>
      {children}
    </View>
  );
}
