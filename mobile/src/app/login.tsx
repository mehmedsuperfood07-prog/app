import { Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { signIn, useSignedOutNotice } from "@/lib/session";
import { Banner, Button, Card, Field, Page, Txt } from "@/ui/kit";
import { TEST_COPY } from "@/ui/shell";
import { useColors } from "@/ui/theme";

export default function Login() {
  const c = useColors();
  const notice = useSignedOutNotice();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign in. Try again.");
      setBusy(false);
    }
  }

  return (
    <Page>
      <View style={{ alignItems: "center", paddingTop: 36, paddingBottom: 14, gap: 6 }}>
        <Image source={require("../../../public/brand/logo.png")} style={{ width: 190, height: 110 }} resizeMode="contain" accessibilityLabel="Mehmed" />
        <Txt size={20} bold>
          Mehmed Orders
        </Txt>
        {TEST_COPY && (
          <Txt size={13} bold tone="late">
            TEST COPY · not real orders
          </Txt>
        )}
      </View>
      <Card style={{ padding: 18, gap: 15 }}>
        <Txt size={17} bold>
          Sign in to your staff account
        </Txt>
        {(error ?? notice) && <Banner>{error ?? notice}</Banner>}
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" returnKeyType="next" />
        <View>
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit} />
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"} hitSlop={8} onPress={() => setShown(!shown)} style={{ position: "absolute", right: 12, bottom: 13 }}>
            {shown ? <EyeOff size={21} color={c.muted} /> : <Eye size={21} color={c.muted} />}
          </Pressable>
        </View>
        <Button onPress={submit} busy={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </Card>
    </Page>
  );
}
