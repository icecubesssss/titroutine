import React from "react";
import type { WearableId, Worn } from "@/lib/wardrobe";
import type { HeadAnchor } from "@/lib/wardrobeAnchors";

// All art is drawn in "head units": (0,0) is the top-centre of the head, the ears
// reach x = ±169, eyes sit at (±52, 219), the chin at y ≈ 305, the collar at ≈ 325.
const LINE = "#4a2020";
const line = { stroke: LINE, strokeWidth: 6, strokeLinejoin: "round", strokeLinecap: "round" } as const;

const HEART = "M0 38C-58 4-52-40-24-40C-10-40 0-30 0-20C0-30 10-40 24-40C52-40 58 4 0 38Z";

const Flower = ({ x, y, r = 1, c }: { x: number; y: number; r?: number; c: string }) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cx={0} cy={-15} r={12} fill={c} stroke={LINE} strokeWidth={4} transform={`rotate(${a})`} />
    ))}
    <circle r={9} fill="#ffd95e" stroke={LINE} strokeWidth={3} />
  </g>
);

const Ribbon = ({ c, knot }: { c: string; knot: string }) => (
  <>
    <path d="M0 0C-24-34-62-38-66-22C-70 0-70 14-64 26C-54 40-24 28 0 0Z" fill={c} {...line} />
    <path d="M0 0C24-34 62-38 66-22C70 0 70 14 64 26C54 40 24 28 0 0Z" fill={c} {...line} />
    <path d="M-50-8L-24-2M50-8L24-2" fill="none" {...line} strokeWidth={4} />
    <rect x={-14} y={-16} width={28} height={32} rx={10} fill={knot} {...line} />
  </>
);

const ART: Partial<Record<WearableId, React.ReactNode>> = {
  // ── head ──
  bow: (
    <g transform="translate(92 22) rotate(18) scale(.92)">
      <Ribbon c="#ff7fa5" knot="#ff5d8c" />
    </g>
  ),
  beret: (
    <g transform="translate(-14 4) rotate(-8)">
      <path d="M-4-50C-2-62 10-64 12-52" fill="none" {...line} strokeWidth={8} />
      <path d="M-98 14C-112-26-50-56 6-54C66-52 112-24 96 12C60 34-60 36-98 14Z" fill="#c8453f" {...line} />
      <path d="M-70-8C-50-30-24-36-4-38" fill="none" stroke="#e9807a" strokeWidth={8} strokeLinecap="round" />
      <path d="M-82 14C-40 30 40 30 80 12C84 22 82 28 76 32C36 46-40 46-78 34C-84 28-86 22-82 14Z" fill="#a83530" {...line} />
    </g>
  ),
  flower_crown: (
    <>
      <path d="M-104 44C-60-2 60-2 104 44" fill="none" stroke="#5f9c57" strokeWidth={14} strokeLinecap="round" />
      <Flower x={-94} y={36} r={0.95} c="#ffc1d6" />
      <Flower x={-50} y={12} r={1.1} c="#fff4f7" />
      <Flower x={0} y={2} r={1.35} c="#ff92b6" />
      <Flower x={50} y={12} r={1.1} c="#fff4f7" />
      <Flower x={94} y={36} r={0.95} c="#d3bbff" />
    </>
  ),
  santa_hat: (
    <>
      <path d="M-84 18C-70-50-20-92 36-84C84-78 112-40 122-4L98 4C88-20 78-28 66-28C76-10 82 4 84 18Z" fill="#e0403f" {...line} />
      <path d="M46-52C58-46 64-38 68-28" fill="none" {...line} strokeWidth={4} />
      <circle cx={112} cy={8} r={21} fill="#fff" {...line} />
      <rect x={-100} y={2} width={200} height={38} rx={19} fill="#fff" {...line} />
    </>
  ),
  headphones: (
    <>
      <path d="M-162 172C-186-70 186-70 162 172" fill="none" stroke={LINE} strokeWidth={26} strokeLinecap="round" />
      <path d="M-162 172C-186-70 186-70 162 172" fill="none" stroke="#8fd3ea" strokeWidth={15} strokeLinecap="round" />
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 163} 196)`}>
          <rect x={-25} y={-44} width={50} height={88} rx={24} fill="#fff" {...line} />
          <path d="M0 16C-22 2-18-14-8-14C-3-14 0-10 0-7C0-10 3-14 8-14C18-14 22 2 0 16Z" fill="#ff8fb0" />
        </g>
      ))}
    </>
  ),
  crown: (
    <>
      <path d="M-72 24L-84-46L-42-14L0-66L42-14L84-46L72 24C30 38-30 38-72 24Z" fill="#ffcf4a" {...line} />
      <path d="M-70 8C-30 22 30 22 70 8" fill="none" stroke="#e5a52a" strokeWidth={6} />
      {[[-84, -48], [0, -68], [84, -48]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={10} fill="#fff1b8" {...line} strokeWidth={5} />
      ))}
      <circle cx={0} cy={4} r={11} fill="#ef5b7b" {...line} strokeWidth={4} />
      <circle cx={-40} cy={2} r={7} fill="#62c3e8" {...line} strokeWidth={4} />
      <circle cx={40} cy={2} r={7} fill="#62c3e8" {...line} strokeWidth={4} />
    </>
  ),
  // ── face ── (Panda Girl's own round glasses are ~100 wide; lenses must cover them)
  blush: (
    <>
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 84} 276)`}>
          <ellipse rx={24} ry={13} fill="#ff7d92" opacity={0.6} />
          <path d="M-10 5L-5-6M1 5L6-6" stroke="#e2506b" strokeWidth={4} strokeLinecap="round" />
        </g>
      ))}
    </>
  ),
  sunglasses: (
    <>
      <path d="M-114 206L-128 198M114 206L128 198" fill="none" {...line} strokeWidth={9} />
      <path d="M-10 206C-4 200 4 200 10 206" fill="none" {...line} strokeWidth={10} />
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 57} 218) scale(${s} 1)`}>
          <path d="M-50-34C-20-44 30-46 58-38C62 6 44 50 4 50C-36 50-52 10-50-34Z" fill="#2c2a3a" {...line} />
          <path d="M-28-20L-6-24L-26 18Z" fill="#fff" opacity={0.35} />
        </g>
      ))}
    </>
  ),
  heart_glasses: (
    <>
      <path d="M-112 206L-128 198M112 206L128 198" fill="none" {...line} strokeWidth={9} />
      <path d="M-10 210C-4 204 4 204 10 210" fill="none" {...line} strokeWidth={10} />
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 58} 224) scale(1.36)`}>
          <path d={HEART} fill="#ff5f88" stroke={LINE} strokeWidth={5} strokeLinejoin="round" />
          <path d="M-26-22C-32-16-32-8-28-2" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.75} />
        </g>
      ))}
    </>
  ),
  // ── neck ──
  bow_tie: (
    <g transform="translate(0 340) scale(.8)">
      <Ribbon c="#4d7fd6" knot="#3a64b4" />
    </g>
  ),
  bell: (
    <>
      <path d="M-62 312C-30 344 30 344 62 312" fill="none" stroke={LINE} strokeWidth={24} strokeLinecap="round" />
      <path d="M-62 312C-30 344 30 344 62 312" fill="none" stroke="#e5484d" strokeWidth={13} strokeLinecap="round" />
      <circle cx={0} cy={356} r={23} fill="#ffcf4a" {...line} />
      <path d="M-21 352H21M0 362V376" fill="none" {...line} strokeWidth={5} />
      <circle cx={0} cy={362} r={5} fill={LINE} />
    </>
  ),
  scarf: (
    <>
      <path d="M26 336L62 330L74 398L36 404Z" fill="#cf3f3c" {...line} />
      <path d="M36 384L71 378" stroke="#fff3e2" strokeWidth={9} />
      <path d="M-88 304C-40 332 40 332 88 304C98 318 96 334 86 344C40 368-40 368-86 344C-96 334-98 318-88 304Z" fill="#e5534f" {...line} />
      <path d="M-56 323L-60 351M-18 331L-20 359M22 331L24 359" stroke="#fff3e2" strokeWidth={10} />
    </>
  ),
  pearls: (
    <>
      {[-66, -50, -33, -17, 0, 17, 33, 50, 66].map((x) => (
        <circle key={x} cx={x} cy={350 - (x * x) / 115} r={x === 0 ? 13 : 9.5} fill={x === 0 ? "#ffd3e0" : "#fffaf2"} stroke={LINE} strokeWidth={4} />
      ))}
    </>
  ),
};

/** Square crop (head units) that frames each item for a shop thumbnail. */
const THUMB_VIEW: Partial<Record<WearableId, string>> = {
  bow: "17 -58 150 150",
  beret: "-124 -122 220 220",
  flower_crown: "-126 -106 252 252",
  santa_hat: "-114 -146 260 260",
  headphones: "-205 -104 410 410",
  crown: "-104 -114 208 208",
  blush: "-125 151 250 250",
  sunglasses: "-138 82 276 276",
  heart_glasses: "-138 92 276 276",
  bow_tie: "-72 268 144 144",
  bell: "-84 262 168 168",
  scarf: "-108 246 216 216",
  pearls: "-88 244 176 176",
};

export const AccessoryThumb: React.FC<{ id: WearableId; className?: string }> = ({ id, className }) => (
  <svg viewBox={THUMB_VIEW[id]} className={className} aria-hidden>
    {ART[id]}
  </svg>
);

/** Accessory layer for one sprite frame. Same logical coordinates as the sheet. */
export const CharacterAccessories: React.FC<{
  worn: Worn;
  anchor: HeadAnchor;
  frameWidth: number;
  frameHeight: number;
}> = ({ worn, anchor, frameWidth, frameHeight }) => {
  const [x, y, scale, view, hatDrop] = anchor;
  // Glasses, scarves and headphones are drawn front-on, so they sit out a side view.
  const front = view === "front";
  const bare = hatDrop !== undefined;
  const { head, hair, neck, charm } = worn;
  const ears = front && worn.ears;
  const face = front && worn.face;
  const cheek = front && worn.cheek;
  const collar = front && (neck || charm);
  if (!head && !hair && !ears && !face && !cheek && !collar) return null;
  return (
    <svg
      viewBox={`0 0 ${frameWidth} ${frameHeight}`}
      className="absolute inset-0 h-full w-full overflow-visible pointer-events-none"
      aria-hidden
    >
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        {/* Without the hood the head is lower, and the face and collar are narrower. */}
        {collar && (
          <g transform={bare ? "translate(0 36) scale(.88)" : undefined}>
            {/* A bell hangs below the scarf or pearls; a bow tie sits on top of them. */}
            {charm === "bell" && <g transform={neck ? "translate(0 28)" : undefined}>{ART.bell}</g>}
            {neck && <g transform={neck === "pearls" && charm === "bow_tie" ? "translate(0 24)" : undefined}>{ART[neck]}</g>}
            {charm && charm !== "bell" && ART[charm]}
          </g>
        )}
        {cheek && <g transform={bare ? "translate(0 28) scale(.88)" : undefined}>{ART[cheek]}</g>}
        {face && ART[face]}
        {(head || hair || ears) && (
          <g transform={bare ? `translate(0 ${hatDrop + 16}) scale(.88)` : undefined}>
            {ears && ART[ears]}
            {head && ART[head]}
            {/* The bow slides down the side of the head to make room for a hat. */}
            {hair && <g transform={head ? "translate(38 62)" : undefined}>{ART[hair]}</g>}
          </g>
        )}
      </g>
    </svg>
  );
};
