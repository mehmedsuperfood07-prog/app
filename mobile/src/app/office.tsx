import { MonitorSmartphone } from "lucide-react-native";
import { Linking } from "react-native";
import { useProfile } from "@/lib/session";
import { Button, Empty } from "@/ui/kit";
import { Page } from "@/ui/page";
import { MainTitle } from "@/ui/shell";

// The office works on the website and in the ERP; this app is for the field.
export default function Office() {
  const user = useProfile();
  const admin = user?.role === "admin";
  return (
      <Page head={<MainTitle title="Office" />}>
        <Empty
          icon={MonitorSmartphone}
          title={admin ? "The office uses the website" : "Your work is in the ERP"}
          body={admin ? "This app is for salesmen, riders and business assistants. Open the website and sign in there with the same email and password." : "Open the ERP and sign in there with the same email and password."}
        >
          <Button onPress={() => void Linking.openURL(admin ? process.env.EXPO_PUBLIC_API_URL! : "https://erp.mehmedsuperfood.pk")}>{admin ? "Open the website" : "Open the ERP"}</Button>
        </Empty>
      </Page>
  );
}
