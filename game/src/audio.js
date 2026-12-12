// audio.js — tiny generated WebAudio chimes; no audio files, created on first user gesture.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
let master = null;
function ensure() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); // keep stacked chimes from clipping
      master = ctx.createGain(); master.gain.value = 0.9;
      master.connect(comp).connect(ctx.destination);
    } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.14, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master || ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.025); },
  bump() { tone(90, 0.09, 'square', 0.05, 0, 60); },
  gem() { tone(880, 0.12, 'sine', 0.11); tone(1318, 0.18, 'sine', 0.10, 0.07); },
  key() { tone(660, 0.1, 'triangle', 0.12); tone(990, 0.16, 'triangle', 0.12, 0.08); },
  door() { tone(196, 0.3, 'sawtooth', 0.05, 0, 392); tone(523, 0.2, 'sine', 0.09, 0.18); },
  locked() { tone(220, 0.12, 'square', 0.06); tone(185, 0.16, 'square', 0.06, 0.1); },
  wisp() { tone(740, 0.35, 'sine', 0.12, 0, 240); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.13, i * 0.13)); },
  start() { tone(392, 0.14, 'triangle', 0.1); tone(587, 0.2, 'triangle', 0.1, 0.1); },
};
