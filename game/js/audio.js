// audio.js — tiny WebAudio synth: mirror clink, beam lock chord,
// shard chime rising with the chain, sentinel thud, finish fanfare.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.12, type = 'sine', vol = 0.16, when = 0, slide = 0) {
  if (muted) return; const a = ac(); if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  step: () => tone(180 + Math.random() * 40, 0.05, 'triangle', 0.04),
  rotate: () => { tone(1320, 0.09, 'triangle', 0.14); tone(1980, 0.14, 'sine', 0.10, 0.05); },
  shard: (chain) => tone(740 * Math.pow(1.12, chain), 0.16, 'sine', 0.15),
  key: () => { tone(880, 0.1, 'triangle', 0.15); tone(1318, 0.18, 'triangle', 0.15, 0.09); },
  gate: () => tone(140, 0.35, 'sawtooth', 0.08, 0, 160),
  charge: () => { tone(523, 0.2, 'sine', 0.14); tone(784, 0.25, 'sine', 0.14, 0.1); tone(1046, 0.4, 'sine', 0.16, 0.2); },
  bump: () => tone(110, 0.25, 'square', 0.12, 0, -50),
  denied: () => tone(220, 0.15, 'square', 0.08),
  finish: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.16, i * 0.11)),
};
