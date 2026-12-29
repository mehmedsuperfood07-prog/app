import { CameraView, useCameraPermissions } from "expo-camera";
import { Camera, CircleCheck, CloudOff, MapPin, TriangleAlert } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, BackHandler, useWindowDimensions, View } from "react-native";
import {
  checkInKey,
  dismissCheckIn,
  markAttendance,
  markedToday,
  PENDING_CHECK_IN,
  problemWithPlace,
  pullCheckInInfo,
  reportFakeTry,
  sendCheckIns,
  type CheckInInfo,
  type PendingCheckIn,
} from "@/lib/attendance";
import { useOnline } from "@/lib/net";
import { exactPosition } from "@/lib/position";
import { useRefresh } from "@/lib/refresh";
import { useProfile } from "@/lib/session";
import { useStored, useStoredAll } from "@/lib/store";
import type { Place } from "@/lib/types";
import { toast } from "@/ui/dialogs";
import { Banner, Button, Card, Loading, Page, Row, Title, Txt } from "@/ui/kit";
import { useColors } from "@/ui/theme";

type Phase = "idle" | "locating" | "camera" | "sending";
// A place found this long ago may not be where the photo is taken.
const PLACE_GOOD_FOR_MS = 90_000;

const pull = async () => {
  await sendCheckIns();
  await pullCheckInInfo();
};

// "Mark attendance": finds the exact place, and only if that is right opens the camera for a
// live photo (never the gallery), then marks the day.
export function CheckInScreen({ shops }: { shops?: boolean }) {
  const c = useColors();
  const { height } = useWindowDimensions();
  const router = useRouter();
  const user = useProfile();
  const online = useOnline();
  const info = useStored<CheckInInfo>(checkInKey(user?.id ?? ""));
  const pending = useStoredAll<PendingCheckIn>(PENDING_CHECK_IN).filter((d) => d.user_id === user?.id);
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [permission, askCamera] = useCameraPermissions();
  const place = useRef<{ at: Place; found: number } | null>(null);
  const camera = useRef<CameraView>(null);
  const { refreshing, onRefresh } = useRefresh(pull);

  useEffect(() => {
    void pull().catch(() => {});
  }, []);

  // The camera never stays on behind something else, and Back only closes it.
  useEffect(() => {
    if (phase !== "camera") return;
    const close = () => setPhase("idle");
    const front = AppState.addEventListener("change", (s) => s === "background" && close());
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => {
      front.remove();
      back.remove();
    };
  }, [phase]);

  async function begin() {
    if (!info) return;
    setProblem(null);
    setPhase("locating");
    try {
      const at = await exactPosition();
      if (at.mocked) reportFakeTry(at);
      const wrong = problemWithPlace(info, at);
      if (wrong) throw new Error(wrong);
      place.current = { at, found: Date.now() };
      if (!permission?.granted && !(await askCamera()).granted) {
        throw new Error("The camera is turned off for this app. Allow it in your phone's settings, then try again.");
      }
      setReady(false);
      setPhase("camera");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setPhase("idle");
    }
  }

  async function capture() {
    if (!camera.current || !place.current) return;
    if (Date.now() - place.current.found > PLACE_GOOD_FOR_MS) {
      setProblem("That took a while, so your location has to be found again. Tap Mark attendance.");
      setPhase("idle");
      return;
    }
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.7 });
      if (!photo?.uri) throw new Error("Couldn't take the photo. Try again.");
      setPhase("sending");
      const r = await markAttendance(place.current.at, photo.uri);
      if (r.state === "done") {
        toast(r.waiting ? `Marked at ${r.time}. The office will confirm it.` : `Attendance marked at ${r.time}.`);
        await pullCheckInInfo().catch(() => {});
      } else {
        toast("No internet. Saved on this phone; it is sent by itself.");
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong. Try again.");
    }
    setPhase("idle");
  }

  const today = info ? markedToday(info) : null;
  const waiting = pending.filter((p) => !p.error);

  return (
    <Page inTabs onRefresh={onRefresh} refreshing={refreshing}>
      <Title title="Attendance" subtitle="Your location is saved when you mark, take an order, make a delivery or record a visit. You are never followed in between." />

      {!info && (online ? <Loading /> : <Card><Txt tone="muted">Connect to the internet once to set this up on your phone.</Txt></Card>)}
      {info && !info.linked && (
        <Card>
          <Txt tone="muted">Your login isn&apos;t linked to a staff record yet. Ask the office.</Txt>
        </Card>
      )}

      {info?.linked && (
        <>
          {today ? (
            <Card>
              <Row style={{ alignItems: "flex-start" }}>
                <CircleCheck size={28} color={c.accent} />
                <View style={{ flex: 1 }}>
                  <Txt size={16} bold>
                    Marked at {today.time}
                  </Txt>
                  {today.place && <Txt tone="muted">{today.place}</Txt>}
                  {today.review === "waiting" && <Txt tone="muted">Waiting for the office to confirm it.</Txt>}
                  {today.review === "refused" && <Txt tone="muted">The office didn&apos;t accept it. Speak to them.</Txt>}
                </View>
              </Row>
            </Card>
          ) : waiting.length > 0 && phase !== "sending" ? (
            <Card>
              <Row style={{ alignItems: "flex-start" }}>
                <CloudOff size={24} color={c.muted} />
                <Txt style={{ flex: 1 }}>Saved on this phone. It is sent by itself when the internet is back, and the office then confirms it.</Txt>
              </Row>
            </Card>
          ) : phase === "camera" || phase === "sending" ? (
            <Card style={{ gap: 12 }}>
              {phase === "camera" ? (
                <View style={{ height: Math.min(400, Math.round(height * 0.42)), borderRadius: 14, overflow: "hidden", backgroundColor: "#000" }}>
                  <CameraView ref={camera} facing="front" mirror mode="picture" style={{ flex: 1 }} onCameraReady={() => setReady(true)} />
                </View>
              ) : (
                <Loading />
              )}
              <Button icon={Camera} onPress={capture} busy={phase === "sending"} disabled={!ready}>
                {phase === "sending" ? "Marking…" : "Take photo and mark attendance"}
              </Button>
              {phase === "camera" && (
                <Button kind="plain" small onPress={() => setPhase("idle")}>
                  Cancel
                </Button>
              )}
            </Card>
          ) : (
            <Card style={{ gap: 14 }}>
              <Txt tone="muted">
                {info.must_be_at_shop
                  ? `Be at ${info.places?.length === 1 ? info.places[0].name : "your shop"}, with location and camera allowed for this app.`
                  : "Mark when you start work, wherever you are. Your exact location and a photo are saved."}
              </Txt>
              <Button icon={MapPin} onPress={begin} busy={phase === "locating"}>
                {phase === "locating" ? "Finding your location…" : "Mark attendance"}
              </Button>
            </Card>
          )}

          {problem && <Banner icon={TriangleAlert}>{problem}</Banner>}

          {pending
            .filter((p) => p.error)
            .map((p) => (
              <View key={p.id} style={{ gap: 8 }}>
                <Banner icon={TriangleAlert} kind="late">
                  The attendance saved on this phone couldn&apos;t be sent: {p.error} Tell the office.
                </Banner>
                <Button small kind="outline" onPress={() => dismissCheckIn(p)}>
                  I&apos;ve told the office
                </Button>
              </View>
            ))}

          {shops && (
            <Button kind="plain" onPress={() => router.push("/shops")}>
              Save your shops&apos; locations
            </Button>
          )}
        </>
      )}
    </Page>
  );
}
