import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { CLIENT_SUBTYPE_LABELS, CLIENT_SUBTYPES } from "@shared/constants";
import { addDaysToISODate, todayPakistanISO } from "@shared/format";
import { useProspects } from "@/lib/use-prospects";
import { newId } from "@/lib/device";
import { quickPosition } from "@/lib/position";
import { PERSON_ROLES, RESULTS, saveVisit } from "@/lib/prospects";
import type { Place } from "@/lib/types";
import { toast } from "@/ui/dialogs";
import { Chip, DayInput, Select } from "@/ui/inputs";
import { Back, Banner, Button, Field, Labelled, Row, Section, Title } from "@/ui/kit";
import { Page } from "@/ui/page";
import { space } from "@/ui/theme";

export default function VisitForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const copy = useProspects();
  const store = id ? copy.prospects.find((p) => p.id === id) : undefined;
  const last = store?.visits[0];
  const [f, setF] = useState(() => ({
    name: store?.name ?? "",
    area_id: store?.area_id ?? copy.areas.find((a) => a.mine)?.id ?? "",
    address: store?.address ?? "",
    store_type: store?.store_type ?? "",
    person_name: last?.person_name ?? "",
    person_role: last?.person_role ?? "",
    phone: last?.phone ?? "",
    result: "",
    next_visit: "",
    remarks: "",
  }));
  const set = (next: Partial<typeof f>) => setF((old) => ({ ...old, ...next }));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const place = useRef<Place | null>(null);
  const today = todayPakistanISO();

  // Read once, now, if the phone gives it; the visit never waits for it.
  useEffect(() => {
    void quickPosition().then((p) => {
      place.current = p;
    });
  }, []);

  async function save() {
    if (busy.current) return;
    if (!f.name.trim()) return setError("Write the store's name.");
    if (!f.result) return setError("Choose what came of the visit.");
    if (f.next_visit && f.next_visit < today) return setError("The next visit can't be before today.");
    busy.current = true;
    setSaving(true);
    setError(null);
    const prospect = store?.id ?? newId();
    try {
      const at = place.current;
      const r = await saveVisit({
        prospect_id: prospect,
        store: { name: f.name.trim(), area_id: f.area_id || null, address: f.address.trim(), store_type: f.store_type },
        visit: {
          person_name: f.person_name.trim(),
          person_role: f.person_role || null,
          phone: f.phone.trim(),
          result: f.result,
          next_visit: f.next_visit || null,
          remarks: f.remarks.trim(),
          ...(at && !at.mocked ? { latitude: at.latitude, longitude: at.longitude, accuracy: at.accuracy } : {}),
        },
      });
      toast(r === "sent" ? "Visit saved." : "No internet. Saved on this phone; it is sent by itself.");
      if (store) router.back();
      else router.replace({ pathname: "/prospect/[id]", params: { id: prospect } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the visit. Try again.");
      busy.current = false;
      setSaving(false);
    }
  }

  const areas = [...copy.areas].sort((a, b) => Number(b.mine) - Number(a.mine));
  return (
    <Page
      back={<Back label={store?.name ?? "Prospects"} home="/salesman/prospects" />}
      head={<Title title={store ? "Add visit" : "New visit"} subtitle={store ? undefined : "A store that isn't a customer yet"} />}
      footer={
        <View style={{ gap: space.s }}>
          {error && <Banner kind="late">{error}</Banner>}
          <Button onPress={save} busy={saving}>
            {saving ? "Saving…" : "Save visit"}
          </Button>
        </View>
      }
    >
      <Section title={store ? "Correct the store's details" : "Store"} closed={!!store}>
        <Field label="Store name" value={f.name} onChangeText={(name) => set({ name })} autoCapitalize="words" />
        <Select
          label="Area"
          value={f.area_id}
          options={[{ key: "", label: "No area" }, ...areas.map((a) => ({ key: a.id, label: a.name, group: a.mine ? "Your areas" : "Other areas" }))]}
          onChange={(area_id) => set({ area_id })}
        />
        <Field label="Address" value={f.address} onChangeText={(address) => set({ address })} />
        <Select
          label="Store type"
          value={f.store_type}
          options={[{ key: "", label: "Not sure" }, ...CLIENT_SUBTYPES.map((s) => ({ key: s, label: CLIENT_SUBTYPE_LABELS[s] }))]}
          onChange={(store_type) => set({ store_type })}
        />
      </Section>
      <Section title="Person you met">
        <Field label="Name" value={f.person_name} onChangeText={(person_name) => set({ person_name })} autoCapitalize="words" />
        <Select label="Their role" value={f.person_role} options={[{ key: "", label: "Not sure" }, ...PERSON_ROLES]} onChange={(person_role) => set({ person_role })} />
        <Field label="Phone" value={f.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" />
      </Section>
      <Section title="What came of it">
        <Row style={{ flexWrap: "wrap" }}>
          {RESULTS.map((r) => (
            <Chip key={r.key} on={f.result === r.key} onPress={() => set({ result: r.key })}>
              {r.label}
            </Chip>
          ))}
        </Row>
        <Labelled label="Next visit (if any)">
          <DayInput value={f.next_visit} min={today} onChange={(next_visit) => set({ next_visit })} empty="No date chosen" />
        </Labelled>
        <Row style={{ flexWrap: "wrap" }}>
          {(
            [
              ["Tomorrow", 1],
              ["In 3 days", 3],
              ["In a week", 7],
            ] as const
          ).map(([label, days]) => {
            const day = addDaysToISODate(today, days);
            return (
              <Chip key={label} on={f.next_visit === day} onPress={() => set({ next_visit: f.next_visit === day ? "" : day })}>
                {label}
              </Chip>
            );
          })}
        </Row>
        <Field label="Remarks" value={f.remarks} onChangeText={(remarks) => set({ remarks })} multiline />
      </Section>
    </Page>
  );
}
