// world.js — game state and rules: movement, collision, wisps, pickups, scoring, win.
import { levelSpec, PLAYER, WISP, SCORE, EXPLORE_RADIUS } from './config.js';
import { generateMaze, bfsPath, bfsDistances, TILE, cellTile } from './maze.js';
import { sfx } from './audio.js';

export function createWorld(seed) {
  return {
    seed, screen: 'title', // title | play | pause | win
    level: 1, score: 0, totalSteps: 0, totalTime: 0,
    maze: null, spec: null, player: null, wisps: [],
    keysHeld: new Set(), explored: new Set(), particles: [], floaters: [],
    time: 0, steps: 0, penalty: 0, message: '', messageT: 0, shake: 0, lastCell: '',
    winStats: null, clickPath: [], facing: 1, walkPhase: 0,
  };
}
export function startLevel(w, level) {
  w.level = level;
  w.spec = levelSpec(level);
  w.maze = generateMaze(w.spec, w.seed);
  const s = cellTile(w.maze.start);
  w.player = { x: s.x + 0.5, y: s.y + 0.5, vx: 0, vy: 0 };
  w.keysHeld = new Set();
  w.explored = new Set();
  w.particles = []; w.floaters = []; w.clickPath = [];
  w.time = 0; w.steps = 0; w.penalty = 0; w.winStats = null;
  w.message = level === 1 ? 'Find the glowing gate!' : `Level ${level} — the hedge grows taller…`;
  w.messageT = 3;
  // Wisps spawn far from the start, on floor cells.
  const dist = bfsDistances(w.maze.tiles, w.maze.tw, w.maze.th, s, null);
  const far = [];
  for (let y = 1; y < w.maze.th; y += 2) for (let x = 1; x < w.maze.tw; x += 2) {
    if (dist[y * w.maze.tw + x] > 14) far.push({ x, y, d: dist[y * w.maze.tw + x] });
  }
  far.sort((a, b) => b.d - a.d);
  w.wisps = [];
  for (let i = 0; i < w.spec.wisps && far.length; i++) {
    const spot = far.splice(Math.floor(far.length * (i / Math.max(1, w.spec.wisps))), 1)[0] || far.pop();
    w.wisps.push({ x: spot.x + 0.5, y: spot.y + 0.5, path: [], repath: Math.random() * 0.6, cool: 0, phase: i * 1.7 });
  }
  revealAround(w);
  w.screen = 'play';
}
function revealAround(w) {
  const px = Math.floor(w.player.x), py = Math.floor(w.player.y);
  const r = Math.ceil(EXPLORE_RADIUS);
  for (let y = py - r; y <= py + r; y++) for (let x = px - r; x <= px + r; x++) {
    if (x < 0 || y < 0 || x >= w.maze.tw || y >= w.maze.th) continue;
    if ((x - px) ** 2 + (y - py) ** 2 <= EXPLORE_RADIUS ** 2) w.explored.add(`${x},${y}`);
  }
}
export function doorAt(w, x, y) { return w.maze.doors.find((d) => d.x === x && d.y === y); }
function solid(w, x, y) {
  if (x < 0 || y < 0 || x >= w.maze.tw || y >= w.maze.th) return true;
  const t = w.maze.tiles[y * w.maze.tw + x];
  if (t === TILE.WALL) return true;
  if (t === TILE.DOOR) { const d = doorAt(w, x, y); return !(d && d.open); }
  return false;
}
function collides(w, x, y) {
  const r = PLAYER.radius;
  for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    if (solid(w, Math.floor(x + ox), Math.floor(y + oy))) return true;
  }
  return false;
}
export function setClickTarget(w, tx, ty) {
  const from = { x: Math.floor(w.player.x), y: Math.floor(w.player.y) };
  const pass = (x, y) => { const d = doorAt(w, x, y); return !d || d.open || w.keysHeld.has(d.color); };
  const path = bfsPath(w.maze.tiles, w.maze.tw, w.maze.th, from, { x: tx, y: ty }, pass);
  if (path && path.length > 1) { w.clickPath = path.slice(1); return true; }
  return false;
}
function burst(w, x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 2.2;
    w.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 0.7, t: 0, color });
  }
}
function floater(w, x, y, text, color) { w.floaters.push({ x, y, text, color, t: 0 }); }
function say(w, text) { w.message = text; w.messageT = 2.6; }

export function updateWorld(w, dt, input) {
  if (w.screen !== 'play') return;
  w.time += dt;
  if (w.messageT > 0) w.messageT -= dt;
  if (w.shake > 0) w.shake = Math.max(0, w.shake - dt * 3);
  // --- movement: keys win over click-path ---
  let mx = input.x, my = input.y;
  if (mx || my) w.clickPath = [];
  else if (w.clickPath.length) {
    const t = w.clickPath[0];
    const dx = t.x + 0.5 - w.player.x, dy = t.y + 0.5 - w.player.y;
    if (Math.hypot(dx, dy) < 0.09) w.clickPath.shift();
    else { const m = Math.hypot(dx, dy); mx = dx / m; my = dy / m; }
  }
  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= Math.max(1, mag); my /= Math.max(1, mag);
    if (mx) w.facing = Math.sign(mx);
    const nx = w.player.x + mx * PLAYER.speed * dt;
    const ny = w.player.y + my * PLAYER.speed * dt;
    let moved = false;
    if (!collides(w, nx, w.player.y)) { w.player.x = nx; moved = true; }
    if (!collides(w, w.player.x, ny)) { w.player.y = ny; moved = true; }
    if (!moved && input.x + input.y !== 0) tryBumpDoor(w, mx, my);
    if (moved) w.walkPhase += dt * 11;
  }
  const cell = `${Math.floor(w.player.x)},${Math.floor(w.player.y)}`;
  if (cell !== w.lastCell) {
    if (w.lastCell) { w.steps++; if (w.steps % 2 === 0) sfx.step(); }
    w.lastCell = cell;
    revealAround(w);
  }
  // --- doors: walk into a locked door holding its key and it opens ---
  for (const d of w.maze.doors) {
    if (d.open) continue;
    const near = Math.abs(w.player.x - (d.x + 0.5)) < 1.05 && Math.abs(w.player.y - (d.y + 0.5)) < 1.05;
    if (near && w.keysHeld.has(d.color)) {
      d.open = true; w.score += SCORE.door;
      burst(w, d.x + 0.5, d.y + 0.5, '#ffd76a', 22);
      floater(w, d.x + 0.5, d.y, `Gate open +${SCORE.door}`, '#ffd76a');
      say(w, 'The gate swings open…'); sfx.door();
    }
  }
  // --- pickups ---
  for (const k of w.maze.keys) {
    if (!k.taken && Math.hypot(w.player.x - k.x - 0.5, w.player.y - k.y - 0.5) < 0.55) {
      k.taken = true; w.keysHeld.add(k.color); w.score += SCORE.key;
      burst(w, k.x + 0.5, k.y + 0.5, '#ffe9a8');
      floater(w, k.x + 0.5, k.y, `Key +${SCORE.key}`, '#ffe9a8');
      say(w, 'Key found — it fits a matching gate.'); sfx.key();
    }
  }
  for (const g of w.maze.gems) {
    if (!g.taken && Math.hypot(w.player.x - g.x - 0.5, w.player.y - g.y - 0.5) < 0.55) {
      g.taken = true; w.score += SCORE.gem;
      burst(w, g.x + 0.5, g.y + 0.5, `hsl(${g.hue} 90% 70%)`);
      floater(w, g.x + 0.5, g.y, `+${SCORE.gem}`, '#bfe9ff'); sfx.gem();
    }
  }
  updateWisps(w, dt);
  // --- exit ---
  const ex = cellTile(w.maze.exit);
  if (Math.hypot(w.player.x - ex.x - 0.5, w.player.y - ex.y - 0.5) < 0.6) finishLevel(w);
  // --- fx ---
  for (const p of w.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt; }
  w.particles = w.particles.filter((p) => p.t < p.life);
  for (const f of w.floaters) { f.t += dt; f.y -= dt * 0.7; }
  w.floaters = w.floaters.filter((f) => f.t < 1.4);
}
function tryBumpDoor(w, mx, my) {
  const tx = Math.floor(w.player.x + mx * 0.8), ty = Math.floor(w.player.y + my * 0.8);
  const d = doorAt(w, tx, ty);
  if (d && !d.open && !w.keysHeld.has(d.color)) {
    say(w, 'Locked — find the matching key first.'); sfx.locked();
  } else sfx.bump();
}
function updateWisps(w, dt) {
  for (const wis of w.wisps) {
    wis.cool = Math.max(0, wis.cool - dt);
    wis.repath -= dt;
    if (wis.repath <= 0) {
      wis.repath = 0.9 + Math.random() * 0.7;
      // Wisps drift toward the keeper when near, else wander the hedge.
      const nearPlayer = Math.hypot(wis.x - w.player.x, wis.y - w.player.y) < 9;
      const target = nearPlayer
        ? { x: Math.floor(w.player.x), y: Math.floor(w.player.y) }
        : { x: 1 + 2 * Math.floor(Math.random() * w.maze.cols), y: 1 + 2 * Math.floor(Math.random() * w.maze.rows) };
      const pass = (x, y) => { const d = doorAt(w, x, y); return !d || d.open; };
      const path = bfsPath(w.maze.tiles, w.maze.tw, w.maze.th,
        { x: Math.floor(wis.x), y: Math.floor(wis.y) }, target, pass);
      wis.path = path ? path.slice(1, 14) : [];
    }
    if (wis.path.length) {
      const t = wis.path[0];
      const dx = t.x + 0.5 - wis.x, dy = t.y + 0.5 - wis.y, m = Math.hypot(dx, dy);
      if (m < 0.08) wis.path.shift();
      else { wis.x += (dx / m) * WISP.speed * dt; wis.y += (dy / m) * WISP.speed * dt; }
    }
    if (wis.cool === 0 && Math.hypot(wis.x - w.player.x, wis.y - w.player.y) < 0.62) {
      wis.cool = WISP.touchCooldownSec;
      w.penalty += WISP.touchPenaltySec; w.shake = 1;
      burst(w, w.player.x, w.player.y, '#cfe8ff', 20);
      floater(w, w.player.x, w.player.y - 0.6, `Wisp! +${WISP.touchPenaltySec}s`, '#cfe8ff');
      say(w, 'A wisp brushes your lantern — time slips away!');
      sfx.wisp();
    }
  }
}
export function effectiveTime(w) { return w.time + w.penalty; }
function finishLevel(w) {
  const t = effectiveTime(w);
  const timeBonus = Math.max(0, Math.round((w.spec.parSec - t) * SCORE.perSecondLeft));
  const stepCost = w.steps * SCORE.perStep;
  const gained = SCORE.levelBase + timeBonus + stepCost;
  w.score += gained; w.totalSteps += w.steps; w.totalTime += t;
  w.winStats = { level: w.level, time: t, steps: w.steps, penalty: w.penalty,
    gems: w.maze.gems.filter((g) => g.taken).length, gemsTotal: w.maze.gems.length,
    timeBonus, stepCost, gained, score: w.score };
  burst(w, w.player.x, w.player.y, '#ffe9a8', 40);
  w.screen = 'win';
  sfx.win();
}
export const gemsTaken = (w) => w.maze ? w.maze.gems.filter((g) => g.taken).length : 0;
