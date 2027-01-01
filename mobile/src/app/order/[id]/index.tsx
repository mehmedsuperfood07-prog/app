import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { MapPin, Pencil, WifiOff } from "lucide-react-native";
import { useCallback } from "react";
import { View } from "react-native";
import { formatDateTime, formatRs } from "@shared/format";
import { api } from "@/lib/api";
import { useServerCopy } from "@/lib/server-copy";
import type { OrderDetail } from "@/lib/types";
import { ItemList } from "@/ui/cart";
import { Back, Button, DeliveryDayLine, Detail, Empty, Loading, OrderPill, Row, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { space } from "@/ui/theme";

export default function Order() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: order, error, offline, reload, refreshing, onRefresh } = useServerCopy(`order:${id}`, () => api<OrderDetail>(`/api/mobile/orders/${id}`));
  // Back from the edit form, or from the front of another app: show it as it is now.
  useFocusEffect(useCallback(() => void reload(), [reload]));

  const back = <Back label="My Orders" home="/salesman/orders" />;
  if (!order) {
    return (
      <Page back={back}>
        {error ? (
          <Empty icon={WifiOff} title="Can't show this order" body={error}>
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
  const total = order.order_items.reduce((sum, i) => sum + i.quantity * i.unit_price_at_order_time, 0);
  return (
    <Page
      onRefresh={onRefresh}
      refreshing={refreshing}
      back={back}
      head={<Title title={order.client?.name ?? "Unknown client"} />}
      footer={
        order.status === "placed" ? (
          <Button icon={Pencil} onPress={() => router.push({ pathname: "/order/[id]/edit", params: { id } })}>
            Edit order
          </Button>
        ) : undefined
      }
    >
      <View style={{ gap: space.s }}>
        <OrderPill status={order.status} />
        {order.status !== "delivered" && order.status !== "cancelled" && <DeliveryDayLine date={order.expected_delivery_date} status={order.status} />}
        {order.client?.address && <Detail icon={MapPin}>{order.client.address}</Detail>}
      </View>
      <ItemList
        items={order.order_items.map((i) => ({
          id: i.id,
          name: `${i.product?.name ?? "Unknown product"}${i.product?.variant ? ` — ${i.product.variant}` : ""}`,
          detail: `${i.quantity} × ${formatRs(i.unit_price_at_order_time)} · ${i.product?.pack_size ?? ""} ${i.product?.unit ?? ""}`,
          value: formatRs(i.quantity * i.unit_price_at_order_time),
        }))}
      />
      <Row style={{ justifyContent: "space-between", paddingHorizontal: space.m }}>
        <Txt>Total</Txt>
        <Txt kind="headline" tone="accent">
          {formatRs(total)}
        </Txt>
      </Row>
      {order.status === "out_for_delivery" && <Txt tone="secondary">A rider has this order now. To change it, call the office.</Txt>}
      <Txt kind="caption" tone="secondary">
        Ordered {formatDateTime(order.created_at)}
        {offline ? ". No internet: this phone's last copy." : ""}
      </Txt>
    </Page>
  );
}
