import { MapPin, Pencil, Phone, Plus, Users, WifiOff } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { CLIENT_SUBTYPE_LABELS } from "@shared/constants";
import { formatDateTime, formatRs } from "@shared/format";
import { matchesWords } from "@shared/search";
import { useOnline } from "@/lib/net";
import { useRefresh } from "@/lib/refresh";
import { copyKey, pullSalesCopy } from "@/lib/sales";
import { useProfile } from "@/lib/session";
import { useStored } from "@/lib/store";
import type { Client, SalesCopy } from "@/lib/types";
import { AlertsCard } from "@/ui/alerts-card";
import { Chip, SearchBox } from "@/ui/inputs";
import { Button, Card, Empty, Loading, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

export default function Clients() {
  const c = useColors();
  const router = useRouter();
  const user = useProfile();
  const online = useOnline();
  const copy = useStored<SalesCopy>(copyKey(user?.id ?? ""));
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const { refreshing, onRefresh } = useRefresh(pullSalesCopy);

  const mine = useMemo(() => (copy?.clients ?? []).filter((x) => x.active).sort((a, b) => a.name.localeCompare(b.name)), [copy]);
  const areas = useMemo(() => [...new Map(mine.filter((x) => x.area_id).map((x) => [x.area_id!, x.area_name ?? ""]))].sort((a, b) => a[1].localeCompare(b[1])), [mine]);
  const shown = useMemo(
    () =>
      mine
        .filter((x) => !area || x.area_id === area)
        .filter((x) => matchesWords(search, [x.name, x.area_name, x.address, x.phone, CLIENT_SUBTYPE_LABELS[x.client_subtype]].filter(Boolean).join(" "))),
    [mine, area, search],
  );

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={8}
      data={shown}
      keyExtractor={(x) => x.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.accent]} />}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 4 }}>
          <Title
            title="My Clients"
            subtitle="Tap a client to start a new order"
            action={
              <Button small icon={Plus} onPress={() => router.push("/client/new")}>
                Add client
              </Button>
            }
          />
          <AlertsCard why="Get an alert when the office changes one of your orders." />
          <SearchBox value={search} onChange={setSearch} placeholder="Search name, area, address or phone" />
          {areas.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              <Chip on={!area} onPress={() => setArea("")}>
                All areas
              </Chip>
              {areas.map(([id, name]) => (
                <Chip key={id} on={area === id} onPress={() => setArea(id)}>
                  {name}
                </Chip>
              ))}
            </ScrollView>
          )}
          {!online && copy && (
            <Txt size={12.5} tone="muted">
              No internet: showing this phone&apos;s copy from {formatDateTime(copy.fetched_at)}.
            </Txt>
          )}
        </View>
      }
      ListEmptyComponent={
        copy ? (
          mine.length === 0 ? (
            <Empty icon={Users} title="No clients yet" body="Add your first client, or ask the office to assign some to you." />
          ) : (
            <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 30 }}>
              No clients match your search.
            </Txt>
          )
        ) : online ? (
          <Loading />
        ) : (
          <Empty icon={WifiOff} title="Can't load your clients" body="Connect to the internet once to load your list. After that it works without internet." />
        )
      }
      renderItem={({ item }) => <ClientCard client={item} />}
    />
  );
}

function ClientCard({ client: x }: { client: Client }) {
  const c = useColors();
  const router = useRouter();
  const order = () => router.push({ pathname: "/order/new", params: { client: x.id } });
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel={`Take an order for ${x.name}`} onPress={order} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <Row style={{ alignItems: "flex-start" }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <Txt bold tone="onAccentSoft">
              {x.name.trim().charAt(0).toUpperCase()}
            </Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt size={15} bold>
              {x.name}
            </Txt>
            <Txt size={12.5} tone="muted">
              {CLIENT_SUBTYPE_LABELS[x.client_subtype] ?? "Uncategorized"}
            </Txt>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Txt bold>{formatRs(x.current_balance)}</Txt>
            <Txt size={12} tone="muted">
              balance
            </Txt>
            {x.overdue > 0 && (
              <Txt size={12} bold tone="late">
                {formatRs(x.overdue)} late
              </Txt>
            )}
          </View>
        </Row>
      </Pressable>
      <Row style={{ marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.line, justifyContent: "space-between" }}>
        <Pressable accessible={false} onPress={order} style={{ flex: 1, gap: 3 }}>
          {(x.area_name || x.address) && (
            <Row style={{ gap: 5 }}>
              <MapPin size={13} color={c.muted} />
              <Txt size={12.5} tone="muted" lines={2} style={{ flex: 1 }}>
                {[x.area_name, x.address].filter(Boolean).join(" · ")}
              </Txt>
            </Row>
          )}
          {x.phone && (
            <Row style={{ gap: 5 }}>
              <Phone size={13} color={c.muted} />
              <Txt size={12.5} tone="muted">
                {x.phone}
              </Txt>
            </Row>
          )}
        </Pressable>
        <Button small kind="outline" icon={Pencil} onPress={() => router.push({ pathname: "/client/[id]", params: { id: x.id } })}>
          Edit
        </Button>
      </Row>
    </Card>
  );
}
