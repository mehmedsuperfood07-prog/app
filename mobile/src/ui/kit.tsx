import { CalendarDays, Check, ChevronDown, ChevronLeft, type LucideIcon } from "lucide-react-native";
import { useRouter, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { describeDeliveryDate, isDeliveryOverdue } from "@shared/format";
import { Glass } from "@/ui/glass";
import { radius, space, TOUCH, type, useColors, type Kind, type Tone } from "@/ui/theme";

// --- Words -----------------------------------------------------------------------------------

// Every word in the app is one of four styles: title, headline, body, caption.
export function Txt({
  children,
  kind = "body",
  bold,
  tone = "text",
  style,
  lines,
  selectable,
}: {
  children: ReactNode;
  kind?: Kind;
  bold?: boolean;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  lines?: number;
  selectable?: boolean;
}) {
  const c = useColors();
  return (
    <Text numberOfLines={lines} selectable={selectable} maxFontSizeMultiplier={1.4} style={[type[kind], { color: c[tone] }, bold && { fontWeight: "700" }, style]}>
      {children}
    </Text>
  );
}

// One outline family on a 24-point grid with a 1.5-point line (set once in app/_layout.tsx), in
// the colour of the words beside it. 24 alone, 20 in a button or a line of body text, 16 beside
// a caption.
export function Ico({ of: Icon, tone = "text", size = 24 }: { of: LucideIcon; tone?: Tone; size?: 16 | 20 | 24 | 32 }) {
  return <Icon size={size} color={useColors()[tone]} />;
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", gap: space.s }, style]}>{children}</View>
);

// A caption with its icon, level with the first line of the words.
export function Detail({ icon, children, tone = "secondary", bold, lines }: { icon: LucideIcon; children: ReactNode; tone?: Tone; bold?: boolean; lines?: number }) {
  return (
    <Row style={{ alignItems: "flex-start" }}>
      <View style={{ height: type.caption.lineHeight, justifyContent: "center" }}>
        <Ico of={icon} size={16} tone={tone} />
      </View>
      <Txt kind="caption" bold={bold} tone={tone} lines={lines} style={{ flexShrink: 1 }}>
        {children}
      </Txt>
    </Row>
  );
}

// A page's one headline, with at most a line under it.
export function Title({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <Txt kind="title">{title}</Txt>
      {typeof subtitle === "string" ? <Txt tone="secondary">{subtitle}</Txt> : subtitle}
    </View>
  );
}

// --- Surfaces --------------------------------------------------------------------------------

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useColors();
  const box = { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.card, padding: space.m };
  if (!onPress) return <View style={[box, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [box, style, pressed && { backgroundColor: c.sunk }]}>
      {children}
    </Pressable>
  );
}

export const Divider = () => <View style={{ height: 1, backgroundColor: useColors().border }} />;

export function Button({
  children,
  onPress,
  kind = "primary",
  icon,
  busy,
  disabled,
  style,
}: {
  children: string;
  onPress: () => void;
  // primary: the page's one main action, always solid. outline: the others. plain: a quiet one.
  kind?: "primary" | "outline" | "plain";
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const off = disabled || busy;
  const tone: Tone = kind === "primary" ? "onAccent" : kind === "plain" ? "accent" : "text";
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
          gap: space.s,
          borderRadius: radius.full,
          minHeight: kind === "primary" ? 56 : TOUCH,
          paddingHorizontal: kind === "plain" ? space.s : space.m,
          paddingVertical: space.s,
          opacity: off ? 0.5 : pressed ? 0.7 : 1,
        },
        kind === "primary" && { backgroundColor: c.accent, paddingHorizontal: space.l },
        kind === "outline" && { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={c[tone]} /> : icon && <Ico of={icon} size={20} tone={tone} />}
      <Txt bold tone={tone} style={{ textAlign: "center", flexShrink: 1 }}>
        {children}
      </Txt>
    </Pressable>
  );
}

// A round button that is only an icon; `label` is what a screen reader says.
export function IconButton({ icon, label, onPress, floating }: { icon: LucideIcon; label: string; onPress: () => void; floating?: boolean }) {
  const face = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Ico of={icon} />
    </Pressable>
  );
  return floating ? <Glass corner={TOUCH / 2}>{face}</Glass> : face;
}

// --- States ----------------------------------------------------------------------------------

// What something is now. Green only while it is under way.
type PillTone = "neutral" | "active" | "late";
export function Pill({ children, tone = "neutral", icon }: { children: string; tone?: PillTone; icon?: LucideIcon }) {
  const c = useColors();
  const [back, front]: [string, Tone] = tone === "active" ? [c.accentTint, "accent"] : tone === "late" ? [c.lateTint, "late"] : [c.sunk, "secondary"];
  return (
    <Row style={{ backgroundColor: back, borderRadius: radius.full, paddingHorizontal: space.s, minHeight: space.l, alignSelf: "flex-start" }}>
      {icon && <Ico of={icon} size={16} tone={front} />}
      <Txt kind="caption" bold tone={front}>
        {children}
      </Txt>
    </Row>
  );
}

const ORDER_STATUS: Record<string, [string, PillTone, LucideIcon?]> = {
  placed: ["Placed", "neutral"],
  out_for_delivery: ["Out for delivery", "active"],
  delivered: ["Delivered", "neutral", Check],
  cancelled: ["Cancelled", "neutral"],
};
export const orderStatusLabel = (s: string) => ORDER_STATUS[s]?.[0] ?? s;
export const OrderPill = ({ status }: { status: string }) => (
  <Pill tone={ORDER_STATUS[status]?.[1]} icon={ORDER_STATUS[status]?.[2]}>
    {orderStatusLabel(status)}
  </Pill>
);

const DELIVERY_STATUS: Record<string, [string, PillTone, LucideIcon?]> = {
  assigned: ["Assigned", "neutral"],
  picked_up: ["Picked up", "active"],
  on_the_way: ["On the way", "active"],
  delivered: ["Delivered", "neutral", Check],
};
export const deliveryLabel = (s: string) => DELIVERY_STATUS[s]?.[0] ?? s;
export const DeliveryPill = ({ status }: { status: string }) => (
  <Pill tone={DELIVERY_STATUS[status]?.[1]} icon={DELIVERY_STATUS[status]?.[2]}>
    {deliveryLabel(status)}
  </Pill>
);

export function DeliveryDayLine({ date, status }: { date: string | null; status: string }) {
  if (!date) return null;
  const late = isDeliveryOverdue(date, status);
  return (
    <Detail icon={CalendarDays} bold={late} tone={late ? "late" : "secondary"}>
      {late ? "Overdue: " : "Deliver "}
      {describeDeliveryDate(date)}
    </Detail>
  );
}

// `title`: the point, when the rest is only explanation.
export function Banner({ children, title, icon, kind = "info" }: { children: ReactNode; title?: string; icon?: LucideIcon; kind?: "info" | "late" }) {
  const c = useColors();
  const tone: Tone = kind === "late" ? "late" : "text";
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: "row", gap: space.s, backgroundColor: kind === "late" ? c.lateTint : c.sunk, borderRadius: radius.card, padding: space.m }}
    >
      {icon && (
        <View style={{ height: type.body.lineHeight, justifyContent: "center" }}>
          <Ico of={icon} size={20} tone={tone} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        {title && (
          <Txt bold tone={tone}>
            {title}
          </Txt>
        )}
        <Txt kind={title ? "caption" : "body"} tone={title ? "text" : tone}>
          {children}
        </Txt>
      </View>
    </View>
  );
}

export function Empty({ icon, title, body, children }: { icon: LucideIcon; title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: space.xxl, paddingHorizontal: space.m, gap: space.s }}>
      <Ico of={icon} size={32} tone="secondary" />
      <Txt kind="headline" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      {body && (
        <Txt tone="secondary" style={{ textAlign: "center" }}>
          {body}
        </Txt>
      )}
      {children && <View style={{ marginTop: space.m }}>{children}</View>}
    </View>
  );
}

// "Nothing matches the search."
export const NoMatch = ({ children }: { children: string }) => (
  <Txt tone="secondary" style={{ textAlign: "center", paddingVertical: space.xl }}>
    {children}
  </Txt>
);

export const Loading = () => (
  <View style={{ paddingVertical: space.xxl }}>
    <ActivityIndicator size="large" color={useColors().accent} />
  </View>
);

// --- Forms -----------------------------------------------------------------------------------

export function useInputStyle() {
  const c = useColors();
  return {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.card,
    backgroundColor: c.surface,
    color: c.text,
    fontSize: type.body.fontSize,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    minHeight: TOUCH,
  } as const;
}

export function Labelled({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: space.s }, style]}>
      <Txt kind="caption" bold tone="secondary">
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
      <TextInput accessibilityLabel={label} placeholderTextColor={c.secondary} {...input} style={[useInputStyle(), input.multiline && { minHeight: 96, textAlignVertical: "top" }]} />
    </Labelled>
  );
}

// A group of a form. `closed`: what most people can skip starts folded away, behind its name.
export function Section({ title, children, closed }: { title: string; children: ReactNode; closed?: boolean }) {
  const [open, setOpen] = useState(!closed);
  const c = useColors();
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.s, minHeight: TOUCH, marginTop: space.s, opacity: pressed ? 0.6 : 1, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.border })}
      >
        <Txt bold style={{ flex: 1 }}>
          {title}
        </Txt>
        <Ico of={ChevronDown} tone="secondary" />
      </Pressable>
    );
  }
  return (
    <View style={{ gap: space.m, marginTop: space.m }}>
      <Txt kind="headline">{title}</Txt>
      {children}
    </View>
  );
}

// Back to where the person came from, or home when the screen was opened from an alert. Floats.
export function Back({ label, home }: { label: string; home: Href }) {
  const router = useRouter();
  return (
    <Glass corner={TOUCH / 2} style={{ flexShrink: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Back to ${label}`}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(home))}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.s, height: TOUCH, paddingLeft: space.s, paddingRight: space.m, opacity: pressed ? 0.6 : 1 })}
      >
        <Ico of={ChevronLeft} />
        <Txt bold lines={1} style={{ flexShrink: 1 }}>
          {label}
        </Txt>
      </Pressable>
    </Glass>
  );
}
