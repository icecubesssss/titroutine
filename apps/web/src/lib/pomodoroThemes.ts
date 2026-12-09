// Pomotroid-inspired color themes for the Floating Pomodoro widget.
// Structured so Stage 2 Shop can unlock additional themes via Focus Tokens.

export type PomodoroThemeId = "cozy_cream" | "matcha" | "midnight" | "sakura";

export interface PomodoroTheme {
  id: PomodoroThemeId;
  name: string;
  swatch: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  surfaceBg: string;
  ringTrack: string;
  ringFocus: string;
  ringBreak: string;
  accentBg: string;
  accentText: string;
  pillBg: string;
  pillBorder: string;
}

export const POMODORO_THEMES: PomodoroTheme[] = [
  {
    id: "cozy_cream",
    name: "Cozy Cream",
    swatch: "#ea580c",
    cardBg: "bg-[#fdfaf6]",
    cardBorder: "border-[#ebdcc5]",
    textPrimary: "text-[#5c4033]",
    textMuted: "text-[#8b7355]",
    surfaceBg: "bg-[#f5ede0]",
    ringTrack: "#ebdcc5",
    ringFocus: "#ea580c",
    ringBreak: "#10b981",
    accentBg: "bg-orange-500 hover:bg-orange-600",
    accentText: "text-white",
    pillBg: "bg-[#fdfaf6]/95",
    pillBorder: "border-[#ebdcc5]",
  },
  {
    id: "matcha",
    name: "Matcha",
    swatch: "#15803d",
    cardBg: "bg-[#f4f8f3]",
    cardBorder: "border-[#cfe2cc]",
    textPrimary: "text-[#23422b]",
    textMuted: "text-[#527359]",
    surfaceBg: "bg-[#e5f0e3]",
    ringTrack: "#cfe2cc",
    ringFocus: "#16a34a",
    ringBreak: "#0ea5e9",
    accentBg: "bg-emerald-600 hover:bg-emerald-700",
    accentText: "text-white",
    pillBg: "bg-[#f4f8f3]/95",
    pillBorder: "border-[#cfe2cc]",
  },
  {
    id: "midnight",
    name: "Midnight",
    swatch: "#6366f1",
    cardBg: "bg-[#181c2a]",
    cardBorder: "border-[#2e354d]",
    textPrimary: "text-[#f1f5f9]",
    textMuted: "text-[#94a3b8]",
    surfaceBg: "bg-[#23293d]",
    ringTrack: "#2e354d",
    ringFocus: "#818cf8",
    ringBreak: "#34d399",
    accentBg: "bg-indigo-500 hover:bg-indigo-600",
    accentText: "text-white",
    pillBg: "bg-[#181c2a]/95",
    pillBorder: "border-[#2e354d]",
  },
  {
    id: "sakura",
    name: "Sakura",
    swatch: "#e11d48",
    cardBg: "bg-[#fff7f9]",
    cardBorder: "border-[#f6d5df]",
    textPrimary: "text-[#5f2438]",
    textMuted: "text-[#9c5a70]",
    surfaceBg: "bg-[#fcebf0]",
    ringTrack: "#f6d5df",
    ringFocus: "#e11d48",
    ringBreak: "#10b981",
    accentBg: "bg-rose-500 hover:bg-rose-600",
    accentText: "text-white",
    pillBg: "bg-[#fff7f9]/95",
    pillBorder: "border-[#f6d5df]",
  },
];

export function getPomodoroTheme(id: string | null | undefined): PomodoroTheme {
  return POMODORO_THEMES.find((t) => t.id === id) ?? POMODORO_THEMES[0]!;
}
