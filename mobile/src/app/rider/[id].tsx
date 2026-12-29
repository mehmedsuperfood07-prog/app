import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, CircleCheck, MapPin, Navigation, Phone, TriangleAlert } from "lucide-react-native";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { advance, loadDelivery, NEXT_STEP } from "@/lib/deliveries";
import { useServerCopy } from "@/lib/server-copy";
import type { DeliveryStatus } from "@/lib/types";
import { ProductIcon } from "@/ui/cart";
import { toast } from "@/ui/dialogs";
import { Back, Banner, Button, Card, DeliveryDayLine, deliveryLabel, Empty, Loading, Page, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

const STEPS: DeliveryStatus[] = ["assigned", "picked_up", "on_the_way", "delivered"];

export default function Delivery() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const router = useRouter();
  const { data: d, error, offline, reload, refreshing, onRefresh } = useServerCopy(`delivery:${id}`, () => loadDelivery(id));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  if (!d || (error && !offline)) {
    return (
      <Page>
        <Back label="My Deliveries" home="/rider" />
        {error ? (
          <Empty icon={TriangleAlert} title="Can't show this delivery" body={error}>
            <Button small kind="outline" onPress={() => void reload()}>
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
      footer={
        next ? (
          <>
            {problem && <Banner icon={TriangleAlert}>{problem}</Banner>}
            <Button onPress={step} busy={saving} style={problem ? { marginTop: 10 } : undefined}>
              {saving ? "Saving…" : next}
            </Button>
          </>
        ) : undefined
      }
    >
      <Back label="My Deliveries" home="/rider" />
      <Title title={d.client?.name ?? "Unknown client"} subtitle={<DeliveryDayLine date={d.expected_delivery_date} status={d.delivery_status === "delivered" ? "delivered" : "out_for_delivery"} />} />
      <Card>
        <Steps status={d.delivery_status} />
      </Card>
      {(address || d.client?.phone) && (
        <Card style={{ gap: 12 }}>
          {address && (
            <Row style={{ alignItems: "flex-start" }}>
              <MapPin size={17} color={c.muted} style={{ marginTop: 2 }} />
              <Txt style={{ flex: 1 }} selectable>
                {address}
              </Txt>
            </Row>
          )}
          <Row style={{ flexWrap: "wrap" }}>
            {address && (
              <Button small kind="outline" icon={Navigation} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`)}>
                Directions
              </Button>
            )}
            {d.client?.phone && (
              <Button small kind="outline" icon={Phone} onPress={() => void Linking.openURL(`tel:${d.client!.phone}`)}>
                {d.client.phone}
              </Button>
            )}
          </Row>
        </Card>
      )}
      <Txt size={13} bold tone="muted" style={{ marginTop: 6 }}>
        Items to deliver ({d.items.length})
      </Txt>
      {d.items.map((i) => (
        <Card key={i.id}>
          <Row>
            <ProductIcon name={i.product?.name ?? ""} unit={i.product?.unit ?? ""} />
            <View style={{ flex: 1 }}>
              <Txt bold>
                {i.product?.name ?? "Unknown product"}
                {i.product?.variant ? ` — ${i.product.variant}` : ""}
              </Txt>
              <Txt size={12.5} tone="muted">
                {i.product?.pack_size} {i.product?.unit}
              </Txt>
            </View>
            <Txt size={17} bold>
              × {i.quantity}
            </Txt>
          </Row>
        </Card>
      ))}
      {!next && (
        <Card>
          <Row>
            <CircleCheck size={24} color={c.accent} />
            <Txt bold style={{ flex: 1 }}>
              Delivered
            </Txt>
            <Button small kind="outline" onPress={() => router.dismissTo("/rider")}>
              My deliveries
            </Button>
          </Row>
        </Card>
      )}
    </Page>
  );
}

// Where a delivery is in its four steps, at a glance.
function Steps({ status }: { status: DeliveryStatus }) {
  const c = useColors();
  const now = STEPS.indexOf(status);
  return (
    <View style={{ flexDirection: "row" }}>
      {STEPS.map((s, i) => {
        const done = i < now || status === "delivered";
        const active = i === now && !done;
        return (
          <View key={s} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            {i > 0 && <View style={{ position: "absolute", top: 13, right: "50%", width: "100%", height: 2, backgroundColor: i <= now ? c.accent : c.line }} />}
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: done ? c.accent : active ? c.surface : c.sunk,
                borderWidth: active ? 2 : 0,
                borderColor: c.accent,
              }}
            >
              {done ? (
                <Check size={15} color={c.onAccent} strokeWidth={3} />
              ) : (
                <Txt size={12} bold tone={active ? "accent" : "faint"}>
                  {i + 1}
                </Txt>
              )}
            </View>
            <Txt size={11.5} bold={done || active} tone={done || active ? "text" : "faint"} style={{ textAlign: "center" }}>
              {deliveryLabel(s)}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}
