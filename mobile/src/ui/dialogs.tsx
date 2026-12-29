import { useSyncExternalStore } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/ui/theme";

let message: { text: string; bad: boolean } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (next: typeof message) => {
  message = next;
  listeners.forEach((l) => l());
};

// A short message at the bottom of the screen.
export function toast(text: string, bad = false): void {
  clearTimeout(timer);
  set({ text, bad });
  timer = setTimeout(() => set(null), bad ? 6000 : 3500);
}

export function ToastHost() {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const shown = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => message,
    () => null,
  );
  if (!shown) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: 88 + edge.bottom }}>
      <View accessibilityLiveRegion="polite" style={{ backgroundColor: shown.bad ? c.late : c.strong, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13 }}>
        <Text style={{ color: shown.bad ? c.background : c.onStrong, fontSize: 14, fontWeight: "600", textAlign: "center" }}>{shown.text}</Text>
      </View>
    </View>
  );
}

export function confirm(title: string, yes: string, body?: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm([title, body].filter(Boolean).join("\n\n")));
  return new Promise((resolve) =>
    Alert.alert(title, body, [{ text: "No", style: "cancel", onPress: () => resolve(false) }, { text: yes, onPress: () => resolve(true) }], {
      cancelable: true,
      onDismiss: () => resolve(false),
    }),
  );
}
