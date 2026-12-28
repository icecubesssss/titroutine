// Dress-up catalogue for the companion. Outfits are pre-rendered sprite sheets
// (scripts/build-wardrobe.mjs); accessories are SVG drawn on top of the sprite
// (components/pet/CharacterAccessories.tsx). Names live in messages → Wardrobe.item_<id>.
//
// Storage reuses the inventory row: owned items are `wear:<id>` in unlocked_items,
// worn items are `wear_<slot>: <id>` in equipped_items. No migration needed.

import { OUTFIT_ANCHORS } from "./wardrobeAnchors";

export const WEAR_SLOTS = ["outfit", "head", "face", "neck"] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

export interface Wearable {
  id: string;
  slot: WearSlot;
  /** Coins. */
  price: number;
  /** Drawn from scratch; only sold once the art exists for every character. */
  drawn?: boolean;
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
  { id: "sakura", slot: "outfit", price: 80 },
  { id: "ocean", slot: "outfit", price: 80 },
  { id: "choco", slot: "outfit", price: 80 },
  { id: "lavender", slot: "outfit", price: 100 },
  { id: "strawberry", slot: "outfit", price: 120 },
  { id: "galaxy", slot: "outfit", price: 150 },
  { id: "bow", slot: "head", price: 30 },
  { id: "beret", slot: "head", price: 40 },
  { id: "flower_crown", slot: "head", price: 50 },
  { id: "santa_hat", slot: "head", price: 60 },
  { id: "headphones", slot: "head", price: 70 },
  { id: "crown", slot: "head", price: 120 },
  { id: "blush", slot: "face", price: 20 },
  { id: "sunglasses", slot: "face", price: 50 },
  { id: "heart_glasses", slot: "face", price: 60 },
  { id: "bow_tie", slot: "neck", price: 30 },
  { id: "bell", slot: "neck", price: 40 },
  { id: "scarf", slot: "neck", price: 50 },
  { id: "pearls", slot: "neck", price: 80 },
] as const satisfies readonly Wearable[];

export type WearableId = (typeof CATALOGUE)[number]["id"];

/** What the shop sells. An outfit still waiting for its art stays hidden. */
export const WEARABLES: readonly (Wearable & { id: WearableId })[] = CATALOGUE.filter(
  (w) => !("drawn" in w) || Object.values(OUTFIT_ANCHORS).every((outfits) => outfits[w.id])
);

/** What a companion has on, one item per slot. */
export type Worn = Partial<Record<WearSlot, WearableId>>;

export const wearShopKey = (id: string) => `wear:${id}`;
export const wearSlotKey = (slot: WearSlot) => `wear_${slot}`;

export function findWearable(id: string | null | undefined) {
  return WEARABLES.find((w) => w.id === id);
}

export function isWearSlot(value: unknown): value is WearSlot {
  return WEAR_SLOTS.includes(value as WearSlot);
}

/** Read the worn items out of `inventory.equipped_items`, ignoring anything unknown. */
export function wornFrom(equipped: Record<string, string> | null | undefined): Worn {
  const worn: Worn = {};
  for (const slot of WEAR_SLOTS) {
    const item = findWearable(equipped?.[wearSlotKey(slot)]);
    if (item?.slot === slot) worn[slot] = item.id;
  }
  return worn;
}
