import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowRight, TriangleAlert, WifiOff } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View, type ScrollViewInstance } from "react-native";
import { netRate } from "@shared/discount";
import { formatRs, todayPakistanISO } from "@shared/format";
import { matchesWords } from "@shared/search";
import { api } from "@/lib/api";
import { pullSalesCopy } from "@/lib/sales";
import type { OrderForEditing, StoreForOrder, StoreOption } from "@/lib/types";
import { CartBar, ProductLine, useCart } from "@/ui/cart";
import { toast } from "@/ui/dialogs";
import { DeliveryDay, SearchBox } from "@/ui/inputs";
import { Back, Banner, Button, Card, Divider, Empty, Ico, Loading, Row, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { radius, space, useColors } from "@/ui/theme";

type Loaded = { order: OrderForEditing; stores: StoreOption[] };
type Answer = { ok: true; orderId: string; message: string; warning?: string } | { ok: false; error: string; duplicate?: boolean };

// Needs the internet, like the website: the order may have gone to a rider meanwhile.
export default function EditOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Loaded>(`/api/mobile/orders/${id}?edit=1`).then(setLoaded, (err: Error) => setError(err.message));
  }, [id]);

  if (loaded && loaded.order.status === "placed") return <EditForm {...loaded} />;
  return (
    <Page back={<Back label="Order" home="/salesman/orders" />}>
      {loaded ? (
        <Empty icon={TriangleAlert} title="This order can't be changed any more" body="A rider has it, or it was delivered or cancelled. Call the office to change it." />
      ) : error ? (
        <Empty icon={WifiOff} title="Can't open this order" body={error} />
      ) : (
        <Loading />
      )}
    </Page>
  );
}

function EditForm({ order, stores }: Loaded) {
  const c = useColors();
  const router = useRouter();
  const [moved, setMoved] = useState<StoreForOrder | null>(null);
  const client = moved?.client ?? order.client;
  const products = moved?.products ?? order.products;
  const cart = useCart(products, order.lines);
  // The rates as they were for the order's own store, to work another store's out from.
  const [before, setBefore] = useState<typeof cart.lines | null>(null);
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [day, setDay] = useState(order.expectedDeliveryDate ?? "");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);

  // Many shops share a name, so a store is always shown with its area and address.
  const placeOf = (sid: string) => {
    const s = stores.find((x) => x.id === sid);
    return s ? [s.areaName ?? "No area", s.address].filter(Boolean).join(" · ") : "";
  };
  const savedTotal = order.lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const overBy = client.creditLimit > 0 && cart.count > 0 ? client.balance + cart.total - client.creditLimit : 0;
  const tpOf = useMemo(() => new Map(order.products.map((p) => [p.id, p.price])), [order.products]);

  // The rates of `base` with the quantities on the screen now.
  const withQuantities = (base: typeof cart.lines) =>
    Object.fromEntries(
      Object.entries(cart.lines).map(([pid, l]) => [pid, { ...(base[pid] ?? { rate: tpOf.get(pid) ?? 0, pct: 0 }), qty: l.qty }]),
    );

  // Lines whose rate isn't what it was for the order's own store.
  const rateChanges =
    moved && before
      ? cart.items
          .map((i) => {
            const tp = tpOf.get(i.product_id) ?? 0;
            const old = before[i.product_id] ?? { rate: tp, pct: 0 };
            return { id: i.product_id, name: i.product_name, from: netRate(Math.min(old.rate, tp), old.pct), to: i.unit_price };
          })
          .filter((r) => r.from !== r.to)
      : [];

  async function pick(sid: string) {
    if (opening) return;
    setOpening(sid);
    try {
      const store = await api<StoreForOrder>(`/api/mobile/orders/${order.id}/store/${sid}`);
      const base = before ?? cart.lines;
      setBefore(base);
      cart.replace(cart.linesFor(order.products, store.products, withQuantities(base)));
      setMoved(store);
      setPicking(false);
      setError(null);
      setDuplicate(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't open that store.", true);
    }
    setOpening(null);
  }

  function undo() {
    if (before) cart.replace(withQuantities(before));
    setBefore(null);
    setMoved(null);
    setError(null);
    setDuplicate(false);
  }

  async function save(allowDuplicate: boolean) {
    if (busy.current) return;
    setError(null);
    setDuplicate(false);
    if (cart.items.length === 0) return setError("Add at least one product with a quantity.");
    // The date already on the order may stay even if it has passed.
    if (!day || (day !== order.expectedDeliveryDate && day < todayPakistanISO())) {
      setDay("");
      setMissing(true);
      scroll.current?.scrollToEnd();
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      const r = await api<Answer>(`/api/mobile/orders/${order.id}`, {
        method: "PUT",
        body: {
          items: cart.items.map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price })),
          expectedDeliveryDate: day,
          clientId: moved?.client.id,
          allowDuplicate,
        },
      });
      if (r.ok) {
        await pullSalesCopy().catch(() => {});
        toast(r.warning ?? r.message, !!r.warning);
        return router.back();
      }
      setError(r.error);
      setDuplicate(r.duplicate === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the order. Try again.");
    }
    busy.current = false;
    setSaving(false);
    scroll.current?.scrollTo({ y: 0 });
  }

  return (
    <Page
      scroll={scroll}
      back={<Back label="Order" home="/salesman/orders" />}
      head={<Title title="Edit order" />}
      footer={<CartBar count={cart.count} total={cart.total} label="Save changes" busyLabel="Saving…" busy={saving} disabled={cart.count === 0 || !!opening} onPress={() => void save(false)} />}
    >
      {error && (
        <Banner icon={TriangleAlert} kind="late">
          {error}
        </Banner>
      )}
      {duplicate && (
        <Button kind="outline" onPress={() => void save(true)}>
          {"It's a different order: move it anyway"}
        </Button>
      )}

      <Card style={[{ gap: space.m }, moved && { borderColor: c.accent }]}>
        <View>
          <Txt kind="headline">{client.name}</Txt>
          <Txt kind="caption" tone="secondary">
            {placeOf(client.id)}
          </Txt>
          <Txt kind="caption" tone="secondary">
            Balance {formatRs(client.balance)}
            {client.creditLimit > 0 ? ` · Limit ${formatRs(client.creditLimit)}` : ""}
          </Txt>
          {moved && (
            <Txt kind="caption" bold tone="accent" style={{ marginTop: space.s }}>
              Moved from {order.client.name} · {placeOf(order.client.id)}
            </Txt>
          )}
        </View>
        <Button kind="outline" disabled={saving} onPress={() => setPicking(!picking)}>
          {picking ? "Close" : "Change store"}
        </Button>
        {picking && <StorePicker stores={stores.filter((s) => s.id !== order.client.id && s.id !== client.id)} busy={opening} onPick={pick} />}
        {moved && !picking && (
          <View style={{ gap: space.s }}>
            <Divider />
            <Txt>{rateChanges.length > 0 ? "Rates for this store are different:" : "The rates are the same for this store."}</Txt>
            {rateChanges.map((r) => (
              <Change key={r.id} name={r.name} from={r.from} to={r.to} />
            ))}
            <Change name="Total" from={savedTotal} to={cart.total} />
            <Button kind="plain" onPress={undo}>
              Undo: keep the first store
            </Button>
          </View>
        )}
      </Card>

      {overBy > 0 && (
        <Banner icon={TriangleAlert} title={`${formatRs(overBy)} over the credit limit`}>
          {moved ? "If a challan was already made, it needs approval first." : "You can still save the order."}
        </Banner>
      )}
      <View style={{ gap: space.s }}>
        {products.map((p) => (
          <ProductLine key={p.id} product={p} line={cart.lines[p.id]} onChange={cart.change} />
        ))}
      </View>
      <DeliveryDay
        value={day}
        missing={missing}
        onChange={(iso) => {
          setDay(iso);
          setMissing(false);
        }}
      />
    </Page>
  );
}

function Change({ name, from, to }: { name: string; from: number; to: number }) {
  return (
    <Row>
      <Txt style={{ flex: 1 }}>{name}</Txt>
      <Txt tone="secondary">{formatRs(from)}</Txt>
      <Ico of={ArrowRight} size={16} tone="secondary" />
      <Txt bold>{formatRs(to)}</Txt>
    </Row>
  );
}

function StorePicker({ stores, busy, onPick }: { stores: StoreOption[]; busy: string | null; onPick: (id: string) => void }) {
  const c = useColors();
  const [search, setSearch] = useState("");
  const found = stores.filter((s) => matchesWords(search, [s.name, s.areaName, s.address, s.phone].filter(Boolean).join(" ")));
  return (
    <View style={{ gap: space.s }}>
      <SearchBox still value={search} onChange={setSearch} placeholder="Search name, area, address or phone" />
      {found.slice(0, 8).map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          disabled={!!busy}
          onPress={() => onPick(s.id)}
          style={({ pressed }) => ({ paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, opacity: pressed || busy ? 0.6 : 1 })}
        >
          <Txt bold>{busy === s.id ? "Opening…" : s.name}</Txt>
          <Txt kind="caption" tone="secondary">
            {[s.areaName ?? "No area", s.address].filter(Boolean).join(" · ")}
          </Txt>
        </Pressable>
      ))}
      <Txt kind="caption" tone="secondary">
        {found.length === 0 ? "No stores match." : found.length > 8 ? `${found.length - 8} more: type to narrow them down.` : ""}
      </Txt>
    </View>
  );
}
