import { Check, X, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass } from "@/ui/glass";
import { Ico, IconButton, Row, Txt } from "@/ui/kit";
import { radius, space, TOUCH, useColors } from "@/ui/theme";

// A glass sheet from the bottom: a list to choose from, or what else can be done here.
export function Sheet({ open, title, subtitle, onClose, children }: { open: boolean; title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={open} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", inset: 0, backgroundColor: c.scrim }} />
        <Glass style={{ margin: space.s, marginBottom: space.s + edge.bottom }}>
          <View style={{ padding: space.s, maxHeight: Math.round(height * 0.75) }}>
            <Row style={{ alignItems: "flex-start", paddingLeft: space.m }}>
              <View style={{ flex: 1, minHeight: TOUCH, justifyContent: "center", paddingVertical: space.s }}>
                <Txt kind="headline">{title}</Txt>
                {subtitle && (
                  <Txt kind="caption" tone="secondary">
                    {subtitle}
                  </Txt>
                )}
              </View>
              <IconButton icon={X} label="Close" onPress={onClose} />
            </Row>
            <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </View>
        </Glass>
      </View>
    </Modal>
  );
}

// One line of a sheet. `chosen` marks the one picked now.
export function SheetRow({ children, detail, icon, chosen, onPress }: { children: string; detail?: string; icon?: LucideIcon; chosen?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={chosen === undefined ? "button" : "radio"}
      accessibilityState={chosen === undefined ? undefined : { checked: chosen }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.m,
        minHeight: 56,
        paddingHorizontal: space.m,
        paddingVertical: space.s,
        borderRadius: radius.floatInner,
        backgroundColor: chosen ? c.accentTint : pressed ? c.sunk : undefined,
      })}
    >
      {icon && <Ico of={icon} />}
      <View style={{ flex: 1 }}>
        <Txt bold={chosen}>{children}</Txt>
        {detail && (
          <Txt kind="caption" tone="secondary">
            {detail}
          </Txt>
        )}
      </View>
      {chosen && <Ico of={Check} tone="accent" />}
    </Pressable>
  );
}
