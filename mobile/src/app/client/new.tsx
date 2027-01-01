import { useRouter } from "expo-router";
import { WifiOff } from "lucide-react-native";
import { useRef, useState } from "react";
import { type ScrollViewInstance } from "react-native";
import { api } from "@/lib/api";
import { pullSalesCopy } from "@/lib/sales";
import { useServerCopy } from "@/lib/server-copy";
import { ClientFields, EMPTY_CLIENT, type ClientForm } from "@/ui/client-fields";
import { toast } from "@/ui/dialogs";
import { Select } from "@/ui/inputs";
import { Back, Banner, Button, Field, Title } from "@/ui/kit";
import { Page } from "@/ui/page";

export default function NewClient() {
  const router = useRouter();
  const { data: areas, error: areasError } = useServerCopy("areas", () => api<{ id: string; name: string }[]>("/api/mobile/areas"));
  const [form, setForm] = useState<ClientForm>(EMPTY_CLIENT);
  const [term, setTerm] = useState("cash");
  const [limit, setLimit] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);

  async function save() {
    if (busy.current) return;
    const fail = (message: string) => {
      setError(message);
      scroll.current?.scrollTo({ y: 0 });
    };
    if (!form.name.trim()) return fail("Write the shop's name.");
    const creditLimit = term === "credit" ? Number(limit) : 0;
    if (!Number.isFinite(creditLimit) || creditLimit < 0) return fail("The credit limit must be a number.");
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await api("/api/mobile/clients", { method: "POST", body: { ...form, payment_term: term, credit_limit: creditLimit } });
      await pullSalesCopy().catch(() => {});
      toast("Client added.");
      router.back();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Couldn't add the client. Try again.");
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <Page
      scroll={scroll}
      footer={
        <Button onPress={save} busy={saving}>
          {saving ? "Adding…" : "Add client"}
        </Button>
      }
      back={<Back label="My Clients" home="/salesman" />}
      head={<Title title="New client" subtitle="You can take an order as soon as it is saved." />}
    >
      {(error ?? (areas ? null : areasError)) && <Banner kind={error ? "late" : "info"} icon={error ? undefined : WifiOff}>{error ?? areasError}</Banner>}
      <ClientFields form={form} areas={areas ?? []} onChange={(next) => setForm((f) => ({ ...f, ...next }))}>
        <Select
          label="Payment term"
          value={term}
          options={[
            { key: "cash", label: "Cash" },
            { key: "credit", label: "Credit" },
          ]}
          onChange={setTerm}
        />
        {term === "credit" && <Field label="Credit limit (Rs)" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" selectTextOnFocus />}
      </ClientFields>
    </Page>
  );
}
