// Dress-up catalogue for the companion. Outfits are pre-rendered sprite sheets
// (scripts/build-wardrobe.mjs); accessories are SVG drawn on top of the sprite
// (components/pet/CharacterAccessories.tsx). Names live in messages → Wardrobe.item_<id>.
//
// Storage reuses the inventory row: owned items are `wear:<id>` in unlocked_items,
// worn items are `wear_<slot>: <id>` in equipped_items. No migration needed.

import { CHARACTERS, CHARACTER_IDS, getCharacter } from "./characters";
import { OUTFIT_ANCHORS } from "./wardrobeAnchors";

/** One item per slot; items in different slots always stack. */
export const WEAR_SLOTS = [
  "outfit", "print", "bottom", "head", "hair", "ears", "face", "cheek", "neck", "charm",
] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

/** Shop tabs. Several slots can share a tab, e.g. a hat, a bow and headphones. */
export const WEAR_GROUPS = {
  outfit: ["outfit"],
  print: ["print"],
  bottom: ["bottom"],
  head: ["head", "hair", "ears"],
  face: ["face", "cheek"],
  neck: ["neck", "charm"],
} as const satisfies Record<string, readonly WearSlot[]>;
export type WearGroup = keyof typeof WEAR_GROUPS;

export interface Wearable {
  id: string;
  slot: WearSlot;
  /** Coins. */
  price: number;
  /** Drawn from scratch; only sold once the art exists for every character. */
  drawn?: boolean;
  /** Hoodie with its own print; a `<id>-plain` sheet exists for wearing another print. */
  printed?: boolean;
}

const CATALOGUE = [
  // Drawn from scratch (scripts/gen-outfit-art.mjs) — these replace the hoodie.
  { id: "aodai", slot: "outfit", price: 200, drawn: true },
  { id: "party", slot: "outfit", price: 200, drawn: true },
  { id: "school", slot: "outfit", price: 150, drawn: true },
  { id: "knit", slot: "outfit", price: 150, drawn: true },
  { id: "pajama", slot: "outfit", price: 120, drawn: true },
  // Recoloured hoodies.
  { id: "mint", slot: "outfit", price: 60 },
  { id: "sakura", slot: "outfit", price: 80, printed: true },
  { id: "ocean", slot: "outfit", price: 80, printed: true },
  { id: "choco", slot: "outfit", price: 80, printed: true },
  { id: "lavender", slot: "outfit", price: 100, printed: true },
  { id: "strawberry", slot: "outfit", price: 120, printed: true },
  { id: "galaxy", slot: "outfit", price: 150, printed: true },
  // Layers over any hoodie.
  { id: "print_dot", slot: "print", price: 30 },
  { id: "print_stripe", slot: "print", price: 30 },
  { id: "print_heart", slot: "print", price: 40 },
  { id: "print_star", slot: "print", price: 40 },
  { id: "pants_denim", slot: "bottom", price: 40 },
  { id: "pants_cream", slot: "bottom", price: 40 },
  { id: "pants_olive", slot: "bottom", price: 40 },
  { id: "pants_rose", slot: "bottom", price: 50 },
  { id: "pants_wine", slot: "bottom", price: 50 },
  { id: "pants_lilac", slot: "bottom", price: 50 },
  { id: "bow", slot: "hair", price: 30 },
  { id: "beret", slot: "head", price: 40 },
  { id: "flower_crown", slot: "head", price: 50 },
  { id: "santa_hat", slot: "head", price: 60 },
  { id: "headphones", slot: "ears", price: 70 },
  { id: "crown", slot: "head", price: 120 },
  { id: "blush", slot: "cheek", price: 20 },
  { id: "sunglasses", slot: "face", price: 50 },
  { id: "heart_glasses", slot: "face", price: 60 },
  { id: "bow_tie", slot: "charm", price: 30 },
  { id: "bell", slot: "charm", price: 40 },
  { id: "scarf", slot: "neck", price: 50 },
  { id: "pearls", slot: "neck", price: 80 },
] as const satisfies readonly Wearable[];

export type WearableId = (typeof CATALOGUE)[number]["id"];

/** What the shop sells. An outfit still waiting for its art stays hidden. */
export const WEARABLES: readonly (Wearable & { id: WearableId })[] = CATALOGUE.filter(
  (w) => !("drawn" in w) || CHARACTER_IDS.every((id) => CHARACTERS[id].outfits || OUTFIT_ANCHORS[id][w.id])
);

/** What a companion has on, one item per slot. */
export type Worn = Partial<Record<WearSlot, WearableId>>;

/** Slots to change: an item to put on, or null to take off. */
export type LookChange = Partial<Record<WearSlot, WearableId | null>>;

export const wearShopKey = (id: string) => `wear:${id}`;
export const wearSlotKey = (slot: WearSlot) => `wear_${slot}`;

export function findWearable(id: string | null | undefined) {
  return WEARABLES.find((w) => w.id === id);
}

/** A dress or uniform replaces hoodie and shorts, so prints and pants don't show with it. */
export function isFullBody(outfit: string | null | undefined): boolean {
  return !!findWearable(outfit)?.drawn;
}

/** Sprite layers for a look, bottom first. Names match the files in `<id>/wear/`. */
export function spriteLayers(characterId: string | null | undefined, worn: Worn | undefined): string[] {
  const { outfits } = getCharacter(characterId);
  if (outfits) return [worn?.outfit && outfits.includes(worn.outfit) ? worn.outfit : "base"];
  const outfit = findWearable(worn?.outfit);
  if (outfit?.drawn) return [outfit.id];
  const base = outfit ? (outfit.printed && worn?.print ? `${outfit.id}-plain` : outfit.id) : "base";
  return [base, worn?.bottom, worn?.print].filter((l): l is string => !!l);
}

/**
 * Read the worn items out of `inventory.equipped_items`, ignoring anything unknown.
 * Items go by their own slot, not the key's: bows, headphones, blush, bow ties and
 * bells used to be saved under head / face / neck.
 */
export function wornFrom(equipped: Record<string, string> | null | undefined): Worn {
  const worn: Worn = {};
  for (const slot of WEAR_SLOTS) {
    const item = findWearable(equipped?.[wearSlotKey(slot)]);
    if (item) worn[item.slot] ??= item.id;
  }
  return worn;
}

/** `equipped_items` with the clothes replaced by `worn`; everything else is kept. */
export function withWorn(equipped: Record<string, string> | null | undefined, worn: Worn): Record<string, string> {
  const next = { ...equipped };
  for (const slot of WEAR_SLOTS) {
    const id = worn[slot];
    if (id) next[wearSlotKey(slot)] = id;
    else delete next[wearSlotKey(slot)];
  }
  return next;
}
