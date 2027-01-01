import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { TriangleAlert } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import { formatRs, todayPakistanISO } from "@shared/format";
import { isOnline } from "@/lib/net";
import { quickPosition } from "@/lib/position";
import { copyKey, productsFor, queueOrder, sendOrders } from "@/lib/sales";
import { useProfile } from "@/lib/session";
import { useStored } from "@/lib/store";
import type { Client, Place, SalesCopy } from "@/lib/types";
import { CartBar, ProductLine, useCart } from "@/ui/cart";
import { toast } from "@/ui/dialogs";
import { DeliveryDay } from "@/ui/inputs";
import { Back, Banner, Empty, Title } from "@/ui/kit";
import { Page } from "@/ui/page";
import { space } from "@/ui/theme";

export default function NewOrder() {
  const { client: id } = useLocalSearchParams<{ client?: string }>();
  const user = useProfile();
  const copy = useStored<SalesCopy>(copyKey(user?.id ?? ""));
  const client = copy?.clients.find((c) => c.id === id);
  if (!id) return <Redirect href="/salesman" />;
  if (!copy || !client) {
    return (
      <Page back={<Back label="My Clients" home="/salesman" />}>
        <Empty icon={TriangleAlert} title="Can't find this client" body="Connect to the internet once to load your client list." />
      </Page>
    );
  }
  return <OrderForm key={id} copy={copy} client={client} />;
}

function OrderForm({ copy, client }: { copy: SalesCopy; client: Client }) {
  const router = useRouter();
  const products = useMemo(() => productsFor(copy, client.id), [copy, client.id]);
  const cart = useCart(products);
  const [day, setDay] = useState("");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false); // two taps in the same instant both see `saving` as false
  const scroll = useRef<ScrollViewInstance>(null);
  // Asked for when the first product goes on, so it is usually ready by "Place order".
  const place = useRef<Promise<Place | null> | null>(null);
  const overBy = client.credit_limit > 0 && cart.count > 0 ? client.current_balance + cart.total - client.credit_limit : 0;

  const change: typeof cart.change = (p, next) => {
    place.current ??= quickPosition();
    cart.change(p, next);
  };

  async function submit() {
    if (busy.current) return;
    setError(null);
    if (cart.items.length === 0) return setError("Add at least one product with a quantity.");
    if (!day || day < todayPakistanISO()) {
      setDay("");
      setMissing(true);
      scroll.current?.scrollToEnd();
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      const location = (await quickPosition(3000)) ?? (await Promise.race([place.current, Promise.resolve(null)])) ?? null;
      queueOrder({ client, items: cart.items, deliveryDate: day, location });
    } catch (err) {
      busy.current = false;
      setSaving(false);
      return setError(err instanceof Error ? err.message : "Couldn't save the order on this phone. Try again.");
    }
    // The second call takes this order along if another send was already under way.
    void sendOrders().then(() => sendOrders());
    toast(isOnline() ? "Order saved. Sending it now." : "No internet. The order is saved on this phone and is sent by itself.");
    router.dismissTo("/salesman/orders");
  }

  return (
    <Page
      scroll={scroll}
      back={<Back label="My Clients" home="/salesman" />}
      head={
        <Title
          title={client.name}
          subtitle={[client.area_name ?? "No area", `Balance ${formatRs(client.current_balance)}`, client.credit_limit > 0 && `Limit ${formatRs(client.credit_limit)}`].filter(Boolean).join(" · ")}
        />
      }
      footer={<CartBar count={cart.count} total={cart.total} label="Place order" busyLabel="Placing order…" busy={saving} disabled={cart.count === 0} onPress={submit} />}
    >
      {error && <Banner kind="late">{error}</Banner>}
      {client.overdue > 0 && (
        <Banner kind="late" icon={TriangleAlert} title={`${formatRs(client.overdue)} is late${client.oldest_days_late ? `, up to ${client.oldest_days_late} days` : ""}`}>
          You can take the order, but the office can only send the goods once the Sales Manager or CEO approves.
        </Banner>
      )}
      {overBy > 0 && (
        <Banner icon={TriangleAlert} title={`${formatRs(overBy)} over the credit limit`}>You can still place the order; the office will see it.</Banner>
      )}
      {products.length === 0 ? (
        <Empty icon={TriangleAlert} title="No products on this phone yet" body="Connect to the internet once to load them." />
      ) : (
        <>
          <View style={{ gap: space.s }}>
            {products.map((p) => (
              <ProductLine key={p.id} product={p} line={cart.lines[p.id]} onChange={change} />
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
        </>
      )}
    </Page>
  );
}
