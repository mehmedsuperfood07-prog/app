import { Ellipsis, MapPin, Pencil, Phone, Plus, Users, WifiOff } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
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
import { Filter, SearchBox } from "@/ui/inputs";
import { Button, Card, Empty, IconButton, Loading, NoMatch, Row, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { Sheet, SheetRow } from "@/ui/sheet";
import { MainTitle } from "@/ui/shell";
import { space } from "@/ui/theme";

// The page's task: find the shop, tap it, take the order. Everything else about a shop is behind
// its "more" button.
export default function Clients() {
  const router = useRouter();
  const user = useProfile();
  const online = useOnline();
  const copy = useStored<SalesCopy>(copyKey(user?.id ?? ""));
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [more, setMore] = useState<Client | null>(null);
  const [open, setOpen] = useState(false);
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
  const close = () => setOpen(false);

  return (
    <>
      <Page
        inTabs
        onRefresh={onRefresh}
        refreshing={refreshing}
        head={
          <MainTitle title="My Clients">
            <Row>
              <Txt tone="secondary" style={{ flex: 1 }}>
                Tap a shop to take an order
              </Txt>
              <Button kind="plain" icon={Plus} onPress={() => router.push("/client/new")}>
                Add client
              </Button>
            </Row>
          </MainTitle>
        }
        tools={
          <>
            <SearchBox value={search} onChange={setSearch} placeholder="Search your shops" />
            {areas.length > 1 && <Filter label="Area" all="All areas" value={area} options={areas.map(([key, label]) => ({ key, label }))} onChange={setArea} />}
          </>
        }
        list={{
          data: shown,
          keyOf: (x) => x.id,
          render: (x) => (
            <ClientRow
              client={x}
              onMore={() => {
                setMore(x);
                setOpen(true);
              }}
            />
          ),
          empty: copy ? (
            mine.length === 0 ? (
              <Empty icon={Users} title="No clients yet" body="Add your first client, or ask the office to assign some to you." />
            ) : (
              <NoMatch>No clients match your search.</NoMatch>
            )
          ) : online ? (
            <Loading />
          ) : (
            <Empty icon={WifiOff} title="Can't load your clients" body="Connect to the internet once to load your list. After that it works without internet." />
          ),
        }}
      >
        <AlertsCard why="Get an alert when the office changes one of your orders." />
        {!online && copy && (
          <Txt kind="caption" tone="secondary">
            No internet: showing this phone&apos;s copy from {formatDateTime(copy.fetched_at)}.
          </Txt>
        )}
      </Page>

      <Sheet open={open} title={more?.name ?? ""} subtitle={more ? (CLIENT_SUBTYPE_LABELS[more.client_subtype] ?? "Uncategorized") : undefined} onClose={close}>
        {more?.phone && (
          <SheetRow icon={Phone} detail={more.phone} onPress={() => void Linking.openURL(`tel:${more.phone}`)}>
            Call the shop
          </SheetRow>
        )}
        {more?.address && (
          <SheetRow icon={MapPin} detail={more.address} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([more.address, more.area_name].filter(Boolean).join(", "))}`)}>
            Show on the map
          </SheetRow>
        )}
        <SheetRow
          icon={Pencil}
          detail="Name, address, phone, contact person"
          onPress={() => {
            close();
            router.push({ pathname: "/client/[id]", params: { id: more!.id } });
          }}
        >
          Edit shop details
        </SheetRow>
      </Sheet>
    </>
  );
}

function ClientRow({ client: x, onMore }: { client: Client; onMore: () => void }) {
  const router = useRouter();
  const where = [x.area_name, x.address].filter(Boolean).join(" · ");
  return (
    <Card style={{ padding: 0, flexDirection: "row", alignItems: "flex-start" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Take an order for ${x.name}`}
        onPress={() => router.push({ pathname: "/order/new", params: { client: x.id } })}
        style={({ pressed }) => ({ flex: 1, padding: space.m, paddingRight: 0, gap: space.s, opacity: pressed ? 0.5 : 1 })}
      >
        <View>
          <Txt bold>{x.name}</Txt>
          {where !== "" && (
            <Txt kind="caption" tone="secondary" lines={2}>
              {where}
            </Txt>
          )}
        </View>
        {(x.current_balance !== 0 || x.overdue > 0) && (
          <Row style={{ flexWrap: "wrap" }}>
            <Txt kind="caption">{x.current_balance < 0 ? `Paid ${formatRs(-x.current_balance)} in advance` : `Owes ${formatRs(x.current_balance)}`}</Txt>
            {x.overdue > 0 && (
              <Txt kind="caption" bold tone="late">
                {formatRs(x.overdue)} late
              </Txt>
            )}
          </Row>
        )}
      </Pressable>
      <IconButton icon={Ellipsis} label={`More about ${x.name}`} onPress={onMore} />
    </Card>
  );
}
