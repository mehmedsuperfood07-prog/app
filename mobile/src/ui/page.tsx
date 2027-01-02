import { BlurTargetView } from "expo-blur";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef, type ReactElement, type ReactNode, type Ref } from "react";
import { Animated, KeyboardAvoidingView, Platform, RefreshControl, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, setFrontPage } from "@/ui/glass";
import { space, TOUCH, useColors } from "@/ui/theme";

// The menu bar that floats over the bottom of the main screens (ui/tab-bar.tsx).
export const TAB_BAR = 64;

// A screen. Its content runs the full height; what floats over it is glass: the back button, the
// search (which slides up to the top as the page scrolls), and the bar with the main button.
export function Page<T>({
  back,
  head,
  tools,
  children,
  list,
  footer,
  inTabs,
  onRefresh,
  refreshing = false,
  scroll,
}: {
  back?: ReactNode;
  head?: ReactNode; // the title and what belongs to it
  tools?: ReactNode; // search and filters
  children?: ReactNode;
  // A long list under the children, drawn as it is scrolled.
  list?: { data: T[]; keyOf: (item: T) => string; render: (item: T) => ReactElement; empty?: ReactElement | null };
  footer?: ReactNode;
  inTabs?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  scroll?: Ref<ScrollViewInstance>;
}) {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const target = useRef<ComponentRef<typeof View> | null>(null);
  useFocusEffect(useCallback(() => setFrontPage(target), []));
  const [headHeight, setHeadHeight] = useState(TOUCH);
  const [footHeight, setFootHeight] = useState(88);
  const [y] = useState(() => new Animated.Value(0));

  const top = edge.top + space.s;
  const start = top + (back ? TOUCH + space.m : 0);
  const slide = headHeight + space.m;
  const bottom = footer ? footHeight + space.l : inTabs ? TAB_BAR + space.s + space.l + edge.bottom : space.xl + edge.bottom;
  const shared = {
    style: { flex: 1, backgroundColor: c.canvas },
    keyboardShouldPersistTaps: "handled" as const,
    showsVerticalScrollIndicator: false,
    scrollEventThrottle: 16,
    onScroll: Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: Platform.OS !== "web" }),
    refreshControl: onRefresh && <RefreshControl refreshing={refreshing} onRefresh={onRefresh} progressViewOffset={start} colors={[c.accent]} progressBackgroundColor={c.surface} />,
  };
  const around = { paddingTop: start, paddingBottom: bottom, paddingHorizontal: space.m };
  const above = (
    <View style={{ gap: space.m }}>
      {head && <View onLayout={(e) => setHeadHeight(Math.round(e.nativeEvent.layout.height))}>{head}</View>}
      {tools && <View style={{ height: TOUCH }} />}
      {children}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"} style={{ flex: 1, backgroundColor: c.canvas }}>
      <View style={{ flex: 1 }}>
        <BlurTargetView ref={target} style={{ flex: 1 }}>
          {list ? (
            <Animated.FlatList
              {...shared}
              contentContainerStyle={[around, { gap: space.s }]}
              initialNumToRender={8}
              data={list.data as never[]}
              keyExtractor={(item: never) => list.keyOf(item)}
              renderItem={({ item }: { item: never }) => list.render(item)}
              ListHeaderComponent={<View style={{ marginBottom: space.s }}>{above}</View>}
              ListEmptyComponent={list.empty ?? undefined}
            />
          ) : (
            <Animated.ScrollView {...shared} ref={scroll as never} contentContainerStyle={around}>
              {above}
            </Animated.ScrollView>
          )}
        </BlurTargetView>

        {/* Behind the phone's clock once the page is scrolled, so the page never runs into it. */}
        <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, height: edge.top, pointerEvents: "none", opacity: y.interpolate({ inputRange: [0, space.s], outputRange: [0, 1], extrapolate: "clamp" }) }}>
          <Glass flat target={target} corner={0} style={{ flex: 1 }} />
        </Animated.View>
        {back && <View style={{ position: "absolute", top, left: space.m, right: space.m, flexDirection: "row" }}>{back}</View>}
        {tools && (
          <Animated.View
            style={{
              position: "absolute",
              top: start + slide,
              left: space.m,
              right: space.m,
              flexDirection: "row",
              gap: space.s,
              transform: [{ translateY: y.interpolate({ inputRange: [-1000, 0, slide], outputRange: [1000, 0, -slide], extrapolateRight: "clamp" }) }],
            }}
          >
            {tools}
          </Animated.View>
        )}
        {footer && (
          <View onLayout={(e) => setFootHeight(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", left: space.s, right: space.s, bottom: 0, paddingBottom: space.s + (inTabs ? 0 : edge.bottom) }}>
            <Glass target={target} style={{ padding: space.s }}>
              {footer}
            </Glass>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
