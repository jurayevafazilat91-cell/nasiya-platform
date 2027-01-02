import type { DueState } from "@/lib/dashboard";

// The site's dark violet (app/globals.css @theme). The app is dark only, like the site.
export const color = {
  bg: "#0a090d",
  card: "#16151b",
  raised: "#211f29",
  line: "#2a2930",
  text: "#f5f4f8",
  soft: "#dcdae4",
  dim: "#a5a3ad",
  faint: "#8a8891",
  brand: "#6d40d2",
  brandSoft: "#b09bf0",
  brandPale: "#cfc2f7",
  up: "#35b88b",
  warn: "#f0a35e",
  down: "#f2696b",
} as const;

export const tone = {
  green: { text: "#7fe3bd", fill: "#35b88b26" },
  blue: { text: color.brandPale, fill: "#6d40d247" },
  pink: { text: "#ffb3ad", fill: "#bb152347" },
  amber: { text: "#ffd49b", fill: "#ffb95f26" },
  gray: { text: color.dim, fill: "#ffffff12" },
} as const;
export type Tone = keyof typeof tone;

// One colour per state everywhere, as on the site (due-state.tsx).
export const due: Record<DueState, { mark: string; onMark: string; sum: string; tone: Tone }> = {
  overdue: { mark: "#bb1523", onMark: "#ffffff", sum: "#ffb3ad", tone: "pink" },
  due: { mark: "#ffb95f", onMark: "#2b1a04", sum: "#ffb95f", tone: "amber" },
  upcoming: { mark: "#5d36f6", onMark: "#ffffff", sum: color.brandPale, tone: "blue" },
  paid: { mark: "#35b88b26", onMark: color.up, sum: color.up, tone: "green" },
};

export const gap = { screen: 16, card: 18 } as const;

// react-native-web has the CSS name of what React Native still calls experimental.
export const gradient = (css: string) => (process.env.EXPO_OS === "web" ? { backgroundImage: css } : { experimental_backgroundImage: css });
