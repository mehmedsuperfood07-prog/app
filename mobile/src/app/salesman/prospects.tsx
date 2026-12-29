import { Footprints, Plus } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { formatDate, formatDateTime, todayPakistanISO } from "@shared/format";
import { matchesWords } from "@shared/search";
import { useOnline } from "@/lib/net";
import { dueDate, labelOf, pullProspects, RESULTS, sendVisits, type Prospect } from "@/lib/prospects";
import { useRefresh } from "@/lib/refresh";
import { useProspects } from "@/lib/use-prospects";
import { SearchBox } from "@/ui/inputs";
import { Button, Card, Empty, Pill, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

const pull = async () => {
  await sendVisits();
  await pullProspects();
};

export default function Prospects() {
  const c = useColors();
  const router = useRouter();
  const online = useOnline();
  const copy = useProspects();
  const today = todayPakistanISO();
  const [search, setSearch] = useState("");
  const { refreshing, onRefresh } = useRefresh(pull);

  const shown = useMemo(
    () =>
      copy.prospects
        .filter((p) => matchesWords(search, [p.name, p.area, p.address, ...p.visits.flatMap((v) => [v.person_name, v.phone])].filter(Boolean).join(" ")))
        // Due first (oldest date first), then the most recently visited.
        .sort((a, b) => {
          const da = dueDate(a, today);
          const db = dueDate(b, today);
          if (da && db) return da.localeCompare(db);
          if (da || db) return da ? -1 : 1;
          return (b.visits[0]?.visited_at ?? b.created_at).localeCompare(a.visits[0]?.visited_at ?? a.created_at);
        }),
    [copy.prospects, search, today],
  );
  const due = copy.prospects.filter((p) => dueDate(p, today)).length;

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      keyboardShouldPersistTaps="handled"
      data={shown}
      keyExtractor={(p) => p.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.accent]} />}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 4 }}>
          <Title
            title="Prospects"
            subtitle={due > 0 ? `${due} to visit again` : "Stores you visit that aren't customers yet"}
            action={
              <Button small icon={Plus} onPress={() => router.push("/prospect/visit")}>
                New visit
              </Button>
            }
          />
          <SearchBox value={search} onChange={setSearch} placeholder="Search store, area, person or phone" />
          {!online && copy.fetched_at && (
            <Txt size={12.5} tone="muted">
              No internet: showing this phone&apos;s copy from {formatDateTime(copy.fetched_at)}.
            </Txt>
          )}
        </View>
      }
      ListEmptyComponent={
        copy.prospects.length === 0 ? (
          <Empty icon={Footprints} title="No prospects yet" body="Tap New visit after you visit a store." />
        ) : (
          <Txt tone="muted" style={{ textAlign: "center", paddingVertical: 30 }}>
            Nothing matches the search.
          </Txt>
        )
      }
      renderItem={({ item }) => <Store prospect={item} today={today} onPress={() => router.push({ pathname: "/prospect/[id]", params: { id: item.id } })} />}
    />
  );
}

function Store({ prospect: p, today, onPress }: { prospect: Prospect; today: string; onPress: () => void }) {
  const last = p.visits[0];
  const due = dueDate(p, today);
  return (
    <Card onPress={onPress} label={p.name}>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Txt size={15} bold>
            {p.name}
          </Txt>
          <Txt size={12.5} tone="muted">
            {[p.area, p.address].filter(Boolean).join(" · ") || "No area"}
          </Txt>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Txt size={12.5} tone="muted">
            {last ? formatDate(last.visited_at) : ""}
          </Txt>
          <Txt size={12.5} tone="muted">
            {p.visits.length} visit{p.visits.length === 1 ? "" : "s"}
          </Txt>
        </View>
      </Row>
      <Row style={{ flexWrap: "wrap", gap: 6, marginTop: 9 }}>
        {p.client_name ? <Pill tone="strong">Customer now</Pill> : last && <Pill tone={last.result === "interested" ? "medium" : "neutral"}>{labelOf(RESULTS, last.result)}</Pill>}
        {due && <Pill tone="strong">{`Visit again${due < today ? ` (since ${formatDate(due)})` : " today"}`}</Pill>}
        {!due && last?.next_visit && !p.client_name && (
          <Txt size={12.5} tone="muted">
            Next visit {formatDate(last.next_visit)}
          </Txt>
        )}
        {p.visits.some((v) => v.waiting) && <Pill tone="soft">Waiting to send</Pill>}
        {p.visits.some((v) => v.failed) && <Pill>{"Couldn't be sent"}</Pill>}
      </Row>
    </Card>
  );
}
