// input.js — keyboard + mouse. Exposes a held-direction vector and one-shot actions.
import { mazeOrigin } from './render.js';
import { setClickTarget } from './world.js';

export function createInput(canvas, world, actions) {
  const keys = new Set();
  const input = { x: 0, y: 0 };
  const recompute = () => {
    input.x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k); recompute();
    if (k === 'p' || k === 'escape') actions.pause();
    else if (k === 'r') actions.restart();
    else if (k === 'm') actions.mute();
    else if (k === 'enter' || k === ' ') actions.confirm();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); recompute(); });
  window.addEventListener('blur', () => { keys.clear(); recompute(); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // right-click shouldn't interrupt a run
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    if (world.screen !== 'play') { actions.confirm(); return; }
    const { x: ox, y: oy, ts } = mazeOrigin(world);
    const tx = Math.floor((px - ox) / ts), ty = Math.floor((py - oy) / ts);
    if (tx >= 0 && ty >= 0 && tx < world.maze.tw && ty < world.maze.th) {
      if (!setClickTarget(world, tx, ty)) actions.unreachable();
    }
  });
  return input;
}
