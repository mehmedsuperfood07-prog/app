import { CalendarDays, Check, CloudOff, Footprints, Plus } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { formatDate, formatDateTime, todayPakistanISO } from "@shared/format";
import { matchesWords } from "@shared/search";
import { useOnline } from "@/lib/net";
import { dueDate, labelOf, pullProspects, RESULTS, sendVisits, type Prospect } from "@/lib/prospects";
import { useRefresh } from "@/lib/refresh";
import { useProspects } from "@/lib/use-prospects";
import { SearchBox } from "@/ui/inputs";
import { Button, Card, Detail, Empty, NoMatch, Pill, Row, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { MainTitle } from "@/ui/shell";
import { space } from "@/ui/theme";

const pull = async () => {
  await sendVisits();
  await pullProspects();
};

export default function Prospects() {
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
    <Page
      inTabs
      onRefresh={onRefresh}
      refreshing={refreshing}
      head={
        <MainTitle title="Prospects">
          <Txt tone="secondary">{due > 0 ? `${due} to visit again` : "Stores that aren't customers yet"}</Txt>
        </MainTitle>
      }
      tools={copy.prospects.length > 0 && <SearchBox value={search} onChange={setSearch} placeholder="Search your prospects" />}
      list={{
        data: shown,
        keyOf: (p) => p.id,
        render: (p) => <Store prospect={p} today={today} onPress={() => router.push({ pathname: "/prospect/[id]", params: { id: p.id } })} />,
        empty:
          copy.prospects.length === 0 ? (
            <Empty icon={Footprints} title="No prospects yet" body="Tap New visit after you visit a store." />
          ) : (
            <NoMatch>Nothing matches the search.</NoMatch>
          ),
      }}
    >
      <Button icon={Plus} onPress={() => router.push("/prospect/visit")}>
        New visit
      </Button>
      {!online && copy.fetched_at && (
        <Txt kind="caption" tone="secondary">
          No internet: showing this phone&apos;s copy from {formatDateTime(copy.fetched_at)}.
        </Txt>
      )}
    </Page>
  );
}

function Store({ prospect: p, today, onPress }: { prospect: Prospect; today: string; onPress: () => void }) {
  const last = p.visits[0];
  const due = dueDate(p, today);
  const waiting = p.visits.some((v) => v.waiting);
  const failed = p.visits.some((v) => v.failed);
  return (
    <Card onPress={onPress} label={p.name} style={{ gap: space.s }}>
      <View>
        <Txt bold>{p.name}</Txt>
        <Txt kind="caption" tone="secondary">
          {[p.area, p.address].filter(Boolean).join(" · ") || "No area"}
        </Txt>
      </View>
      {due ? (
        <Detail icon={CalendarDays} tone="accent" bold>
          {due < today ? `Visit again, since ${formatDate(due)}` : "Visit again today"}
        </Detail>
      ) : (
        last && (
          <Txt kind="caption" tone="secondary">
            {[`Visited ${formatDate(last.visited_at)}`, last.next_visit && !p.client_name && `next visit ${formatDate(last.next_visit)}`].filter(Boolean).join(" · ")}
          </Txt>
        )
      )}
      <Row style={{ flexWrap: "wrap" }}>
        {p.client_name ? <Pill icon={Check}>Customer now</Pill> : last && <Pill tone={last.result === "interested" ? "active" : "neutral"}>{labelOf(RESULTS, last.result)}</Pill>}
        {waiting && <Pill icon={CloudOff}>Waiting to send</Pill>}
        {failed && <Pill tone="late">{"Couldn't be sent"}</Pill>}
      </Row>
    </Card>
  );
}
