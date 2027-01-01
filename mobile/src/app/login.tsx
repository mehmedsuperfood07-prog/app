import { Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import { Image, View } from "react-native";
import { signIn, useSignedOutNotice } from "@/lib/session";
import { Banner, Button, Field, IconButton, Title, Txt } from "@/ui/kit";
import { Page } from "@/ui/page";
import { TEST_COPY } from "@/ui/shell";
import { space } from "@/ui/theme";

export default function Login() {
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
    <Page
      head={
        <View style={{ paddingTop: space.xxl, gap: space.l }}>
          <Image source={require("../../../public/brand/logo.png")} style={{ width: 144, height: 84 }} resizeMode="contain" accessibilityLabel="Mehmed" />
          <View>
            {TEST_COPY && (
              <Txt kind="caption" bold tone="late">
                TEST COPY · not real orders
              </Txt>
            )}
            <Title title="Mehmed Orders" subtitle="Use your staff email and password." />
          </View>
        </View>
      }
    >
      {(error ?? notice) && <Banner kind={error ? "late" : "info"}>{error ?? notice}</Banner>}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" returnKeyType="next" />
      <View>
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit} />
        <View style={{ position: "absolute", right: 0, bottom: 0 }}>
          <IconButton icon={shown ? EyeOff : Eye} label={shown ? "Hide password" : "Show password"} onPress={() => setShown(!shown)} />
        </View>
      </View>
      <Button onPress={submit} busy={busy} style={{ marginTop: space.s }}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </Page>
  );
}
