import { useMemo, useState } from "react";
import { View } from "react-native";
import { matchesWords } from "@shared/search";
import { reportFakeTry, saveShopLocation, shopLocationStatus } from "@/lib/attendance";
import { exactPosition, FAKE_LOCATION } from "@/lib/position";
import { copyKey } from "@/lib/sales";
import { useServerCopy } from "@/lib/server-copy";
import { useProfile } from "@/lib/session";
import { useStored } from "@/lib/store";
import type { SalesCopy } from "@/lib/types";
import { confirm, toast } from "@/ui/dialogs";
import { SearchBox } from "@/ui/inputs";
import { Back, Banner, Button, Card, Page, Pill, Row, Title, Txt } from "@/ui/kit";

// A salesman saves a shop's location while standing there. The office confirms it, so nobody
// can save their own home as a shop.
export default function Shops() {
  const user = useProfile();
  const copy = useStored<SalesCopy>(copyKey(user?.id ?? ""));
  const { data: status, error, reload } = useServerCopy("shopLocations", shopLocationStatus);
  const [saving, setSaving] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const shops = useMemo(
    () =>
      (copy?.clients ?? [])
        .filter((x) => x.active && matchesWords(search, [x.name, x.area_name, x.address].filter(Boolean).join(" ")))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [copy, search],
  );

  async function save(id: string, name: string) {
    if (!(await confirm(`Are you standing at ${name} now?`, "Yes"))) return;
    setSaving(id);
    try {
      const at = await exactPosition();
      if (at.mocked) {
        reportFakeTry(at);
        throw new Error(FAKE_LOCATION);
      }
      await saveShopLocation(id, at);
      toast(`${name}: location saved. The office will confirm it.`);
      await reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the location. Try again.", true);
    }
    setSaving(null);
  }

  return (
    <Page>
      <Back label="Attendance" home="/salesman/attendance" />
      <Title title="Shop locations" subtitle="Save each shop while you are standing in it." />
      <SearchBox value={search} onChange={setSearch} placeholder="Search name, area or address" />
      {error && <Banner>{error}</Banner>}
      {shops.map((x) => {
        const s = status?.[x.id];
        return (
          <Card key={x.id}>
            <Row style={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{x.name}</Txt>
                <Txt size={12.5} tone="muted">
                  {[x.area_name, x.address].filter(Boolean).join(" · ")}
                </Txt>
              </View>
              {s === "confirmed" ? (
                <Pill tone="strong">Confirmed</Pill>
              ) : (
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  {s === "pending" && <Pill tone="soft">Waiting for office</Pill>}
                  <Button small kind="outline" busy={saving === x.id} disabled={saving !== null} onPress={() => void save(x.id, x.name)}>
                    {saving === x.id ? "Finding…" : s === "pending" ? "Save again" : "I'm at this shop"}
                  </Button>
                </View>
              )}
            </Row>
          </Card>
        );
      })}
    </Page>
  );
}
