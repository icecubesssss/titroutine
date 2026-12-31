// In-app guides: one short "how to use this" sheet per feature. The text lives in
// i18n under `Guide.items.<id>` (title, purpose, s1..sN, tip); this file only holds
// the order, the icons and how many steps each one has.
//
// When a feature's behaviour changes, update its guide text in the same change.

export const GUIDES = {
  home: { emoji: "🏠", steps: ["✅", "🐾", "🧭", "🍅"] },
  habits: { emoji: "🌱", steps: ["➕", "✅", "▶️", "🚫"] },
  streak: { emoji: "🔥", steps: ["🔥", "❄️", "🎁", "🏖️"] },
  tasks: { emoji: "📋", steps: ["➕", "👉", "🍅", "🎯"] },
  goals: { emoji: "🎯", steps: ["🖼️", "➕", "🗓️", "📈"] },
  pomodoro: { emoji: "🍅", steps: ["▶️", "☕", "🎧", "➖"] },
  shop: { emoji: "🛒", steps: ["🪙", "🎯", "👕", "🏅"] },
  visits: { emoji: "🏡", steps: ["🚪", "💞", "📋", "🔒"] },
  meditation: { emoji: "🪷", steps: ["⏱️", "🌬️", "📝", "🪙"] },
  health: { emoji: "⚖️", steps: ["📏", "⚖️", "📈", "🪙"] },
  sos: { emoji: "🛟", steps: ["📝", "📈", "🤝", "💬"] },
  analytics: { emoji: "📊", steps: ["🗓️", "🔥", "💪", "🟩"] },
  notifications: { emoji: "🔔", steps: ["📲", "⏰", "🏡", "🧩"] },
  chibi: { emoji: "🪄", steps: ["👕", "🎨", "💾"] },
} as const satisfies Record<string, { emoji: string; steps: readonly string[] }>;

export type GuideId = keyof typeof GUIDES;

export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[];

export function isGuideId(value: unknown): value is GuideId {
  return typeof value === "string" && value in GUIDES;
}
