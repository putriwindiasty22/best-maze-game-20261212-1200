// render.js — all drawing: hedge maze, lantern keeper, portal, minimap, HUD, screens.
import { VIEW, DOOR_COLORS, fmtTime } from './config.js';
import { TILE, cellTile } from './maze.js';
import { effectiveTime, gemsTaken } from './world.js';
import { makeRng } from './random.js';

const hash = makeRng(99).hash2;
export function tileSize(w) {
  return Math.min(VIEW.mazeW / w.maze.tw, VIEW.mazeH / w.maze.th);
}
export function mazeOrigin(w) {
  const ts = tileSize(w);
  return { x: VIEW.mazeX + (VIEW.mazeW - ts * w.maze.tw) / 2, y: VIEW.mazeY + (VIEW.mazeH - ts * w.maze.th) / 2, ts };
}
export function draw(ctx, w, now) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#16281c'); bg.addColorStop(1, '#0c1711');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  if (!w.maze) return;
  ctx.save();
  if (w.shake > 0) ctx.translate((Math.random() - 0.5) * 7 * w.shake, (Math.random() - 0.5) * 7 * w.shake);
  drawMaze(ctx, w, now);
  ctx.restore();
  drawSidebar(ctx, w, now);
  if (w.screen === 'title') drawTitle(ctx, w, now);
  if (w.screen === 'pause') overlay(ctx, 'Paused', 'Press P or Start to keep walking.');
  if (w.screen === 'win') drawWin(ctx, w, now);
}
function drawMaze(ctx, w, now) {
  const { x: ox, y: oy, ts } = mazeOrigin(w);
  const { tiles, tw, th } = w.maze;
  // stone floor with checker + speckle
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const px = ox + x * ts, py = oy + y * ts;
    if (tiles[y * tw + x] === TILE.WALL) continue;
    ctx.fillStyle = (x + y) % 2 ? '#3a4d38' : '#42563d';
    ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
    ctx.fillStyle = 'rgba(255,240,200,.07)';
    ctx.beginPath(); ctx.arc(px + ts * (0.25 + hash(x, y, 1) * 0.5), py + ts * (0.25 + hash(x, y, 2) * 0.5), ts * 0.07, 0, 7); ctx.fill();
  }
  // click-path breadcrumbs
  ctx.fillStyle = 'rgba(255,233,168,.75)';
  for (const p of w.clickPath) { ctx.beginPath(); ctx.arc(ox + (p.x + 0.5) * ts, oy + (p.y + 0.5) * ts, ts * 0.09, 0, 7); ctx.fill(); }
  // start clearing marker so the keeper's origin reads at a glance
  const st = cellTile(w.maze.start);
  ctx.strokeStyle = 'rgba(255,233,168,.55)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(ox + (st.x + 0.5) * ts, oy + (st.y + 0.5) * ts, ts * 0.42, 0, 7); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,233,168,.85)'; ctx.font = `bold ${Math.max(10, ts * 0.38)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.fillText('START', ox + (st.x + 0.5) * ts, oy + (st.y + 0.5) * ts - ts * 0.55);
  for (const g of w.maze.gems) if (!g.taken) drawGem(ctx, ox + (g.x + 0.5) * ts, oy + (g.y + 0.5) * ts, ts, g.hue, now);
  for (const k of w.maze.keys) if (!k.taken) drawKey(ctx, ox + (k.x + 0.5) * ts, oy + (k.y + 0.5) * ts, ts, DOOR_COLORS[k.color], now);
  // hedge walls: leafy blocks with highlight rim where they meet a corridor
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    if (tiles[y * tw + x] !== TILE.WALL) continue;
    const px = ox + x * ts, py = oy + y * ts;
    const v = hash(x, y, 3);
    ctx.fillStyle = `rgb(${26 + v * 22},${66 + v * 34},${34 + v * 20})`;
    ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
    for (let i = 0; i < 5; i++) {
      const lx = px + hash(x, y, 10 + i) * ts, ly = py + hash(x, y, 20 + i) * ts;
      ctx.fillStyle = i % 2 ? 'rgba(140,220,130,.35)' : 'rgba(16,44,24,.55)';
      ctx.beginPath(); ctx.ellipse(lx, ly, ts * 0.17, ts * 0.10, hash(x, y, 30 + i) * 3, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,255,170,.20)';
    if (y + 1 < th && tiles[(y + 1) * tw + x] !== TILE.WALL) ctx.fillRect(px, py + ts - 3, ts, 3);
    if (x + 1 < tw && tiles[y * tw + x + 1] !== TILE.WALL) ctx.fillRect(px + ts - 3, py, 3, ts);
  }
  drawExit(ctx, w, now, ox, oy, ts); // after walls, so the portal halo/label are never painted over
  for (const d of w.maze.doors) drawDoor(ctx, w, d, ox, oy, ts, now);
  for (const wis of w.wisps) drawWisp(ctx, ox + wis.x * ts, oy + wis.y * ts, ts, now + wis.phase);
  drawKeeper(ctx, w, ox + w.player.x * ts, oy + w.player.y * ts, ts, now);
  // lantern glow + gentle vignette so the hedge feels nocturnal but readable
  const gx = ox + w.player.x * ts, gy = oy + w.player.y * ts;
  const glow = ctx.createRadialGradient(gx, gy, ts * 0.4, gx, gy, ts * 6.5);
  glow.addColorStop(0, 'rgba(255,205,90,.30)'); glow.addColorStop(0.55, 'rgba(255,190,80,.10)'); glow.addColorStop(1, 'rgba(0,0,0,.28)');
  ctx.fillStyle = glow; ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
  for (const p of w.particles) {
    ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(ox + p.x * ts, oy + p.y * ts, 3, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `bold ${Math.max(13, ts * 0.5)}px Georgia, serif`;
  for (const f of w.floaters) {
    ctx.globalAlpha = 1 - f.t / 1.4; ctx.fillStyle = f.color;
    ctx.fillText(f.text, ox + f.x * ts, oy + f.y * ts);
  }
  ctx.globalAlpha = 1;
  if (w.messageT > 0 && w.screen === 'play') {
    ctx.font = 'italic 20px Georgia, serif'; ctx.textAlign = 'center';
    const tw2 = ctx.measureText(w.message).width + 36;
    ctx.fillStyle = 'rgba(10,22,14,.82)';
    roundRect(ctx, VIEW.mazeX + VIEW.mazeW / 2 - tw2 / 2, VIEW.mazeY + 10, tw2, 36, 18); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(w.message, VIEW.mazeX + VIEW.mazeW / 2, VIEW.mazeY + 35);
  }
}
function drawExit(ctx, w, now, ox, oy, ts) {
  const ex = cellTile(w.maze.exit);
  const cx = ox + (ex.x + 0.5) * ts, cy = oy + (ex.y + 0.5) * ts;
  const pulse = 1 + Math.sin(now * 3.2) * 0.10;
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, ts * 1.9 * pulse);
  halo.addColorStop(0, 'rgba(255,240,180,.95)'); halo.addColorStop(0.4, 'rgba(120,255,200,.55)'); halo.addColorStop(1, 'rgba(120,255,200,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, ts * 1.9 * pulse, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#fff3c4', '#7dffc8', '#3fd2c0'][i]; ctx.lineWidth = 3.5 - i * 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, ts * (0.62 - i * 0.15) * pulse, now * (1.6 + i * 0.7) + i * 2, now * (1.6 + i * 0.7) + i * 2 + 4.4);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, ts * 0.13, 0, 7); ctx.fill();
  ctx.font = `bold ${Math.max(12, ts * 0.52)}px Georgia, serif`; ctx.textAlign = 'center';
  const labelX = Math.min(cx, VIEW.mazeX + VIEW.mazeW - ts * 1.1);
  ctx.fillStyle = '#0c2b1c'; ctx.fillText('EXIT', labelX + 1, cy - ts * 0.86 + 1);
  ctx.fillStyle = '#d8ffe9'; ctx.fillText('EXIT', labelX, cy - ts * 0.86);
  // sparkles rising from the gate
  ctx.fillStyle = 'rgba(200,255,225,.9)';
  for (let i = 0; i < 6; i++) {
    const ph = (now * 0.7 + i / 6) % 1;
    ctx.globalAlpha = 1 - ph;
    ctx.beginPath(); ctx.arc(cx + Math.sin(i * 2.4 + now * 2) * ts * 0.5, cy - ph * ts * 1.5, 2.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawGem(ctx, cx, cy, ts, hue, now) {
  const bob = Math.sin(now * 2.6 + cx) * ts * 0.06, s = ts * 0.30;
  ctx.save(); ctx.translate(cx, cy + bob);
  ctx.fillStyle = `hsl(${hue} 92% 68%)`; ctx.strokeStyle = `hsl(${hue} 95% 88%)`; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, -s * 0.15); ctx.lineTo(0, s); ctx.lineTo(-s * 0.8, -s * 0.15); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(-s * 0.25, -s * 0.35, s * 0.16, 0, 7); ctx.fill();
  ctx.restore();
}
function drawKey(ctx, cx, cy, ts, color, now) {
  const bob = Math.sin(now * 3 + cy) * ts * 0.07;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.rotate(-0.6);
  ctx.strokeStyle = color.main; ctx.lineWidth = Math.max(3, ts * 0.13); ctx.lineCap = 'round';
  ctx.shadowColor = color.glow; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(-ts * 0.18, 0, ts * 0.20, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ts * 0.42, 0);
  ctx.moveTo(ts * 0.30, 0); ctx.lineTo(ts * 0.30, ts * 0.20);
  ctx.moveTo(ts * 0.42, 0); ctx.lineTo(ts * 0.42, ts * 0.26); ctx.stroke();
  ctx.restore();
}
function drawDoor(ctx, w, d, ox, oy, ts, now) {
  const c = DOOR_COLORS[d.color], px = ox + d.x * ts, py = oy + d.y * ts;
  if (d.open) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
    ctx.strokeStyle = c.main; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    return;
  }
  const grad = ctx.createLinearGradient(px, py, px + ts, py + ts);
  grad.addColorStop(0, c.main); grad.addColorStop(1, c.dark);
  ctx.fillStyle = grad; ctx.shadowColor = c.glow; ctx.shadowBlur = 14 + Math.sin(now * 4) * 5;
  roundRect(ctx, px + 1.5, py + 1.5, ts - 3, ts - 3, 5); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2;
  for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + (ts * i) / 3, py + 3); ctx.lineTo(px + (ts * i) / 3, py + ts - 3); ctx.stroke(); }
  ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(px + ts / 2, py + ts / 2, ts * 0.13, 0, 7); ctx.fill();
  ctx.fillRect(px + ts / 2 - 2, py + ts / 2, 4, ts * 0.20);
}
function drawWisp(ctx, cx, cy, ts, now) {
  const bob = Math.sin(now * 3.4) * ts * 0.10, s = ts * 0.34;
  const halo = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, s * 2.4);
  halo.addColorStop(0, 'rgba(190,230,255,.85)'); halo.addColorStop(1, 'rgba(140,200,255,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy + bob, s * 2.4, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(225,244,255,.94)';
  ctx.beginPath();
  ctx.moveTo(cx - s, cy + bob + s * 0.9);
  ctx.quadraticCurveTo(cx - s * 1.05, cy + bob - s, cx, cy + bob - s * 1.15);
  ctx.quadraticCurveTo(cx + s * 1.05, cy + bob - s, cx + s, cy + bob + s * 0.9);
  for (let i = 0; i < 3; i++) ctx.quadraticCurveTo(cx + s - (i * 2 + 1) * s / 3, cy + bob + s * (0.55 + Math.sin(now * 6 + i) * 0.16), cx + s - (i + 1) * 2 * s / 3, cy + bob + s * 0.9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#16324a';
  ctx.beginPath(); ctx.arc(cx - s * 0.34, cy + bob - s * 0.18, s * 0.15, 0, 7); ctx.arc(cx + s * 0.34, cy + bob - s * 0.18, s * 0.15, 0, 7); ctx.fill();
}
function drawKeeper(ctx, w, cx, cy, ts, now) {
  const bob = Math.abs(Math.sin(w.walkPhase)) * ts * 0.07, s = ts * 0.47;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.95, s * 0.8, s * 0.28, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,.85)'; ctx.lineWidth = 2.2; // keeper outline ring: find yourself instantly
  ctx.beginPath(); ctx.arc(cx, cy - bob * 0.4, s * 1.08, 0, 7); ctx.stroke();
  // cloak
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.78, cy + s * 0.95 - bob);
  ctx.quadraticCurveTo(cx - s * 0.85, cy - s * 0.5 - bob, cx, cy - s * 0.95 - bob);
  ctx.quadraticCurveTo(cx + s * 0.85, cy - s * 0.5 - bob, cx + s * 0.78, cy + s * 0.95 - bob);
  ctx.quadraticCurveTo(cx, cy + s * 0.62 - bob, cx - s * 0.78, cy + s * 0.95 - bob);
  ctx.fill();
  ctx.fillStyle = '#96503c';
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.42 - bob, s * 0.52, Math.PI, 0); ctx.fill(); // hood
  ctx.fillStyle = '#ffd9b0'; ctx.beginPath(); ctx.arc(cx, cy - s * 0.30 - bob, s * 0.36, 0, 7); ctx.fill(); // face
  ctx.fillStyle = '#2b1c12';
  ctx.beginPath(); ctx.arc(cx - s * 0.14, cy - s * 0.34 - bob, s * 0.055, 0, 7); ctx.arc(cx + s * 0.14, cy - s * 0.34 - bob, s * 0.055, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2b1c12'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.20 - bob, s * 0.14, 0.25, Math.PI - 0.25); ctx.stroke();
  // lantern in the facing hand
  const lx = cx + w.facing * s * 0.95, ly = cy + s * 0.28 - bob + Math.sin(now * 2.2) * 2;
  ctx.strokeStyle = '#5a3d16'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(cx + w.facing * s * 0.45, cy + s * 0.1 - bob); ctx.lineTo(lx, ly - s * 0.42); ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.95);
  flame.addColorStop(0, 'rgba(255,246,200,1)'); flame.addColorStop(0.35, 'rgba(255,196,80,.85)'); flame.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = flame; ctx.beginPath(); ctx.arc(lx, ly, s * 0.95, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2.2;
  ctx.strokeRect(lx - s * 0.24, ly - s * 0.40, s * 0.48, s * 0.72);
  ctx.fillStyle = '#fff2bb'; ctx.beginPath(); ctx.ellipse(lx, ly, s * 0.13, s * 0.24 + Math.sin(now * 9) * 1.5, 0, 0, 7); ctx.fill();
}
function drawSidebar(ctx, w, now) {
  const x = VIEW.sideX, wid = VIEW.sideW;
  ctx.fillStyle = 'rgba(16,32,22,.92)';
  roundRect(ctx, x, 24, wid, VIEW.h - 48, 16); ctx.fill();
  ctx.strokeStyle = '#3d5c44'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText('🏮 Lanternwick', x + 20, 66);
  ctx.fillStyle = '#a9c8a4'; ctx.font = 'italic 14.5px Georgia, serif';
  ctx.fillText(`Level ${w.level} · hedge ${w.maze.cols}×${w.maze.rows}`, x + 20, 90);
  // HUD stats — timed and counted, big enough to read in a screenshot
  const rows = [
    ['⏱ Time', fmtTime(effectiveTime(w)) + (w.penalty ? ` (+${w.penalty}s)` : '')],
    ['👣 Steps', String(w.steps)],
    ['⭐ Score', String(w.score)],
    ['💎 Gems', `${gemsTaken(w)} / ${w.maze.gems.length}`],
    ['🎯 Par', fmtTime(w.spec.parSec)],
  ];
  let y = 128;
  for (const [label, val] of rows) {
    ctx.fillStyle = '#8fb08a'; ctx.font = '16px Georgia, serif'; ctx.fillText(label, x + 20, y);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Georgia, serif'; ctx.textAlign = 'right';
    ctx.fillText(val, x + wid - 20, y); ctx.textAlign = 'left';
    y += 34;
  }
  // keys held
  ctx.fillStyle = '#8fb08a'; ctx.font = '16px Georgia, serif'; ctx.fillText('🗝 Keys', x + 20, y);
  let kx = x + 96;
  if (!w.maze.keys.length) { ctx.fillStyle = '#5f7a5c'; ctx.fillText('none needed', kx, y); }
  for (const k of w.maze.keys) {
    ctx.globalAlpha = w.keysHeld.has(k.color) ? 1 : 0.25;
    drawKey(ctx, kx + 12, y - 6, 34, DOOR_COLORS[k.color], now);
    ctx.globalAlpha = 1; kx += 44;
  }
  y += 22;
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('🗺 Map — fills as you explore', x + 20, y + 12);
  drawMinimap(ctx, w, x + 20, y + 24, wid - 40, 252, now);
  const ly = y + 24 + 252 + 26;
  ctx.fillStyle = '#a9c8a4'; ctx.font = '14.5px Georgia, serif';
  const lines = ['Reach the glowing EXIT gate.', 'Keys open gates of the same colour.', 'Wisps steal 5 seconds on touch.', 'Click a corridor to pathfind there.'];
  lines.forEach((s, i) => ctx.fillText(s, x + 20, ly + i * 21));
}
function drawMinimap(ctx, w, x, y, wid, hei, now) {
  const { tw, th, tiles } = w.maze;
  const cs = Math.min(wid / tw, hei / th);
  const ox = x + (wid - cs * tw) / 2, oy = y + (hei - cs * th) / 2;
  ctx.fillStyle = '#0a140e'; roundRect(ctx, x - 4, y - 4, wid + 8, hei + 8, 10); ctx.fill();
  ctx.strokeStyle = '#33543c'; ctx.stroke();
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (!w.explored.has(`${tx},${ty}`)) continue;
    const t = tiles[ty * tw + tx];
    ctx.fillStyle = t === TILE.WALL ? '#2e5c38' : t === TILE.DOOR ? '#c98a2d' : '#cfe3c2';
    ctx.fillRect(ox + tx * cs, oy + ty * cs, cs + 0.4, cs + 0.4);
  }
  const ex = cellTile(w.maze.exit);
  if (w.explored.has(`${ex.x},${ex.y}`) || w.screen !== 'play') {
    ctx.fillStyle = '#3dffb0';
    ctx.beginPath(); ctx.arc(ox + (ex.x + 0.5) * cs, oy + (ex.y + 0.5) * cs, Math.max(4, cs * 0.85) * (1 + Math.sin(now * 4) * 0.18), 0, 7); ctx.fill();
    ctx.fillStyle = '#06351f'; ctx.font = `bold ${Math.max(9, cs)}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText('EXIT', ox + (ex.x + 0.5) * cs, oy + (ex.y + 0.5) * cs + 3); ctx.textAlign = 'left';
  }
  for (const k of w.maze.keys) if (!k.taken && w.explored.has(`${k.x},${k.y}`)) {
    ctx.fillStyle = DOOR_COLORS[k.color].main;
    ctx.beginPath(); ctx.arc(ox + (k.x + 0.5) * cs, oy + (k.y + 0.5) * cs, Math.max(2.6, cs * 0.42), 0, 7); ctx.fill();
  }
  // keeper dot with lantern ring
  const px = ox + w.player.x * cs, py = oy + w.player.y * cs;
  ctx.strokeStyle = 'rgba(255,217,106,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(6, cs * 1.05), 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(px, py, Math.max(3.4, cs * 0.55), 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3d16'; ctx.beginPath(); ctx.arc(px, py, Math.max(1.6, cs * 0.26), 0, 7); ctx.fill();
}
function panel(ctx, wid, hei) {
  const x = (VIEW.w - wid) / 2, y = (VIEW.h - hei) / 2;
  ctx.fillStyle = 'rgba(8,18,12,.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(20,40,27,.97)'; roundRect(ctx, x, y, wid, hei, 20); ctx.fill();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.stroke();
  return { x, y };
}
function drawTitle(ctx, w, now) {
  const { x, y } = panel(ctx, 640, 470);
  ctx.textAlign = 'center';
  ctx.font = '64px Georgia, serif'; ctx.fillText('🏮', VIEW.w / 2, y + 86);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('Lanternwick', VIEW.w / 2, y + 150);
  ctx.fillStyle = '#a9c8a4'; ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('The hedge labyrinth shifts at dusk. Carry your lantern', VIEW.w / 2, y + 184);
  ctx.fillText('through its corridors and find the glowing gate.', VIEW.w / 2, y + 210);
  ctx.fillStyle = '#e8f3e4'; ctx.font = '18px Georgia, serif';
  const how = [
    '🚶  WASD / arrow keys to walk · click a corridor to pathfind',
    '🗺  Your map fills in as you explore — the EXIT glows green',
    '🗝  Keys open gates of the same colour · 💎 gems +150',
    '👻  Wisps patrol the hedge and steal 5 seconds on touch',
    '⏱  Beat par time, waste few steps, climb to bigger hedges',
  ];
  how.forEach((s, i) => ctx.fillText(s, VIEW.w / 2, y + 254 + i * 31));
  const pulse = 1 + Math.sin(now * 3.4) * 0.03;
  ctx.save(); ctx.translate(VIEW.w / 2, y + 432); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#f2c14e'; roundRect(ctx, -150, -27, 300, 54, 27); ctx.fill();
  ctx.fillStyle = '#10210f'; ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText('▶  Enter the hedge', 0, 8);
  ctx.restore();
}
function drawWin(ctx, w, now) {
  const s = w.winStats; if (!s) return;
  const { x, y } = panel(ctx, 600, 470);
  ctx.textAlign = 'center';
  ctx.font = '58px Georgia, serif'; ctx.fillText('🌿🏮🌿', VIEW.w / 2, y + 80);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(`Level ${s.level} escaped!`, VIEW.w / 2, y + 138);
  ctx.fillStyle = '#e8f3e4'; ctx.font = '21px Georgia, serif';
  const rows = [
    `⏱  Time  ${fmtTime(s.time)}${s.penalty ? `  (incl. +${s.penalty}s wisp penalty)` : ''}`,
    `👣  Steps  ${s.steps}      💎  Gems  ${s.gems} / ${s.gemsTotal}`,
    `⭐  Level bonus  +1000    Time bonus  +${s.timeBonus}`,
    `👣  Step cost  ${s.stepCost}      Earned  +${s.gained}`,
  ];
  rows.forEach((r, i) => ctx.fillText(r, VIEW.w / 2, y + 190 + i * 38));
  ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(`Total score  ${s.score}`, VIEW.w / 2, y + 368);
  const pulse = 1 + Math.sin(now * 3.4) * 0.03;
  ctx.save(); ctx.translate(VIEW.w / 2, y + 424); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#f2c14e'; roundRect(ctx, -170, -27, 340, 54, 27); ctx.fill();
  ctx.fillStyle = '#10210f'; ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText(`▶  Level ${s.level + 1} — bigger hedge`, 0, 8);
  ctx.restore();
}
function overlay(ctx, title, sub) {
  const { y } = panel(ctx, 480, 220);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, VIEW.w / 2, y + 96);
  ctx.fillStyle = '#cfe3c2'; ctx.font = '18px Georgia, serif';
  ctx.fillText(sub, VIEW.w / 2, y + 142);
}
export function roundRect(ctx, x, y, wid, hei, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + wid, y, x + wid, y + hei, r);
  ctx.arcTo(x + wid, y + hei, x, y + hei, r);
  ctx.arcTo(x, y + hei, x, y, r);
  ctx.arcTo(x, y, x + wid, y, r);
  ctx.closePath();
}
