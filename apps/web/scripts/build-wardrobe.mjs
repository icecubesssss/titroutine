// Builds the companion sprite sheets the app ships, from the raw art in
// art/characters/<id>/<action>.png:
//   1. cleans each frame (checkerboard, frame numbers, grid lines, ghost halo)
//   2. re-cuts frames so the character never drifts inside its cell
//   3. writes one sheet per outfit to public/assets/characters/<id>/wear/
//   4. writes the head position of every frame to src/lib/wardrobeAnchors.ts,
//      which is what hats / glasses / scarves are pinned to.
// The raw PNGs are only build input now; the app never loads them.
//   5. does the same for outfits drawn by scripts/gen-outfit-art.mjs (art/outfits)
// Run from apps/web:  node scripts/build-wardrobe.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { outfitFrames } from "./outfit-art.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const RAW = path.join(ROOT, "art/characters");
const ART = path.join(ROOT, "public/assets/characters");
const FW = 563; // logical frame, matches lib/characters.ts (563.2 × 768)
const FH = 768;
const OUT_W = 352;
const OUT_H = 480;

const SHEETS = {
  pandagirl: {
    idle: { cols: 5, rows: 2, clearTop: 44 },
    // Below `shortsMax` the only black thing in this scene is the chair post.
    working: { cols: 5, rows: 2, clearTop: 44, clearTopFor: { 8: 60 }, shortsMax: 535 },
    wave: { cols: 2, rows: 1, checker: true },
  },
  tigerboy: {
    idle: { cols: 5, rows: 2, ghost: true, legs: [0, 1, 2, 3, 4], handsTo: 545 },
    // Drawn on a ~515px pitch, not the 563px the sheet width suggests. The raw legs
    // are half-erased, so the standing frames borrow them from the idle sheet; the
    // back-view frame (8) has no usable feet and is replaced by frame 1.
    working: { cols: 5, rows: 2, firstCx: 315, pitch: 515, rowTop: [0, 732], views: { 7: "side" }, order: [0, 1, 2, 3, 4, 5, 6, 7, 1, 9], legs: [0, 1, 2, 3, 4, 5, 6, 8] },
    wave: { cols: 2, rows: 1 },
  },
};

// main = hoodie, dark = panda ears/sleeves, shorts = shorts. Colours are RGB.
const OUTFITS = {
  sakura: { main: [255, 176, 200], dark: [214, 92, 134], shorts: [150, 70, 104], pattern: "heart", ink: [255, 240, 245] },
  mint: { main: [160, 226, 196], dark: [62, 138, 116], shorts: [44, 98, 88] },
  ocean: { main: [128, 190, 246], dark: [48, 96, 168], shorts: [36, 62, 116], pattern: "stripe", ink: [240, 248, 255] },
  lavender: { main: [204, 184, 248], dark: [122, 94, 188], shorts: [84, 66, 134], pattern: "star", ink: [255, 246, 200] },
  strawberry: { main: [244, 92, 100], dark: [84, 150, 74], shorts: [66, 122, 62], pattern: "seed", ink: [255, 232, 160] },
  galaxy: { main: [84, 84, 160], dark: [44, 40, 98], shorts: [34, 32, 72], pattern: "star", ink: [255, 226, 130] },
  choco: { main: [196, 146, 108], dark: [108, 70, 50], shorts: [82, 54, 42], pattern: "dot", ink: [250, 232, 208] },
};

// Mix-and-match layers: transparent sheets stacked on top of any hoodie.
const PRINTS = {
  print_heart: { pattern: "heart", ink: [255, 104, 146] },
  print_star: { pattern: "star", ink: [255, 200, 50] },
  print_stripe: { pattern: "stripe", ink: [92, 142, 214] },
  print_dot: { pattern: "dot", ink: [48, 172, 150] },
};
const PANTS = {
  pants_denim: [78, 116, 176],
  pants_rose: [232, 132, 160],
  pants_cream: [232, 214, 180],
  pants_olive: [118, 134, 84],
  pants_wine: [150, 48, 66],
  pants_lilac: [168, 144, 220],
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** 4-connected components of a boolean mask → [{ pixels, minY, maxY, minX, maxX }]. */
function components(mask, w, h) {
  const seen = new Uint8Array(w * h);
  const out = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const pixels = [s];
    seen[s] = 1;
    let minY = h, maxY = 0, minX = w, maxX = 0;
    for (let k = 0; k < pixels.length; k++) {
      const p = pixels[k], x = p % w, y = (p / w) | 0;
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
        if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; pixels.push(q); }
    }
    out.push({ pixels, minY, maxY, minX, maxX });
  }
  return out;
}

/** Box erosion/dilation via separable running max/min — enough to drop thin outlines. */
function morph(mask, w, h, r, dilate) {
  const pass = (src, horizontal) => {
    const dst = new Uint8Array(w * h);
    const len = horizontal ? w : h, lines = horizontal ? h : w;
    const at = (l, i) => (horizontal ? l * w + i : i * w + l);
    for (let l = 0; l < lines; l++) {
      let count = 0;
      for (let i = -r; i < len; i++) {
        if (i + r < len && src[at(l, i + r)]) count++;
        if (i - r - 1 >= 0 && src[at(l, i - r - 1)]) count--;
        if (i >= 0) dst[at(l, i)] = dilate ? (count > 0 ? 1 : 0) : count === 2 * r + 1 ? 1 : 0;
      }
    }
    return dst;
  };
  return pass(pass(mask, true), false);
}

/** Cut one frame to a FW×FH RGBA buffer. */
function cut(src, info, cx, top) {
  const out = new Uint8ClampedArray(FW * FH * 4);
  const left = Math.round(cx - FW / 2);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const sx = left + x, sy = top + y;
    if (sx < 0 || sy < 0 || sx >= info.width || sy >= info.height) continue;
    const s = (sy * info.width + sx) * 4, d = (y * FW + x) * 4;
    for (let k = 0; k < 4; k++) out[d + k] = src[s + k];
  }
  return out;
}

function clean(px, cfg, i0 = -1) {
  const n = FW * FH;
  if (cfg.checker) {
    const grey = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      const x = i % FW, y = (i / FW) | 0;
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      grey[i] = (hi - lo < 14 && lo > 120 && hi < 206) || x < 10 || x > FW - 11 || y < 6 || y > FH - 7 ? 1 : 0;
    }
    // Seed from big grey areas, then spread through anything neutral: the dark
    // outline around the character is what stops it.
    const queue = [];
    const gone = new Uint8Array(n);
    const drop = (p) => { if (!gone[p]) { gone[p] = 1; queue.push(p); } };
    for (const c of components(grey, FW, FH)) if (c.pixels.length > 250) c.pixels.forEach(drop);
    while (queue.length) {
      const p = queue.pop(), x = p % FW;
      px[p * 4 + 3] = 0;
      for (const q of [x > 0 ? p - 1 : -1, x < FW - 1 ? p + 1 : -1, p - FW, p + FW]) {
        if (q < 0 || q >= n || gone[q]) continue;
        const c = [px[q * 4], px[q * 4 + 1], px[q * 4 + 2]];
        if (Math.max(...c) - Math.min(...c) < 16 && Math.min(...c) > 100) drop(q);
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const x = i % FW;
    let a = px[i * 4 + 3];
    const hi = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), lo = Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    if (cfg.ghost && a < 236 && hi - lo < 30 && lo > 70) a = 0;
    px[i * 4 + 3] = i < (cfg.clearTopFor?.[i0] ?? cfg.clearTop ?? 0) * FW || x < 3 || x > FW - 4 ? 0 : Math.round(clamp((a - 96) / 90) * 255);
  }
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = px[i * 4 + 3] > 100 ? 1 : 0;
  // Break hairline bridges (grid lines) before deciding what belongs to the character.
  const core = morph(solid, FW, FH, 3, false);
  const parts = components(core, FW, FH).sort((a, b) => b.pixels.length - a.pixels.length);
  const main = parts[0];
  const keep = new Uint8Array(n);
  for (const c of parts) {
    const near = c.minX > main.minX - 60 && c.maxX < main.maxX + 60;
    if (c === main || (c.pixels.length > 2500 && near)) for (const p of c.pixels) keep[p] = 1;
  }
  const grown = morph(keep, FW, FH, 6, true);
  for (let i = 0; i < n; i++) if (!grown[i]) px[i * 4 + 3] = 0;
  return px;
}

/** Ear-to-ear extent just under the top of the head → anchor for accessories. */
function headOf(px) {
  const rowCount = (y) => { let c = 0; for (let x = 0; x < FW; x++) if (px[(y * FW + x) * 4 + 3] > 200) c++; return c; };
  let top = 0;
  while (top < FH - 1 && rowCount(top) < 12) top++;
  let l = FW, r = 0;
  for (let y = top; y < top + 90; y++) for (let x = 0; x < FW; x++)
    if (px[(y * FW + x) * 4 + 3] > 200) { l = Math.min(l, x); r = Math.max(r, x); }
  return { cx: (l + r) / 2, top, width: r - l };
}

function masksFor(px, id, head, cfg) {
  const n = FW * FH;
  const k = head.width / 338;
  const inFace = (i) => {
    const x = ((i % FW) - head.cx) / k - (head.view === "side" ? 85 : 0), y = (((i / FW) | 0) - head.top) / k;
    return (x / (head.view === "side" ? 60 : 95)) ** 2 + ((y - 235) / 75) ** 2 < 1;
  };
  const main = new Float32Array(n), dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (px[i * 4 + 3] < 40) continue;
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi ? (hi - lo) / hi : 0;
    if (id === "tigerboy") {
      const hue = hi === r && hi > lo ? (60 * (g - b)) / (hi - lo) : -1;
      if (hue > 3 && hue < 42 && !inFace(i)) main[i] = clamp((sat - 0.5) / 0.14) * clamp((hi - 110) / 60);
    } else if (sat < 0.14) main[i] = clamp((lo - 178) / 34);
    dark[i] = hi < 86 && hi - lo < 16 ? 1 : 0;
  }
  const dropSmall = (m, min, ok) => {
    const bin = Uint8Array.from(m, (v) => (v > 0.02 ? 1 : 0));
    for (const c of components(bin, FW, FH)) if (c.pixels.length < min || !ok(c)) for (const p of c.pixels) m[p] = 0;
  };
  const shoes = head.top + 575 * k;
  dropSmall(main, id === "tigerboy" ? 150 : 900, (c) => c.minY < shoes);
  const waist = 455, darkTop = new Float32Array(n), shorts = new Float32Array(n);
  const solidDark = morph(dark, FW, FH, 5, false); // hair specks have no solid core
  for (const c of components(dark, FW, FH)) {
    if (c.pixels.length < 260 || !c.pixels.some((p) => solidDark[p])) continue;
    const y = ((c.minY + c.maxY) / 2 - head.top) / k, x = Math.abs((c.minX + c.maxX) / 2 - head.cx) / k;
    const glasses = x < 60 && y > 130 && y < 310;
    const strings = x < 60 && c.maxX - c.minX < 40 * k && y > 310 && y < waist;
    const laptop = y > 310 && y < waist && c.maxX - c.minX > 120 * k;
    if (glasses || strings || laptop) continue;
    if (y > waist && x < 90) { if (y < (cfg.shortsMax ?? 600)) for (const p of c.pixels) shorts[p] = 1; }
    else if (id === "pandagirl" && y < waist + 40) for (const p of c.pixels) darkTop[p] = 1;
  }
  return { main, darkTop, shorts };
}

function inPattern(kind, dx, dy) {
  const size = kind === "seed" ? 34 : 50;
  if (kind === "stripe") return ((dy % 40) + 40) % 40 < 13;
  const row = Math.floor(dy / size);
  const u = ((((dx + (row % 2 ? size / 2 : 0)) % size) + size) % size) - size / 2;
  const v = (((dy % size) + size) % size) - size / 2;
  if (kind === "dot") return u * u + v * v < 64;
  if (kind === "seed") return (u * u) / 12 + (v * v) / 42 < 1;
  if (kind === "heart") { const a = u / 11, b = -v / 11 + 0.2; return (a * a + b * b - 0.6) ** 3 - a * a * b ** 3 < 0; }
  const ang = Math.atan2(u, -v), rad = Math.hypot(u, v); // star
  return rad < 9 + 3.6 * Math.cos(5 * ang);
}

function dress(px, m, outfit, id, head, view) {
  const out = Uint8ClampedArray.from(px);
  const k = head.width / 338;
  for (let i = 0; i < FW * FH; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    const paint = (col, shade, w) => {
      for (let c = 0; c < 3; c++) out[i * 4 + c] = px[i * 4 + c] * (1 - w) + clamp(col[c] * shade, 0, 255) * w;
    };
    if (m.main[i]) {
      const shade = id === "tigerboy" ? Math.max(r, g, b) / 250 : (0.3 * r + 0.59 * g + 0.11 * b) / 250;
      const dx = ((i % FW) - head.cx) / k, dy = (((i / FW) | 0) - head.top) / k;
      const print = outfit.pattern && view === "front" && dy > 340 && inPattern(outfit.pattern, dx, dy);
      paint(print ? outfit.ink : outfit.main, shade, m.main[i]);
    } else if (m.darkTop[i]) paint(outfit.dark, clamp(Math.max(r, g, b) / 54, 0.5, 1.25), 1);
    else if (m.shorts[i]) paint(outfit.shorts, clamp(Math.max(r, g, b) / 54, 0.5, 1.25), 1);
  }
  return out;
}

/** Only the print, or only the shorts, on a transparent frame. */
function layer(px, m, id, head, view, { print, pants }) {
  const out = new Uint8ClampedArray(FW * FH * 4);
  const k = head.width / 338;
  for (let i = 0; i < FW * FH; i++) {
    const hi = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    let col, shade, a = 0;
    if (pants && m.shorts[i]) [col, shade, a] = [pants, clamp(hi / 54, 0.5, 1.25), 1];
    else if (print && m.main[i] && view === "front") {
      const dx = ((i % FW) - head.cx) / k, dy = (((i / FW) | 0) - head.top) / k;
      if (dy > 340 && inPattern(print.pattern, dx, dy)) [col, shade, a] = [print.ink, hi / 250, m.main[i]];
    }
    if (!a) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(col[c] * shade, 0, 255);
    out[i * 4 + 3] = a * px[i * 4 + 3];
  }
  return out;
}

async function writeSheet(frames, cols, rows, file) {
  const composites = await Promise.all(frames.map(async (f, i) => ({
    input: await sharp(Buffer.from(f.buffer), { raw: { width: FW, height: FH, channels: 4 } }).resize(OUT_W, OUT_H, { fit: "fill" }).png().toBuffer(),
    left: (i % cols) * OUT_W, top: Math.floor(i / cols) * OUT_H,
  })));
  await sharp({ create: { width: OUT_W * cols, height: OUT_H * rows, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(composites).webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(file);
}

/** Replace everything below the shorts' hem with the (intact) idle legs. */
function borrowLegs(px, head, donor, dHead, handsTo = 0) {
  const hem = 480; // hoodie-hem height in head units; shorts start here in both sheets
  const k = head.width / 338, dk = dHead.width / 338;
  for (let y = Math.round(head.top + hem * k); y < FH; y++) for (let x = 0; x < FW; x++) {
    const d = (y * FW + x) * 4;
    const sx = Math.round(dHead.cx + ((x - head.cx) / k) * dk), sy = Math.round(dHead.top + ((y - head.top) / k) * dk);
    const inside = sx >= 0 && sx < FW && sy < FH && Math.abs(x - head.cx) < (y > head.top + 560 * k ? 112 : 88) * k;
    if (!inside && y < head.top + handsTo * k) continue;
    for (let c = 0; c < 4; c++) px[d + c] = inside ? donor[(sy * FW + sx) * 4 + c] : 0;
  }
}

async function load(id, action) {
  return sharp(path.join(RAW, id, `${action}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

const anchors = {};
await Promise.all(Object.entries(SHEETS).flatMap(([id, actions]) => Object.entries(actions).map(async ([action, cfg]) => {
  const { data, info } = await load(id, action);
  fs.mkdirSync(path.join(ART, id, "wear"), { recursive: true });
  const pitch = cfg.pitch ?? info.width / cfg.cols;
  const frames = [], heads = [];
  for (let n = 0; n < cfg.cols * cfg.rows; n++) {
    const i = cfg.order?.[n] ?? n;
    const cx = (cfg.firstCx ?? pitch / 2) + (i % cfg.cols) * pitch;
    const row = Math.floor(i / cfg.cols);
    const px = clean(cut(data, info, cx, cfg.rowTop?.[row] ?? row * FH), cfg, i);
    const view = cfg.views?.[i] ?? "front";
    frames.push(px);
    heads.push({ ...headOf(px), view });
  }
  const frontW = heads.filter((h) => h.view === "front").map((h) => h.width).sort((a, b) => a - b);
  const width = frontW[frontW.length >> 1]; // one size per sheet, so items don't pulse
  for (const h of heads) h.width = width;
  if (cfg.legs) {
    const idle = await load(id, "idle");
    const donor = clean(cut(idle.data, idle.info, idle.info.width / 10, FH), SHEETS[id].idle);
    const dHead = headOf(donor);
    for (const i of cfg.legs) borrowLegs(frames[i], heads[i], donor, dHead, cfg.handsTo);
  }
  (anchors[id] ??= {})[action] = heads.map((h) => [Math.round(h.cx), h.top, +(width / 338).toFixed(3), h.view]);
  await writeSheet(frames, cfg.cols, cfg.rows, path.join(ART, id, "wear", `${action}_base.webp`));
  const masks = frames.map((f, i) => masksFor(f, id, heads[i], cfg));
  const write = (name, draw) =>
    writeSheet(frames.map(draw), cfg.cols, cfg.rows, path.join(ART, id, "wear", `${action}_${name}.webp`));
  for (const [name, outfit] of Object.entries(OUTFITS)) {
    await write(name, (f, i) => dress(f, masks[i], outfit, id, heads[i], heads[i].view));
    // Same colours without the built-in print, for when another print goes on top.
    if (outfit.pattern)
      await write(`${name}-plain`, (f, i) => dress(f, masks[i], { ...outfit, pattern: undefined }, id, heads[i], heads[i].view));
  }
  for (const [name, print] of Object.entries(PRINTS))
    await write(name, (f, i) => layer(f, masks[i], id, heads[i], heads[i].view, { print }));
  for (const [name, pants] of Object.entries(PANTS))
    await write(name, (f, i) => layer(f, masks[i], id, heads[i], heads[i].view, { pants }));
})));

// Outfits drawn from scratch: different silhouette (no hood), so they carry their own anchors.
const drawn = {};
const artDir = path.join(ROOT, "art/outfits");
await Promise.all(fs.readdirSync(artDir).filter((f) => f.endsWith(".jpg")).sort().map(async (f) => {
  const [id, outfit] = path.basename(f, ".jpg").split("_");
  const made = await outfitFrames(path.join(artDir, f));
  for (const [action, { cols, rows }] of Object.entries(SHEETS[id])) {
    ((drawn[id] ??= {})[outfit] ??= {})[action] = made[action].map((m) => m.anchor);
    await writeSheet(made[action].map((m) => m.px), cols, rows, path.join(ART, id, "wear", `${action}_${outfit}.webp`));
  }
}));
const drawnBody = Object.keys(SHEETS).map((id) => `  ${id}: {\n${Object.keys(drawn[id] ?? {}).sort().map((o) =>
  `    ${o}: {\n${Object.keys(SHEETS[id]).map((a) => `      ${a}: ${JSON.stringify(drawn[id][o][a])},`).join("\n")}\n    },`).join("\n")}\n  },`).join("\n");

const body = Object.keys(SHEETS).map((id) => `  ${id}: {\n${Object.keys(SHEETS[id]).map((a) =>
  `    ${a}: [\n${anchors[id][a].map((h) => `      ${JSON.stringify(h).replaceAll(",", ", ")},`).join("\n")}\n    ],`).join("\n")}\n  },`).join("\n");
fs.writeFileSync(path.join(ROOT, "src/lib/wardrobeAnchors.ts"),
`// GENERATED by scripts/build-wardrobe.mjs — do not edit by hand.
import type { CharacterAction, CharacterId } from "./characters";

/**
 * [head centre x, hood top y, size factor, which way the head faces, hat drop], logical
 * px in a 563.2 × 768 frame. Hat drop is only set for outfits without a hood.
 */
export type HeadAnchor = [x: number, y: number, scale: number, view: "front" | "side", hatDrop?: number];

export const HEAD_ANCHORS: Record<CharacterId, Partial<Record<CharacterAction, HeadAnchor[]>>> = {
${body}
};

/** Overrides for outfits that replace the hoodie. */
export const OUTFIT_ANCHORS: Record<CharacterId, Partial<Record<string, Partial<Record<CharacterAction, HeadAnchor[]>>>>> = {
${drawnBody}
};
`);
