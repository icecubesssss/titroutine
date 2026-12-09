// Procedural Web Audio API ambient sound mixer (Moodist-inspired).
// Zero external MP3 files, 100% offline-capable, zero copyright issues,
// and safe to mix simultaneously with YouTube IFrame playback.

export type AmbientChannelId = "rain" | "brown" | "fireplace" | "wind";

export interface AmbientChannelMeta {
  id: AmbientChannelId;
  label: string;
  emoji: string;
  description: string;
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  { id: "rain", label: "Mưa rơi", emoji: "🌧️", description: "Tiếng mưa dịu đều ngoài hiên" },
  { id: "brown", label: "Brown Noise", emoji: "🌊", description: "Âm trầm ấm giúp tập trung sâu" },
  { id: "fireplace", label: "Lò sưởi", emoji: "🔥", description: "Tiếng lửa cháy lách tách ấm áp" },
  { id: "wind", label: "Gió nhẹ", emoji: "🍃", description: "Gió thoảng qua tán cây yên tĩnh" },
];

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
