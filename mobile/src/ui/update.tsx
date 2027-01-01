import * as Application from "expo-application";
import { Download } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AppState, Linking, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { publicApi } from "@/lib/api";
import { Button, Empty, Row, Txt } from "@/ui/kit";
import { Glass } from "@/ui/glass";
import { TAB_BAR } from "@/ui/page";
import { space, useColors } from "@/ui/theme";

type Version = { latest: number; minimum: number; url: string | null };

// The app isn't from the Play Store yet, so it tells people itself when there is a newer one.
// Below the minimum it covers the screen; saved work stays on the phone and is sent after.
export function UpdateNotice() {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const [v, setV] = useState<Version | null>(null);
  const [later, setLater] = useState(false);
  const mine = Number(Application.nativeBuildVersion ?? 0);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const look = () => void publicApi<Version>("/api/mobile/version").then(setV, () => {});
    look();
    const sub = AppState.addEventListener("change", (s) => s === "active" && look());
    return () => sub.remove();
  }, []);

  if (!v?.url || !mine || mine >= v.latest) return null;
  const open = () => void Linking.openURL(v.url!);
  if (mine < v.minimum) {
    return (
      <View style={{ position: "absolute", inset: 0, backgroundColor: c.canvas, justifyContent: "center" }}>
        <Empty icon={Download} title="Please update the app" body="This version is too old to use. Your saved work stays on this phone and is sent after the update.">
          <Button onPress={open}>Download the new version</Button>
        </Empty>
      </View>
    );
  }
  if (later) return null;
  return (
    <Glass style={{ position: "absolute", left: space.m, right: space.m, bottom: TAB_BAR + space.m + edge.bottom }}>
      <View style={{ padding: space.m, gap: space.s }}>
        <Txt bold>A new version of the app is ready.</Txt>
        <Row>
          <Button kind="outline" style={{ flex: 1 }} onPress={open}>
            Download
          </Button>
          <Button kind="outline" style={{ flex: 1 }} onPress={() => setLater(true)}>
            Later
          </Button>
        </Row>
      </View>
    </Glass>
  );
}
