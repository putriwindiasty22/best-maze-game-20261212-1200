// maze.js — hedge-labyrinth generation: recursive backtracker + a few braided loops,
// then keys/doors/gems placed along the solution path so every level is provably solvable.
import { makeRng } from './random.js';

export const TILE = { WALL: 0, FLOOR: 1, DOOR: 2 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Cells are (cx, cy); tiles are (2cx+1, 2cy+1) with wall tiles between them.
export function generateMaze(spec, seed) {
  const rng = makeRng(seed * 7919 + spec.level * 104729);
  const { cols, rows } = spec;
  const tw = cols * 2 + 1, th = rows * 2 + 1;
  const tiles = new Uint8Array(tw * th); // all WALL
  const at = (x, y) => y * tw + x;
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  seen[0] = 1; tiles[at(1, 1)] = TILE.FLOOR;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = DIRS.map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
      .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx]);
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = rng.pick(opts);
    tiles[at(2 * cx + 1 + dx, 2 * cy + 1 + dy)] = TILE.FLOOR;   // knock the hedge between
    tiles[at(2 * nx + 1, 2 * ny + 1)] = TILE.FLOOR;
    seen[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid: open ~7% of remaining inner walls so there are loops and wrong turns with escapes.
  for (let y = 1; y < th - 1; y++) for (let x = 1; x < tw - 1; x++) {
    if (tiles[at(x, y)] !== TILE.WALL) continue;
    const horiz = tiles[at(x - 1, y)] !== TILE.WALL && tiles[at(x + 1, y)] !== TILE.WALL;
    const vert = tiles[at(x, y - 1)] !== TILE.WALL && tiles[at(x, y + 1)] !== TILE.WALL;
    if ((horiz || vert) && rng.next() < 0.07) tiles[at(x, y)] = TILE.FLOOR;
  }
  const start = { cx: 0, cy: 0 };
  const exit = { cx: cols - 1, cy: rows - 1 };
  const solution = bfsPath(tiles, tw, th, cellTile(start), cellTile(exit), null) || [];
  // Doors sit ON the solution path; each key sits on the path before its door (or in a
  // short side branch off that stretch), so the keeper can always reach key → door → gate.
  const doors = [], keys = [], used = new Set([keyOf(cellTile(start)), keyOf(cellTile(exit))]);
  const pathCells = solution.filter((p) => p.x % 2 === 1 && p.y % 2 === 1);
  for (let i = 0; i < spec.doors; i++) {
    const frac = (i + 1) / (spec.doors + 1);
    const idx = Math.min(pathCells.length - 2, Math.max(2, Math.floor(pathCells.length * frac)));
    // door tile = the passage tile just before that path cell
    const cell = pathCells[idx], prev = solution[solution.indexOf(cell) - 1];
    if (!prev || used.has(keyOf(prev))) continue;
    const door = { x: prev.x, y: prev.y, color: i, open: false };
    tiles[at(prev.x, prev.y)] = TILE.DOOR;
    doors.push(door); used.add(keyOf(prev));
    const keySpot = pickKeySpot(tiles, tw, th, pathCells.slice(0, idx), used, rng);
    if (keySpot) { keys.push({ x: keySpot.x, y: keySpot.y, color: i, taken: false }); used.add(keyOf(keySpot)); }
    else { tiles[at(prev.x, prev.y)] = TILE.FLOOR; doors.pop(); used.delete(keyOf(prev)); }
  }
  // Gems reward detours: prefer dead ends, then any free cell.
  const gems = [];
  const cells = [];
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const t = { x: 2 * cx + 1, y: 2 * cy + 1 };
    if (used.has(keyOf(t))) continue;
    const deg = DIRS.filter(([dx, dy]) => tiles[(t.y + dy) * tw + t.x + dx] !== TILE.WALL).length;
    cells.push({ ...t, dead: deg <= 1 });
  }
  rng.shuffle(cells);
  cells.sort((a, b) => Number(b.dead) - Number(a.dead));
  for (const t of cells.slice(0, spec.gems)) {
    used.add(keyOf(t));
    gems.push({ x: t.x, y: t.y, taken: false, hue: rng.pick([190, 265, 330, 45]) });
  }
  return { tiles, tw, th, cols, rows, start, exit, doors, keys, gems, solution, rng };
}
export const cellTile = (c) => ({ x: 2 * c.cx + 1, y: 2 * c.cy + 1 });
export const keyOf = (p) => `${p.x},${p.y}`;

function pickKeySpot(tiles, tw, th, beforeCells, used, rng) {
  // Prefer a dead-end-ish cell reachable before the door; fall back to a path cell.
  const cands = rng.shuffle([...beforeCells]).filter((p) => !used.has(keyOf(p)));
  for (const c of cands) {
    const deg = DIRS.filter(([dx, dy]) => tiles[(c.y + dy) * tw + c.x + dx] !== TILE.WALL).length;
    if (deg <= 2) return c;
  }
  return cands[0] || null;
}

// BFS over tiles. `passable(x,y)` may veto tiles (locked doors). Returns tile list or null.
export function bfsPath(tiles, tw, th, from, to, passable) {
  const prev = new Int32Array(tw * th).fill(-2);
  const q = [from.y * tw + from.x];
  prev[q[0]] = -1;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % tw, cy = Math.floor(cur / tw);
    if (cx === to.x && cy === to.y) {
      const path = [];
      for (let n = cur; n !== -1; n = prev[n]) path.push({ x: n % tw, y: Math.floor(n / tw) });
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const ni = ny * tw + nx;
      if (prev[ni] !== -2 || tiles[ni] === TILE.WALL) continue;
      if (passable && !passable(nx, ny)) continue;
      prev[ni] = cur; q.push(ni);
    }
  }
  return null;
}
export function bfsDistances(tiles, tw, th, from, passable) {
  const dist = new Int32Array(tw * th).fill(-1);
  const q = [from.y * tw + from.x];
  dist[q[0]] = 0;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % tw, cy = Math.floor(cur / tw);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const ni = ny * tw + nx;
      if (dist[ni] !== -1 || tiles[ni] === TILE.WALL) continue;
      if (passable && !passable(nx, ny)) continue;
      dist[ni] = dist[cur] + 1; q.push(ni);
    }
  }
  return dist;
}
