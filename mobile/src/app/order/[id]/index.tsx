import { useLocalSearchParams, useRouter } from "expo-router";
import { Pencil, WifiOff } from "lucide-react-native";
import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { View } from "react-native";
import { formatDateTime, formatRs } from "@shared/format";
import { api } from "@/lib/api";
import { useServerCopy } from "@/lib/server-copy";
import type { OrderDetail } from "@/lib/types";
import { ProductIcon } from "@/ui/cart";
import { Back, Button, Card, DeliveryDayLine, Empty, Loading, OrderPill, Page, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

export default function Order() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const router = useRouter();
  const { data: order, error, offline, reload, refreshing, onRefresh } = useServerCopy(`order:${id}`, () => api<OrderDetail>(`/api/mobile/orders/${id}`));
  // Back from the edit form, or from the front of another app: show it as it is now.
  useFocusEffect(useCallback(() => void reload(), [reload]));

  if (!order) {
    return (
      <Page>
        <Back label="My Orders" home="/salesman/orders" />
        {error ? <Empty icon={WifiOff} title="Can't show this order" body={error}><Button small kind="outline" onPress={() => void reload()}>Try again</Button></Empty> : <Loading />}
      </Page>
    );
  }
  const total = order.order_items.reduce((sum, i) => sum + i.quantity * i.unit_price_at_order_time, 0);
  return (
    <Page onRefresh={onRefresh} refreshing={refreshing}>
      <Back label="My Orders" home="/salesman/orders" />
      <Title
        title={order.client?.name ?? "Unknown client"}
        subtitle={
          <View style={{ gap: 3 }}>
            <Txt size={13} tone="muted">
              {[formatDateTime(order.created_at), order.client?.address].filter(Boolean).join(" · ")}
            </Txt>
            <DeliveryDayLine date={order.expected_delivery_date} status={order.status} />
          </View>
        }
        action={<OrderPill status={order.status} />}
      />
      {offline && (
        <Txt size={12.5} tone="muted">
          No internet: this phone&apos;s last copy.
        </Txt>
      )}
      {order.order_items.map((i) => (
        <Card key={i.id}>
          <Row>
            <ProductIcon name={i.product?.name ?? ""} unit={i.product?.unit ?? ""} />
            <View style={{ flex: 1 }}>
              <Txt bold>
                {i.product?.name ?? "Unknown product"}
                {i.product?.variant ? ` — ${i.product.variant}` : ""}
              </Txt>
              <Txt size={12.5} tone="muted">
                {i.product?.pack_size} {i.product?.unit} · {i.quantity} × {formatRs(i.unit_price_at_order_time)}
              </Txt>
            </View>
            <Txt bold>{formatRs(i.quantity * i.unit_price_at_order_time)}</Txt>
          </Row>
        </Card>
      ))}
      <Row style={{ justifyContent: "space-between", backgroundColor: c.accent, borderRadius: 16, padding: 15 }}>
        <Txt tone="onAccent">Total</Txt>
        <Txt size={18} bold tone="onAccent">
          {formatRs(total)}
        </Txt>
      </Row>
      {order.status === "placed" && (
        <Button kind="outline" icon={Pencil} onPress={() => router.push({ pathname: "/order/[id]/edit", params: { id } })}>
          Edit order
        </Button>
      )}
      {order.status === "out_for_delivery" && (
        <Txt size={12.5} tone="muted" style={{ textAlign: "center" }}>
          A rider has this order now. To change it, call the office.
        </Txt>
      )}
    </Page>
  );
}
