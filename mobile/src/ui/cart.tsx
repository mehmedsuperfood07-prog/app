import { GlassWater, Minus, Package, Plus, Wheat } from "lucide-react-native";
import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { clampDiscount, netRate, rateForNewStore, splitRate } from "@shared/discount";
import { formatRs } from "@shared/format";
import type { OrderProduct } from "@/lib/types";
import { Card, Row, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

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

export function ProductIcon({ name, unit }: { name: string; unit: string }) {
  const c = useColors();
  const n = name.toLowerCase();
  const Icon = unit === "bottle" || n.includes("juice") ? GlassWater : unit === "kg" || unit === "bag" || /atta|flour|rice|wheat/.test(n) ? Wheat : Package;
  return (
    <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }}>
      <Icon size={20} color={c.onAccentSoft} />
    </View>
  );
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
        minHeight: 42,
        paddingVertical: 6,
        paddingHorizontal: 6,
        textAlign: "center",
        borderWidth: 1,
        borderRadius: 10,
        borderColor: highlight ? c.accent : c.border,
        backgroundColor: c.surface,
        color: highlight ? c.accent : c.text,
        fontSize: 16,
        fontWeight: "700",
      }}
    />
  );
}

export const ProductLine = memo(function ProductLine({ product: p, line: saved, onChange }: { product: OrderProduct; line: Line | undefined; onChange: (p: OrderProduct, next: Partial<Line>) => void }) {
  const c = useColors();
  const line = lineOf(saved ? { [p.id]: saved } : {}, p);
  const rate = net(line);
  const [capped, setCapped] = useState(false);
  const setQty = (qty: number) => onChange(p, { qty: Math.max(0, Math.min(100_000, Math.floor(qty))) });
  const setPct = (pct: number) => {
    setCapped(false);
    onChange(p, { rate: p.price, pct: clampDiscount(pct) });
  };
  const step = (delta: number, Icon: typeof Plus) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? "Add" : "Remove"} one ${p.name}`}
      disabled={delta < 0 && line.qty === 0}
      hitSlop={4}
      onPress={() => setQty(line.qty + delta)}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: delta > 0 ? c.accent : c.sunk,
        opacity: delta < 0 && line.qty === 0 ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Icon size={18} color={delta > 0 ? c.onAccent : c.text} />
    </Pressable>
  );

  return (
    <Card style={line.qty > 0 ? { borderColor: c.accent } : undefined}>
      <Row>
        <ProductIcon name={p.name} unit={p.unit} />
        <View style={{ flex: 1 }}>
          <Txt bold>{p.variant ? `${p.name} — ${p.variant}` : p.name}</Txt>
          <Txt size={13} tone="muted">
            {p.pack_size} {p.unit} · TP {formatRs(p.price)}
          </Txt>
        </View>
      </Row>
      <Row style={{ marginTop: 10, justifyContent: "space-between" }}>
        <Row style={{ gap: 6 }}>
          {step(-1, Minus)}
          <NumberBox label={`Quantity of ${p.name}`} value={line.qty} onChange={setQty} width={64} />
          {step(1, Plus)}
        </Row>
        {line.qty > 0 && (
          <Txt size={16} bold>
            {formatRs(line.qty * rate)}
          </Txt>
        )}
      </Row>
      {line.qty > 0 && (
        <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line, gap: 10 }}>
          <Row style={{ flexWrap: "wrap" }}>
            <Txt size={13} tone="muted">
              Rate Rs
            </Txt>
            <NumberBox
              label={`Rate for ${p.name}`}
              value={rate}
              decimals
              highlight={rate < p.price}
              width={92}
              onChange={(v) => {
                setCapped(v > p.price);
                onChange(p, { rate: Math.min(Math.max(0, Math.round(v * 100) / 100), p.price), pct: 0 });
              }}
            />
            {capped ? (
              <Txt size={12.5} bold tone="late">
                Can&apos;t be above TP
              </Txt>
            ) : (
              rate < p.price && (
                <Txt size={12.5} bold tone="accent">
                  Discounted
                </Txt>
              )
            )}
          </Row>
          <Row style={{ flexWrap: "wrap", gap: 6 }}>
            <Txt size={13} tone="muted">
              Discount %
            </Txt>
            <NumberBox label={`Discount percent for ${p.name}`} value={line.pct} decimals highlight={line.pct > 0} width={54} onChange={setPct} />
            {[1, 2, 3, 5].map((d) => (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityState={{ selected: line.pct === d }}
                hitSlop={3}
                onPress={() => setPct(line.pct === d ? 0 : d)}
                style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 8, backgroundColor: line.pct === d ? c.accent : c.sunk }}
              >
                <Txt size={13} bold tone={line.pct === d ? "onAccent" : "muted"}>
                  {`${d}%`}
                </Txt>
              </Pressable>
            ))}
          </Row>
        </View>
      )}
    </Card>
  );
});
