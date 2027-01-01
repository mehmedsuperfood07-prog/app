import { CircleCheck, MapPin, PackageCheck, WifiOff } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { formatDateTime } from "@shared/format";
import { matchesWords } from "@shared/search";
import { loadDeliveries } from "@/lib/deliveries";
import { useServerCopy } from "@/lib/server-copy";
import { AlertsCard } from "@/ui/alerts-card";
import { SearchBox } from "@/ui/inputs";
import { Card, DeliveryDayLine, DeliveryPill, Detail, Empty, Ico, Loading, NoMatch, Row, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { MainTitle } from "@/ui/shell";
import { space } from "@/ui/theme";

export default function RiderHome() {
  const router = useRouter();
  const { data, error, offline, refreshing, onRefresh } = useServerCopy("deliveries", loadDeliveries);
  const [search, setSearch] = useState("");
  const list = data?.deliveries ?? [];
  const done = data?.completed ?? [];
  const shown = list.filter((d) => matchesWords(search, [d.client?.name, d.client?.address].filter(Boolean).join(" ")));

  return (
    <Page
      onRefresh={onRefresh}
      refreshing={refreshing}
      head={
        <MainTitle title="My Deliveries">
          {list.length > 0 && <Txt tone="secondary">{list.length} to deliver</Txt>}
        </MainTitle>
      }
      tools={list.length > 3 && <SearchBox value={search} onChange={setSearch} placeholder="Search store or address" />}
    >
      <AlertsCard why="Get an alert the moment the office assigns you an order." />
      {offline && data && (
        <Txt kind="caption" tone="secondary">
          No internet: this phone&apos;s last copy.
        </Txt>
      )}
      {!data ? (
        error ? (
          <Empty icon={WifiOff} title="Can't load your deliveries" body={error} />
        ) : (
          <Loading />
        )
      ) : list.length === 0 ? (
        <Empty icon={PackageCheck} title={done.length > 0 ? "All caught up" : "No deliveries right now"} body={done.length > 0 ? "You've delivered everything assigned to you." : "They appear here the moment the office assigns you an order."} />
      ) : shown.length === 0 ? (
        <NoMatch>No deliveries match your search.</NoMatch>
      ) : (
        <View style={{ gap: space.s }}>
          {shown.map((d) => (
            <Card key={d.id} style={{ gap: space.s }} label={`Delivery for ${d.client?.name ?? "unknown client"}`} onPress={() => router.push({ pathname: "/rider/[id]", params: { id: d.id } })}>
              <Txt bold>{d.client?.name ?? "Unknown client"}</Txt>
              <Detail icon={MapPin}>{d.client?.address ?? "No address on file"}</Detail>
              <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
                <DeliveryPill status={d.delivery_status} />
                <DeliveryDayLine date={d.expected_delivery_date} status="out_for_delivery" />
              </Row>
            </Card>
          ))}
        </View>
      )}
      {done.length > 0 && (
        <View style={{ gap: space.m, marginTop: space.m }}>
          <Txt kind="headline">Delivered today ({done.length})</Txt>
          {done.map((d) => (
            <Row key={d.id} style={{ gap: space.m }}>
              <Ico of={CircleCheck} tone="secondary" />
              <View style={{ flex: 1 }}>
                <Txt>{d.clientName}</Txt>
                <Txt kind="caption" tone="secondary">
                  {formatDateTime(d.deliveredAt)}
                </Txt>
              </View>
            </Row>
          ))}
        </View>
      )}
    </Page>
  );
}
