import { CalendarCheck, Footprints, Receipt, Store } from "lucide-react-native";
import { Tabs } from "expo-router";
import { useWaiting } from "@/ui/shell";
import { TabBar } from "@/ui/tab-bar";

export default function SalesmanTabs() {
  const { orders, checkIns, visits } = useWaiting();
  const tabs = [
    { name: "index", label: "Clients", icon: Store },
    { name: "orders", label: "Orders", icon: Receipt, waiting: orders },
    { name: "attendance", label: "Attendance", icon: CalendarCheck, waiting: checkIns },
    { name: "prospects", label: "Prospects", icon: Footprints, waiting: visits },
  ];
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        <TabBar tabs={tabs} active={state.routes[state.index].name} onPick={(name) => navigateToTab(state.routes.find((r) => r.name === name)!.key)} />
      )}
    >
      {tabs.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
