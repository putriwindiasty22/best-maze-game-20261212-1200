// config.js — every tunable number for Lanternwick in one place.
export const VIEW = { w: 1200, h: 720, mazeX: 24, mazeY: 24, mazeW: 848, mazeH: 672, sideX: 896, sideW: 280 };
export const PLAYER = { speed: 4.6, radius: 0.30 };        // tiles per second, radius in tiles
export const EXPLORE_RADIUS = 4.5;                          // minimap reveal radius, in tiles
export const WISP = { speed: 2.05, touchPenaltySec: 5, touchCooldownSec: 2.5 };
export const SCORE = { gem: 150, key: 60, door: 40, levelBase: 1000, perSecondLeft: 6, perStep: -2 };
export const DOOR_COLORS = [
  { name: 'amber', main: '#f2a93b', dark: '#8a5a12', glow: 'rgba(242,169,59,.55)' },
  { name: 'violet', main: '#b07fe8', dark: '#5d3690', glow: 'rgba(176,127,232,.55)' },
  { name: 'teal', main: '#3fd2c0', dark: '#14665c', glow: 'rgba(63,210,192,.55)' },
  { name: 'rose', main: '#f27d9b', dark: '#8c2f4b', glow: 'rgba(242,125,155,.55)' },
];
// Levels grow: bigger hedge, more locked gates, more wisps, tighter par time.
export function levelSpec(level) {
  const n = Math.max(1, level);
  return {
    level: n,
    cols: Math.min(27, 11 + n * 2),          // maze cells across
    rows: Math.min(19, 7 + n * 2),           // maze cells down
    doors: Math.min(4, n),                   // locked doors (each with a key before it)
    wisps: Math.min(6, 1 + n),
    gems: 4 + n * 2,
    parSec: 55 + n * 35,                     // beat par for the time bonus
  };
}
export const fmtTime = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
