import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { CalendarDays, Check, ChevronDown, Search } from "lucide-react-native";
import { createElement, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addDaysToISODate, describeDeliveryDate, formatDeliveryDate, todayPakistanISO } from "@shared/format";
import { Card, Labelled, Row, Txt, useInputStyle } from "@/ui/kit";
import { useColors } from "@/ui/theme";

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const c = useColors();
  return (
    <View style={{ justifyContent: "center" }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.faint}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        returnKeyType="search"
        style={[useInputStyle(), { paddingLeft: 42 }]}
      />
      <Search size={18} color={c.faint} style={{ position: "absolute", left: 14 }} />
    </View>
  );
}

export type Option = { key: string; label: string; group?: string };

export function Select({
  label,
  value,
  options,
  onChange,
  style,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (key: string) => void;
  style?: object;
}) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.key === value);
  return (
    <Labelled label={label} style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen?.label ?? "nothing chosen"}`}
        onPress={() => setOpen(true)}
        style={[useInputStyle(), { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }]}
      >
        <Txt size={15} lines={1} style={{ flex: 1 }}>
          {chosen?.label ?? "Choose…"}
        </Txt>
        <ChevronDown size={17} color={c.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "#0008", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: "75%", paddingBottom: edge.bottom }}>
            <Txt bold size={16} style={{ padding: 18, paddingBottom: 8 }}>
              {label}
            </Txt>
            <ScrollView>
              {options.map((o, i) => (
                <View key={o.key || "none"}>
                  {o.group && o.group !== options[i - 1]?.group && (
                    <Txt size={12} bold tone="muted" style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4 }}>
                      {o.group}
                    </Txt>
                  )}
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: o.key === value }}
                    onPress={() => {
                      onChange(o.key);
                      setOpen(false);
                    }}
                    style={({ pressed }) => ({ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, backgroundColor: pressed ? c.sunk : undefined })}
                  >
                    <Txt size={15} bold={o.key === value}>
                      {o.label}
                    </Txt>
                    {o.key === value && <Check size={18} color={c.accent} />}
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </Labelled>
  );
}

export function Chip({ children, on, onPress }: { children: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      hitSlop={4}
      onPress={onPress}
      style={{ backgroundColor: on ? c.accent : c.sunk, borderWidth: 1, borderColor: on ? c.accent : c.line, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}
    >
      <Txt size={13} bold tone={on ? "onAccent" : "muted"}>
        {children}
      </Txt>
    </Pressable>
  );
}

// Days are plain "YYYY-MM-DD" everywhere; the phone's calendar only picks one.
function openCalendar(value: string, min: string, onPick: (iso: string) => void) {
  const [y, m, d] = (value || min).split("-").map(Number);
  const [my, mm, md] = min.split("-").map(Number);
  DateTimePickerAndroid.open({
    value: new Date(y, m - 1, d),
    minimumDate: new Date(my, mm - 1, md),
    mode: "date",
    onChange: (event, date) => {
      if (event.type !== "set" || !date) return;
      const two = (n: number) => String(n).padStart(2, "0");
      onPick(`${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`);
    },
  });
}

export function DayInput({ value, min, onChange, empty }: { value: string; min: string; onChange: (iso: string) => void; empty: string }) {
  const c = useColors();
  const input = useInputStyle();
  if (Platform.OS === "web") {
    return createElement("input", { type: "date", value, min, "aria-label": empty, onChange: (e: { target: { value: string } }) => onChange(e.target.value), style: { ...input, padding: 12, border: `1px solid ${c.border}` } });
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `Date: ${formatDeliveryDate(value)}. Change` : empty}
      onPress={() => openCalendar(value, min, onChange)}
      style={[input, { flexDirection: "row", alignItems: "center", gap: 9 }]}
    >
      <CalendarDays size={17} color={c.accent} />
      <Txt size={15} tone={value ? "text" : "muted"}>
        {value ? formatDeliveryDate(value) : empty}
      </Txt>
    </Pressable>
  );
}

// The day promised to the shop: three taps cover most orders, the calendar the rest.
export function DeliveryDay({ value, onChange, missing }: { value: string; onChange: (iso: string) => void; missing: boolean }) {
  const c = useColors();
  const today = todayPakistanISO();
  return (
    <Card style={missing ? { borderColor: c.accent, borderWidth: 2 } : undefined}>
      <Row style={{ gap: 8, marginBottom: 10 }}>
        <CalendarDays size={17} color={c.accent} />
        <Txt bold>Expected delivery date</Txt>
      </Row>
      <Row style={{ flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
        {[
          ["Today", 0],
          ["Tomorrow", 1],
          ["In 2 days", 2],
        ].map(([label, days]) => {
          const day = addDaysToISODate(today, days as number);
          return (
            <Chip key={label} on={value === day} onPress={() => onChange(day)}>
              {label as string}
            </Chip>
          );
        })}
      </Row>
      <DayInput value={value} min={today} onChange={onChange} empty="Other date" />
      <Txt size={13} bold={!!value || missing} tone={missing ? "accent" : value ? "text" : "muted"} style={{ marginTop: 9 }}>
        {value ? `Delivery: ${describeDeliveryDate(value)}` : missing ? "Choose a delivery date to place this order." : "Choose when the client wants this delivered."}
      </Txt>
    </Card>
  );
}

