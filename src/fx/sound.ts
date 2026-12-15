// Sound effects. Every effect is synthesised with Web Audio (no files needed), so the
// app works offline and nothing has a licence to track. Recorded CC0 samples or your
// own recordings can replace any effect later via registerSample(). Off by default.

import { useStore } from '../state/store';

export type Sfx =
  | 'snip' | 'tear' | 'tape' | 'tapeRip' | 'peel' | 'place' | 'stamp' | 'page' | 'cover'
  | 'ring' | 'staple' | 'clip' | 'pop' | 'click' | 'sparkle' | 'whoosh' | 'unfold' | 'buzz';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const samples = new Map<Sfx, AudioBuffer[]>();

function ac() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  master!.gain.value = useStore.getState().settings.soundVolume;
  return ctx;
}

const enabled = () => useStore.getState().settings.sound;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function noise(c: AudioContext, t: number, dur: number, opts: {
  type?: BiquadFilterType; f0: number; f1?: number; q?: number; gain: number; attack?: number;
}) {
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = rnd(0.9, 1.1);
  const f = c.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.f0, t);
  if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t + dur);
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

function tone(c: AudioContext, t: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const SYNTH: Record<Sfx, (c: AudioContext, t: number, k: number) => void> = {
  // two blades meeting: a bright metallic tick on top of a short paper crunch
  snip: (c, t, k) => {
    noise(c, t, 0.05, { f0: 3800 * k, q: 2.5, gain: 0.5 });
    noise(c, t + 0.008, 0.035, { type: 'highpass', f0: 6000, gain: 0.25 });
    tone(c, t, 0.03, 5200 * k, 3800, 0.04, 'triangle');
  },
  tear: (c, t, k) => {
    for (let i = 0; i < 9; i++) noise(c, t + i * rnd(0.012, 0.03), rnd(0.03, 0.07), { f0: rnd(900, 2600) * k, q: 1.4, gain: rnd(0.15, 0.4) });
  },
  tape: (c, t) => noise(c, t, 0.35, { f0: 1800, f1: 3200, q: 6, gain: 0.18, attack: 0.03 }),
  tapeRip: (c, t) => { noise(c, t, 0.08, { f0: 2500, q: 3, gain: 0.45 }); noise(c, t + 0.03, 0.05, { f0: 4200, q: 4, gain: 0.25 }); },
  peel: (c, t) => noise(c, t, 0.22, { f0: 700, f1: 2400, q: 3, gain: 0.25, attack: 0.02 }),
  place: (c, t) => { tone(c, t, 0.08, 180, 90, 0.25); noise(c, t, 0.05, { type: 'lowpass', f0: 900, gain: 0.2 }); },
  stamp: (c, t) => { tone(c, t, 0.12, 120, 50, 0.6); noise(c, t, 0.06, { type: 'lowpass', f0: 600, gain: 0.35 }); },
  page: (c, t, k) => noise(c, t, 0.45, { f0: 1200 * k, f1: 5000 * k, q: 0.7, gain: 0.22, attack: 0.08 }),
  cover: (c, t) => { tone(c, t, 0.15, 140, 60, 0.5); noise(c, t, 0.1, { type: 'lowpass', f0: 500, gain: 0.3 }); },
  ring: (c, t) => { tone(c, t, 0.06, 2600, 2400, 0.12, 'triangle'); tone(c, t + 0.05, 0.05, 3100, 2900, 0.08, 'triangle'); },
  staple: (c, t) => { noise(c, t, 0.03, { type: 'highpass', f0: 3000, gain: 0.5 }); tone(c, t + 0.02, 0.05, 900, 400, 0.2, 'square'); },
  clip: (c, t) => tone(c, t, 0.05, 3400, 2600, 0.1, 'triangle'),
  pop: (c, t, k) => tone(c, t, 0.09, 600 * k, 1200 * k, 0.25),
  click: (c, t) => noise(c, t, 0.02, { type: 'highpass', f0: 4000, gain: 0.25 }),
  sparkle: (c, t, k) => { for (let i = 0; i < 5; i++) tone(c, t + i * 0.045, 0.25, rnd(1800, 3600) * k, rnd(2000, 4000), 0.06); },
  whoosh: (c, t) => noise(c, t, 0.4, { f0: 400, f1: 2400, q: 0.8, gain: 0.2, attack: 0.12 }),
  unfold: (c, t) => { noise(c, t, 0.3, { f0: 600, f1: 1600, q: 1, gain: 0.2, attack: 0.05 }); noise(c, t + 0.18, 0.12, { f0: 1800, q: 2, gain: 0.15 }); },
  buzz: (c, t) => tone(c, t, 0.4, 120, 118, 0.03, 'sawtooth'),
};

/** Plays an effect. `pitch` nudges the sound (1 = normal); each call varies slightly anyway. */
export function play(sfx: Sfx, opts: { pitch?: number; volume?: number } = {}) {
  if (!enabled()) return;
  const c = ac();
  const t = c.currentTime + 0.005;
  const k = (opts.pitch ?? 1) * rnd(0.94, 1.06);
  const rec = samples.get(sfx);
  if (rec?.length) {
    const src = c.createBufferSource();
    src.buffer = rec[Math.floor(Math.random() * rec.length)];
    src.playbackRate.value = k;
    const g = c.createGain();
    g.gain.value = opts.volume ?? 1;
    src.connect(g).connect(master!);
    src.start(t);
    return;
  }
  SYNTH[sfx](c, t, k);
}

/** Replace an effect with a recorded sample (several = random pick). */
export async function registerSample(sfx: Sfx, data: ArrayBuffer) {
  const c = ac();
  const buf = await c.decodeAudioData(data.slice(0));
  samples.set(sfx, [...(samples.get(sfx) ?? []), buf]);
}

/** Continuous paper/pen scratch whose loudness follows a speed (0..1). */
export function scratchLoop() {
  if (!enabled()) return { set() {}, stop() {} };
  const c = ac();
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 2400;
  f.Q.value = 0.9;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(master!);
  src.start();
  return {
    set(speed: number, tone = 1) {
      g.gain.setTargetAtTime(Math.min(0.25, speed * 0.25), c.currentTime, 0.03);
      f.frequency.setTargetAtTime((1500 + speed * 2500) * tone, c.currentTime, 0.05);
    },
    stop() {
      g.gain.setTargetAtTime(0, c.currentTime, 0.03);
      setTimeout(() => src.stop(), 200);
    },
  };
}

/**
 * Paper being bent or slid: a soft rustle that follows the pen's speed (0..1), with little
 * crackles that come more often the faster it moves.
 */
export function rustleLoop() {
  if (!enabled()) return { set(_speed: number) {}, stop() {} };
  const c = ac();
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1400;
  f.Q.value = 0.6;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(master!);
  src.start();
  let lastCrackle = 0;
  return {
    set(speed: number) {
      const s = Math.max(0, Math.min(1, speed));
      g.gain.setTargetAtTime(s * 0.16, c.currentTime, 0.04);
      f.frequency.setTargetAtTime(900 + s * 2600, c.currentTime, 0.06);
      const now = c.currentTime;
      if (s > 0.08 && now - lastCrackle > 0.09 - s * 0.06 && Math.random() < 0.35 + s * 0.5) {
        lastCrackle = now;
        noise(c, now + 0.002, rnd(0.015, 0.04), { f0: rnd(1800, 4200), q: 2, gain: 0.05 + s * 0.2 });
      }
    },
    stop() {
      g.gain.setTargetAtTime(0, c.currentTime, 0.05);
      setTimeout(() => src.stop(), 250);
    },
  };
}
