import { useLocalSearchParams, useRouter } from "expo-router";
import { Navigation, Phone, TriangleAlert } from "lucide-react-native";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { advance, loadDelivery, NEXT_STEP } from "@/lib/deliveries";
import { useServerCopy } from "@/lib/server-copy";
import type { DeliveryStatus } from "@/lib/types";
import { ItemList } from "@/ui/cart";
import { toast } from "@/ui/dialogs";
import { Back, Banner, Button, DeliveryDayLine, deliveryLabel, Empty, Loading, Row, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { radius, space, useColors } from "@/ui/theme";

const STEPS: DeliveryStatus[] = ["assigned", "picked_up", "on_the_way", "delivered"];

export default function Delivery() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: d, error, offline, reload, refreshing, onRefresh } = useServerCopy(`delivery:${id}`, () => loadDelivery(id));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const back = <Back label="My Deliveries" home="/rider" />;
  if (!d || (error && !offline)) {
    return (
      <Page back={back}>
        {error ? (
          <Empty icon={TriangleAlert} title="Can't show this delivery" body={error}>
            <Button kind="outline" onPress={() => void reload()}>
              Try again
            </Button>
          </Empty>
        ) : (
          <Loading />
        )}
      </Page>
    );
  }
  const next = NEXT_STEP[d.delivery_status];
  const address = d.client?.address;

  async function step() {
    if (busy.current || !d) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const after = await advance(d);
      if (after.delivery_status === "delivered") toast(`Delivered to ${d.client?.name ?? "the store"}.`);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Couldn't save. Try again.");
    }
    busy.current = false;
    setSaving(false);
  }

  return (
    <Page
      onRefresh={onRefresh}
      refreshing={refreshing}
      back={back}
      head={<Title title={d.client?.name ?? "Unknown client"} />}
      footer={
        <View style={{ gap: space.s }}>
          {problem && (
            <Banner icon={TriangleAlert} kind="late">
              {problem}
            </Banner>
          )}
          {next ? (
            <Button onPress={step} busy={saving}>
              {saving ? "Saving…" : next}
            </Button>
          ) : (
            <Button onPress={() => router.dismissTo("/rider")}>My deliveries</Button>
          )}
        </View>
      }
    >
      <View style={{ gap: space.m }}>
        {address && <Txt selectable>{address}</Txt>}
        {(address || d.client?.phone) && (
          <Row style={{ flexWrap: "wrap" }}>
            {address && (
              <Button kind="outline" icon={Navigation} style={{ flexGrow: 1 }} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`)}>
                Directions
              </Button>
            )}
            {d.client?.phone && (
              <Button kind="outline" icon={Phone} style={{ flexGrow: 1 }} onPress={() => void Linking.openURL(`tel:${d.client!.phone}`)}>
                {d.client.phone}
              </Button>
            )}
          </Row>
        )}
        <DeliveryDayLine date={d.expected_delivery_date} status={d.delivery_status === "delivered" ? "delivered" : "out_for_delivery"} />
      </View>
      <Steps status={d.delivery_status} />
      <View style={{ gap: space.m, marginTop: space.s }}>
        <Txt kind="headline">Items to deliver ({d.items.length})</Txt>
        <ItemList
          items={d.items.map((i) => ({
            id: i.id,
            name: `${i.product?.name ?? "Unknown product"}${i.product?.variant ? ` — ${i.product.variant}` : ""}`,
            detail: `${i.product?.pack_size ?? ""} ${i.product?.unit ?? ""}`,
            value: `× ${i.quantity}`,
          }))}
        />
      </View>
    </Page>
  );
}

// Where a delivery is in its four steps, at a glance.
function Steps({ status }: { status: DeliveryStatus }) {
  const c = useColors();
  const now = STEPS.indexOf(status);
  return (
    <View accessibilityLabel={`Step ${now + 1} of ${STEPS.length}: ${deliveryLabel(status)}`} style={{ gap: space.s }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt bold tone="accent">
          {deliveryLabel(status)}
        </Txt>
        <Txt kind="caption" tone="secondary">
          Step {now + 1} of {STEPS.length}
        </Txt>
      </Row>
      <Row>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, height: space.s, borderRadius: radius.full, backgroundColor: i <= now ? c.accent : c.border }} />
        ))}
      </Row>
    </View>
  );
}
