// Companion characters — the single place that knows which sprite sheet belongs
// to which character + action. Adding a new character (e.g. Tiger Boy) means
// dropping sheets into `public/assets/characters/<id>/` and adding one entry to
// CHARACTERS; no component needs to change, and the user can swap with one tap.
//
// Sheet convention: logical frame 563.2 × 768, laid out left-to-right then
// top-to-bottom. idle/working are 5 × 2, wave is 2 × 1. The shipped files are
// `<id>/wear/<action>_<outfit>.webp`, generated from the raw `art/characters/<id>/<action>.png`
// art by scripts/build-wardrobe.mjs (which also cleans and re-centres frames).
// Duo sheets (two characters drawn in one image) set `duo: true` so the renderer
// knows not to also draw a partner sprite next to it. None exist yet — co-op
// falls back to both companions playing a solo action in sync (see lib/coop.ts).

/** Registry keys. Persisted in `profiles.character_id`. */
export type CharacterId = "pandagirl" | "tigerboy" | "catgirl" | "lionboy";

export const DEFAULT_CHARACTER_ID: CharacterId = "pandagirl";

/**
 * Every action a character sheet can provide. Solo actions render one character;
 * `duo_*` actions are single sheets containing BOTH characters, used by the
 * neighbour co-op interactions.
 */
export type CharacterAction =
  // solo
  | "idle"
  | "working"
  | "walk"
  | "sit"
  | "wave"
  | "sleep"
  // duo (co-op with a visiting neighbour)
  | "duo_greet"
  | "duo_study"
  | "duo_sleep"
  | "duo_play"
  | "duo_hug"
  | "duo_kiss"
  | "duo_hold_hands";

export interface SpriteSheetConfig {
  spriteUrl: string;
  /** The same sheet in another outfit (an "outfit" id from lib/wardrobe.ts). */
  outfitUrl?: (outfit: string) => string;
  frameWidth: number;
  frameHeight: number;
  cols: number;
  rows: number;
  /** Defaults to cols × rows. Set lower when the last cells of the sheet are blank. */
  totalFrames?: number;
  fps?: number;
  /** Sheet already contains both characters — don't render a partner sprite. */
  duo?: boolean;
}

export interface CharacterConfig {
  id: CharacterId;
  /** Fallback companion name when the user hasn't renamed it. */
  defaultName: string;
  emoji: string;
  /** Base scale for a solo sprite in the pet room. */
  defaultScale: number;
  /** Duo sheets fit two characters in one frame, so they need a larger scale. */
  duoScale: number;
  /**
   * False while the sprite sheets haven't been drawn yet — the picker shows the
   * character as "coming soon" and the server refuses to switch to it.
   */
  available: boolean;
  /** Set when only these outfits are drawn besides the original clothes: no recolours, prints or pants. */
  outfits?: readonly string[];
  /** Action used whenever the requested one has no sheet. */
  fallbackAction: CharacterAction;
  actions: Partial<Record<CharacterAction, SpriteSheetConfig>>;
}

/**
 * Standard sheet geometry — one place to change if the export size ever moves.
 * Frame height is 768 everywhere; only the width varies between art batches, so
 * each sheet below passes its own `frameWidth`/`cols` when it differs.
 */
const SHEET_H = 1536;
const COLS = 5;
const ROWS = 2;
const FRAME_H = SHEET_H / ROWS; // 768
const FRAME_W = 2816 / COLS; // 563.2

const wearUrl = (id: CharacterId, action: CharacterAction, outfit: string) =>
  `/assets/characters/${id}/wear/${action}_${outfit}.webp`;

/** Build a standard-geometry sheet config from a character folder + action name. */
function sheet(
  characterId: CharacterId,
  action: CharacterAction,
  overrides: Partial<SpriteSheetConfig> = {}
): SpriteSheetConfig {
  return {
    spriteUrl: wearUrl(characterId, action, "base"),
    outfitUrl: (outfit) => wearUrl(characterId, action, outfit),
    frameWidth: FRAME_W,
    frameHeight: FRAME_H,
    cols: COLS,
    rows: ROWS,
    fps: 6,
    ...overrides,
  };
}

/** A two-frame wave loop (arm raised → arm down), cut from the greeting art. */
function waveSheet(characterId: CharacterId): SpriteSheetConfig {
  return sheet(characterId, "wave", {
    cols: 2,
    rows: 1,
    totalFrames: 2,
    fps: 3,
  });
}

export const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  pandagirl: {
    id: "pandagirl",
    defaultName: "Panda Girl",
    emoji: "🐼",
    defaultScale: 0.16,
    duoScale: 0.26,
    available: true,
    fallbackAction: "idle",
    actions: {
      idle: sheet("pandagirl", "idle"),
      working: sheet("pandagirl", "working"),
      wave: waveSheet("pandagirl"),
      // Sheets still to be drawn (see the asset list). Uncomment as they land:
      // walk: sheet("pandagirl", "walk_side"),
      // sit: sheet("pandagirl", "sit_floor"),
      // duo_sleep: sheet("pandagirl", "duo_sleep", { duo: true, fps: 4 }),
      // duo_hug: sheet("pandagirl", "duo_hug", { duo: true }),
      // duo_kiss: sheet("pandagirl", "duo_kiss", { duo: true }),
      // duo_hold_hands: sheet("pandagirl", "duo_hold_hands", { duo: true }),
    },
  },
  tigerboy: {
    id: "tigerboy",
    defaultName: "Tiger Boy",
    emoji: "🐯",
    defaultScale: 0.16,
    duoScale: 0.26,
    available: true,
    fallbackAction: "idle",
    actions: {
      idle: sheet("tigerboy", "idle"),
      working: sheet("tigerboy", "working"),
      wave: waveSheet("tigerboy"),
    },
  },
  catgirl: {
    id: "catgirl",
    defaultName: "Cat Girl",
    emoji: "🐱",
    defaultScale: 0.16,
    duoScale: 0.26,
    available: true,
    outfits: ["aodai"],
    fallbackAction: "idle",
    actions: {
      idle: sheet("catgirl", "idle"),
      working: sheet("catgirl", "working"),
      wave: waveSheet("catgirl"),
    },
  },
  lionboy: {
    id: "lionboy",
    defaultName: "Lion Boy",
    emoji: "🦁",
    defaultScale: 0.16,
    duoScale: 0.26,
    available: true,
    outfits: ["aodai"],
    fallbackAction: "idle",
    actions: {
      idle: sheet("lionboy", "idle"),
      working: sheet("lionboy", "working"),
      wave: waveSheet("lionboy"),
    },
  },
};

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && value in CHARACTERS;
}

/** Never throws — unknown/legacy values fall back to the default character. */
export function getCharacter(id: string | null | undefined): CharacterConfig {
  return isCharacterId(id) ? CHARACTERS[id] : CHARACTERS[DEFAULT_CHARACTER_ID];
}

/**
 * Whether this character actually has a sheet drawn for the action — i.e. whether
 * `resolveSheet` would return the real thing rather than the idle fallback. Lets
 * callers skip an animation instead of playing a silent no-op.
 */
export function hasSheet(id: string | null | undefined, action: CharacterAction): boolean {
  return Boolean(getCharacter(id).actions[action]);
}

/**
 * Resolve the sheet for an action, falling back to the character's idle sheet so
 * a missing asset degrades to a still-animating companion instead of a hole.
 */
export function resolveSheet(
  id: string | null | undefined,
  action: CharacterAction
): { sheet: SpriteSheetConfig; characterId: CharacterId; resolvedAction: CharacterAction } | null {
  const character = getCharacter(id);
  const direct = character.actions[action];
  if (direct) return { sheet: direct, characterId: character.id, resolvedAction: action };

  const fallback = character.actions[character.fallbackAction];
  if (fallback) return { sheet: fallback, characterId: character.id, resolvedAction: character.fallbackAction };

  // Character has no drawn sheets at all (e.g. Tiger Boy before its assets land).
  const base = CHARACTERS[DEFAULT_CHARACTER_ID];
  const baseAction = base.actions[action] ? action : base.fallbackAction;
  const baseSheet = base.actions[baseAction];
  return baseSheet ? { sheet: baseSheet, characterId: base.id, resolvedAction: baseAction } : null;
}

/** The companion's display name: the user's custom name, else the default. */
export function characterDisplayName(
  id: string | null | undefined,
  customName?: string | null
): string {
  const trimmed = customName?.trim();
  return trimmed ? trimmed : getCharacter(id).defaultName;
}

export const CHARACTER_NAME_MAX_LENGTH = 24;

/** Shared by the rename form and the server action so both agree on what's valid. */
export function normalizeCharacterName(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null; // empty = reset to the character's default name
  return trimmed.slice(0, CHARACTER_NAME_MAX_LENGTH);
}
