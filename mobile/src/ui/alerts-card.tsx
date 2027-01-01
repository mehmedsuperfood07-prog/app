import { BellRing } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { alertsState, startAlerts, type AlertsState } from "@/lib/alerts";
import { toast } from "@/ui/dialogs";
import { Button, Card, Ico, Row, Txt } from "@/ui/kit";
import { space } from "@/ui/theme";

// Shown until alerts are on. Android asks only when the person taps the button.
export function AlertsCard({ why }: { why: string }) {
  const [state, setState] = useState<AlertsState>("none");
  const look = useCallback(() => void alertsState().then(setState, () => {}), []);
  useEffect(() => {
    look();
    const sub = AppState.addEventListener("change", (s) => s === "active" && look());
    return () => sub.remove();
  }, [look]);
  if (state === "on" || state === "none") return null;
  return (
    <Card style={{ gap: space.m }}>
      <Row style={{ gap: space.m }}>
        <Ico of={BellRing} tone="secondary" />
        <Txt style={{ flex: 1 }}>{why}</Txt>
      </Row>
      <Button
        kind="outline"
        onPress={() => {
          if (state === "blocked") return void Linking.openSettings();
          startAlerts(true).then(setState, (err: Error) => toast(err.message, true));
        }}
      >
        {state === "blocked" ? "Turn on in the phone's settings" : "Turn on alerts"}
      </Button>
    </Card>
  );
}
