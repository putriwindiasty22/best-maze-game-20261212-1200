// main.js — wires world, input and rendering together; owns the frame loop and buttons.
import { createWorld, startLevel, updateWorld } from './world.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';
import { seedFromUrl } from './random.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const world = createWorld(seedFromUrl());
startLevel(world, Math.max(1, Number(params.get('level')) || 1));
world.screen = 'title';
const staged = applyShot(world, params);

const startBtn = document.getElementById('btn-start');
const soundBtn = document.getElementById('btn-sound');
function refreshButtons() {
  startBtn.textContent = world.screen === 'win' ? `▶ Level ${world.level + 1}`
    : world.screen === 'play' ? '▶ Playing…' : world.screen === 'pause' ? '▶ Resume' : '▶ Start';
  soundBtn.textContent = isMuted() ? 'Sound: off (M)' : 'Sound: on (M)';
}
const actions = {
  confirm() {
    if (world.screen === 'title') { startLevel(world, 1); sfx.start(); }
    else if (world.screen === 'win') { startLevel(world, world.level + 1); sfx.start(); }
    else if (world.screen === 'pause') world.screen = 'play';
    refreshButtons();
  },
  pause() {
    if (world.screen === 'play') world.screen = 'pause';
    else if (world.screen === 'pause') world.screen = 'play';
    refreshButtons();
  },
  restart() { startLevel(world, world.screen === 'title' ? 1 : world.level); sfx.start(); refreshButtons(); },
  mute() { setMuted(!isMuted()); refreshButtons(); },
  unreachable() { world.message = 'No path there — a locked gate blocks the way.'; world.messageT = 2.4; sfx.locked(); },
};
const input = createInput(canvas, world, actions);
startBtn.addEventListener('click', actions.confirm);
document.getElementById('btn-pause').addEventListener('click', actions.pause);
document.getElementById('btn-restart').addEventListener('click', actions.restart);
soundBtn.addEventListener('click', actions.mute);
refreshButtons();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.screen === 'play') { world.screen = 'pause'; refreshButtons(); }
});

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!staged) updateWorld(world, dt, input);
  draw(ctx, world, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
