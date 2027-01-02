import { BlurView } from "expo-blur";
import { useEffect, useState, useSyncExternalStore, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { radius, useColors, useDark } from "@/ui/theme";

// The glass of everything that floats over a page: menu bar, search, filters, sheets, messages.
// It blurs what is behind it (Android 12 and newer) and catches light along its edge. Older
// phones blur slowly, so there it is nearly solid instead. Main buttons are never glass.
const BLURS = Platform.OS === "web" || (Platform.OS === "android" && Number(Platform.Version) >= 31);

// Android must be told what lies behind the glass: the page in front (Page sets it).
export type BlurTarget = RefObject<ComponentRef<typeof View> | null>;
let front: BlurTarget | undefined;
const listeners = new Set<() => void>();
export function setFrontPage(target: BlurTarget): void {
  if (front === target) return;
  front = target;
  listeners.forEach((l) => l());
}
const useFrontPage = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => front,
    () => front,
  );

// expo-blur 58 forgets the strength each time it is given a page to blur, and falls back to a weak
// one that leaves the text behind readable. So the strength is sent once more, a hair different,
// after each new page.
function Blur({ behind, dark, corner }: { behind: BlurTarget; dark: boolean; corner: number }) {
  const [again, setAgain] = useState(0);
  useEffect(() => {
    const soon = setTimeout(() => setAgain((n) => n + 1), 60);
    return () => clearTimeout(soon);
  }, [behind]);
  return (
    <BlurView
      blurTarget={behind}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={again % 2 ? 40 : 39.9}
      blurReductionFactor={0.6}
      tint={dark ? "dark" : "light"}
      style={[StyleSheet.absoluteFill, { borderRadius: corner }]}
    />
  );
}

export function Glass({
  children,
  style,
  target,
  corner = radius.float,
  flat,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  target?: BlurTarget;
  corner?: number;
  flat?: boolean; // no lit edge: the strip behind the phone's clock
}) {
  const c = useColors();
  const dark = useDark();
  const page = useFrontPage();
  const behind = target ?? page;
  return (
    <View style={[{ borderRadius: corner, overflow: "hidden" }, style]}>
      {BLURS && behind && (
        <Blur behind={behind} dark={dark} corner={corner} />
      )}
      {/* Enough of the surface's own colour that text on it reads at 4.5:1 or better over anything.
          Green text is the exception: put it on a tint or a surface, never straight on the glass. */}
      <View style={[StyleSheet.absoluteFill, { pointerEvents: "none", backgroundColor: `rgba(${c.glass},${BLURS && behind ? 0.84 : 0.97})` }]} />
      {children}
      {!flat && (
        <>
          <View style={[StyleSheet.absoluteFill, { pointerEvents: "none", borderRadius: corner, borderWidth: 1, borderColor: c.edge }]} />
          <View
            style={[
              StyleSheet.absoluteFill,
              { pointerEvents: "none", margin: 1, borderRadius: Math.max(0, corner - 1), borderWidth: 1, borderColor: "transparent", borderTopColor: c.rim },
            ]}
          />
        </>
      )}
    </View>
  );
}
