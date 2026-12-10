// Procedural Web Audio API synthesizer for meditation bells & chimes.
// Zero external MP3 assets, works 100% offline, and blends cleanly with
// AmbientAudioEngine.

export type BellSoundId = "singing_bowl" | "temple_bell" | "soft_gong" | "none";

export interface BellSoundMeta {
  id: BellSoundId;
  label: string;
  emoji: string;
  description: string;
}

export const BELL_SOUNDS: BellSoundMeta[] = [
  {
    id: "singing_bowl",
    label: "Chuông xoay",
    emoji: "🔔",
    description: "Âm ngân ấm của chuông xoay Tây Tạng",
  },
  {
    id: "temple_bell",
    label: "Chuông chùa",
    emoji: "🛎️",
    description: "Tiếng chuông trong, vang nhẹ thanh tịnh",
  },
  {
    id: "soft_gong",
    label: "Chiêng trầm",
    emoji: "🪘",
    description: "Âm trầm sâu, thư giãn cơ thể",
  },
  {
    id: "none",
    label: "Im lặng",
    emoji: "🤫",
    description: "Không phát chuông",
  },
];

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Play a synthesized meditation bell strike.
 * Uses additive harmonic partials with realistic exponential decay.
 */
export function playMeditationBell(
  sound: BellSoundId,
  options?: { volume?: number; strikes?: number }
): void {
  if (sound === "none") return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const volume = Math.min(1, Math.max(0.05, options?.volume ?? 0.55));
  const strikes = Math.min(3, Math.max(1, options?.strikes ?? 1));

  const strikeBell = (startOffsetSec: number) => {
    const now = ctx.currentTime + startOffsetSec;
    const master = ctx.createGain();
    master.gain.setValueAtTime(volume, now);
    master.connect(ctx.destination);

    // Partial definitions: [frequencyHz, relativeGain, decaySeconds]
    let partials: [number, number, number][];
    if (sound === "singing_bowl") {
      partials = [
        [256, 0.55, 5.2],
        [513.5, 0.28, 4.4],
        [774, 0.16, 3.2],
        [1036, 0.08, 2.2],
        [1548, 0.04, 1.4],
      ];
    } else if (sound === "temple_bell") {
      partials = [
        [432, 0.5, 4.6],
        [866, 0.25, 3.4],
        [1298, 0.14, 2.3],
        [1740, 0.06, 1.4],
      ];
    } else {
      // soft_gong
      partials = [
        [130.8, 0.65, 6.2],
        [196.5, 0.3, 5.0],
        [262.4, 0.22, 4.2],
        [394, 0.1, 2.8],
        [528, 0.05, 1.8],
      ];
    }

    for (const [freq, gainVal, decay] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      // Gentle 12ms attack to avoid click, then smooth exponential ring-out
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      osc.connect(gain);
      gain.connect(master);

      osc.start(now);
      osc.stop(now + decay + 0.05);
    }
  };

  for (let i = 0; i < strikes; i++) {
    strikeBell(i * 1.4);
  }
}

/**
 * Request Screen Wake Lock while meditating so mobile/laptop screens don't
 * sleep and suspend browser timers. Fails silently if unsupported.
 */
export async function acquireWakeLock(): Promise<(() => void) | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null;
  }
  try {
    const sentinel = await (
      navigator as Navigator & {
        wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      }
    ).wakeLock.request("screen");
    return () => {
      sentinel.release().catch(() => {});
    };
  } catch {
    return null;
  }
}
