import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { CalendarDays, ChevronDown, ListFilter, Search, X } from "lucide-react-native";
import { createElement, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { addDaysToISODate, describeDeliveryDate, formatDeliveryDate, todayPakistanISO } from "@shared/format";
import { Glass } from "@/ui/glass";
import { Card, Ico, IconButton, Labelled, Row, Txt, useInputStyle } from "@/ui/kit";
import { Sheet, SheetRow } from "@/ui/sheet";
import { radius, space, TOUCH, type, useColors } from "@/ui/theme";

// Floats over the list it searches (Page's `tools`); `still` is the one lying in a card.
export function SearchBox({ value, onChange, placeholder, still }: { value: string; onChange: (v: string) => void; placeholder: string; still?: boolean }) {
  const c = useColors();
  const inside = (
    <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: space.m, height: TOUCH }}>
      <Ico of={Search} size={20} tone="secondary" />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.secondary}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, height: TOUCH, minWidth: 0, paddingVertical: 0, paddingHorizontal: space.s, color: c.text, fontSize: type.body.fontSize }}
      />
      {value !== "" && <IconButton icon={X} label="Clear the search" onPress={() => onChange("")} />}
    </View>
  );
  if (still) return <View style={{ backgroundColor: c.sunk, borderRadius: radius.full }}>{inside}</View>;
  return (
    <Glass corner={TOUCH / 2} style={{ flex: 1 }}>
      {inside}
    </Glass>
  );
}

export type Option = { key: string; label: string; group?: string };

function Options({ options, value, onPick }: { options: Option[]; value: string; onPick: (key: string) => void }) {
  return options.map((o, i) => (
    <View key={o.key || "none"}>
      {o.group && o.group !== options[i - 1]?.group && (
        <Txt kind="caption" bold tone="secondary" style={{ paddingHorizontal: space.m, paddingTop: space.m, paddingBottom: space.s }}>
          {o.group}
        </Txt>
      )}
      <SheetRow chosen={o.key === value} onPress={() => onPick(o.key)}>
        {o.label}
      </SheetRow>
    </View>
  ));
}

// Beside the search: one list to narrow by, folded away until it is wanted.
export function Filter({ label, all, value, options, onChange }: { label: string; all: string; value: string; options: Option[]; onChange: (key: string) => void }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.key === value);
  return (
    <>
      <Glass corner={TOUCH / 2}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${chosen?.label ?? all}. Change`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: space.s,
            height: TOUCH,
            minWidth: TOUCH,
            maxWidth: 144,
            paddingHorizontal: chosen ? space.m : 0,
            backgroundColor: chosen ? c.accentTint : undefined,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ico of={ListFilter} size={chosen ? 20 : 24} tone={chosen ? "accent" : "text"} />
          {chosen && (
            <Txt kind="caption" bold tone="accent" lines={1} style={{ flexShrink: 1 }}>
              {chosen.label}
            </Txt>
          )}
        </Pressable>
      </Glass>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <Options
          options={[{ key: "", label: all }, ...options]}
          value={value}
          onPick={(key) => {
            onChange(key);
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

export function Select({ label, value, options, onChange, style }: { label: string; value: string; options: Option[]; onChange: (key: string) => void; style?: object }) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.key === value);
  return (
    <Labelled label={label} style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen?.label ?? "nothing chosen"}`}
        onPress={() => setOpen(true)}
        style={[useInputStyle(), { flexDirection: "row", alignItems: "center", gap: space.s }]}
      >
        <Txt lines={1} style={{ flex: 1 }}>
          {chosen?.label ?? "Choose…"}
        </Txt>
        <Ico of={ChevronDown} size={20} tone="secondary" />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <Options
          options={options}
          value={value}
          onPick={(key) => {
            onChange(key);
            setOpen(false);
          }}
        />
      </Sheet>
    </Labelled>
  );
}

export function Chip({ children, on, onPress, tight }: { children: string; on: boolean; onPress: () => void; tight?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: TOUCH,
        minWidth: TOUCH,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? c.accentTint : c.surface,
        borderWidth: 1,
        borderColor: on ? c.accent : c.border,
        borderRadius: radius.full,
        paddingHorizontal: tight ? 0 : space.m,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Txt bold={on} tone={on ? "accent" : "text"}>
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
    return createElement("input", { type: "date", value, min, "aria-label": empty, onChange: (e: { target: { value: string } }) => onChange(e.target.value), style: { ...input, boxSizing: "border-box", padding: "8px 16px", borderStyle: "solid" } });
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `Date: ${formatDeliveryDate(value)}. Change` : empty}
      onPress={() => openCalendar(value, min, onChange)}
      style={[input, { flexDirection: "row", alignItems: "center", gap: space.s }]}
    >
      <Ico of={CalendarDays} size={20} tone="secondary" />
      <Txt tone={value ? "text" : "secondary"}>{value ? formatDeliveryDate(value) : empty}</Txt>
    </Pressable>
  );
}

// The day promised to the shop: three taps cover most orders, the calendar the rest.
export function DeliveryDay({ value, onChange, missing }: { value: string; onChange: (iso: string) => void; missing: boolean }) {
  const c = useColors();
  const today = todayPakistanISO();
  return (
    <Card style={[{ gap: space.m }, missing && { borderColor: c.late }]}>
      <View>
        <Txt kind="headline">Delivery date</Txt>
        <Txt tone={missing ? "late" : "secondary"}>{value ? describeDeliveryDate(value) : missing ? "Choose a delivery date to place this order." : "When does the shop want it?"}</Txt>
      </View>
      <View style={{ gap: space.s }}>
        <Row style={{ flexWrap: "wrap" }}>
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
      </View>
    </Card>
  );
}
