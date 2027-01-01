import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react-native";
import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { clampDiscount, netRate, rateForNewStore, splitRate } from "@shared/discount";
import { formatRs } from "@shared/format";
import type { OrderProduct } from "@/lib/types";
import { Chip } from "@/ui/inputs";
import { Button, Card, Divider, Ico, Row, Txt } from "@/ui/kit";
import { radius, space, TOUCH, type, useColors } from "@/ui/theme";

// The cart of an order. The TP rate is locked: a line's rate can only come down from it, by a
// lower rate typed in or a percentage off (the database refuses more too).
export type Line = { qty: number; rate: number; pct: number }; // rate: before the percentage
type Lines = Record<string, Line>;

const lineOf = (lines: Lines, p: OrderProduct): Line => {
  const l = lines[p.id];
  return l ? { ...l, rate: Math.min(l.rate, p.price) } : { qty: 0, rate: p.price, pct: 0 };
};
const net = (l: Line) => netRate(l.rate, l.pct);

export function useCart(products: OrderProduct[], saved: { productId: string; quantity: number; unitPrice: number }[] = []) {
  const [lines, setLines] = useState<Lines>(() =>
    Object.fromEntries(
      saved.map((l) => {
        const tp = products.find((p) => p.id === l.productId)?.price ?? 0;
        return [l.productId, { qty: l.quantity, ...splitRate(tp, l.unitPrice) }];
      }),
    ),
  );
  const items = useMemo(
    () =>
      products
        .map((p) => ({ product: p, line: lineOf(lines, p) }))
        .filter(({ line }) => line.qty > 0)
        .map(({ product: p, line }) => ({
          product_id: p.id,
          product_name: p.variant ? `${p.name} — ${p.variant}` : p.name,
          quantity: line.qty,
          unit_price: net(line),
        })),
    [products, lines],
  );
  return {
    lines,
    items,
    count: items.reduce((s, i) => s + i.quantity, 0),
    total: items.reduce((s, i) => s + i.quantity * i.unit_price, 0),
    change: useCallback((p: OrderProduct, next: Partial<Line>) => setLines((all) => ({ ...all, [p.id]: { ...lineOf(all, p), ...next } })), []),
    // The order moved to another shop: its own rates, worked out from the old ones.
    linesFor: (from: OrderProduct[], to: OrderProduct[], base: Lines): Lines => {
      const oldTp = new Map(from.map((p) => [p.id, p.price]));
      return Object.fromEntries(
        to.filter((p) => base[p.id]).map((p) => {
          const l = base[p.id];
          const tp = oldTp.get(p.id) ?? 0;
          return [p.id, { qty: l.qty, ...rateForNewStore({ rate: l.rate, pct: l.pct }, tp, p.price) }];
        }),
      );
    },
    replace: setLines,
  };
}

// A number box that lets the person type freely ("", "82.") and reports the number as they go.
function NumberBox({ value, onChange, label, decimals, width, highlight }: { value: number; onChange: (n: number) => void; label: string; decimals?: boolean; width: number; highlight?: boolean }) {
  const c = useColors();
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <TextInput
      accessibilityLabel={label}
      keyboardType={decimals ? "decimal-pad" : "number-pad"}
      selectTextOnFocus
      value={typing ?? String(value)}
      onFocus={() => setTyping(String(value))}
      onBlur={() => setTyping(null)}
      onChangeText={(t) => {
        const clean = t.replace(",", ".").replace(decimals ? /[^\d.]/g : /\D/g, "");
        setTyping(clean);
        const n = Number(clean);
        onChange(Number.isFinite(n) ? n : 0);
      }}
      style={{
        width,
        height: TOUCH,
        paddingVertical: 0,
        paddingHorizontal: space.s,
        textAlign: "center",
        borderWidth: 1,
        borderRadius: radius.card,
        borderColor: highlight ? c.accent : c.border,
        backgroundColor: c.surface,
        color: highlight ? c.accent : c.text,
        fontSize: type.body.fontSize,
        fontWeight: "700",
      }}
    />
  );
}

// A product not in the order is two lines and an Add button; its quantity, rate and discount open
// once it is in.
export const ProductLine = memo(function ProductLine({ product: p, line: saved, onChange }: { product: OrderProduct; line: Line | undefined; onChange: (p: OrderProduct, next: Partial<Line>) => void }) {
  const c = useColors();
  const line = lineOf(saved ? { [p.id]: saved } : {}, p);
  const rate = net(line);
  const cheaper = rate < p.price;
  const [capped, setCapped] = useState(false);
  const [pricing, setPricing] = useState(false);
  // Typing a quantity passes through an empty box, which must not fold the line away.
  const [touched, setTouched] = useState(false);
  const setQty = (qty: number) => onChange(p, { qty: Math.max(0, Math.min(100_000, Math.floor(qty))) });
  const setPct = (pct: number) => {
    setCapped(false);
    onChange(p, { rate: p.price, pct: clampDiscount(pct) });
  };
  const name = p.variant ? `${p.name} — ${p.variant}` : p.name;
  const about = (
    <View style={{ flex: 1 }}>
      <Txt bold>{name}</Txt>
      <Txt kind="caption" tone="secondary">
        {p.pack_size} {p.unit} · TP {formatRs(p.price)}
      </Txt>
    </View>
  );

  if (line.qty === 0 && !touched) {
    return (
      <Card>
        <Row>
          {about}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add one ${p.name}`}
            onPress={() => {
              setTouched(true);
              setQty(1);
            }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.s, minHeight: TOUCH, paddingHorizontal: space.m, borderRadius: radius.full, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.6 : 1 })}
          >
            <Ico of={Plus} size={20} />
            <Txt bold>Add</Txt>
          </Pressable>
        </Row>
      </Card>
    );
  }

  const step = (delta: number, icon: typeof Plus) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? "Add" : "Remove"} one ${p.name}`}
      onPress={() => {
        if (line.qty + delta <= 0) setTouched(false);
        setQty(line.qty + delta);
      }}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: "center", justifyContent: "center", backgroundColor: c.sunk, opacity: pressed ? 0.6 : 1 })}
    >
      <Ico of={icon} />
    </Pressable>
  );

  return (
    <Card style={{ borderColor: c.accent, gap: space.m }}>
      <Row style={{ alignItems: "flex-start" }}>
        {about}
        <Txt kind="headline">{formatRs(line.qty * rate)}</Txt>
      </Row>
      <Row style={{ justifyContent: "space-between" }}>
        <Row>
          {step(-1, Minus)}
          <NumberBox label={`Quantity of ${p.name}`} value={line.qty} onChange={setQty} width={72} />
          {step(1, Plus)}
        </Row>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: pricing }}
          accessibilityLabel={`Rate and discount for ${p.name}`}
          onPress={() => setPricing(!pricing)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.s, minHeight: TOUCH, flexShrink: 1, opacity: pressed ? 0.6 : 1 })}
        >
          <Txt kind="caption" bold tone={cheaper ? "accent" : "secondary"} style={{ flexShrink: 1, textAlign: "right" }}>
            {cheaper ? `${line.pct > 0 ? `${line.pct}% off` : "Lower rate"}\n${formatRs(rate)}` : "Discount"}
          </Txt>
          <Ico of={pricing ? ChevronUp : ChevronDown} size={20} tone="secondary" />
        </Pressable>
      </Row>
      {pricing && (
        <>
          <Divider />
          <View style={{ gap: space.s }}>
            <Txt kind="caption" bold tone="secondary">
              Discount %
            </Txt>
            <Row style={{ flexWrap: "wrap" }}>
              {[1, 2, 3, 5].map((d) => (
                <Chip key={d} tight on={line.pct === d} onPress={() => setPct(line.pct === d ? 0 : d)}>
                  {`${d}%`}
                </Chip>
              ))}
              <NumberBox label={`Discount percent for ${p.name}`} value={line.pct} decimals highlight={line.pct > 0} width={64} onChange={setPct} />
            </Row>
          </View>
          <View style={{ gap: space.s }}>
            <Txt kind="caption" bold tone="secondary">
              Or type the rate (Rs)
            </Txt>
            <Row>
              <NumberBox
                label={`Rate for ${p.name}`}
                value={rate}
                decimals
                highlight={cheaper}
                width={104}
                onChange={(v) => {
                  setCapped(v > p.price);
                  onChange(p, { rate: Math.min(Math.max(0, Math.round(v * 100) / 100), p.price), pct: 0 });
                }}
              />
              {capped && (
                <Txt kind="caption" bold tone="late" style={{ flex: 1 }}>
                  Can&apos;t be above TP
                </Txt>
              )}
            </Row>
          </View>
        </>
      )}
    </Card>
  );
});

// What is in the order so far, over its one main button.
export function CartBar({ count, total, label, busyLabel, busy, disabled, onPress }: { count: number; total: number; label: string; busyLabel: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <View style={{ gap: space.s }}>
      {count > 0 && (
        <Row style={{ justifyContent: "space-between", paddingHorizontal: space.m, paddingTop: space.s }}>
          <Txt tone="secondary">
            {count} item{count === 1 ? "" : "s"}
          </Txt>
          <Txt kind="headline">{formatRs(total)}</Txt>
        </Row>
      )}
      <Button onPress={onPress} busy={busy} disabled={disabled}>
        {busy ? busyLabel : label}
      </Button>
    </View>
  );
}

// The products of a saved order or a delivery, in one card.
export function ItemList({ items }: { items: { id: string; name: string; detail: string; value: string }[] }) {
  return (
    <Card style={{ paddingVertical: space.s }}>
      {items.map((i, n) => (
        <View key={i.id}>
          {n > 0 && <Divider />}
          <Row style={{ alignItems: "flex-start", paddingVertical: space.s }}>
            <View style={{ flex: 1 }}>
              <Txt bold>{i.name}</Txt>
              <Txt kind="caption" tone="secondary">
                {i.detail}
              </Txt>
            </View>
            <Txt bold>{i.value}</Txt>
          </Row>
        </View>
      ))}
    </Card>
  );
}
