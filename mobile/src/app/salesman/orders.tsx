import { ReceiptText } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { formatDateTime, formatDeliveryDate, formatRs } from "@shared/format";
import { matchesWords } from "@shared/search";
import { useRefresh } from "@/lib/refresh";
import { copyKey, orderTotal, PENDING_ORDER, pullSalesCopy, sendOrders } from "@/lib/sales";
import { useProfile } from "@/lib/session";
import { remove, useStored, useStoredAll } from "@/lib/store";
import type { OrderRow, PendingOrder, SalesCopy } from "@/lib/types";
import { confirm, toast } from "@/ui/dialogs";
import { SearchBox } from "@/ui/inputs";
import { Banner, Button, Card, DeliveryDayLine, Empty, OrderPill, orderStatusLabel, Pill, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

const pull = async () => {
  await sendOrders();
  await pullSalesCopy();
};

export default function Orders() {
  const c = useColors();
  const router = useRouter();
  const user = useProfile();
  const copy = useStored<SalesCopy>(copyKey(user?.id ?? ""));
  const waiting = useStoredAll<PendingOrder>(PENDING_ORDER);
  const [search, setSearch] = useState("");
  const { refreshing, onRefresh } = useRefresh(pull);

  const words = (name: string, at: string, total: number, day: string | null, more: string) =>
    matchesWords(search, [name, formatDateTime(at), day ? formatDeliveryDate(day) : "", String(total), formatRs(total), more].join(" "));
  const mine = waiting.filter((o) => o.user_id === user?.id).sort((a, b) => b.created_offline_at.localeCompare(a.created_offline_at));
  const pending = mine.filter((o) => words(o.client_name, o.created_offline_at, orderTotal(o), o.expected_delivery_date, `waiting to send ${o.items.map((i) => i.product_name).join(" ")}`));
  const sent = useMemo(() => [...(copy?.orders ?? [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), [copy]);
  const shown = sent.filter((o) => words(o.client_name, o.created_at, o.total, o.expected_delivery_date, orderStatusLabel(o.status)));
  const count = mine.length + sent.length;

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      keyboardShouldPersistTaps="handled"
      data={shown}
      keyExtractor={(o) => o.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.accent]} />}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: pending.length ? 0 : 4 }}>
          <Title title="My Orders" subtitle={count ? `${count} order${count === 1 ? "" : "s"} placed` : "Every order you've placed"} />
          {count > 0 && <SearchBox value={search} onChange={setSearch} placeholder="Search store, date, amount or status" />}
          {pending.map((o) => (
            <Waiting key={o.id} order={o} />
          ))}
        </View>
      }
      ListEmptyComponent={
        pending.length > 0 ? undefined : count === 0 ? (
          <Empty icon={ReceiptText} title="No orders yet" body="Orders you take will show up here.">
            <Button onPress={() => router.navigate("/salesman")}>Take an order</Button>
          </Empty>
        ) : (
          <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 30 }}>
            No orders match your search.
          </Txt>
        )
      }
      renderItem={({ item }) => <Sent order={item} onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.id } })} />}
    />
  );
}

function Sent({ order: o, onPress }: { order: OrderRow; onPress: () => void }) {
  return (
    <Card onPress={onPress} label={`Order for ${o.client_name}`}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Txt size={15} bold style={{ flex: 1 }}>
          {o.client_name}
        </Txt>
        <OrderPill status={o.status} />
      </Row>
      <Row style={{ marginTop: 4, marginBottom: 3 }}>
        <Txt size={12.5} tone="muted">
          {formatDateTime(o.created_at)}
        </Txt>
        <Txt size={12.5} bold>
          {formatRs(o.total)}
        </Txt>
      </Row>
      <DeliveryDayLine date={o.expected_delivery_date} status={o.status} />
    </Card>
  );
}

// An order still on this phone. A refused one is never dropped by itself: the salesman sends it
// again or removes it.
function Waiting({ order: o }: { order: PendingOrder }) {
  const c = useColors();
  return (
    <Card style={{ borderColor: o.error ? c.late : c.accent, borderStyle: "dashed" }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Txt size={15} bold style={{ flex: 1 }}>
          {o.client_name}
        </Txt>
        <Pill tone={o.error ? "neutral" : "soft"}>{o.error ? "Not sent" : "Waiting to send"}</Pill>
      </Row>
      <Row style={{ marginTop: 4, marginBottom: 3 }}>
        <Txt size={12.5} tone="muted">
          {formatDateTime(o.created_offline_at)}
        </Txt>
        <Txt size={12.5} bold>
          {formatRs(orderTotal(o))}
        </Txt>
      </Row>
      <DeliveryDayLine date={o.expected_delivery_date} status="placed" />
      <View style={{ marginTop: 9, paddingTop: 9, borderTopWidth: 1, borderTopColor: c.line }}>
        {o.items.map((i) => (
          <Txt key={i.product_id} size={13} tone="muted">
            {i.product_name} × {i.quantity}
          </Txt>
        ))}
      </View>
      {o.error && (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Banner kind="late">{o.error}</Banner>
          <Row>
            <Button small onPress={() => void sendOrders(true)}>
              Send again
            </Button>
            <Button
              small
              kind="outline"
              onPress={async () => {
                if (!(await confirm("Remove this order from the phone?", "Remove", "It was never sent, so the office won't have it."))) return;
                remove(PENDING_ORDER + o.id);
                toast("Order removed.");
              }}
            >
              Remove
            </Button>
          </Row>
        </View>
      )}
    </Card>
  );
}
