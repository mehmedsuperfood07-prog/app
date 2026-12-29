import { useLocalSearchParams, useRouter } from "expo-router";
import { Phone, Plus, TriangleAlert } from "lucide-react-native";
import { Linking, View } from "react-native";
import { CLIENT_SUBTYPE_LABELS } from "@shared/constants";
import { formatDate, formatDateTime, todayPakistanISO } from "@shared/format";
import { useProspects } from "@/lib/use-prospects";
import { dismissVisit, dueDate, labelOf, PERSON_ROLES, RESULTS } from "@/lib/prospects";
import { confirm } from "@/ui/dialogs";
import { Back, Banner, Button, Card, Empty, Page, Pill, Row, Title, Txt } from "@/ui/kit";

export default function ProspectStore() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useProspects().prospects.find((p) => p.id === id);
  if (!store) {
    return (
      <Page>
        <Back label="Prospects" home="/salesman/prospects" />
        <Empty icon={TriangleAlert} title="This store isn't on your list" />
      </Page>
    );
  }
  const type = store.store_type ? (CLIENT_SUBTYPE_LABELS as Record<string, string>)[store.store_type] : null;
  const due = dueDate(store, todayPakistanISO());
  return (
    <Page>
      <Back label="Prospects" home="/salesman/prospects" />
      <Title
        title={store.name}
        subtitle={[type, store.area, store.address].filter(Boolean).join(" · ")}
        action={
          <Button small icon={Plus} onPress={() => router.push({ pathname: "/prospect/visit", params: { id: store.id } })}>
            Add visit
          </Button>
        }
      />
      {store.client_name && (
        <Card>
          <Row>
            <Pill tone="strong">Customer now</Pill>
            <Txt>{store.client_name}</Txt>
          </Row>
        </Card>
      )}
      {due && <Banner kind="soft">{`Visit again: the next visit was set for ${formatDate(due)}.`}</Banner>}
      {store.visits.map((v, i) => (
        <Card key={v.id} style={{ gap: 7 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt size={13} tone="muted">
              Visit {store.visits.length - i} · {formatDateTime(v.visited_at)}
            </Txt>
            <Pill tone={v.result === "interested" ? "medium" : "neutral"}>{labelOf(RESULTS, v.result)}</Pill>
          </Row>
          {(v.person_name || v.person_role) && (
            <Txt>Met {[v.person_name, v.person_role && `(${labelOf(PERSON_ROLES, v.person_role)})`].filter(Boolean).join(" ")}</Txt>
          )}
          {v.remarks && <Txt>{v.remarks}</Txt>}
          {v.next_visit && (
            <Txt size={13} tone="muted">
              Next visit {formatDate(v.next_visit)}
            </Txt>
          )}
          {v.phone && (
            <Button small kind="outline" icon={Phone} style={{ alignSelf: "flex-start" }} onPress={() => void Linking.openURL(`tel:${v.phone}`)}>
              {v.phone}
            </Button>
          )}
          {v.waiting && <Pill tone="soft">Waiting to send: it goes when the internet is back</Pill>}
          {v.failed && (
            <View style={{ gap: 8 }}>
              <Banner kind="late">{`Couldn't be sent: ${v.failed}`}</Banner>
              <Button
                small
                kind="outline"
                onPress={async () => {
                  if (await confirm("Remove this visit from the phone?", "Remove", "It was never sent, so the office won't have it.")) dismissVisit(v.id);
                }}
              >
                Remove from this phone
              </Button>
            </View>
          )}
        </Card>
      ))}
    </Page>
  );
}
