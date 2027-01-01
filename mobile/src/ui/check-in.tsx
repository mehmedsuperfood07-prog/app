import { CameraView, useCameraPermissions } from "expo-camera";
import { Camera, CircleCheck, CloudOff, MapPin, Store, TriangleAlert, type LucideIcon } from "lucide-react-native";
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
import { Banner, Button, Card, Ico, Loading, Row, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { MainTitle } from "@/ui/shell";
import { radius, space, type Tone } from "@/ui/theme";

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

  const marking = phase === "camera" || phase === "sending";

  return (
    <Page inTabs={shops} onRefresh={onRefresh} refreshing={refreshing} head={<MainTitle title="Attendance" />}>
      {!info && (online ? <Loading /> : <Txt tone="secondary">Connect to the internet once to set this up on your phone.</Txt>)}
      {info && !info.linked && <Banner>Your login isn&apos;t linked to a staff record yet. Ask the office.</Banner>}

      {info?.linked && (
        <>
          {today ? (
            <State
              icon={CircleCheck}
              tone={today.review === "refused" ? "late" : "accent"}
              title={`Marked at ${today.time}`}
              body={[today.place, today.review === "waiting" && "Waiting for the office to confirm it.", today.review === "refused" && "The office didn't accept it. Speak to them."].filter(Boolean).join("\n")}
            />
          ) : waiting.length > 0 && phase !== "sending" ? (
            <State icon={CloudOff} tone="secondary" title="Saved on this phone" body="It is sent by itself when the internet is back, and the office then confirms it." />
          ) : marking ? (
            <View style={{ gap: space.m }}>
              {phase === "camera" ? (
                <View style={{ height: Math.min(400, Math.round(height * 0.45)), borderRadius: radius.card, overflow: "hidden", backgroundColor: "#000" }}>
                  <CameraView ref={camera} facing="front" mirror mode="picture" style={{ flex: 1 }} onCameraReady={() => setReady(true)} />
                </View>
              ) : (
                <Loading />
              )}
              <Button icon={Camera} onPress={capture} busy={phase === "sending"} disabled={!ready}>
                {phase === "sending" ? "Marking…" : "Take photo and mark attendance"}
              </Button>
              {phase === "camera" && (
                <Button kind="plain" onPress={() => setPhase("idle")}>
                  Cancel
                </Button>
              )}
            </View>
          ) : (
            <Card style={{ gap: space.l, paddingVertical: space.l }}>
              <View style={{ gap: space.s }}>
                <Txt kind="headline">Not marked today</Txt>
                <Txt tone="secondary">
                  {info.must_be_at_shop
                    ? `Be at ${info.places?.length === 1 ? info.places[0].name : "your shop"}, with location and camera allowed for this app.`
                    : "Mark when you start work, wherever you are."}
                </Txt>
              </View>
              <Button icon={MapPin} onPress={begin} busy={phase === "locating"}>
                {phase === "locating" ? "Finding your location…" : "Mark attendance"}
              </Button>
            </Card>
          )}

          {problem && (
            <Banner icon={TriangleAlert} kind="late">
              {problem}
            </Banner>
          )}

          {pending
            .filter((p) => p.error)
            .map((p) => (
              <View key={p.id} style={{ gap: space.s }}>
                <Banner icon={TriangleAlert} kind="late">
                  The attendance saved on this phone couldn&apos;t be sent: {p.error} Tell the office.
                </Banner>
                <Button kind="outline" onPress={() => dismissCheckIn(p)}>
                  I&apos;ve told the office
                </Button>
              </View>
            ))}

          {shops && !marking && (
            <Button kind="outline" icon={Store} onPress={() => router.push("/shops")}>
              Save your shops&apos; locations
            </Button>
          )}
          {!marking && (
            <Txt kind="caption" tone="secondary">
              Your exact location and a photo are saved when you mark. Your location is also saved when you take an order, make a delivery or record a visit. You are never followed in between.
            </Txt>
          )}
        </>
      )}
    </Page>
  );
}

function State({ icon, tone, title, body }: { icon: LucideIcon; tone: Tone; title: string; body: string }) {
  return (
    <Card>
      <Row style={{ alignItems: "flex-start", gap: space.m }}>
        <Ico of={icon} size={32} tone={tone} />
        <View style={{ flex: 1 }}>
          <Txt kind="headline">{title}</Txt>
          {body !== "" && <Txt tone="secondary">{body}</Txt>}
        </View>
      </Row>
    </Card>
  );
}
