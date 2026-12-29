import { CalendarDays, ChevronLeft, type LucideIcon } from "lucide-react-native";
import { useRouter, type Href } from "expo-router";
import type { ReactNode, Ref } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { describeDeliveryDate, isDeliveryOverdue } from "@shared/format";
import { useColors, type Colors } from "@/ui/theme";

type Tone = "text" | "muted" | "faint" | "accent" | "late" | "onAccent" | "onStrong" | "onAccentSoft";

export function Txt({
  children,
  size = 14,
  bold,
  tone = "text",
  style,
  lines,
  selectable,
}: {
  children: ReactNode;
  size?: number;
  bold?: boolean;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  lines?: number;
  selectable?: boolean;
}) {
  const c = useColors();
  return (
    <Text
      numberOfLines={lines}
      selectable={selectable}
      maxFontSizeMultiplier={1.4}
      style={[{ color: c[tone], fontSize: size, lineHeight: Math.round(size * 1.4) }, bold && { fontWeight: "700" }, style]}
    >
      {children}
    </Text>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, style]}>{children}</View>
);

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useColors();
  const box = { backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 16, padding: 14 };
  if (!onPress) return <View style={[box, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [box, style, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function Button({
  children,
  onPress,
  kind = "primary",
  icon: Icon,
  busy,
  disabled,
  small,
  style,
}: {
  children: string;
  onPress: () => void;
  kind?: "primary" | "outline" | "plain";
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const off = disabled || busy;
  const color = kind === "primary" ? c.onAccent : kind === "plain" ? c.accent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderRadius: 999,
          minHeight: small ? 38 : 50,
          paddingHorizontal: small ? 14 : 20,
          opacity: off ? 0.5 : pressed ? 0.8 : 1,
        },
        kind === "primary" && { backgroundColor: c.accent },
        kind === "outline" && { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : Icon && <Icon size={small ? 15 : 18} color={color} />}
      <Text maxFontSizeMultiplier={1.3} style={{ color, fontSize: small ? 13 : 15, fontWeight: "700", textAlign: "center", flexShrink: 1 }}>
        {children}
      </Text>
    </Pressable>
  );
}

const PILL: Record<string, (c: Colors) => [string, string]> = {
  neutral: (c) => [c.sunk, c.muted],
  soft: (c) => [c.accentSoft, c.onAccentSoft],
  medium: (c) => [c.accentTint, c.accent],
  strong: (c) => [c.accent, c.onAccent],
};
export function Pill({ children, tone = "neutral" }: { children: string; tone?: keyof typeof PILL }) {
  const [back, front] = PILL[tone](useColors());
  return (
    <View style={{ backgroundColor: back, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Text maxFontSizeMultiplier={1.3} style={{ color: front, fontSize: 11.5, fontWeight: "700" }}>
        {children}
      </Text>
    </View>
  );
}

const ORDER_STATUS: Record<string, [string, string]> = {
  placed: ["Placed", "soft"],
  out_for_delivery: ["Out for delivery", "medium"],
  delivered: ["Delivered", "strong"],
  cancelled: ["Cancelled", "neutral"],
};
export const orderStatusLabel = (s: string) => ORDER_STATUS[s]?.[0] ?? s;
export const OrderPill = ({ status }: { status: string }) => <Pill tone={ORDER_STATUS[status]?.[1] ?? "neutral"}>{orderStatusLabel(status)}</Pill>;

const DELIVERY_STATUS: Record<string, [string, string]> = {
  assigned: ["Assigned", "soft"],
  picked_up: ["Picked up", "soft"],
  on_the_way: ["On the way", "medium"],
  delivered: ["Delivered", "strong"],
};
export const deliveryLabel = (s: string) => DELIVERY_STATUS[s]?.[0] ?? s;
export const DeliveryPill = ({ status }: { status: string }) => <Pill tone={DELIVERY_STATUS[status]?.[1] ?? "neutral"}>{deliveryLabel(status)}</Pill>;

export function DeliveryDayLine({ date, status }: { date: string | null; status: string }) {
  const c = useColors();
  if (!date) return null;
  const late = isDeliveryOverdue(date, status);
  return (
    <Row style={{ gap: 5 }}>
      <CalendarDays size={13} color={late ? c.text : c.muted} />
      <Txt size={12.5} bold={late} tone={late ? "text" : "muted"}>
        {late ? "Overdue · " : "Deliver "}
        {describeDeliveryDate(date)}
      </Txt>
    </Row>
  );
}

export function Banner({ children, icon: Icon, kind = "strong" }: { children: ReactNode; icon?: LucideIcon; kind?: "strong" | "late" | "soft" }) {
  const c = useColors();
  const [back, front] = kind === "late" ? [c.lateBack, c.late] : kind === "soft" ? [c.accentTint, c.text] : [c.strong, c.onStrong];
  return (
    <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 9, backgroundColor: back, borderRadius: 16, padding: 13 }}>
      {Icon && <Icon size={18} color={front} style={{ marginTop: 1 }} />}
      <Text maxFontSizeMultiplier={1.4} style={{ color: front, fontSize: 14, lineHeight: 20, flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

export function useInputStyle() {
  const c = useColors();
  return {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    backgroundColor: c.surface,
    color: c.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 48,
  } as const;
}

export function Labelled({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Txt bold size={13.5} style={{ fontWeight: "600" }}>
        {label}
      </Txt>
      {children}
    </View>
  );
}

export function Field({ label, style, ...input }: { label: string; style?: StyleProp<ViewStyle> } & Omit<TextInputProps, "style">) {
  const c = useColors();
  return (
    <Labelled label={label} style={style}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.faint}
        {...input}
        style={[useInputStyle(), input.multiline && { minHeight: 90, textAlignVertical: "top" }]}
      />
    </Labelled>
  );
}

export const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const c = useColors();
  return (
    <View style={{ gap: 14, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>
      <Txt size={12} bold tone="muted" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>
        {title}
      </Txt>
      {children}
    </View>
  );
};

export function Empty({ icon: Icon, title, body, children }: { icon: LucideIcon; title: string; body?: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 4 }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
        <Icon size={24} color={c.onAccentSoft} />
      </View>
      <Txt bold>{title}</Txt>
      {body && (
        <Txt size={13} tone="muted" style={{ textAlign: "center" }}>
          {body}
        </Txt>
      )}
      {children && <View style={{ marginTop: 14 }}>{children}</View>}
    </View>
  );
}

export const Loading = () => (
  <View style={{ paddingVertical: 48 }}>
    <ActivityIndicator size="large" color={useColors().accent} />
  </View>
);

export function Title({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ alignItems: "flex-start", justifyContent: "space-between", marginBottom: 2 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={21} bold>
          {title}
        </Txt>
        {typeof subtitle === "string" ? (
          <Txt size={13} tone="muted">
            {subtitle}
          </Txt>
        ) : (
          subtitle
        )}
      </View>
      {action}
    </Row>
  );
}

// Back to where the person came from, or home when the screen was opened from an alert.
export function Back({ label, home }: { label: string; home: Href }) {
  const c = useColors();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      hitSlop={12}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(home))}
      style={{ flexDirection: "row", alignItems: "center", marginLeft: -5, alignSelf: "flex-start", paddingVertical: 4 }}
    >
      <ChevronLeft size={20} color={c.accent} strokeWidth={2.5} />
      <Txt tone="accent" bold>
        {label}
      </Txt>
    </Pressable>
  );
}

// A screen's page: scrolls, keeps clear of the keyboard, and holds a bar at the bottom for the
// one main button. `inTabs` screens already have the menu bar under them and the header above.
export function Page({
  children,
  footer,
  inTabs,
  onRefresh,
  refreshing = false,
  scroll,
}: {
  scroll?: Ref<ScrollViewInstance>;
  children: ReactNode;
  footer?: ReactNode;
  inTabs?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.accent]} progressBackgroundColor={c.surface} />}
        contentContainerStyle={{ padding: 16, paddingTop: 16 + (inTabs ? 0 : edge.top), paddingBottom: 28 + (inTabs || footer ? 0 : edge.bottom), gap: 12 }}
      >
        {children}
      </ScrollView>
      {footer && (
        <View
          style={{
            padding: 12,
            paddingBottom: 12 + (inTabs ? 0 : edge.bottom),
            backgroundColor: c.surface,
            borderTopWidth: 1,
            borderTopColor: c.line,
          }}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
