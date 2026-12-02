/**
 * Small synthesized cues. No audio files. Web Audio is missing or blocked
 * on some old browsers; every call no-ops in that case.
 * iOS only starts a context from a user gesture, so unlock() runs on the
 * first tap.
 */

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let enabled = true;
let noise: AudioBuffer | null = null;

function ctor(): AudioCtor | null {
  const w = window as unknown as { webkitAudioContext?: AudioCtor };
  if (typeof AudioContext !== "undefined") return AudioContext;
  if (w.webkitAudioContext) return w.webkitAudioContext;
  return null;
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  if (!on && ctx && ctx.state === "running") {
    ctx.suspend().catch(function () {
      /* ignore */
    });
  }
}

export function unlockAudio(): void {
  const C = ctor();
  if (!C) return;
  if (!ctx) {
    try {
      ctx = new C();
    } catch (err) {
      ctx = null;
      return;
    }
  }
  if (ctx && enabled && ctx.state === "suspended") {
    ctx.resume().catch(function () {
      /* ignore */
    });
  }
}

function buffer(): AudioBuffer | null {
  if (!ctx) return null;
  if (noise) return noise;
  const length = Math.floor(ctx.sampleRate * 0.2);
  noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number): void {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playClick(): void {
  unlockAudio();
  tone(640, 0.06, "square", 0.04);
}

export function playLock(): void {
  unlockAudio();
  tone(520, 0.08, "triangle", 0.06);
  window.setTimeout(function () {
    tone(780, 0.1, "triangle", 0.05);
  }, 70);
}

export function playRattle(): void {
  if (!ctx || !enabled) return;
  const src = ctx.createBufferSource();
  const buf = buffer();
  if (!buf) return;
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 900;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.2);
}

export function playShot(): void {
  if (!ctx || !enabled) return;
  tone(96, 0.22, "sine", 0.12);
  const src = ctx.createBufferSource();
  const buf = buffer();
  if (!buf) return;
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1800, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.18);
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.22);
}

export function playWhiff(): void {
  if (!ctx || !enabled) return;
  const src = ctx.createBufferSource();
  const buf = buffer();
  if (!buf) return;
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1200;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.05, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.12);
}

export function playPeg(): void {
  tone(210, 0.07, "sine", 0.07);
  tone(140, 0.09, "triangle", 0.04);
}

export function playWin(): void {
  tone(523, 0.12, "triangle", 0.06);
  window.setTimeout(function () {
    tone(659, 0.12, "triangle", 0.06);
  }, 120);
  window.setTimeout(function () {
    tone(784, 0.22, "triangle", 0.07);
  }, 240);
}
