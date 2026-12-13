// render.js — every pixel of MIRRORFORGE: textured walls, the glowing
// beam, brass mirrors, crystal receptors, sentinels, HUD chips,
// objective checklist, inking minimap, level board and finish grade.
import { WORLDS, LEVELS } from './levels.js';
import { totalStars } from './save.js';

export const VIEW = { W: 1280, H: 800, mx: 14, my: 96, mw: 922, mh: 690 };
export function tileSize(level) { return Math.min(VIEW.mw / level.W, VIEW.mh / level.H); }
export function origin(level) {
  const ts = tileSize(level);
  return { ts, ox: VIEW.mx + (VIEW.mw - ts * level.W) / 2, oy: VIEW.my + (VIEW.mh - ts * level.H) / 2 };
}
const FONT = '"Trebuchet MS", Verdana, sans-serif';
function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r); c.closePath();
}
function text(c, s, x, y, size, color, align = 'left', weight = 800) {
  c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = color; c.fillText(s, x, y);
}
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function chip(c, x, label, value, color) {
  rr(c, x, 14, 142, 66, 12); c.fillStyle = '#17233b'; c.fill();
  c.lineWidth = 3; c.strokeStyle = color; c.stroke();
  text(c, label, x + 71, 32, 15, '#9fb4d8', 'center', 700);
  text(c, value, x + 71, 60, 27, '#ffffff', 'center');
  return x + 152;
}

function drawMaze(c, s, t) {
  const L = s.level, pal = WORLDS[L.cfg.world], { ts, ox, oy } = origin(L);
  // board backing + drop shadow
  rr(c, VIEW.mx - 4, VIEW.my - 4, VIEW.mw + 8, VIEW.mh + 8, 16);
  c.fillStyle = '#101a2e'; c.fill();
  c.save(); rr(c, ox, oy, ts * L.W, ts * L.H, 10); c.clip();
  for (let y = 0; y < L.H; y++) for (let x = 0; x < L.W; x++) {
    const px = ox + x * ts, py = oy + y * ts;
    if (!L.grid[y][x]) {
      c.fillStyle = pal.wall; c.fillRect(px, py, ts + 1, ts + 1);
      c.fillStyle = pal.wallTop; c.fillRect(px, py, ts + 1, ts * 0.30);
      c.fillStyle = pal.wallDark; c.fillRect(px, py + ts * 0.82, ts + 1, ts * 0.18);
      // brick seams, offset per row
      c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(px, py + ts * 0.55); c.lineTo(px + ts, py + ts * 0.55);
      const off = (y % 2) * ts * 0.5;
      c.moveTo(px + off, py + ts * 0.30); c.lineTo(px + off, py + ts * 0.55);
      c.moveTo(px + ((off + ts * 0.5) % ts), py + ts * 0.55);
      c.lineTo(px + ((off + ts * 0.5) % ts), py + ts * 0.82);
      c.stroke();
      if ((x * 7 + y * 13) % 9 === 0) { // rivet glint
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.beginPath(); c.arc(px + ts * 0.5, py + ts * 0.42, ts * 0.05, 0, 7); c.fill();
      }
    } else {
      c.fillStyle = (x + y) % 2 ? pal.floorA : pal.floorB;
      c.fillRect(px, py, ts + 1, ts + 1);
      if (s.visited.has(x + ',' + y)) {
        c.fillStyle = 'rgba(255,190,60,0.30)'; c.fillRect(px, py, ts + 1, ts + 1);
      }
      c.strokeStyle = 'rgba(90,60,20,0.14)'; c.lineWidth = 1;
      c.strokeRect(px + 0.5, py + 0.5, ts, ts);
    }
  }
  const cx = (x) => ox + (x + 0.5) * ts, cy = (y) => oy + (y + 0.5) * ts;
  // planned click-to-walk route
  if (s.path.length > 1) {
    c.strokeStyle = 'rgba(30,110,200,0.55)'; c.lineWidth = ts * 0.16;
    c.lineCap = 'round'; c.setLineDash([ts * 0.28, ts * 0.22]);
    c.beginPath(); c.moveTo(cx(s.player.x), cy(s.player.y));
    for (const p of s.path) c.lineTo(cx(p.x), cy(p.y));
    c.stroke(); c.setLineDash([]);
  }
  // shards (sun diamonds, bobbing)
  for (const sh of s.shardsLeft) {
    const bob = Math.sin(t * 3 + sh.x * 1.7 + sh.y) * ts * 0.06;
    const X = cx(sh.x), Y = cy(sh.y) + bob, r = ts * 0.30;
    c.save(); c.translate(X, Y); c.rotate(Math.PI / 4);
    c.fillStyle = '#ffcf3d'; c.strokeStyle = '#a86e00'; c.lineWidth = 2.5;
    c.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
    c.strokeRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
    c.fillStyle = '#fff3c4'; c.fillRect(-r / 2.8, -r / 2.8, r / 1.4, r / 1.4);
    c.restore();
  }
  // gold key
  if (s.keyLeft) {
    const X = cx(L.goldKey.x), Y = cy(L.goldKey.y);
    c.strokeStyle = '#c98a00'; c.lineWidth = ts * 0.13; c.lineCap = 'round';
    c.beginPath(); c.arc(X - ts * 0.14, Y - ts * 0.08, ts * 0.20, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(X, Y + ts * 0.04); c.lineTo(X + ts * 0.30, Y + ts * 0.30); c.stroke();
    c.beginPath(); c.moveTo(X + ts * 0.18, Y + ts * 0.18); c.lineTo(X + ts * 0.30, Y + ts * 0.06); c.stroke();
    text(c, 'KEY', X, Y - ts * 0.42, Math.max(11, ts * 0.34), '#8a5c00', 'center');
  }
  // brass gate
  if (L.gate && !s.gateOpen) {
    const px = ox + L.gate.x * ts, py = oy + L.gate.y * ts;
    c.fillStyle = '#6b4a12'; c.fillRect(px + 2, py + 2, ts - 4, ts - 4);
    c.fillStyle = '#d9a441';
    for (let i = 0; i < 4; i++) c.fillRect(px + ts * (0.14 + i * 0.22), py + ts * 0.08, ts * 0.11, ts * 0.84);
    c.fillStyle = '#3a2a08'; c.beginPath();
    c.arc(px + ts / 2, py + ts / 2, ts * 0.17, 0, 7); c.fill();
    text(c, 'GATE', px + ts / 2, py - ts * 0.18, Math.max(11, ts * 0.34), '#6b4a12', 'center');
  }
  // shutters (eclipse plates cycling open/shut)
  for (const sh of L.shutters) {
    const open = s.shutterOpen(sh, t);
    const px = ox + sh.x * ts, py = oy + sh.y * ts;
    c.fillStyle = open ? 'rgba(70,90,130,0.35)' : '#26324e';
    c.fillRect(px + 3, py + 3, ts - 6, ts - 6);
    c.strokeStyle = '#f0b429'; c.lineWidth = 3; c.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    if (!open) { c.fillStyle = '#f0b429'; c.beginPath();
      c.arc(px + ts / 2, py + ts / 2, ts * 0.20, 0, 7); c.fill();
      c.fillStyle = '#26324e'; c.beginPath();
      c.arc(px + ts / 2 + ts * 0.10, py + ts / 2 - ts * 0.05, ts * 0.17, 0, 7); c.fill(); }
    text(c, open ? 'OPEN' : 'SHUT', px + ts / 2, py + ts + ts * 0.16, Math.max(10, ts * 0.30), '#26324e', 'center');
  }
  // emitter forge (beam source)
  {
    const X = cx(L.emitter.x), Y = cy(L.emitter.y), r = ts * 0.42;
    const glow = c.createRadialGradient(X, Y, 2, X, Y, r * 2.2);
    glow.addColorStop(0, 'rgba(255,210,62,0.85)'); glow.addColorStop(1, 'rgba(255,210,62,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(X, Y, r * 2.2, 0, 7); c.fill();
    c.fillStyle = '#8a5a1d'; c.beginPath(); c.arc(X, Y, r, 0, 7); c.fill();
    c.fillStyle = '#ffd23e'; c.beginPath(); c.arc(X, Y, r * 0.68, 0, 7); c.fill();
    c.fillStyle = '#fff7d6'; c.beginPath(); c.arc(X, Y, r * 0.36, 0, 7); c.fill();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.6;
      c.strokeStyle = '#e8a13a'; c.lineWidth = ts * 0.09; c.lineCap = 'round';
      c.beginPath(); c.moveTo(X + Math.cos(a) * r * 1.05, Y + Math.sin(a) * r * 1.05);
      c.lineTo(X + Math.cos(a) * r * 1.35, Y + Math.sin(a) * r * 1.35); c.stroke(); }
    if (ts >= 36) text(c, 'FORGE', X, Y + r + ts * 0.24, Math.max(11, ts * 0.34), '#7a4d00', 'center');
  }
  // prisms (split the beam cyan / magenta)
  for (const p of L.prisms) {
    const X = cx(p.x), Y = cy(p.y), r = ts * 0.50;
    c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X + r * 0.9, Y + r * 0.75); c.lineTo(X - r * 0.9, Y + r * 0.75); c.closePath();
    const grad = c.createLinearGradient(X - r, Y, X + r, Y);
    grad.addColorStop(0, '#37d5e8'); grad.addColorStop(0.5, '#eafcff'); grad.addColorStop(1, '#f06fd8');
    c.fillStyle = grad; c.fill(); c.strokeStyle = '#33506e'; c.lineWidth = 3; c.stroke();
    if (ts >= 36) text(c, 'PRISM', X, Y + r + ts * 0.26, Math.max(10, ts * 0.30), '#33506e', 'center');
  }
  // mirrors in brass frames; the one beside the player pulses
  for (const m of L.mirrors) {
    const X = cx(m.x), Y = cy(m.y), r = ts * 0.52;
    const near = Math.abs(m.x - s.player.x) + Math.abs(m.y - s.player.y) === 1;
    if (near) { c.strokeStyle = `rgba(255,160,0,${0.65 + 0.35 * Math.sin(t * 6)})`;
      c.lineWidth = 4; c.beginPath(); c.arc(X, Y, r * 1.28, 0, 7); c.stroke(); }
    c.fillStyle = '#7a4d16'; c.beginPath(); c.arc(X, Y, r, 0, 7); c.fill();
    c.fillStyle = '#e8f6ff'; c.beginPath(); c.arc(X, Y, r * 0.86, 0, 7); c.fill();
    const a = m.orient === 0 ? -Math.PI / 4 : Math.PI / 4;
    const spin = m.spin ? (1 - m.spin) * Math.PI / 2 : 0;
    c.save(); c.translate(X, Y); c.rotate(a + spin);
    const mg = c.createLinearGradient(-r, 0, r, 0);
    mg.addColorStop(0, '#bfe9ff'); mg.addColorStop(0.5, '#ffffff'); mg.addColorStop(1, '#8fd0f5');
    c.fillStyle = mg; rr(c, -r * 0.98, -r * 0.27, r * 1.96, r * 0.54, r * 0.22); c.fill();
    c.strokeStyle = '#1d3550'; c.lineWidth = 4; c.stroke();
    c.restore();
    if (ts >= 36) text(c, 'MIRROR', X, Y + r + ts * 0.24, Math.max(10, ts * 0.30), '#6b4a12', 'center');
  }
  // receptor crystals
  L.receptors.forEach((rcp, i) => {
    const X = cx(rcp.x), Y = cy(rcp.y), r = ts * 0.54;
    const charged = s.charged.has(rcp.x + ',' + rcp.y);
    const lit = s.beamHit.has(rcp.x + ',' + rcp.y);
    if (charged || lit) { const glow = c.createRadialGradient(X, Y, 2, X, Y, r * 2.4);
      glow.addColorStop(0, 'rgba(80,255,170,0.8)'); glow.addColorStop(1, 'rgba(80,255,170,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(X, Y, r * 2.4, 0, 7); c.fill(); }
    c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X + r * 0.72, Y); c.lineTo(X, Y + r); c.lineTo(X - r * 0.72, Y); c.closePath();
    c.fillStyle = charged ? '#2ee89a' : lit ? '#a8f5d2' : '#9db8cc'; c.fill();
    c.strokeStyle = charged ? '#0d7a4c' : '#4a6d8c'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X, Y + r);
    c.moveTo(X - r * 0.72, Y); c.lineTo(X + r * 0.72, Y);
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.stroke();
    const label = charged ? 'CHARGED ✓' : `CRYSTAL ${i + 1}`;
    const lw = Math.max(74, label.length * ts * 0.24);
    rr(c, X - lw / 2, Y + r + ts * 0.08, lw, ts * 0.46, ts * 0.16);
    c.fillStyle = charged ? 'rgba(8,92,58,0.92)' : 'rgba(23,35,59,0.88)'; c.fill();
    text(c, label, X, Y + r + ts * 0.32,
         Math.max(11, ts * 0.34), '#ffffff', 'center');
  });
  // EXIT arch + beacon pillar: the way out must read at thumbnail size
  {
    const X = cx(L.exit.x), Y = cy(L.exit.y), open = s.exitOpen();
    const px = Math.min(ox + L.exit.x * ts - ts * 0.22, ox + L.W * ts - ts * 1.44);
    const py = Math.min(oy + L.exit.y * ts - ts * 0.22, oy + L.H * ts - ts * 1.44);
    if (open) {
      const beam = c.createLinearGradient(X, py - ts * 2.6, X, Y);
      beam.addColorStop(0, 'rgba(46,232,154,0)');
      beam.addColorStop(1, 'rgba(46,232,154,0.55)');
      c.fillStyle = beam;
      c.beginPath(); c.moveTo(X - ts * 0.18, Y); c.lineTo(X - ts * 0.55, py - ts * 2.6);
      c.lineTo(X + ts * 0.55, py - ts * 2.6); c.lineTo(X + ts * 0.18, Y); c.closePath(); c.fill();
      c.strokeStyle = `rgba(46,232,154,${0.65 + 0.35 * Math.sin(t * 5)})`;
      c.lineWidth = 5; c.beginPath(); c.arc(X, Y, ts * (0.78 + 0.08 * Math.sin(t * 5)), 0, 7); c.stroke();
    }
    c.fillStyle = open ? '#0d9a52' : '#8c3a34';
    rr(c, px, py, ts * 1.44, ts * 1.44, ts * 0.28); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = open ? '#5eeaa0' : '#c46a62';
    rr(c, px + ts * 0.24, py + ts * 0.24, ts * 0.96, ts * 0.96, ts * 0.20); c.fill();
    text(c, open ? 'EXIT' : '🔒', px + ts * 0.72, py + ts * 0.56, Math.max(16, ts * 0.58), '#ffffff', 'center');
    text(c, open ? 'OPEN!' : 'EXIT', px + ts * 0.72, py + ts * 1.06, Math.max(12, ts * 0.40), '#ffffff', 'center');
  }
  // THE BEAM — thick glow, white core, travelling pulses
  for (const seg of s.beam) {
    const x1 = cx(seg.x1), y1 = cy(seg.y1), x2 = cx(seg.x2), y2 = cy(seg.y2);
    c.lineCap = 'round';
    c.strokeStyle = seg.color; c.globalAlpha = 0.42; c.lineWidth = ts * 0.72;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.globalAlpha = 0.98; c.lineWidth = ts * 0.38;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = ts * 0.13;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.globalAlpha = 1;
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = (t * 260) % 90; d < len; d += 90) {
      const f = len ? d / len : 0;
      c.fillStyle = '#fffbe8'; c.beginPath();
      c.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, ts * 0.15, 0, 7); c.fill();
    }
  }
  // sentinels (eclipse shades; the boss is bigger and crowned)
  for (const sn of s.sentinels) {
    const X = cx(sn.x), Y = cy(sn.y), r = ts * (sn.boss ? 0.86 : 0.46);
    if (sn.boss) {
      const aura = c.createRadialGradient(X, Y, 2, X, Y, r * 2.1);
      aura.addColorStop(0, 'rgba(240,180,41,0.50)'); aura.addColorStop(1, 'rgba(240,180,41,0)');
      c.fillStyle = aura; c.beginPath(); c.arc(X, Y, r * 2.1, 0, 7); c.fill();
      c.strokeStyle = `rgba(240,180,41,${0.65 + 0.35 * Math.sin(t * 6)})`; c.lineWidth = 5;
      c.beginPath(); c.arc(X, Y, r * 1.28, 0, 7); c.stroke();
    }
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath();
    c.ellipse(X, Y + r * 0.95, r * 0.8, r * 0.28, 0, 0, 7); c.fill();
    c.fillStyle = sn.boss ? '#1c1030' : '#2c2145';
    c.beginPath(); c.arc(X, Y - r * 0.15, r, Math.PI, 0);
    c.lineTo(X + r, Y + r * 0.85);
    for (let i = 0; i < 4; i++) c.lineTo(X + r - (i + 0.5) * r * 0.5, Y + r * 0.55 + Math.sin(t * 7 + i) * 2),
      c.lineTo(X + r - (i + 1) * r * 0.5, Y + r * 0.85);
    c.closePath(); c.fill();
    c.strokeStyle = sn.boss ? '#f0b429' : '#7a55b3'; c.lineWidth = sn.boss ? 6 : 3; c.stroke();
    const look = Math.sign(s.player.x - sn.x) * r * 0.12;
    for (const e of [-0.34, 0.34]) {
      c.fillStyle = '#ffd23e'; c.beginPath(); c.arc(X + e * r + look, Y - r * 0.22, r * 0.17, 0, 7); c.fill();
      c.fillStyle = '#1c1030'; c.beginPath(); c.arc(X + e * r + look, Y - r * 0.22, r * 0.08, 0, 7); c.fill();
    }
    if (sn.boss) {
      c.fillStyle = '#f0b429'; c.beginPath();
      c.moveTo(X - r * 0.6, Y - r * 1.02); c.lineTo(X - r * 0.6, Y - r * 1.45);
      c.lineTo(X - r * 0.2, Y - r * 1.12); c.lineTo(X, Y - r * 1.55);
      c.lineTo(X + r * 0.2, Y - r * 1.12); c.lineTo(X + r * 0.6, Y - r * 1.45);
      c.lineTo(X + r * 0.6, Y - r * 1.02); c.closePath(); c.fill();
      const bw2 = Math.max(176, ts * 6.2);
      rr(c, X - bw2 / 2, Y + r * 1.18, bw2, ts * 0.72, ts * 0.24);
      c.fillStyle = '#1c1030'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#f0b429'; c.stroke();
      text(c, '★ ECLIPSE SENTINEL +10s ★', X, Y + r * 1.18 + ts * 0.37,
           Math.max(15, ts * 0.48), '#ffd23e', 'center');
    }
  }
  // the mirror-keeper (player)
  {
    const X = cx(s.player.x), Y = cy(s.player.y), r = ts * 0.56;
    const bob = s.moving ? Math.abs(Math.sin(t * 14)) * ts * 0.07 : 0;
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath();
    c.ellipse(X, Y + r * 1.02, r * 0.85, r * 0.30, 0, 0, 7); c.fill();
    // cape
    c.fillStyle = '#c63d2e'; c.beginPath();
    c.moveTo(X - r * 0.75, Y + r * 1.0 - bob); c.quadraticCurveTo(X - r * 1.15, Y, X - r * 0.4, Y - r * 0.55 - bob);
    c.lineTo(X + r * 0.4, Y - r * 0.55 - bob); c.quadraticCurveTo(X + r * 1.15, Y, X + r * 0.75, Y + r * 1.0 - bob);
    c.closePath(); c.fill();
    // body + hood
    c.fillStyle = '#2456a8'; c.beginPath(); c.arc(X, Y - bob, r * 0.82, 0, 7); c.fill();
    c.fillStyle = '#f2c48d'; c.beginPath(); c.arc(X, Y - r * 0.18 - bob, r * 0.55, 0, 7); c.fill();
    c.fillStyle = '#2456a8'; c.beginPath(); c.arc(X, Y - r * 0.42 - bob, r * 0.58, Math.PI, 0); c.fill();
    c.fillStyle = '#ffd23e'; c.beginPath(); c.arc(X, Y - r * 0.95 - bob, r * 0.18, 0, 7); c.fill();
    for (const e of [-0.20, 0.20]) { c.fillStyle = '#17233b'; c.beginPath();
      c.arc(X + e * r + s.face * r * 0.10, Y - r * 0.14 - bob, r * 0.09, 0, 7); c.fill(); }
    c.strokeStyle = '#17233b'; c.lineWidth = 2.4; c.beginPath();
    c.arc(X + s.face * r * 0.08, Y + r * 0.06 - bob, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    // hand mirror the keeper carries
    c.save(); c.translate(X + r * 0.95, Y + r * 0.25 - bob); c.rotate(-0.6);
    c.fillStyle = '#d9f2ff'; rr(c, -r * 0.34, -r * 0.12, r * 0.68, r * 0.24, r * 0.1); c.fill();
    c.strokeStyle = '#c98a2e'; c.lineWidth = 2.5; c.stroke(); c.restore();
    if (s.invuln > 0) { c.strokeStyle = 'rgba(255,80,60,0.8)'; c.lineWidth = 3.5;
      c.beginPath(); c.arc(X, Y - bob, r * 1.25, 0, 7); c.stroke(); }
  }
  // particles
  for (const p of s.particles) {
    c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color;
    c.beginPath(); c.arc(cx(p.x), cy(p.y), ts * p.r, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  c.restore();
}

function drawPanel(c, s, t) {
  const L = s.level, pal = WORLDS[L.cfg.world];
  const x = 950, w = 316;
  rr(c, x, 14, w, 772, 16); c.fillStyle = '#17233b'; c.fill();
  c.lineWidth = 3; c.strokeStyle = pal.accent; c.stroke();
  text(c, 'MIRRORFORGE', x + w / 2, 48, 34, '#ffd23e', 'center');
  text(c, 'ROTATE mirrors · BEND the beam', x + w / 2, 80, 16, '#cfe0ff', 'center', 700);
  rr(c, x + 16, 98, w - 32, 74, 12); c.fillStyle = pal.wall; c.fill();
  text(c, `MAZE ${L.cfg.n} / 24`, x + w / 2, 122, 26, '#ffffff', 'center');
  text(c, `${pal.name} · ${L.cfg.name}`, x + w / 2, 152, 14, '#ffe9b0', 'center', 700);
  // objective checklist — ticks live as systems complete
  const rows = [
    [`Rotate mirrors (${L.mirrors.length})`, s.rotates > 0, `${s.rotates} turns`],
    [`Charge crystals`, s.charged.size >= L.receptors.length, `${s.charged.size}/${L.receptors.length}`],
    ...(L.prisms.length ? [[`Prism splits beam`, s.beam.some(b => b.color !== '#ffd23e'), `${L.prisms.length} prism`]] : []),
    ...(L.goldKey ? [[s.hasKey ? 'Brass gate open' : 'Find the gold KEY', s.gateOpen, s.hasKey ? 'key ✓' : 'locked']] : []),
    [`Collect sun shards`, s.shardsGot >= Math.ceil(L.shards.length * 0.6), `${s.shardsGot}/${L.shards.length}`],
    ...(L.shutters.length ? [[`Shutter timing`, s.charged.size > 0, 'blinks']] : []),
    ...(L.sentinels.length ? [[L.cfg.boss ? 'Dodge the BOSS' : 'Dodge sentinels',
      s.bumps === 0 && s.exitOpen(), s.bumps === 0 ? 'no bump ✓' : `${s.bumps} bump +${L.cfg.boss ? 10 : 5}s`]] : []),
    [`Reach the EXIT`, s.exitOpen(), s.exitOpen() ? 'OPEN!' : 'locked'],
  ];
  let y = 196;
  text(c, 'OBJECTIVES', x + 24, y, 17, '#9fb4d8', 'left', 700); y += 30;
  for (const [label, done, val] of rows) {
    rr(c, x + 16, y - 16, w - 32, 33, 9);
    c.fillStyle = done ? 'rgba(46,232,154,0.20)' : 'rgba(255,255,255,0.07)'; c.fill();
    text(c, done ? '✓' : '○', x + 38, y, 22, done ? '#2ee89a' : '#8fa5c8', 'center');
    text(c, label, x + 58, y, 17, done ? '#d8ffe9' : '#e8eefc', 'left', 700);
    text(c, val, x + w - 26, y, 16, done ? '#2ee89a' : '#ffd23e', 'right', 700);
    y += 35;
  }
  // chain meter
  y += 2;
  text(c, `SHARD CHAIN  x${s.chainMult} · BEST x${s.bestChain}`, x + 24, y, 17, '#9fb4d8', 'left', 700);
  rr(c, x + 16, y + 16, w - 32, 16, 8); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fill();
  if (s.chainTimer > 0) { rr(c, x + 16, y + 16, (w - 32) * Math.min(1, s.chainTimer / 7), 16, 8);
    c.fillStyle = '#ffd23e'; c.fill(); }
  y += 52;
  // minimap that inks in as you walk
  text(c, `ROUTE MAP — ${s.mapPct()}% inked`, x + 24, y, 17, '#9fb4d8', 'left', 700); y += 14;
  const mw = w - 32, mh = 128, cell = Math.min(mw / L.W, mh / L.H);
  const mox = x + 16 + (mw - cell * L.W) / 2, moy = y;
  rr(c, x + 16, y - 4, mw, mh + 8, 10); c.fillStyle = '#0d1526'; c.fill();
  for (let gy = 0; gy < L.H; gy++) for (let gx = 0; gx < L.W; gx++) {
    if (!L.grid[gy][gx]) continue;
    c.fillStyle = s.visited.has(gx + ',' + gy) ? '#ffd23e' : '#3d5478';
    c.fillRect(mox + gx * cell, moy + gy * cell, cell - 0.6, cell - 0.6);
  }
  const dot = (p, col, r = 4.5) => { c.fillStyle = col; c.beginPath();
    c.arc(mox + (p.x + 0.5) * cell, moy + (p.y + 0.5) * cell, r, 0, 7); c.fill();
    c.strokeStyle = '#0d1526'; c.lineWidth = 1.6; c.stroke(); };
  for (const m of L.mirrors) dot(m, '#d9f2ff', 3.6);
  for (const r of L.receptors) dot(r, s.charged.has(r.x + ',' + r.y) ? '#2ee89a' : '#9db8cc', 4);
  dot(L.exit, s.exitOpen() ? '#2ee89a' : '#e05a4e', 5.5);
  dot(s.player, '#ff7a3d', 5.5);
  y += mh + 26;
  text(c, `PAR ${fmtTime(L.cfg.par)} · SCORE ${s.score()}`, x + w / 2, y, 19, '#ffffff', 'center');
  text(c, `★ ${totalStars(s.save)} / 72 stars · Esc = 24 mazes`, x + w / 2, y + 30, 16, '#ffe9b0', 'center', 700);
}

export function draw(c, s, t) {
  const L = s.level, pal = WORLDS[L.cfg.world];
  c.fillStyle = '#0d1526'; c.fillRect(0, 0, VIEW.W, VIEW.H);
  let x = 14;
  x = chip(c, x, '⏱ TIME', fmtTime(s.time), '#ffd23e');
  x = chip(c, x, '👣 STEPS', String(s.steps), '#37d5e8');
  x = chip(c, x, '🪞 ROTATES', String(s.rotates), '#f06fd8');
  x = chip(c, x, '◆ SHARDS', `${s.shardsGot}/${L.shards.length}`, '#ffcf3d');
  x = chip(c, x, '🗺 MAP', s.mapPct() + '%', '#2ee89a');
  chip(c, x, 'EXIT', s.exitOpen() ? 'OPEN!' : `🔒 ${s.charged.size}/${L.receptors.length}`,
       s.exitOpen() ? '#2ee89a' : '#e05a4e');
  drawMaze(c, s, t);
  drawPanel(c, s, t);
  // banner
  if (s.banner && t < s.banner.until) {
    const a = Math.min(1, (s.banner.until - t) / 0.35);
    c.globalAlpha = a;
    const bw = 620;
    rr(c, VIEW.mx + (VIEW.mw - bw) / 2, VIEW.my + 12, bw, 56, 16);
    c.fillStyle = s.banner.color; c.fill();
    c.lineWidth = 4; c.strokeStyle = '#ffffff'; c.stroke();
    let bs = 34; c.font = `800 ${bs}px ${FONT}`;
    while (c.measureText(s.banner.text).width > bw - 36 && bs > 18) { bs -= 2; c.font = `800 ${bs}px ${FONT}`; }
    text(c, s.banner.text, VIEW.mx + VIEW.mw / 2, VIEW.my + 41, bs, '#ffffff', 'center');
    c.globalAlpha = 1;
  }
  if (s.mode === 'board') drawBoard(c, s, t);
  if (s.mode === 'finish') drawFinish(c, s, t);
  if (s.paused) {
    c.fillStyle = 'rgba(10,16,30,0.72)'; c.fillRect(0, 0, VIEW.W, VIEW.H);
    text(c, 'PAUSED', VIEW.W / 2, VIEW.H / 2 - 30, 64, '#ffffff', 'center');
    text(c, 'P to resume · R restart · Esc mazes', VIEW.W / 2, VIEW.H / 2 + 34, 24, '#cfe0ff', 'center', 700);
  }
}

function drawBoard(c, s, t) {
  c.fillStyle = '#0d1526'; c.fillRect(0, 0, VIEW.W, VIEW.H);
  text(c, 'MIRRORFORGE', VIEW.W / 2, 58, 52, '#ffd23e', 'center');
  text(c, '24 mazes · 4 worlds · 72 stars · rotate mirrors, bend the beam, charge every crystal',
       VIEW.W / 2, 104, 22, '#cfe0ff', 'center', 700);
  for (let wI = 0; wI < 4; wI++) {
    const pal = WORLDS[wI], y0 = 140 + wI * 152;
    text(c, pal.name, 70, y0 + 14, 21, pal.accent, 'left');
    for (let slot = 0; slot < 6; slot++) {
      const i = wI * 6 + slot, cfg = LEVELS[i];
      const x = 70 + slot * 192, y = y0 + 36, bw = 176, bh = 96;
      const locked = i > s.save.unlocked, stars = s.save.stars[i];
      rr(c, x, y, bw, bh, 14);
      c.fillStyle = locked ? '#232f47' : pal.wall; c.fill();
      c.lineWidth = i === s.levelIndex ? 5 : 2.5;
      c.strokeStyle = i === s.levelIndex ? '#ffd23e' : 'rgba(255,255,255,0.35)'; c.stroke();
      text(c, locked ? '🔒' : String(cfg.n), x + bw / 2, y + 30, 34, '#ffffff', 'center');
      text(c, cfg.boss ? '★ BOSS ★' : cfg.name, x + bw / 2, y + 62, 15, '#ffe9b0', 'center', 700);
      text(c, locked ? 'locked' : '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars),
           x + bw / 2, y + 84, 17, '#ffd23e', 'center');
    }
  }
  text(c, `★ ${totalStars(s.save)} / 72 stars collected · click a maze or press Enter · Esc back`,
       VIEW.W / 2, 772, 21, '#ffffff', 'center', 700);
}

function drawFinish(c, s, t) {
  const L = s.level;
  c.fillStyle = '#0d1526'; c.fillRect(0, 0, VIEW.W, VIEW.H);
  const bw = 760, bx = (VIEW.W - bw) / 2, by = 92;
  rr(c, bx, by, bw, 600, 24); c.fillStyle = '#17233b'; c.fill();
  c.lineWidth = 5; c.strokeStyle = '#ffd23e'; c.stroke();
  text(c, L.cfg.boss ? 'ECLIPSE SENTINEL DEFEATED!' : `MAZE ${L.cfg.n} CLEAR!`,
       VIEW.W / 2, by + 58, 46, '#ffd23e', 'center');
  text(c, `${WORLDS[L.cfg.world].name} · ${L.cfg.name}`, VIEW.W / 2, by + 102, 21, '#cfe0ff', 'center', 700);
  // grade medallion
  const gx = VIEW.W / 2, gy = by + 212;
  c.fillStyle = s.grade === 'S' ? '#ffd23e' : '#37d5e8';
  c.beginPath(); c.arc(gx, gy, 74, 0, 7); c.fill();
  c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.stroke();
  text(c, s.grade, gx, gy + 4, 92, '#17233b', 'center');
  text(c, '★'.repeat(s.starsEarned) + '☆'.repeat(3 - s.starsEarned), gx, gy + 112, 44, '#ffd23e', 'center');
  text(c, `SCORE ${s.finalScore.toLocaleString('en-US')}`, gx, gy + 162, 40, '#ffffff', 'center');
  const stats = [
    ['⏱ TIME', `${fmtTime(s.time)}  (par ${fmtTime(L.cfg.par)})`],
    ['👣 STEPS', String(s.steps)],
    ['🪞 ROTATES', String(s.rotates)],
    ['◆ SHARDS', `${s.shardsGot}/${L.shards.length}  chain best x${s.bestChain}`],
    ['💎 CRYSTALS', `${s.charged.size}/${L.receptors.length} charged`],
    ['🗺 MAP', `${s.mapPct()}% inked`],
  ];
  let y = gy + 214;
  stats.forEach(([k, v], i) => {
    const colX = bx + 90 + (i % 2) * 330, rowY = y + Math.floor(i / 2) * 52;
    text(c, k, colX, rowY, 19, '#9fb4d8', 'left', 700);
    text(c, v, colX + 300, rowY, 21, '#ffffff', 'right');
  });
  text(c, s.levelIndex >= 23 ? 'Enter = level board · you forged all 24 mazes!'
                             : 'Enter / click = next maze · Esc = all 24 mazes',
       VIEW.W / 2, by + 562, 21, '#ffe9b0', 'center', 700);
}
