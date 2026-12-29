import { CalendarCheck, Footprints, Receipt, Store } from "lucide-react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Header } from "@/ui/shell";
import { useColors } from "@/ui/theme";

export default function SalesmanTabs() {
  const c = useColors();
  const edge = useSafeAreaInsets();
  return (
    <>
      <Header title="Sales" />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: c.accent,
          tabBarInactiveTintColor: c.muted,
          tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line, height: 64 + edge.bottom, paddingTop: 5 },
          tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
          tabBarHideOnKeyboard: true,
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Clients", tabBarIcon: ({ color }) => <Store size={22} color={color as string} /> }} />
        <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: ({ color }) => <Receipt size={22} color={color as string} /> }} />
        <Tabs.Screen name="attendance" options={{ title: "Attendance", tabBarIcon: ({ color }) => <CalendarCheck size={22} color={color as string} /> }} />
        <Tabs.Screen name="prospects" options={{ title: "Prospects", tabBarIcon: ({ color }) => <Footprints size={22} color={color as string} /> }} />
      </Tabs>
    </>
  );
}
