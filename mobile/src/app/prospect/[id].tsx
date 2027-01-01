import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarDays, Check, CloudOff, Phone, Plus, TriangleAlert } from "lucide-react-native";
import { Linking, View } from "react-native";
import { CLIENT_SUBTYPE_LABELS } from "@shared/constants";
import { formatDate, formatDateTime, todayPakistanISO } from "@shared/format";
import { useProspects } from "@/lib/use-prospects";
import { dismissVisit, dueDate, labelOf, PERSON_ROLES, RESULTS } from "@/lib/prospects";
import { confirm } from "@/ui/dialogs";
import { Back, Banner, Button, Card, Detail, Empty, Pill, Row, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { space } from "@/ui/theme";

export default function ProspectStore() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useProspects().prospects.find((p) => p.id === id);
  const back = <Back label="Prospects" home="/salesman/prospects" />;
  if (!store) {
    return (
      <Page back={back}>
        <Empty icon={TriangleAlert} title="This store isn't on your list" />
      </Page>
    );
  }
  const type = store.store_type ? (CLIENT_SUBTYPE_LABELS as Record<string, string>)[store.store_type] : null;
  const due = dueDate(store, todayPakistanISO());
  return (
    <Page
      back={back}
      head={<Title title={store.name} subtitle={[type, store.area, store.address].filter(Boolean).join(" · ")} />}
      footer={
        <Button icon={Plus} onPress={() => router.push({ pathname: "/prospect/visit", params: { id: store.id } })}>
          Add visit
        </Button>
      }
    >
      {store.client_name && (
        <Row>
          <Pill icon={Check}>Customer now</Pill>
          <Txt style={{ flex: 1 }}>{store.client_name}</Txt>
        </Row>
      )}
      {due && <Banner icon={CalendarDays}>{`Visit again: the next visit was set for ${formatDate(due)}.`}</Banner>}
      <View style={{ gap: space.s }}>
        {store.visits.map((v, i) => (
          <Card key={v.id} style={{ gap: space.s }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Pill tone={v.result === "interested" ? "active" : "neutral"}>{labelOf(RESULTS, v.result)}</Pill>
              <Txt kind="caption" tone="secondary">
                Visit {store.visits.length - i} · {formatDateTime(v.visited_at)}
              </Txt>
            </Row>
            {v.remarks && <Txt>{v.remarks}</Txt>}
            {(v.person_name || v.person_role) && (
              <Txt tone="secondary">Met {[v.person_name, v.person_role && `(${labelOf(PERSON_ROLES, v.person_role)})`].filter(Boolean).join(" ")}</Txt>
            )}
            {v.next_visit && <Detail icon={CalendarDays}>Next visit {formatDate(v.next_visit)}</Detail>}
            {v.phone && (
              <Button kind="outline" icon={Phone} style={{ alignSelf: "flex-start" }} onPress={() => void Linking.openURL(`tel:${v.phone}`)}>
                {v.phone}
              </Button>
            )}
            {v.waiting && <Detail icon={CloudOff}>Waiting to send: it goes when the internet is back</Detail>}
            {v.failed && (
              <>
                <Txt tone="late">{`Couldn't be sent: ${v.failed}`}</Txt>
                <Button
                  kind="outline"
                  onPress={async () => {
                    if (await confirm("Remove this visit from the phone?", "Remove", "It was never sent, so the office won't have it.")) dismissVisit(v.id);
                  }}
                >
                  Remove from this phone
                </Button>
              </>
            )}
          </Card>
        ))}
      </View>
    </Page>
  );
}
