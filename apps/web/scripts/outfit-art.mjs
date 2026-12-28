// Turns a 2×2 pose sheet from scripts/gen-outfit-art.mjs into the same frame
// layout as the hand-made sheets (idle 5×2, working 5×2, wave 2×1).
import sharp from "sharp";

const FW = 563;
const FH = 768;
const SCALE = 0.985; // same head size as the idle sheets
const EYE_GAP = 105; // distance between the eyes, in head units
const EYE_Y = 219; // eyes below the hood's top, in head units (see CharacterAccessories)
const clamp = (v) => Math.min(1, Math.max(0, v));

/** Remove the green screen and the green tint it leaves on outlines. */
function key(px, w, h) {
  const n = w * h;
  for (let i = 0; i < n; i++) {
    const d = px[i * 4 + 1] - Math.max(px[i * 4], px[i * 4 + 2]);
    px[i * 4 + 3] = Math.round((1 - clamp((d - 80) / 110)) * 255);
  }
  const R = 6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!px[i * 4 + 3]) continue;
    let edge = false;
    for (let dy = -R; dy <= R && !edge; dy++) for (let dx = -R; dx <= R; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h && px[(Y * w + X) * 4 + 3] < 128) { edge = true; break; }
    }
    if (edge) px[i * 4 + 1] = Math.min(px[i * 4 + 1], Math.max(px[i * 4], px[i * 4 + 2]));
  }
}

function blobs(mask, w, h) {
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const pixels = [s];
    seen[s] = 1;
    let sx = 0, sy = 0;
    for (let k = 0; k < pixels.length; k++) {
      const p = pixels[k], x = p % w, y = (p / w) | 0;
      sx += x; sy += y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && mask[q] && !seen[q]) { seen[q] = 1; pixels.push(q); }
    }
    out.push({ pixels, x: sx / pixels.length, y: sy / pixels.length });
  }
  return out.sort((a, b) => b.pixels.length - a.pixels.length);
}

function box(px, w, h) {
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) {
    l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
  }
  return { l, r, t, b };
}

/** The two brown irises: similar size, same height, in the upper half of the figure. */
function eyes(px, w, h, bb) {
  const mask = new Uint8Array(w * h);
  for (let y = bb.t; y < bb.t + (bb.b - bb.t) * 0.5; y++) for (let x = bb.l; x < bb.r; x++) {
    const i = y * w + x, [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
    if (px[i * 4 + 3] > 200 && r > 85 && r < 185 && r - b > 42 && g < r * 0.8) mask[i] = 1;
  }
  const found = blobs(mask, w, h).filter((c) => c.pixels.length > 60).slice(0, 8);
  let best = null;
  for (const a of found) for (const c of found) {
    const gap = c.x - a.x;
    if (gap < 45 || gap > 120 || Math.abs(a.y - c.y) > 8) continue;
    const ratio = Math.min(a.pixels.length, c.pixels.length) / Math.max(a.pixels.length, c.pixels.length);
    const score = ratio * Math.min(a.pixels.length, c.pixels.length);
    if (ratio > 0.45 && (!best || score > best.score)) best = { score, x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, gap };
  }
  return best;
}

async function poses(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width >> 1, h = info.height >> 1;
  return [0, 1, 2, 3].map((q) => {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      const from = ((y + (q >> 1) * h) * info.width + (q & 1) * w) * 4;
      px.set(data.subarray(from, from + w * 4), y * w * 4);
    }
    key(px, w, h);
    const solid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solid[i] = px[i * 4 + 3] > 40 ? 1 : 0;
    const parts = blobs(solid, w, h);
    for (const c of parts) if (c.pixels.length < parts[0].pixels.length * 0.02) for (const p of c.pixels) px[p * 4 + 3] = 0;
    return { px, w, h, bb: box(px, w, h) };
  });
}

/** Resample a pose into a logical frame. `stretch` grows everything above the feet a touch. */
function place(pose, zoom, cx, bottom, stretch) {
  const out = new Uint8ClampedArray(FW * FH * 4);
  const { px, w, h, bb } = pose;
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const sx = cx + (x - FW / 2) / zoom, sy = bb.b - (bottom - y) / (zoom * stretch);
    const x0 = Math.floor(sx), y0 = Math.floor(sy);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
    const fx = sx - x0, fy = sy - y0, acc = [0, 0, 0, 0];
    for (const [X, Y, W] of [[x0, y0, (1 - fx) * (1 - fy)], [x0 + 1, y0, fx * (1 - fy)], [x0, y0 + 1, (1 - fx) * fy], [x0 + 1, y0 + 1, fx * fy]]) {
      const i = (Y * w + X) * 4, a = px[i + 3] * W;
      acc[3] += a;
      for (let c = 0; c < 3; c++) acc[c] += px[i + c] * a;
    }
    const d = (y * FW + x) * 4;
    out[d + 3] = acc[3];
    for (let c = 0; c < 3; c++) out[d + c] = acc[3] ? acc[c] / acc[3] : 0;
  }
  return out;
}

const BREATH = [0, 0.002, 0.005, 0.008, 0.01, 0.01, 0.008, 0.005, 0.002, 0];

export async function outfitFrames(file) {
  const [stand, blink, wave, work] = await poses(file);
  const eye = eyes(stand.px, stand.w, stand.h, stand.bb);
  const workEye = eyes(work.px, work.w, work.h, work.bb);
  const waveEye = eyes(wave.px, wave.w, wave.h, wave.bb);
  if (!eye || !workEye || !waveEye) throw new Error(`${file}: eyes not found (${[eye, workEye, waveEye].map(Boolean)})`);

  const zoom = (SCALE * EYE_GAP) / eye.gap;
  const make = (pose, e, cx, bottom, breath) => {
    const stretch = 1 + breath;
    const toY = (y) => bottom - (pose.bb.b - y) * zoom * stretch;
    const y = toY(e.y) - EYE_Y * SCALE;
    return {
      px: place(pose, zoom, cx, bottom, stretch),
      // 5th value: bare heads are lower than the hood, so hats move down by this much.
      anchor: [Math.round(FW / 2 + (e.x - cx) * zoom), Math.round(y), SCALE, "front", Math.round((toY(pose.bb.t) - y) / SCALE)],
    };
  };
  // Closed eyes can't be detected: line the blink up with the standing pose by outline.
  const blinkEye = { x: eye.x + (blink.bb.l + blink.bb.r - stand.bb.l - stand.bb.r) / 2, y: blink.bb.b - (stand.bb.b - eye.y) };
  // The desk sticks out to the sides, so centre on the whole picture there.
  const workCx = (work.bb.l + work.bb.r) / 2;
  return {
    zoom,
    idle: BREATH.map((b, i) => (i === 6 ? make(blink, blinkEye, blinkEye.x, 744, b) : make(stand, eye, eye.x, 744, b))),
    working: BREATH.map((b) => make(work, workEye, workCx, 752, b)),
    wave: [make(wave, waveEye, waveEye.x, 744, 0), make(stand, eye, eye.x, 744, 0)],
  };
}
