// Pomotroid-inspired color themes for the Floating Pomodoro widget.
// Free themes have `price: 0`; premium themes unlock via Focus Tokens in the Shop
// and are stored in `inventory.unlocked_items` as `pomodoro_theme:<id>`.

export type PomodoroThemeId =
  | "cozy_cream"
  | "matcha"
  | "midnight"
  | "sakura"
  | "nord"
  | "espresso"
  | "sunset"
  | "lavender";

export interface PomodoroTheme {
  id: PomodoroThemeId;
  name: string;
  description: string;
  /** Focus Token cost to unlock in the Shop (0 = free default). */
  price: number;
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

export function pomodoroThemeShopKey(id: PomodoroThemeId): string {
  return `pomodoro_theme:${id}`;
}

export function isPomodoroThemeUnlocked(
  theme: PomodoroTheme,
  unlockedItems: string[] = []
): boolean {
  if (theme.price <= 0) return true;
  return unlockedItems.includes(pomodoroThemeShopKey(theme.id));
}

export const POMODORO_THEMES: PomodoroTheme[] = [
  {
    id: "cozy_cream",
    name: "Cozy Cream",
    description: "Tông kem ấm áp mặc định",
    price: 0,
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
    description: "Xanh trà dịu mắt giúp thư giãn",
    price: 0,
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
    description: "Nền tối sâu cho phiên học đêm",
    price: 0,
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
    description: "Hồng phấn nhẹ nhàng mùa xuân",
    price: 0,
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
  // ── Unlockable Stage 2 Shop Themes (Focus Tokens) ─────────────────────────
  {
    id: "nord",
    name: "Nord Frost",
    description: "Xanh băng Bắc Âu sắc nét, ít mỏi mắt",
    price: 40,
    swatch: "#38bdf8",
    cardBg: "bg-[#242933]",
    cardBorder: "border-[#3b4252]",
    textPrimary: "text-[#eceff4]",
    textMuted: "text-[#9aa7bd]",
    surfaceBg: "bg-[#2e3440]",
    ringTrack: "#3b4252",
    ringFocus: "#88c0d0",
    ringBreak: "#a3be8c",
    accentBg: "bg-sky-500 hover:bg-sky-600",
    accentText: "text-white",
    pillBg: "bg-[#242933]/95",
    pillBorder: "border-[#3b4252]",
  },
  {
    id: "espresso",
    name: "Espresso",
    description: "Nâu cà phê rang đậm và ánh hổ phách",
    price: 60,
    swatch: "#d97706",
    cardBg: "bg-[#231915]",
    cardBorder: "border-[#433028]",
    textPrimary: "text-[#f8efe6]",
    textMuted: "text-[#bfa695]",
    surfaceBg: "bg-[#31231d]",
    ringTrack: "#433028",
    ringFocus: "#f59e0b",
    ringBreak: "#34d399",
    accentBg: "bg-amber-600 hover:bg-amber-700",
    accentText: "text-white",
    pillBg: "bg-[#231915]/95",
    pillBorder: "border-[#433028]",
  },
  {
    id: "sunset",
    name: "Sunset Glow",
    description: "Hoàng hôn cam đào rực rỡ ấm cúng",
    price: 80,
    swatch: "#f97316",
    cardBg: "bg-[#fff6ee]",
    cardBorder: "border-[#fbd5b5]",
    textPrimary: "text-[#632b16]",
    textMuted: "text-[#a45c3f]",
    surfaceBg: "bg-[#ffead8]",
    ringTrack: "#fbd5b5",
    ringFocus: "#f97316",
    ringBreak: "#14b8a6",
    accentBg: "bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600",
    accentText: "text-white",
    pillBg: "bg-[#fff6ee]/95",
    pillBorder: "border-[#fbd5b5]",
  },
  {
    id: "lavender",
    name: "Lavender Dusk",
    description: "Tím oải hương dịu êm lúc chạng vạng",
    price: 100,
    swatch: "#8b5cf6",
    cardBg: "bg-[#f8f5ff]",
    cardBorder: "border-[#dfd3fa]",
    textPrimary: "text-[#3d2966]",
    textMuted: "text-[#7861a3]",
    surfaceBg: "bg-[#eee7fc]",
    ringTrack: "#dfd3fa",
    ringFocus: "#8b5cf6",
    ringBreak: "#10b981",
    accentBg: "bg-violet-500 hover:bg-violet-600",
    accentText: "text-white",
    pillBg: "bg-[#f8f5ff]/95",
    pillBorder: "border-[#dfd3fa]",
  },
];

export const SHOP_POMODORO_THEMES = POMODORO_THEMES.filter((t) => t.price > 0);

export function getPomodoroTheme(id: string | null | undefined): PomodoroTheme {
  return POMODORO_THEMES.find((t) => t.id === id) ?? POMODORO_THEMES[0]!;
}
