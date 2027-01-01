import { useLocalSearchParams, useRouter } from "expo-router";
import { WifiOff } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { type ScrollViewInstance } from "react-native";
import { api } from "@/lib/api";
import { pullSalesCopy } from "@/lib/sales";
import { ClientFields, EMPTY_CLIENT, type ClientForm } from "@/ui/client-fields";
import { toast } from "@/ui/dialogs";
import { Back, Banner, Button, Empty, Loading, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";

type Loaded = {
  client: { [K in keyof Omit<ClientForm, "area_id">]: ClientForm[K] | null } & { area: { id: string; name: string } | null };
  areas: { id: string; name: string }[];
};

// A salesman corrects his own shop's details; credit terms, balance and salesman stay with the
// office (the database refuses them from here anyway).
export default function EditClient() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [loaded, setLoaded] = useState<{ name: string; areas: Loaded["areas"] } | null>(null);
  const [form, setForm] = useState<ClientForm>(EMPTY_CLIENT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    api<Loaded>(`/api/mobile/clients/${id}`).then(
      ({ client: x, areas }) => {
        setForm({
          name: x.name ?? "",
          client_category: x.client_category ?? "retailer",
          client_subtype: x.client_subtype ?? "imt",
          address: x.address ?? "",
          phone: x.phone ?? "",
          area_id: x.area?.id ?? "",
          contact_person_name: x.contact_person_name ?? "",
          contact_person_designation: x.contact_person_designation ?? "",
          contact_person_phone: x.contact_person_phone ?? "",
        });
        setLoaded({ name: x.name ?? "", areas });
      },
      (err: Error) => setError(err.message),
    );
  }, [id]);

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await api(`/api/mobile/clients/${id}`, { method: "PUT", body: form });
      await pullSalesCopy().catch(() => {});
      toast("Shop details saved.");
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
      scroll.current?.scrollTo({ y: 0 });
      busy.current = false;
      setSaving(false);
    }
  }

  if (!loaded) {
    return (
      <Page back={<Back label="My Clients" home="/salesman" />}>
        {error ? <Empty icon={WifiOff} title="Can't open this shop" body={error} /> : <Loading />}
      </Page>
    );
  }
  return (
    <Page
      scroll={scroll}
      footer={
        <Button onPress={save} busy={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      }
      back={<Back label="My Clients" home="/salesman" />}
      head={<Title title="Edit shop" subtitle={loaded.name} />}
    >
      {error && <Banner kind="late">{error}</Banner>}
      <ClientFields form={form} areas={loaded.areas} onChange={(next) => setForm((f) => ({ ...f, ...next }))} />
      <Txt kind="caption" tone="secondary">
        The credit limit, payment term and balance are set by the office. Every change you save here is shown to the office with your name.
      </Txt>
    </Page>
  );
}
