// Procedural Web Audio API ambient sound mixer (Moodist-inspired).
// Zero external MP3 files, 100% offline-capable, zero copyright issues,
// and safe to mix simultaneously with YouTube IFrame playback.

export type AmbientChannelId =
  | "rain"
  | "brown"
  | "fireplace"
  | "wind"
  | "ocean"
  | "cafe"
  | "night_forest"
  | "train";

export interface AmbientChannelMeta {
  id: AmbientChannelId;
  label: string;
  emoji: string;
  description: string;
  /** Focus Token cost to unlock in the Shop (0 = free default). */
  price: number;
}

export function ambientSoundShopKey(id: AmbientChannelId): string {
  return `ambient_sound:${id}`;
}

export function isAmbientChannelUnlocked(
  channel: AmbientChannelMeta,
  unlockedItems: string[] = []
): boolean {
  if (channel.price <= 0) return true;
  return unlockedItems.includes(ambientSoundShopKey(channel.id));
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  { id: "rain", label: "Mưa rơi", emoji: "🌧️", description: "Tiếng mưa dịu đều ngoài hiên", price: 0 },
  { id: "brown", label: "Brown Noise", emoji: "🌊", description: "Âm trầm ấm giúp tập trung sâu", price: 0 },
  { id: "fireplace", label: "Lò sưởi", emoji: "🔥", description: "Tiếng lửa cháy lách tách ấm áp", price: 0 },
  { id: "wind", label: "Gió nhẹ", emoji: "🍃", description: "Gió thoảng qua tán cây yên tĩnh", price: 0 },
  // ── Unlockable Stage 2 Shop Sound Packs (Focus Tokens) ────────────────────
  { id: "ocean", label: "Sóng biển", emoji: "🏖️", description: "Nhịp sóng vỗ bờ êm ái đều đặn", price: 40 },
  { id: "cafe", label: "Quán cà phê", emoji: "☕", description: "Không gian rì rầm ấm cúng như tiệm quen", price: 60 },
  { id: "night_forest", label: "Rừng đêm", emoji: "🦗", description: "Gió đêm mát lành hòa tiếng dế ngân", price: 80 },
  { id: "train", label: "Tàu hỏa", emoji: "🚂", description: "Nhịp bánh tàu lăn đều trên đường ray", price: 100 },
];

export const SHOP_AMBIENT_CHANNELS = AMBIENT_CHANNELS.filter((c) => c.price > 0);

interface ChannelNodes {
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
  timers: number[];
}

function createNoiseBuffer(
  ctx: AudioContext,
  type: "white" | "pink" | "brown",
  seconds = 4
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    if (type === "white") {
      for (let i = 0; i < length; i++) {
        out[i] = Math.random() * 2 - 1;
      }
    } else if (type === "pink") {
      // Paul Kellet's pink noise filter
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
    } else {
      // Integrated Brownian noise
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        out[i] = lastOut * 1.8;
      }
    }
  }
  return buffer;
}

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private channels = new Map<AmbientChannelId, ChannelNodes>();
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildChannel(id: AmbientChannelId): ChannelNodes | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.masterGain);

    const sources: AudioScheduledSourceNode[] = [];
    const timers: number[] = [];

    if (id === "rain") {
      // Soft steady rain: pink noise through gentle bandpass + high shelf damping
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, "pink", 5);
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 320;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2600;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      src.start();
      sources.push(src);
    } else if (id === "brown") {
      // Deep warm brown noise
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, "brown", 6);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;

      src.connect(lp);
      lp.connect(gain);
      src.start();
      sources.push(src);
    } else if (id === "fireplace") {
      // Warm rumble + occasional soft crackle pops
      const rumble = ctx.createBufferSource();
      rumble.buffer = createNoiseBuffer(ctx, "brown", 5);
      rumble.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 220;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.85;

      rumble.connect(lp);
      lp.connect(rumbleGain);
      rumbleGain.connect(gain);
      rumble.start();
      sources.push(rumble);

      // Subtle random crackle scheduler
      const scheduleCrackle = () => {
        if (!this.ctx || !this.channels.has("fireplace")) return;
        const now = this.ctx.currentTime;
        const crackleBuf = createNoiseBuffer(this.ctx, "white", 0.04);
        const burst = this.ctx.createBufferSource();
        burst.buffer = crackleBuf;

        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1800 + Math.random() * 2400;
        bp.Q.value = 3.5;

        const env = this.ctx.createGain();
        const peak = 0.08 + Math.random() * 0.14;
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(peak, now + 0.005);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

        burst.connect(bp);
        bp.connect(env);
        env.connect(gain);
        burst.start(now);
        burst.stop(now + 0.038);

        const nextDelay = 180 + Math.random() * 950;
        const tid = window.setTimeout(scheduleCrackle, nextDelay);
        timers.push(tid);
      };
      const initTimer = window.setTimeout(scheduleCrackle, 350);
      timers.push(initTimer);
    } else if (id === "wind") {
      // Gentle swaying breeze using slow LFO on bandpass frequency
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, "pink", 6);
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 480;
      bp.Q.value = 1.6;

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 190;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      src.connect(bp);
      bp.connect(gain);
      src.start();
      lfo.start();
      sources.push(src, lfo);
    } else if (id === "ocean") {
      // Rolling ocean waves: pink noise with slow LFO modulating lowpass cutoff + swell gain
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, "pink", 6);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 650;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.65;

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.11; // ~9s per wave cycle

      const lfoFreqGain = ctx.createGain();
      lfoFreqGain.gain.value = 380;
      lfo.connect(lfoFreqGain);
      lfoFreqGain.connect(lp.frequency);

      const lfoAmpGain = ctx.createGain();
      lfoAmpGain.gain.value = 0.32;
      lfo.connect(lfoAmpGain);
      lfoAmpGain.connect(swellGain.gain);

      src.connect(lp);
      lp.connect(swellGain);
      swellGain.connect(gain);
      src.start();
      lfo.start();
      sources.push(src, lfo);
    } else if (id === "cafe") {
      // Cozy cafe murmur: warm mid-low pink noise bed + soft gentle porcelain clinks
      const murmur = ctx.createBufferSource();
      murmur.buffer = createNoiseBuffer(ctx, "pink", 6);
      murmur.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 520;
      bp.Q.value = 0.7;

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.23;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      murmur.connect(bp);
      bp.connect(gain);
      murmur.start();
      lfo.start();
      sources.push(murmur, lfo);

      const scheduleClink = () => {
        if (!this.ctx || !this.channels.has("cafe")) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 2100 + Math.random() * 900;

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.035 + Math.random() * 0.025, now + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

        osc.connect(env);
        env.connect(gain);
        osc.start(now);
        osc.stop(now + 0.16);

        const tid = window.setTimeout(scheduleClink, 1800 + Math.random() * 3200);
        timers.push(tid);
      };
      const initClink = window.setTimeout(scheduleClink, 1200);
      timers.push(initClink);
    } else if (id === "night_forest") {
      // Soft dark breeze + subtle rhythmic cricket chirps
      const breeze = ctx.createBufferSource();
      breeze.buffer = createNoiseBuffer(ctx, "brown", 6);
      breeze.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 340;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.55;

      breeze.connect(lp);
      lp.connect(breezeGain);
      breezeGain.connect(gain);
      breeze.start();
      sources.push(breeze);

      const scheduleChirp = () => {
        if (!this.ctx || !this.channels.has("night_forest")) return;
        const now = this.ctx.currentTime;
        const pulses = 3 + Math.floor(Math.random() * 2);
        const baseFreq = 4150 + Math.random() * 220;

        for (let i = 0; i < pulses; i++) {
          const osc = this.ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.value = baseFreq;

          const env = this.ctx.createGain();
          const start = now + i * 0.055;
          env.gain.setValueAtTime(0.0001, start);
          env.gain.exponentialRampToValueAtTime(0.028, start + 0.01);
          env.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);

          osc.connect(env);
          env.connect(gain);
          osc.start(start);
          osc.stop(start + 0.05);
        }

        const tid = window.setTimeout(scheduleChirp, 900 + Math.random() * 1400);
        timers.push(tid);
      };
      const initChirp = window.setTimeout(scheduleChirp, 500);
      timers.push(initChirp);
    } else if (id === "train") {
      // Low cabin rumble + steady rhythmic "clack-clack" rail joints
      const rumble = ctx.createBufferSource();
      rumble.buffer = createNoiseBuffer(ctx, "brown", 6);
      rumble.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 260;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.8;

      rumble.connect(lp);
      lp.connect(rumbleGain);
      rumbleGain.connect(gain);
      rumble.start();
      sources.push(rumble);

      const scheduleClack = () => {
        if (!this.ctx || !this.channels.has("train")) return;
        const now = this.ctx.currentTime;
        // Double thump: clack-clack
        [0, 0.18].forEach((offset) => {
          if (!this.ctx) return;
          const buf = createNoiseBuffer(this.ctx, "brown", 0.08);
          const burst = this.ctx.createBufferSource();
          burst.buffer = buf;

          const bp = this.ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 180;
          bp.Q.value = 1.4;

          const env = this.ctx.createGain();
          const start = now + offset;
          env.gain.setValueAtTime(0.001, start);
          env.gain.exponentialRampToValueAtTime(0.45, start + 0.012);
          env.gain.exponentialRampToValueAtTime(0.001, start + 0.075);

          burst.connect(bp);
          bp.connect(env);
          env.connect(gain);
          burst.start(start);
          burst.stop(start + 0.08);
        });

        const tid = window.setTimeout(scheduleClack, 1050);
        timers.push(tid);
      };
      const initClack = window.setTimeout(scheduleClack, 300);
      timers.push(initClack);
    }

    const nodes: ChannelNodes = { gain, sources, timers };
    this.channels.set(id, nodes);
    return nodes;
  }

  public setChannel(id: AmbientChannelId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    if (clamped <= 0.001) {
      const existing = this.channels.get(id);
      if (existing && this.ctx) {
        existing.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const nodes = this.channels.get(id) ?? this.buildChannel(id);
    if (!nodes || !this.ctx) return;

    // Scale max output conservatively so it sits pleasantly under music/speech
    const scaledGain = clamped * 0.45;
    nodes.gain.gain.setTargetAtTime(scaledGain, this.ctx.currentTime, 0.08);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.06);
    }
  }

  /** Plays a gentle 2-note cozy chime when a Pomodoro interval finishes. */
  public playChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 soft triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = now + idx * 0.14;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  }

  public dispose(): void {
    this.channels.forEach((nodes) => {
      nodes.timers.forEach((t) => window.clearTimeout(t));
      nodes.sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      });
    });
    this.channels.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
