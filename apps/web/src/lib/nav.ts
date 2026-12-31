// Which features show in the navigation (left bar on a computer, "More" on a phone).
// The user picks them in Settings; saved in profiles.preferences.nav.

/** Features that can be hidden, with whether they show until the user decides. */
export const NAV_FEATURES = {
  goals: { emoji: "🎯", isDefault: true },
  meditation: { emoji: "🪷", isDefault: true },
  neighbor: { emoji: "🏡", isDefault: true },
  shop: { emoji: "🛒", isDefault: true },
  analytics: { emoji: "📊", isDefault: true },
  health: { emoji: "⚖️", isDefault: false },
  sos: { emoji: "🛟", isDefault: false },
  chibi: { emoji: "🪄", isDefault: false },
} as const;

export type NavFeature = keyof typeof NAV_FEATURES;
/** Only what the user changed; the rest follows the defaults. */
export type NavChoice = Partial<Record<NavFeature, boolean>>;

export const NAV_FEATURE_KEYS = Object.keys(NAV_FEATURES) as NavFeature[];

/** True unless the item is a feature the user hides (or that is hidden by default). */
export function isNavShown(key: string, choice: NavChoice | undefined): boolean {
  if (!Object.hasOwn(NAV_FEATURES, key)) return true;
  return choice?.[key as NavFeature] ?? NAV_FEATURES[key as NavFeature].isDefault;
}

/** Keeps known features with a true/false value, whatever was stored or sent. */
export function parseNavChoice(value: unknown): NavChoice {
  if (typeof value !== "object" || value === null) return {};
  const stored = value as Record<string, unknown>;
  return Object.fromEntries(NAV_FEATURE_KEYS.filter((k) => typeof stored[k] === "boolean").map((k) => [k, stored[k]]));
}
