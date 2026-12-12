// shots.js — deterministic staged scenes for screenshots: ?shot=start|play|end|win&seed=N&level=L
// Each scene walks the real solution path, so the minimap, HUD and pickups look honestly played.
import { startLevel, updateWorld } from './world.js';
import { cellTile } from './maze.js';

export function applyShot(w, params) {
  const shot = params.get('shot');
  if (!shot) return false;
  const level = Math.max(1, Number(params.get('level')) || (shot === 'end' ? 2 : 1));
  startLevel(w, level);
  if (shot === 'start') { w.screen = 'title'; return true; }
  // Walk along the solution, opening doors with their keys, until the staged fraction.
  const frac = shot === 'play' ? 0.52 : shot === 'end' ? 0.82 : 1;
  walkSolution(w, frac);
  if (shot === 'win') {
    const ex = cellTile(w.maze.exit);
    w.player.x = ex.x + 0.5; w.player.y = ex.y + 0.5;
    updateWorld(w, 0.016, { x: 0, y: 0 }); // triggers finishLevel → win screen
  } else {
    w.screen = 'play';
    w.message = shot === 'end' ? 'Almost there — the gate is close!' : 'The gate glows beyond the hedge…';
    w.messageT = 99;
  }
  return true;
}
function walkSolution(w, frac) {
  const path = w.maze.solution;
  const upto = Math.max(2, Math.floor(path.length * frac));
  const stepDt = 1 / 30;
  for (let i = 1; i < upto; i++) {
    // Teleport-walk tile by tile through the real update loop so steps, time,
    // explored map, keys, doors and gems all register exactly as in play.
    const target = path[i];
    let guard = 0;
    while (guard++ < 40) {
      const dx = target.x + 0.5 - w.player.x, dy = target.y + 0.5 - w.player.y;
      const m = Math.hypot(dx, dy);
      if (m < 0.07) break;
      updateWorld(w, stepDt, { x: dx / m, y: dy / m });
      if (w.screen !== 'play') return;
    }
    // Detour to grab any key whose door lies ahead and is near the path.
    for (const k of w.maze.keys) {
      if (!k.taken && Math.abs(k.x - target.x) + Math.abs(k.y - target.y) <= 6) {
        w.player.x = k.x + 0.5; w.player.y = k.y + 0.5;
        updateWorld(w, stepDt, { x: 0, y: 0 });
        w.player.x = target.x + 0.5; w.player.y = target.y + 0.5;
        updateWorld(w, stepDt, { x: 0, y: 0 });
      }
    }
  }
  // Settle wisps into visible-but-not-touching spots and freeze a believable clock.
  // Park the first wisp a few tiles ahead on the solution so it shows in frame.
  const ahead = path[Math.min(path.length - 1, upto + 7)];
  if (w.wisps[0] && ahead) { w.wisps[0].x = ahead.x + 0.5; w.wisps[0].y = ahead.y + 0.5; w.wisps[0].path = []; }
  w.wisps.forEach((wis, i) => { wis.cool = 99; wis.phase = i * 1.7; });
  if (w.time < 24) w.time = 24 + w.level * 17;
}
