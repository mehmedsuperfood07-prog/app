import { useColorScheme } from "react-native";

// The order app's colours (app/globals.css): Mehmed's greens and neutrals. Red only for money
// that is late or something that went wrong.
const light = {
  background: "#f4f4f5",
  surface: "#ffffff",
  sunk: "#f4f4f5",
  text: "#18181b",
  muted: "#63636b",
  faint: "#a1a1aa",
  line: "#e4e4e7",
  border: "#d4d4d8",
  accent: "#1b7a3e",
  onAccent: "#ffffff",
  accentSoft: "#d7f0a2",
  onAccentSoft: "#1b3a12",
  accentTint: "#e8f2ec",
  strong: "#18181b",
  onStrong: "#ffffff",
  lateBack: "#fef2f2",
  late: "#b91c1c",
};
const dark: typeof light = {
  background: "#09090b",
  surface: "#18181b",
  sunk: "#27272a",
  text: "#fafafa",
  muted: "#a1a1aa",
  faint: "#71717a",
  line: "#27272a",
  border: "#3f3f46",
  accent: "#34a853",
  onAccent: "#052e12",
  accentSoft: "#17351f",
  onAccentSoft: "#86efac",
  accentTint: "#13251a",
  strong: "#f4f4f5",
  onStrong: "#18181b",
  lateBack: "#450a0a",
  late: "#fca5a5",
};

export type Colors = typeof light;
export const useColors = (): Colors => (useColorScheme() === "dark" ? dark : light);
