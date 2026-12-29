import { CloudOff, LogOut, RefreshCw } from "lucide-react-native";
import { useState } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { Row, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

export const TEST_COPY = !process.env.EXPO_PUBLIC_SUPABASE_URL!.includes("rwiniskoapgdazevxckc");

// How much of this person's work is still on the phone.
export function useWaiting(): { waiting: number; refused: number } {
  const user = useProfile();
  const all = [
    ...useStoredAll<PendingOrder>(PENDING_ORDER),
    ...useStoredAll<PendingCheckIn>(PENDING_CHECK_IN),
    ...useStoredAll<PendingVisit>(PENDING_VISIT),
  ].filter((d) => d.user_id === user?.id);
  return { waiting: all.filter((d) => !d.error).length, refused: all.filter((d) => d.error).length };
}

function SyncStatus() {
  const c = useColors();
  const online = useOnline();
  const { waiting, refused } = useWaiting();
  if (online && waiting + refused === 0) return null;
  const Icon = online ? RefreshCw : CloudOff;
  const words = [waiting > 0 && `${waiting} to send`, refused > 0 && `${refused} not sent`].filter(Boolean).join(", ") || "No internet";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${words}. Send now`}
      onPress={() => void sendAll()}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: refused ? c.strong : c.accentSoft }}
    >
      <Icon size={14} color={refused ? c.onStrong : c.onAccentSoft} />
      <Txt size={12.5} bold tone={refused ? "onStrong" : "onAccentSoft"}>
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

export function Header({ title }: { title: string }) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const user = useProfile();
  const { waiting, refused } = useWaiting();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ paddingTop: edge.top, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line }}>
      {TEST_COPY && (
        <View style={{ backgroundColor: c.lateBack, paddingVertical: 3 }}>
          <Txt size={11.5} bold tone="late" style={{ textAlign: "center" }}>
            TEST COPY · not real orders
          </Txt>
        </View>
      )}
      <Row style={{ justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 9 }}>
        <Row style={{ flexShrink: 1 }}>
          <Image source={require("../../../public/brand/logo.png")} style={{ width: 62, height: 36 }} resizeMode="contain" accessibilityLabel="Mehmed" />
          <Txt size={16} bold lines={1}>
            {title}
          </Txt>
        </Row>
        <Row>
          <SyncStatus />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Your account"
            hitSlop={8}
            onPress={() => setOpen(true)}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}
          >
            <Txt bold tone="onAccent">
              {user?.full_name.trim().charAt(0).toUpperCase() ?? "?"}
            </Txt>
          </Pressable>
        </Row>
      </Row>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "#0006", alignItems: "flex-end", paddingTop: edge.top + 58, paddingRight: 14 }}>
          <View style={{ backgroundColor: c.surface, borderRadius: 16, minWidth: 220, overflow: "hidden" }}>
            <View style={{ padding: 15, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <Txt bold>{user?.full_name ?? ""}</Txt>
              <Txt size={12.5} tone="muted" style={{ textTransform: "capitalize" }}>
                {user?.role ?? ""}
              </Txt>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                void signOutOfPhone(user?.id, waiting + refused);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 9, padding: 15 }}
            >
              <LogOut size={17} color={c.text} />
              <Txt bold>Sign out</Txt>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
