import { ChevronRight, CircleCheck, MapPin, PackageCheck, WifiOff } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { formatDateTime } from "@shared/format";
import { matchesWords } from "@shared/search";
import { loadDeliveries } from "@/lib/deliveries";
import { useServerCopy } from "@/lib/server-copy";
import { AlertsCard } from "@/ui/alerts-card";
import { SearchBox } from "@/ui/inputs";
import { Card, DeliveryDayLine, DeliveryPill, Empty, Loading, Page, Row, Title, Txt } from "@/ui/kit";
import { Header } from "@/ui/shell";
import { useColors } from "@/ui/theme";

export default function RiderHome() {
  const c = useColors();
  const router = useRouter();
  const { data, error, offline, refreshing, onRefresh } = useServerCopy("deliveries", loadDeliveries);
  const [search, setSearch] = useState("");
  const list = data?.deliveries ?? [];
  const done = data?.completed ?? [];
  const shown = list.filter((d) => matchesWords(search, [d.client?.name, d.client?.address].filter(Boolean).join(" ")));

  return (
    <>
      <Header title="Delivery" />
      <Page inTabs onRefresh={onRefresh} refreshing={refreshing}>
        <Title title="My Deliveries" subtitle={list.length > 0 ? `${list.length} to deliver` : "Orders assigned to you appear here"} />
        <AlertsCard why="Get an alert the moment the office assigns you an order." />
        {offline && data && (
          <Txt size={12.5} tone="muted">
            No internet: this phone&apos;s last copy.
          </Txt>
        )}
        {!data ? (
          error ? <Empty icon={WifiOff} title="Can't load your deliveries" body={error} /> : <Loading />
        ) : list.length === 0 ? (
          <Empty
            icon={PackageCheck}
            title={done.length > 0 ? "All caught up" : "No deliveries right now"}
            body={done.length > 0 ? "You've delivered everything assigned to you." : "They appear here the moment the office assigns you an order."}
          />
        ) : (
          <>
            {list.length > 3 && <SearchBox value={search} onChange={setSearch} placeholder="Search store or address" />}
            {shown.length === 0 && (
              <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 24 }}>
                No deliveries match your search.
              </Txt>
            )}
            {shown.map((d) => (
              <Card key={d.id} label={`Delivery for ${d.client?.name ?? "unknown client"}`} onPress={() => router.push({ pathname: "/rider/[id]", params: { id: d.id } })}>
                <Row style={{ justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
                  <Txt size={15} bold style={{ flex: 1 }}>
                    {d.client?.name ?? "Unknown client"}
                  </Txt>
                  <DeliveryPill status={d.delivery_status} />
                </Row>
                <DeliveryDayLine date={d.expected_delivery_date} status="out_for_delivery" />
                <Row style={{ gap: 5, marginTop: 5 }}>
                  <MapPin size={13} color={c.muted} />
                  <Txt size={13} tone="muted" style={{ flex: 1 }}>
                    {d.client?.address ?? "No address on file"}
                  </Txt>
                  <ChevronRight size={17} color={c.faint} />
                </Row>
              </Card>
            ))}
          </>
        )}
        {done.length > 0 && (
          <>
            <Txt size={13} bold tone="muted" style={{ marginTop: 10 }}>
              Delivered today ({done.length})
            </Txt>
            {done.map((d) => (
              <Row key={d.id} style={{ paddingHorizontal: 4 }}>
                <CircleCheck size={19} color={c.accent} />
                <View style={{ flex: 1 }}>
                  <Txt>{d.clientName}</Txt>
                  <Txt size={12.5} tone="muted">
                    {formatDateTime(d.deliveredAt)}
                  </Txt>
                </View>
              </Row>
            ))}
          </>
        )}
      </Page>
    </>
  );
}
