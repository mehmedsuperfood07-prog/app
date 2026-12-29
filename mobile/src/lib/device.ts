import * as Application from "expo-application";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";
import { read, write } from "@/lib/store";

export const newId = () => Crypto.randomUUID();

// This phone, for attendance. Android's own id for this app on this phone survives removing and
// installing the app again, so nobody becomes "another phone" by doing that. It is scrambled:
// the office only needs to know whether two are the same.
export async function deviceId(): Promise<string> {
  const saved = read<string>("device");
  if (saved) return saved;
  const android = Platform.OS === "android" ? Application.getAndroidId() : null;
  const id = android
    ? `android-${(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `mehmed:${android}`)).slice(0, 32)}`
    : newId();
  write("device", id);
  return id;
}
