import { useColorScheme } from "react-native";

// The app's design tokens. Screens use these names, never a colour code or a loose number.
//
// Colours, 60-30-10: neutrals (`canvas`, then `surface`), and one accent, Mehmed's green, kept for
// the main button, what is chosen or under way, and key figures. Red (`late`) is only for money
// that is late or something that went wrong.
const light = {
  canvas: "#f4f4f5", // the page
  surface: "#ffffff", // cards and fields
  sunk: "#ececee", // quiet buttons, and things lying inside a card
  text: "#18181b",
  secondary: "#52525b",
  border: "#dcdce0",
  accent: "#1b7a3e",
  onAccent: "#ffffff",
  accentTint: "#e3f0e8", // behind what is chosen or under way
  late: "#b91c1c",
  lateTint: "#fdecec",
  glass: "255,255,255",
  rim: "rgba(255,255,255,0.95)", // the light caught by a glass edge
  edge: "rgba(24,24,27,0.10)",
  scrim: "rgba(0,0,0,0.40)",
};
const dark: typeof light = {
  canvas: "#0c0c0e",
  surface: "#1a1a1d",
  sunk: "#2a2a2e",
  text: "#fafafa",
  secondary: "#b4b4bd",
  border: "#323238",
  accent: "#45b868",
  onAccent: "#04240f",
  accentTint: "#17301f",
  late: "#fca5a5",
  lateTint: "#3d1414",
  glass: "30,30,34",
  rim: "rgba(255,255,255,0.22)",
  edge: "rgba(255,255,255,0.10)",
  scrim: "rgba(0,0,0,0.60)",
};
export type Colors = typeof light;
export type Tone = "text" | "secondary" | "accent" | "late" | "onAccent";
export const useDark = () => useColorScheme() === "dark";
export const useColors = (): Colors => (useDark() ? dark : light);

// Spacing, on an 8-point grid: `s` inside a group, `m` between groups and at the screen's edge,
// `l` and up between sections.
export const space = { s: 8, m: 16, l: 24, xl: 32, xxl: 48 } as const;

// Corners fit inside each other: a shape inside another has the outer radius less the gap.
export const radius = { card: 16, float: 32, floatInner: 24, full: 999 } as const;

// Nothing to tap is smaller than this (the least is 44).
export const TOUCH = 48;

// Four text styles in two weights.
export const type = {
  title: { fontSize: 28, lineHeight: 36, fontWeight: "700" },
  headline: { fontSize: 20, lineHeight: 28, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
} as const;
export type Kind = keyof typeof type;
