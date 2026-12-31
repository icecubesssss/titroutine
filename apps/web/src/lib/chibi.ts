// Chibi studio catalog + prompt builder, shared by the UI and /api/chibi/generate.
//
// Outfits come from the original character cards of AI Pose Gallery
// (https://github.com/anhao/ai-pose-gallery-zh, MIT © 2026 Anhao). Images are
// loaded from the gallery itself, not copied here. Some poses also link a drawing
// mannequin from its "standard" pose series (© ギア @giaaibusi) as a limb-placement
// reference; the gallery's adult series are deliberately not used.
//
// Display names live in i18n under `Chibi.*`; `prompt` text is always English.

const GALLERY_ORIGIN = "https://ai-pose-gallery.anhao.app";

export const GALLERY_REPO_URL = "https://github.com/anhao/ai-pose-gallery-zh";

export interface ChibiOutfit {
  id: string;
  /** Gallery character card, sent to the model as the outfit reference. */
  cardId?: string;
  emoji: string;
  prompt: string;
}

export const CHIBI_OUTFITS = [
  { id: "tiger", emoji: "🐯", prompt: "an orange tiger-stripe hoodie with a tiger-ear hood worn up, black shorts and white sneakers" },
  { id: "panda", emoji: "🐼", prompt: "a black and white panda hoodie with a panda-ear hood worn up, soft grey joggers and white sneakers" },
  { id: "cat", emoji: "🐱", prompt: "a taupe tabby-cat hoodie with pointed pink-lined cat ears on the hood worn up, dark brown shorts and white sneakers" },
  { id: "lion", emoji: "🦁", prompt: "a golden lion hoodie with a fluffy brown mane around the hood worn up, charcoal shorts and white sneakers" },
  { id: "trench", cardId: "char_003", emoji: "🧥", prompt: "a khaki camel double-breasted trench coat, burgundy turtleneck, charcoal trousers and brown loafers" },
  { id: "shearling", cardId: "char_885", emoji: "🧸", prompt: "a deep brown shearling coat, cream crewneck top, camel wide-leg wool trousers and suede Chelsea boots" },
  { id: "tech", cardId: "char_745", emoji: "🎒", prompt: "a charcoal multi-pocket tech jacket, military green hooded layer, charcoal cargo pants and chunky boots" },
  { id: "tunic", cardId: "char_641", emoji: "🖌️", prompt: "a moon-white ink-wash mandarin collar tunic with frog buttons, ink gray wide trousers and black ankle boots" },
  { id: "butler", cardId: "char_839", emoji: "🎩", prompt: "a black and gold embroidered tailcoat, crimson vest, white shirt with lace cravat and black trousers" },
  { id: "astral", cardId: "char_840", emoji: "🌠", prompt: "a moon-white star-patterned long coat, midnight blue high-collar top, silver belts, dark trousers and black boots" },
  { id: "mage", cardId: "char_010", emoji: "🔮", prompt: "a midnight blue gold-embroidered star cape, ivory ruffled shirt, knee-length navy star-patterned skirt, tights and boots" },
  { id: "xianxia", cardId: "char_097", emoji: "🗡️", prompt: "a moon-white and pale blue layered cross-collar robe with wide sleeves, sky-blue sash and white boots" },
  { id: "hanfu", cardId: "char_059", emoji: "🎋", prompt: "a bamboo green long outer robe, pearl-edged shawl and long white pleated skirt" },
  { id: "mamian", cardId: "char_006", emoji: "🪭", prompt: "a moon-white mandarin collar shirt, long indigo gold-woven Mamian skirt and embroidered shoes" },
  { id: "knit", cardId: "char_889", emoji: "🧣", prompt: "a long oatmeal knit dress, oversized caramel plaid scarf and dark brown Mary Janes" },
  { id: "coat", cardId: "char_036", emoji: "🍂", prompt: "a long oatmeal cashmere coat with a brown belt, coffee-colored knit midi dress and brown boots" },
  { id: "cardigan", cardId: "char_015", emoji: "💜", prompt: "a taro purple mohair cardigan buttoned over a white tee, light blue flare jeans and white ankle boots" },
] as const satisfies readonly ChibiOutfit[];

export interface ChibiPose {
  id: string;
  /** Gallery mannequin, sent to the model as the pose reference. */
  cardId?: string;
  emoji: string;
  prompt: string;
}

export const CHIBI_POSES = [
  { id: "wave", emoji: "👋", prompt: "standing and waving hello with one raised hand" },
  { id: "cheer", cardId: "full_single_P030_front", emoji: "🙌", prompt: "on tiptoe with both arms raised in a victory V" },
  { id: "hips", cardId: "full_single_P018_front", emoji: "🦸", prompt: "standing proudly with both hands on hips" },
  { id: "jump", emoji: "🤸", prompt: "jumping in mid-air with knees bent, full of energy" },
  { id: "crouch", cardId: "full_single_P063_front", emoji: "🫶", prompt: "crouching with chin resting on both hands" },
  { id: "hug", emoji: "🧎", prompt: "sitting on the floor hugging the knees" },
  { id: "study", emoji: "📚", prompt: "sitting at a tiny wooden desk writing in a notebook" },
  { id: "read", emoji: "📖", prompt: "sitting cross-legged reading an open book" },
  { id: "meditate", emoji: "🧘", prompt: "meditating cross-legged with eyes closed and hands on knees" },
  { id: "walk", emoji: "🚶", prompt: "walking briskly with a small backpack" },
  { id: "drink", emoji: "🥤", prompt: "holding a glass of water with both hands" },
  { id: "stretch", cardId: "full_single_P019_front", emoji: "🙆", prompt: "stretching tall with both arms overhead and fingers linked, eyes squeezed shut" },
  { id: "kick", cardId: "full_single_P024_front", emoji: "💃", prompt: "standing on one leg with the other foot kicked up playfully behind" },
  { id: "lookBack", emoji: "👀", prompt: "seen from behind, turning the head to look back over the shoulder with a smile" },
  { id: "kneel", cardId: "full_single_P033_front", emoji: "🥷", prompt: "kneeling on one knee with a hand on the raised knee, like a hero landing" },
  { id: "lounge", cardId: "full_single_P050_front", emoji: "🛋️", prompt: "lounging on one side with the head propped on a hand, relaxed" },
  { id: "belly", emoji: "🎧", prompt: "lying on the tummy with feet kicked up, listening to music on big headphones" },
  { id: "laptop", emoji: "💻", prompt: "sitting cross-legged typing on a laptop next to a coffee mug" },
  { id: "overtime", emoji: "🫠", prompt: "slumped face-down over a tiny office desk covered in papers, comically exhausted" },
  { id: "sleep", emoji: "😴", prompt: "sleeping curled up on a pillow under a small blanket" },
] as const satisfies readonly ChibiPose[];

/** Poses for two characters: A is the main design, B the partner. */
export const CHIBI_DUO_POSES = [
  { id: "hug", emoji: "🤗", prompt: "hugging each other tightly, cheeks squished together" },
  { id: "backHug", emoji: "🫂", prompt: "B hugging A from behind, chin resting on A's shoulder, both smiling" },
  { id: "holdHands", emoji: "🤝", prompt: "walking side by side holding hands and looking at each other" },
  { id: "cheekKiss", emoji: "😚", prompt: "B on tiptoe giving A a kiss on the cheek, A blushing" },
  { id: "kiss", emoji: "💋", prompt: "sharing a sweet kiss with eyes closed and small hearts above them" },
  { id: "shoulder", emoji: "🌙", prompt: "sitting side by side, B asleep on A's shoulder under a shared blanket" },
  { id: "videoCall", emoji: "📱", prompt: "in two separate cozy bubbles side by side, each holding a phone on a video call with the other, linked by a dotted line of hearts" },
  { id: "reunion", emoji: "✈️", prompt: "reuniting after a long time apart, B leaping into A's arms next to a small suitcase" },
  { id: "dance", emoji: "🎶", prompt: "slow dancing together, one hand held and foreheads touching" },
  { id: "study", emoji: "📚", prompt: "studying together at one small desk, sharing a pair of earphones" },
] as const;

export const CHIBI_EXPRESSIONS = [
  { id: "happy", emoji: "😊", prompt: "a bright happy smile" },
  { id: "determined", emoji: "😤", prompt: "a determined, fired-up look" },
  { id: "sleepy", emoji: "🥱", prompt: "a sleepy yawning face" },
  { id: "shy", emoji: "☺️", prompt: "a shy smile with rosy cheeks" },
  { id: "proud", emoji: "😎", prompt: "a smug, proud grin" },
  { id: "teary", emoji: "🥹", prompt: "touched, with big teary eyes" },
] as const;

export const CHIBI_HAIRS = [
  { id: "messy", prompt: "short messy hair" },
  { id: "bob", prompt: "a rounded chin-length bob with bangs" },
  { id: "long", prompt: "long straight hair with bangs" },
  { id: "curly", prompt: "short fluffy curly hair" },
  { id: "twin", prompt: "low twin braids tied with ribbons" },
  { id: "bun", prompt: "a cute top bun" },
] as const;

export const CHIBI_HAIR_COLORS = [
  { id: "black", hex: "#2b2523", prompt: "black" },
  { id: "brown", hex: "#6b4530", prompt: "chestnut brown" },
  { id: "blonde", hex: "#e3bd74", prompt: "honey blonde" },
  { id: "silver", hex: "#cfd3dc", prompt: "silver" },
  { id: "pink", hex: "#efa3b5", prompt: "pastel pink" },
  { id: "blue", hex: "#6d8fc9", prompt: "dusty blue" },
] as const;

export const CHIBI_STYLES = [
  { id: "sticker", emoji: "✨", prompt: "clean 2D anime sticker art, crisp dark outlines, soft cel shading" },
  { id: "toy", emoji: "🧸", prompt: "3D collectible vinyl toy figure, smooth matte material, soft studio lighting" },
  { id: "watercolor", emoji: "🎨", prompt: "cozy storybook watercolor with gentle paper texture and warm pastel tones" },
  { id: "pixel", emoji: "👾", prompt: "detailed 32-bit pixel art with a limited cozy palette" },
] as const;

export const CHIBI_HEAD_RATIOS = ["2", "2.5", "3"] as const;

/** `sheet` matches the 5 × 2 grid in lib/characters.ts. */
export const CHIBI_OUTPUTS = ["single", "sheet"] as const;

export const CHIBI_NOTE_MAX_LENGTH = 200;

export const CHIBI_MODES = ["solo", "duo"] as const;

export interface ChibiDesign {
  mode: (typeof CHIBI_MODES)[number];
  outfit: (typeof CHIBI_OUTFITS)[number]["id"];
  pose: (typeof CHIBI_POSES)[number]["id"];
  expression: (typeof CHIBI_EXPRESSIONS)[number]["id"];
  hair: (typeof CHIBI_HAIRS)[number]["id"];
  hairColor: (typeof CHIBI_HAIR_COLORS)[number]["id"];
  style: (typeof CHIBI_STYLES)[number]["id"];
  headRatio: (typeof CHIBI_HEAD_RATIOS)[number];
  output: (typeof CHIBI_OUTPUTS)[number];
  // Only used in duo mode:
  duoPose: (typeof CHIBI_DUO_POSES)[number]["id"];
  partnerOutfit: (typeof CHIBI_OUTFITS)[number]["id"];
  partnerHair: (typeof CHIBI_HAIRS)[number]["id"];
  partnerHairColor: (typeof CHIBI_HAIR_COLORS)[number]["id"];
  note: string;
}

export const DEFAULT_CHIBI_DESIGN: ChibiDesign = {
  mode: "solo",
  outfit: "tiger",
  pose: "wave",
  expression: "happy",
  hair: "messy",
  hairColor: "black",
  style: "sticker",
  headRatio: "2.5",
  output: "single",
  duoPose: "hug",
  partnerOutfit: "panda",
  partnerHair: "long",
  partnerHairColor: "brown",
  note: "",
};

export function getOutfit(id: ChibiDesign["outfit"]): ChibiOutfit {
  return CHIBI_OUTFITS.find((o) => o.id === id) ?? CHIBI_OUTFITS[0];
}

export function getPose(id: ChibiDesign["pose"]): ChibiPose {
  return CHIBI_POSES.find((p) => p.id === id) ?? CHIBI_POSES[0];
}

export function poseThumbUrl(pose: ChibiPose): string | null {
  return pose.cardId ? `${GALLERY_ORIGIN}/thumbs/${pose.cardId}.jpg` : null;
}

export function outfitThumbUrl(outfit: ChibiOutfit): string | null {
  return outfit.cardId
    ? `${GALLERY_ORIGIN}/thumbs/character/${outfit.cardId}.webp`
    : null;
}

export function outfitCardUrl(outfit: ChibiOutfit): string | null {
  return outfit.cardId ? `${GALLERY_ORIGIN}/img/character/${outfit.cardId}.webp` : null;
}

/** Coerce untrusted input (request body, localStorage) into a valid design. */
export function parseChibiDesign(value: unknown): ChibiDesign {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const byId = <T extends string>(
    options: readonly { id: T }[],
    candidate: unknown,
    fallback: T
  ): T => options.find((o) => o.id === candidate)?.id ?? fallback;
  const oneOf = <T extends string>(options: readonly T[], candidate: unknown, fallback: T): T =>
    options.find((o) => o === candidate) ?? fallback;
  const d = DEFAULT_CHIBI_DESIGN;

  return {
    mode: oneOf(CHIBI_MODES, raw.mode, d.mode),
    outfit: byId(CHIBI_OUTFITS, raw.outfit, d.outfit),
    pose: byId(CHIBI_POSES, raw.pose, d.pose),
    expression: byId(CHIBI_EXPRESSIONS, raw.expression, d.expression),
    hair: byId(CHIBI_HAIRS, raw.hair, d.hair),
    hairColor: byId(CHIBI_HAIR_COLORS, raw.hairColor, d.hairColor),
    style: byId(CHIBI_STYLES, raw.style, d.style),
    headRatio: oneOf(CHIBI_HEAD_RATIOS, raw.headRatio, d.headRatio),
    output: oneOf(CHIBI_OUTPUTS, raw.output, d.output),
    duoPose: byId(CHIBI_DUO_POSES, raw.duoPose, d.duoPose),
    partnerOutfit: byId(CHIBI_OUTFITS, raw.partnerOutfit, d.partnerOutfit),
    partnerHair: byId(CHIBI_HAIRS, raw.partnerHair, d.partnerHair),
    partnerHairColor: byId(CHIBI_HAIR_COLORS, raw.partnerHairColor, d.partnerHairColor),
    note:
      typeof raw.note === "string"
        ? raw.note.replace(/\s+/g, " ").slice(0, CHIBI_NOTE_MAX_LENGTH)
        : "",
  };
}

/** Gallery images to attach, in the order the prompt refers to them. */
export function referenceUrls(design: ChibiDesign): string[] {
  const urls =
    design.mode === "duo"
      ? [outfitCardUrl(getOutfit(design.outfit)), outfitCardUrl(getOutfit(design.partnerOutfit))]
      : [outfitCardUrl(getOutfit(design.outfit)), poseThumbUrl(getPose(design.pose))];
  return urls.filter((url) => url !== null);
}

export function buildChibiPrompt(design: ChibiDesign): string {
  const promptOf = <T extends { id: string; prompt: string }>(options: readonly T[], id: string) =>
    (options.find((o) => o.id === id) ?? options[0]).prompt;
  const outfit = getOutfit(design.outfit);
  const poseOption = getPose(design.pose);
  const isDuo = design.mode === "duo";
  const partnerOutfit = getOutfit(design.partnerOutfit);
  const pose = isDuo ? promptOf(CHIBI_DUO_POSES, design.duoPose) : poseOption.prompt;
  const subject = isDuo ? "the two characters" : "the character";
  const note = design.note.trim();

  return [
    isDuo
      ? `Two original chibi mascot characters, an adult couple in love, each about ${design.headRatio} heads tall, with oversized round heads, big expressive eyes and small simplified hands and feet.`
      : `An original chibi mascot character, about ${design.headRatio} heads tall, with an oversized round head, big expressive eyes and small simplified hands and feet.`,
    `${isDuo ? "Character A hair" : "Hair"}: ${promptOf(CHIBI_HAIR_COLORS, design.hairColor)} ${promptOf(CHIBI_HAIRS, design.hair)}.`,
    `${isDuo ? "Character A outfit" : "Outfit"}: ${outfit.prompt}.`,
    isDuo
      ? `Character B hair: ${promptOf(CHIBI_HAIR_COLORS, design.partnerHairColor)} ${promptOf(CHIBI_HAIRS, design.partnerHair)}.\nCharacter B outfit: ${partnerOutfit.prompt}.\nKeep the two characters clearly distinct; do not swap or blend their hair or outfits.`
      : "",
    outfit.cardId || (isDuo && partnerOutfit.cardId)
      ? "If a character sheet is attached, use it only as the outfit reference (garments, colors, materials). Do not copy its realistic body proportions, layout, text or swatches."
      : "",
    !isDuo && poseOption.cardId
      ? "If a line-art mannequin is attached, use it only for limb placement. Ignore its body shape and lack of clothing: the chibi keeps its own simple proportions and wears the full outfit."
      : "",
    `Expression: ${promptOf(CHIBI_EXPRESSIONS, design.expression)}.`,
    `Art style: ${promptOf(CHIBI_STYLES, design.style)}.`,
    design.output === "sheet"
      ? `Layout: a sprite sheet of exactly 10 frames in a strict grid of 5 columns by 2 rows, read left to right then top to bottom, forming one smooth looping animation of ${subject} ${pose}. The same design, scale and baseline in every equally sized cell, centered, nothing crossing cell borders, no grid lines.`
      : `Pose: ${isDuo ? `${subject} ` : ""}${pose}. ${isDuo ? "Exactly two characters" : "One character only"}, full body in frame, centered with a little margin.`,
    note ? `Extra details: ${note}.` : "",
    "Cute, wholesome, fully clothed, suitable for all ages. Transparent background, no text, no watermark, no drop shadow.",
  ]
    .filter(Boolean)
    .join("\n");
}
