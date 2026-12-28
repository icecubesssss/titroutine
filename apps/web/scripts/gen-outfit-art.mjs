// Draws new companion outfits with the Gemini agent (Antigravity CLI, `agy`), which
// uses the signed-in Google account's quota — no API key, no per-image billing.
//   node scripts/gen-outfit-art.mjs                       # everything still missing
//   node scripts/gen-outfit-art.mjs pandagirl:aodai ...   # (re)draw specific ones
// The account gets only a few images per 5 hours; run it again after a quota error
// and it carries on with what is missing.
// Output: art/outfits/<character>_<outfit>.jpg, a 2×2 pose sheet on green that
// scripts/build-wardrobe.mjs turns into sprite sheets.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "art/outfits");
const HOME = path.join(os.homedir(), ".gemini");
const AGY = process.env.AGY ?? path.join(HOME, "bin/agy");
const MODEL = "gemini-4-hydrogen-medium";
const PARALLEL = 3;

const LOOK = {
  pandagirl: "chibi girl: same face, same round black glasses, same long dark-brown hair with straight bangs",
  tigerboy: "chibi boy: same face, same short messy dark-brown hair, no glasses",
};

export const CLOTHES = {
  aodai: {
    pandagirl: "a traditional Vietnamese ao dai in soft pink silk with small white blossom embroidery, long sleeves, modest high collar, white loose trousers, simple white shoes",
    tigerboy: "a traditional Vietnamese men's ao dai in deep royal blue silk with subtle gold round motifs, long sleeves, high collar, white loose trousers, simple black shoes",
  },
  school: {
    pandagirl: "a school uniform: white short-sleeve shirt with a navy sailor collar and red ribbon, knee-length navy pleated skirt, white socks, black shoes",
    tigerboy: "a school uniform: white short-sleeve shirt with a navy tie, long navy trousers, black shoes",
  },
  pajama: {
    pandagirl: "cosy button-up long-sleeve pajamas in pale yellow with small white cloud prints, matching long pajama trousers, fluffy white slippers",
    tigerboy: "cosy button-up long-sleeve pajamas in pale blue with small white star prints, matching long pajama trousers, fluffy grey slippers",
  },
  knit: {
    pandagirl: "a chunky cream knitted turtleneck sweater with a red heart on the chest, long brown plaid skirt, dark tights, brown boots",
    tigerboy: "a chunky forest-green knitted turtleneck sweater with a cream heart on the chest, long beige trousers, brown boots",
  },
  party: {
    pandagirl: "an elegant modest knee-length lilac party dress with puff sleeves, a white collar and a ribbon at the waist, white tights, white shoes",
    tigerboy: "a neat charcoal suit jacket over a white shirt with a lilac bow tie, matching long trousers, black dress shoes",
  },
};

const prompt = (character, clothes) => `Use your image generation tool to make ONE square image, using the file ${character}.png in this workspace as the reference image.

It is a 2x2 pose sheet of exactly this same ${LOOK[character]}, same head size and body proportions, same thick dark-brown outlines and soft cel shading. Remove the animal hoodie, the hood and the shorts. In all four poses the character wears the identical outfit: ${clothes}. Bare head: no hood, no hat, no animal ears.

Top-left: standing, facing front, arms hanging down, eyes open, gentle smile.
Top-right: exactly the same as top-left but with both eyes closed, as in a blink.
Bottom-left: standing, facing front, eyes open, one hand raised beside the head waving hello.
Bottom-right: sitting behind a small light-wood desk, facing front, typing on an open grey laptop on the desk, eyes open, full body and desk legs visible.

All four are drawn at the same scale, full body with feet visible, each centred in its own quarter with a wide empty margin so nothing touches or crosses into another quarter.
Background: one flat solid pure green #00FF00 everywhere. No shadows on the ground, no dividing lines, no text, no numbers, no border.

Generate the image once, do not run shell commands or copy the file, and reply with the path of the generated image.`;

function agy(character, clothes, dir) {
  const args = ["-p", prompt(character, clothes), "--model", MODEL, "--output-format", "json", "--add-dir", dir,
    "--print-timeout", "240s", "--log-file", path.join(dir, "agy.log"), "--disable-slash-commands"];
  return new Promise((resolve, reject) =>
    execFile(AGY, args, { cwd: dir, timeout: 270_000, maxBuffer: 1 << 24 }, (err, stdout) => {
      if (err) return reject(err);
      try { resolve(JSON.parse(stdout)); } catch { reject(new Error(`not JSON: ${stdout.slice(0, 300)}`)); }
    }).stdin.end());
}

async function draw(job) {
  const [character, outfit] = job.split(":");
  const clothes = CLOTHES[outfit]?.[character];
  if (!clothes) throw new Error(`unknown outfit ${job}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `outfit-${character}-${outfit}-`));
  try {
    await sharp(path.join(ROOT, `public/assets/characters/${character}/wear/idle_base.webp`))
      .extract({ left: 0, top: 480, width: 352, height: 480 }).resize({ height: 960 })
      .flatten({ background: "#ffffff" }).png().toFile(path.join(dir, `${character}.png`));
    const reply = await agy(character, clothes, dir);
    // The image tool always writes into the conversation's own folder.
    const brain = path.join(HOME, "antigravity-cli/brain", path.basename(reply.conversation_id));
    const image = fs.readdirSync(brain).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .map((f) => path.join(brain, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    if (!image) throw new Error(`no image: ${String(reply.response).slice(0, 900)}`);
    await sharp(image).jpeg({ quality: 95 }).toFile(path.join(OUT, `${character}_${outfit}.jpg`));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

fs.mkdirSync(OUT, { recursive: true });
const asked = process.argv.slice(2);
const queue = asked.length ? asked : Object.entries(CLOTHES)
  .flatMap(([outfit, by]) => Object.keys(by).map((c) => `${c}:${outfit}`))
  .filter((j) => !fs.existsSync(path.join(OUT, `${j.replace(":", "_")}.jpg`)));
let failed = 0;
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let job; (job = queue.shift()); ) {
    const t = Date.now();
    for (let attempt = 1; ; attempt++) {
      try { await draw(job); console.log(`ok   ${job} ${Math.round((Date.now() - t) / 1000)}s`); break; }
      catch (e) {
        // "No capacity" from the image model is common and passes within a minute.
        if (attempt < 4 && /503|UNAVAILABLE|No capacity/i.test(e.message)) { await new Promise((r) => setTimeout(r, 30_000)); continue; }
        if (/429|exhausted|quota/i.test(e.message)) queue.length = 0; // out of quota: the rest would fail too
        failed++; console.log(`FAIL ${job}: ${e.message.slice(0, 500)}`); break;
      }
    }
  }
}));
process.exit(failed ? 1 : 0);
