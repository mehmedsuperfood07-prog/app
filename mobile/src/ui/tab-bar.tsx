import type { LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass } from "@/ui/glass";
import { Ico } from "@/ui/kit";
import { TAB_BAR } from "@/ui/page";
import { radius, space, type, useColors } from "@/ui/theme";

export type Tab = { name: string; label: string; icon: LucideIcon; waiting?: number };

// The glass menu bar over the bottom of the page. A dot on a tab: work still on the phone.
export function TabBar({ tabs, active, onPick }: { tabs: Tab[]; active: string; onPick: (name: string) => void }) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const up = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const down = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  if (typing) return null;
  return (
    <Glass style={{ position: "absolute", left: space.m, right: space.m, bottom: space.s + edge.bottom, height: TAB_BAR }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", flex: 1, padding: space.s }}>
        {tabs.map((t) => {
          const on = t.name === active;
          return (
            <Pressable
              key={t.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.waiting ? `${t.label}, ${t.waiting} still on this phone` : t.label}
              onPress={() => onPick(t.name)}
              style={({ pressed }) => ({ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: radius.floatInner, backgroundColor: on ? c.accentTint : undefined, opacity: pressed ? 0.6 : 1 })}
            >
              <View>
                <Ico of={t.icon} tone={on ? "accent" : "text"} />
                {!!t.waiting && (
                  <View style={{ position: "absolute", left: 16, top: -4, minWidth: 16, height: 16, borderRadius: radius.full, backgroundColor: c.text, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: c.surface }} />
                  </View>
                )}
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[type.caption, { color: on ? c.accent : c.text }, on && { fontWeight: "700" }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}
