// The little garden: a sky that follows the clock, the user's companion on a hill, a flower
// for every habit (a bud until it is ticked), falling petals and a line of verse.

import { appUrl, text } from "./api.js";

export const THEMES = ["sakura", "lavender", "matcha", "honey"];
const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** Sheets of the app (lib/characters.ts): columns, rows, frames per second. */
const SHEETS = { idle: [5, 2, 6], working: [5, 2, 3], wave: [2, 1, 3] };
const VERSES = { dawn: 2, day: 2, dusk: 2, night: 2, focus: 2, bloom: 2, blocked: 2 };

function timeOfDay() {
  const hour = new Date().getHours();
  return hour >= 5 && hour < 8 ? "dawn" : hour >= 8 && hour < 16 ? "day" : hour >= 16 && hour < 19 ? "dusk" : "night";
}

async function applyTheme() {
  const { theme } = await chrome.storage.local.get("theme");
  document.documentElement.dataset.theme = THEMES.includes(theme) ? theme : THEMES[0];
}
export async function nextTheme() {
  const i = THEMES.indexOf(document.documentElement.dataset.theme);
  await chrome.storage.local.set({ theme: THEMES[(i + 1) % THEMES.length] });
}
export async function followTheme() {
  chrome.storage.onChanged.addListener((changes) => changes.theme && void applyTheme());
  await applyTheme();
}

const FLOWER = `<svg viewBox="0 0 24 40" aria-hidden="true"><path class="stem" d="M12 40V16"/><path class="leaf" d="M12 32c-6 0-8-4-8-6 5 0 8 2 8 6Zm0-4c5 0 7-3 7-5-4 0-7 1-7 5Z"/><path class="bud" d="M12 5c4 4 4 9 0 13-4-4-4-9 0-13Z"/><g class="petals">${[0, 72, 144, 216, 288]
  .map((turn) => `<ellipse cx="12" cy="6.5" rx="3.8" ry="5" transform="rotate(${turn} 12 12)"/>`)
  .join("")}<circle cx="12" cy="12" r="2.8"/></g></svg>`;

export function mountScene(root) {
  root.className = "scene";
  root.innerHTML = `
    <div class="light" aria-hidden="true"></div><div class="stars" aria-hidden="true"></div>
    <div class="cloud one" aria-hidden="true"></div><div class="cloud two" aria-hidden="true"></div>
    <svg class="hills" viewBox="0 0 340 90" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0 46C60 8 120 20 180 42s110 10 160-14v62H0Z"/><path class="near" d="M0 66C70 34 150 38 210 54s90 10 130 2v34H0Z"/></svg>
    <div class="flowers" aria-hidden="true"></div>
    <button type="button" class="companion"></button>
    <p class="verse"></p>
    <div class="falling" aria-hidden="true"></div>`;
  const $ = (name) => root.querySelector(`.${name}`);
  const companion = $("companion");
  companion.title = text("anotherVerse");
  companion.setAttribute("aria-label", text("anotherVerse"));

  let look = null;
  let mood = "idle";
  let frames = 0;
  let wave = 0;
  let group = null;
  let verse = "";

  const setTime = () => (root.dataset.time = timeOfDay());
  setTime();
  setInterval(setTime, 60_000);

  for (let i = 0; i < 26; i++) {
    const star = document.createElement("i");
    star.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 60}%;animation-delay:${-Math.random() * 4}s`;
    $("stars").append(star);
  }
  for (let i = 0; i < 12 && !isStill; i++) {
    const petal = document.createElement("i");
    petal.style.cssText = `left:${Math.random() * 110 - 5}%;animation-duration:${7 + Math.random() * 7}s;animation-delay:${-Math.random() * 14}s;scale:${0.6 + Math.random() * 0.7}`;
    $("falling").append(petal);
  }

  async function draw(action) {
    const origin = await appUrl();
    if (!look || !origin) return;
    const urls = look.layers.map((layer) => `${origin}/assets/characters/${look.id}/wear/${action}_${layer}.webp`);
    // Wait for the pictures, or the companion blinks out between two moods.
    await Promise.all(urls.map((url) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: done, src: url }))));
    if (action !== (wave ? "wave" : mood)) return;
    const [columns, rows, speed] = SHEETS[action];
    companion.style.backgroundImage = urls.reverse().map((url) => `url("${url}")`).join(",");
    companion.style.backgroundSize = `${columns * 100}% ${rows * 100}%`;
    let frame = 0;
    const show = () => {
      companion.style.backgroundPosition = `${((frame % columns) / (columns - 1)) * 100}% ${rows > 1 ? Math.floor(frame / columns) * 100 : 0}%`;
      frame = (frame + 1) % (columns * rows);
    };
    clearInterval(frames);
    show();
    if (!isStill) frames = setInterval(show, 1000 / speed);
  }

  function cheer() {
    clearTimeout(wave);
    wave = setTimeout(() => {
      wave = 0;
      void draw(mood);
    }, 2400);
    void draw("wave");
  }

  function recite(next = group ?? timeOfDay()) {
    group = next;
    const lines = Array.from({ length: VERSES[group] }, (_, i) => text(`verse_${group}_${i + 1}`)).filter((line) => line !== verse);
    verse = pick(lines);
    $("verse").textContent = verse;
    if (!isStill) $("verse").animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], 500);
  }
  companion.onclick = () => {
    cheer();
    recite();
  };

  return {
    cheer,
    /** Only a change of mood brings another verse. */
    setVerse: (next = timeOfDay()) => {
      if (next !== group) recite(next);
    },
    setCompanion(next, action) {
      const isSame = JSON.stringify(next) === JSON.stringify(look) && action === mood;
      if (isSame) return;
      look = next;
      mood = action;
      if (!wave) void draw(mood);
    },
    setFlowers(marks) {
      const box = $("flowers");
      while (box.children.length > marks.length) box.lastChild.remove();
      marks.forEach((mark, i) => {
        let flower = box.children[i];
        if (!flower) {
          flower = document.createElement("span");
          flower.innerHTML = FLOWER;
          flower.style.setProperty("--tall", 0.8 + ((i * 7) % 5) / 10);
          box.append(flower);
        }
        flower.dataset.mark = mark;
      });
    },
  };
}

/** Petals flying off whatever was just ticked. */
export function burst(node) {
  if (isStill) return;
  const { left, top, width, height } = node.getBoundingClientRect();
  for (let i = 0; i < 14; i++) {
    const petal = document.createElement("i");
    petal.className = "petal";
    petal.style.left = `${left + width / 2}px`;
    petal.style.top = `${top + height / 2}px`;
    document.body.append(petal);
    const angle = (i / 14) * Math.PI * 2;
    const far = 30 + Math.random() * 45;
    petal.animate(
      [
        { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far}px) rotate(180deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${Math.cos(angle) * far * 1.2}px,${Math.sin(angle) * far + 50}px) rotate(400deg)`, opacity: 0 },
      ],
      { duration: 900 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.4,1)" }
    ).onfinish = () => petal.remove();
  }
}
