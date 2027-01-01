import { CloudOff, ReceiptText } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { formatDateTime, formatDeliveryDate, formatRs } from "@shared/format";
import { matchesWords } from "@shared/search";
import { useRefresh } from "@/lib/refresh";
import { copyKey, orderTotal, PENDING_ORDER, pullSalesCopy, sendOrders } from "@/lib/sales";
import { useProfile } from "@/lib/session";
import { remove, useStored, useStoredAll } from "@/lib/store";
import type { OrderRow, PendingOrder, SalesCopy } from "@/lib/types";
import { confirm, toast } from "@/ui/dialogs";
import { SearchBox } from "@/ui/inputs";
import { Button, Card, DeliveryDayLine, Empty, NoMatch, OrderPill, orderStatusLabel, Pill, Row, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { MainTitle } from "@/ui/shell";
import { space, useColors } from "@/ui/theme";

const pull = async () => {
  await sendOrders();
  await pullSalesCopy();
};

export default function Orders() {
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
    <Page
      inTabs
      onRefresh={onRefresh}
      refreshing={refreshing}
      head={<MainTitle title="My Orders" />}
      tools={count > 0 && <SearchBox value={search} onChange={setSearch} placeholder="Search store, date, amount or status" />}
      list={{
        data: shown,
        keyOf: (o) => o.id,
        render: (o) => <Sent order={o} onPress={() => router.push({ pathname: "/order/[id]", params: { id: o.id } })} />,
        empty:
          pending.length > 0 ? null : count === 0 ? (
            <Empty icon={ReceiptText} title="No orders yet" body="Orders you take will show up here.">
              <Button onPress={() => router.navigate("/salesman")}>Take an order</Button>
            </Empty>
          ) : (
            <NoMatch>No orders match your search.</NoMatch>
          ),
      }}
    >
      {pending.length > 0 && (
        <View style={{ gap: space.s }}>
          {pending.map((o) => (
            <Waiting key={o.id} order={o} />
          ))}
        </View>
      )}
    </Page>
  );
}

function Sent({ order: o, onPress }: { order: OrderRow; onPress: () => void }) {
  return (
    <Card onPress={onPress} label={`Order for ${o.client_name}`} style={{ gap: space.s }}>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Txt bold>{o.client_name}</Txt>
          <Txt kind="caption" tone="secondary">
            {formatDateTime(o.created_at)}
          </Txt>
        </View>
        <Txt bold>{formatRs(o.total)}</Txt>
      </Row>
      <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
        <OrderPill status={o.status} />
        {o.status !== "delivered" && o.status !== "cancelled" && <DeliveryDayLine date={o.expected_delivery_date} status={o.status} />}
      </Row>
    </Card>
  );
}

// An order still on this phone. A refused one is never dropped by itself: the salesman sends it
// again or removes it.
function Waiting({ order: o }: { order: PendingOrder }) {
  const c = useColors();
  return (
    <Card style={{ borderColor: o.error ? c.late : c.secondary, borderStyle: "dashed", gap: space.s }}>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Txt bold>{o.client_name}</Txt>
          <Txt kind="caption" tone="secondary">
            {formatDateTime(o.created_offline_at)}
          </Txt>
        </View>
        <Txt bold>{formatRs(orderTotal(o))}</Txt>
      </Row>
      <Txt kind="caption" tone="secondary">
        {o.items.map((i) => `${i.quantity} × ${i.product_name}`).join("\n")}
      </Txt>
      <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
        <Pill tone={o.error ? "late" : "neutral"} icon={CloudOff}>
          {o.error ? "Not sent" : "Waiting to send"}
        </Pill>
        <DeliveryDayLine date={o.expected_delivery_date} status="placed" />
      </Row>
      {o.error && (
        <>
          <Txt tone="late">{o.error}</Txt>
          <Row>
            <Button style={{ flex: 1 }} kind="outline" onPress={() => void sendOrders(true)}>
              Send again
            </Button>
            <Button
              style={{ flex: 1 }}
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
        </>
      )}
    </Card>
  );
}
