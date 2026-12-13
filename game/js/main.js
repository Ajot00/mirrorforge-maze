// main.js — MIRRORFORGE game logic: walk the maze, stand beside a
// brass mirror and press Space to ROTATE it, bend the forge beam
// through prisms onto every crystal, grab the gold key, dodge the
// sentinels, and escape through the EXIT it unlocks. 24 mazes,
// 4 worlds, 72 stars, one Eclipse Sentinel.
import { LEVELS, buildLevel, traceBeam, DIRS } from './levels.js';
import { draw, origin, VIEW } from './render.js';
import { loadSave, storeSave, totalStars } from './save.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const key = (x, y) => x + ',' + y;
const levelCache = new Map();
const getLevel = (i) => {
  if (!levelCache.has(i)) levelCache.set(i, buildLevel(i));
  // deep-copy mutable parts so replays start clean
  const L = levelCache.get(i);
  return { ...L, mirrors: L.mirrors.map(m => ({ ...m, spin: 0 })),
           shards: L.shards.map(s => ({ ...s })) };
};

const state = {
  mode: 'play', paused: false, levelIndex: 0, level: null,
  player: { x: 1, y: 1 }, face: 1, moving: false, path: [], pathTarget: null,
  time: 0, steps: 0, rotates: 0, shardsGot: 0, chain: 0, chainMult: 1,
  chainTimer: 0, bestChain: 1, hasKey: false, gateOpen: false, keyLeft: false,
  shardsLeft: [], charged: new Set(), beam: [], beamHit: new Set(),
  visited: new Set(), sentinels: [], particles: [], banner: null,
  invuln: 0, bumps: 0, grade: 'C', starsEarned: 0, finalScore: 0, save: loadSave(),
  chargeTimer: new Map(), corridorCount: 1,
  exitOpen() {
    return this.charged.size >= this.level.receptors.length &&
           (!this.level.gate || this.gateOpen);
  },
  mapPct() { return Math.round(100 * this.visited.size / this.corridorCount); },
  score() {
    const L = this.level;
    return Math.max(0, Math.round(
      this.shardsGot * 120 + this.charged.size * 500 + this.rotates * 40 +
      this.mapPct() * 6 + Math.max(0, L.cfg.par - this.time) * 12 - this.steps * 2));
  },
  shutterOpen(sh, t) { return ((t + sh.phase) % 7) < 4.2; },
};
let now = 0;

function banner(text, color = '#c63d2e', secs = 2.2) {
  state.banner = { text, color, until: now + secs };
}
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) state.particles.push({
    x, y, vx: (Math.random() - 0.5) * 3.4, vy: (Math.random() - 0.5) * 3.4 - 1,
    life: 0.9 + Math.random() * 0.5, r: 0.05 + Math.random() * 0.07, color });
}

function blockedSet() {
  const L = state.level;
  const b = new Set();
  for (const m of L.mirrors) b.add(key(m.x, m.y));
  for (const p of L.prisms) b.add(key(p.x, p.y));
  for (const r of L.receptors) b.add(key(r.x, r.y));
  b.add(key(L.emitter.x, L.emitter.y));
  if (L.gate && !state.gateOpen) b.add(key(L.gate.x, L.gate.y));
  for (const sh of L.shutters) if (!state.shutterOpen(sh, now)) b.add(key(sh.x, sh.y));
  return b;
}
function findPath(sx, sy, tx, ty) {
  const L = state.level, blocked = blockedSet();
  if (!L.grid[ty]?.[tx]) return null;
  const prev = new Map([[key(sx, sy), null]]); const q = [{ x: sx, y: sy }];
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (cur.x === tx && cur.y === ty) break;
    for (const d of DIRS) {
      const nx = cur.x + d.x, ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= L.W || ny >= L.H || !L.grid[ny][nx]) continue;
      if (prev.has(key(nx, ny))) continue;
      if (blocked.has(key(nx, ny)) && !(nx === tx && ny === ty)) continue;
      prev.set(key(nx, ny), cur); q.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = []; let cur = { x: tx, y: ty };
  while (cur && !(cur.x === sx && cur.y === sy)) { path.push(cur); cur = prev.get(key(cur.x, cur.y)); }
  return path.reverse();
}

function startLevel(i) {
  state.levelIndex = i;
  state.level = getLevel(i);
  const L = state.level;
  state.mode = 'play'; state.paused = false;
  state.player = { x: L.start.x, y: L.start.y };
  state.path = []; state.pathTarget = null; state.moving = false;
  state.time = 0; state.steps = 0; state.rotates = 0; state.shardsGot = 0;
  state.chain = 0; state.chainMult = 1; state.chainTimer = 0; state.bestChain = 1;
  state.hasKey = false; state.gateOpen = !L.gate; state.keyLeft = !!L.goldKey;
  state.shardsLeft = [...L.shards];
  state.charged = new Set(); state.chargeTimer = new Map();
  state.visited = new Set([key(L.start.x, L.start.y)]);
  state.corridorCount = L.grid.flat().filter(Boolean).length;
  state.particles = []; state.invuln = 0; state.bumps = 0;
  state.sentinels = L.sentinels.map(sn => ({
    x: sn.a.x, y: sn.a.y, a: sn.a, b: sn.b, boss: sn.boss, path: [], wait: Math.random() }));
  banner(L.cfg.boss ? '★ ECLIPSE SENTINEL ★ charge 3 crystals!'
                    : `MAZE ${L.cfg.n}/24 · ${L.cfg.name}`, '#2456a8', 2.4);
  updateBeam();
}

function updateBeam() {
  const L = state.level;
  const mMap = new Map(L.mirrors.map(m => [key(m.x, m.y), m]));
  const pMap = new Map(L.prisms.map(p => [key(p.x, p.y), p]));
  const rSet = new Set(L.receptors.map(r => key(r.x, r.y)));
  const shMap = new Map(L.shutters.map(sh => [key(sh.x, sh.y), state.shutterOpen(sh, now)]));
  const { segments, hit } = traceBeam(L, mMap, pMap, rSet, shMap);
  state.beam = segments; state.beamHit = hit;
}

function rotateMirror() {
  const L = state.level;
  const near = L.mirrors.filter(m =>
    Math.abs(m.x - state.player.x) + Math.abs(m.y - state.player.y) === 1);
  if (!near.length) { banner('Stand beside a MIRROR, then Space!', '#8c5a00', 1.6); sfx.denied(); return; }
  const m = near[0];
  m.orient = 1 - m.orient; m.spin = 1;
  state.rotates++;
  sfx.rotate(); burst(m.x, m.y, '#bfe9ff', 12);
  updateBeam();
  if (state.exitOpen()) banner('ALL CRYSTALS CHARGED — EXIT OPEN!', '#0d7a4c', 2.4);
  else if (state.beamHit.size) banner('BEAM ON CRYSTAL — hold it…', '#0d7a4c', 1.4);
  else banner('MIRROR ROTATED — beam bent!', '#2456a8', 1.3);
}

function onEnterTile() {
  const L = state.level, p = state.player;
  state.visited.add(key(p.x, p.y));
  const si = state.shardsLeft.findIndex(s => s.x === p.x && s.y === p.y);
  if (si >= 0) {
    state.shardsLeft.splice(si, 1); state.shardsGot++;
    state.chain = state.chainTimer > 0 ? state.chain + 1 : 1;
    state.chainMult = Math.min(5, state.chain);
    state.bestChain = Math.max(state.bestChain, state.chainMult);
    state.chainTimer = 7;
    sfx.shard(state.chainMult); burst(p.x, p.y, '#ffd23e', 14);
    if (state.chainMult >= 2) banner(`SHARD CHAIN x${state.chainMult}!`, '#c98a00', 1.2);
  }
  if (state.keyLeft && L.goldKey.x === p.x && L.goldKey.y === p.y) {
    state.keyLeft = false; state.hasKey = true;
    sfx.key(); burst(p.x, p.y, '#ffd23e', 20);
    banner('GOLD KEY! Touch the brass GATE', '#c98a00', 2.0);
  }
  if (L.gate && !state.gateOpen && state.hasKey &&
      Math.abs(L.gate.x - p.x) + Math.abs(L.gate.y - p.y) === 1) {
    state.gateOpen = true; sfx.gate(); burst(L.gate.x, L.gate.y, '#d9a441', 22);
    banner('BRASS GATE OPEN!', '#0d7a4c', 1.8);
  }
  if (p.x === L.exit.x && p.y === L.exit.y) {
    if (state.exitOpen()) finishLevel();
    else {
      const need = L.receptors.length - state.charged.size;
      banner(need > 0 ? `EXIT LOCKED — charge ${need} more crystal${need > 1 ? 's' : ''}!`
                      : 'EXIT LOCKED — open the brass GATE!', '#8c3a34', 2.0);
      sfx.denied();
    }
  }
}

function finishLevel() {
  const L = state.level;
  state.mode = 'finish';
  state.starsEarned = 1 +
    (state.time <= L.cfg.par ? 1 : 0) +
    (state.shardsGot >= Math.ceil(L.shards.length * 0.6) ? 1 : 0);
  state.finalScore = state.score() + 1500 + state.starsEarned * 400;
  const ratio = state.finalScore / (2600 + L.cfg.n * 130);
  state.grade = ratio >= 1.05 ? 'S' : ratio >= 0.82 ? 'A' : ratio >= 0.58 ? 'B' : 'C';
  const i = state.levelIndex;
  state.save.stars[i] = Math.max(state.save.stars[i], state.starsEarned);
  state.save.unlocked = Math.max(state.save.unlocked, Math.min(23, i + 1));
  state.save.best = Math.max(state.save.best, state.finalScore);
  storeSave(state.save);
  sfx.finish();
  burst(L.exit.x, L.exit.y, '#2ee89a', 40); burst(L.exit.x, L.exit.y, '#ffd23e', 30);
}

let moveCooldown = 0;
function stepPlayer(dt) {
  moveCooldown -= dt;
  state.moving = false;
  if (!state.path.length || moveCooldown > 0) return;
  const next = state.path[0];
  const blocked = blockedSet();
  if (blocked.has(key(next.x, next.y)) &&
      !(next.x === state.level.exit.x && next.y === state.level.exit.y)) {
    // a shutter closed on the route: replan once, else wait
    if (state.pathTarget) {
      const replanned = findPath(state.player.x, state.player.y,
                                 state.pathTarget.x, state.pathTarget.y);
      if (replanned && replanned.length) { state.path = replanned; return; }
    }
    moveCooldown = 0.25; return;
  }
  state.path.shift();
  if (next.x !== state.player.x) state.face = Math.sign(next.x - state.player.x);
  state.player = { x: next.x, y: next.y };
  state.steps++; state.moving = true; moveCooldown = 0.07;
  if (state.steps % 2 === 0) sfx.step();
  onEnterTile();
}

function stepSentinels(dt) {
  for (const sn of state.sentinels) {
    sn.wait -= dt;
    if (sn.wait > 0) continue;
    if (!sn.path.length) {
      const target = (sn.x === sn.b.x && sn.y === sn.b.y) ? sn.a : sn.b;
      sn.path = findPath(sn.x, sn.y, target.x, target.y) || [];
      if (!sn.path.length) { sn.wait = 0.6; continue; }
    }
    const next = sn.path.shift();
    sn.x = next.x; sn.y = next.y;
    sn.wait = sn.boss ? 0.30 : 0.42;
    if (sn.x === state.player.x && sn.y === state.player.y && state.invuln <= 0) {
      const penalty = sn.boss ? 10 : 5;
      state.time += penalty; state.invuln = 2.2; state.bumps++;
      state.chain = 0; state.chainMult = 1; state.chainTimer = 0;
      sfx.bump(); burst(sn.x, sn.y, '#e05a4e', 22);
      banner(`${sn.boss ? 'ECLIPSE SENTINEL' : 'SENTINEL'} BUMP +${penalty}s!`, '#8c3a34', 1.8);
    }
  }
}

let last = performance.now();
function frame(tms) {
  const dt = Math.min(0.05, (tms - last) / 1000); last = tms;
  now = tms / 1000;
  if (state.mode === 'play' && !state.paused) {
    state.time += dt;
    state.invuln = Math.max(0, state.invuln - dt);
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) { state.chain = 0; state.chainMult = 1; }
    }
    for (const m of state.level.mirrors) if (m.spin) m.spin = Math.max(0, m.spin - dt * 3.2);
    stepPlayer(dt);
    stepSentinels(dt);
    updateBeam();
    // crystals charge while the beam holds on them (shutter timing!)
    for (const r of state.level.receptors) {
      const k = key(r.x, r.y);
      if (state.charged.has(k)) continue;
      if (state.beamHit.has(k)) {
        const held = (state.chargeTimer.get(k) || 0) + dt;
        state.chargeTimer.set(k, held);
        if (held >= 0.6) {
          state.charged.add(k); sfx.charge(); burst(r.x, r.y, '#2ee89a', 30);
          banner(state.charged.size >= state.level.receptors.length
            ? (state.exitOpen() ? 'ALL CRYSTALS CHARGED — EXIT OPEN!' : 'CRYSTALS CHARGED — open the GATE!')
            : `CRYSTAL CHARGED ${state.charged.size}/${state.level.receptors.length}!`,
            '#0d7a4c', 2.4);
        }
      } else state.chargeTimer.set(k, 0);
    }
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; p.life -= dt * 1.4;
    }
    state.particles = state.particles.filter(p => p.life > 0);
  }
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}

// ---- input -------------------------------------------------------------
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
               ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyM') { setMuted(!isMuted()); banner(isMuted() ? 'MUTED' : 'SOUND ON', '#2456a8', 1.0); return; }
  if (state.mode === 'board') {
    if (e.code === 'Escape') state.mode = 'play';
    if (e.code === 'Enter') startLevel(state.levelIndex);
    return;
  }
  if (state.mode === 'finish') {
    if (e.code === 'Enter' || e.code === 'Space') {
      if (state.levelIndex < 23) startLevel(state.levelIndex + 1); else state.mode = 'board';
    }
    if (e.code === 'Escape') state.mode = 'board';
    return;
  }
  if (e.code === 'Escape') { state.mode = 'board'; return; }
  if (e.code === 'KeyP') { state.paused = !state.paused; return; }
  if (e.code === 'KeyR') { startLevel(state.levelIndex); return; }
  if (state.paused) return;
  if (e.code === 'Space') { rotateMirror(); return; }
  const d = KEYS[e.code];
  if (d) {
    const tx = state.player.x + d[0], ty = state.player.y + d[1];
    state.pathTarget = { x: tx, y: ty };
    state.path = findPath(state.player.x, state.player.y, tx, ty) || [];
  }
});
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * VIEW.W / rect.width;
  const my = (e.clientY - rect.top) * VIEW.H / rect.height;
  if (state.mode === 'finish') {
    if (state.levelIndex < 23) startLevel(state.levelIndex + 1); else state.mode = 'board';
    return;
  }
  if (state.mode === 'board') {
    for (let i = 0; i < 24; i++) {
      const wI = Math.floor(i / 6), slot = i % 6;
      const x = 70 + slot * 192, y = 140 + wI * 152 + 36;
      if (mx >= x && mx <= x + 176 && my >= y && my <= y + 96 && i <= state.save.unlocked) {
        startLevel(i); return;
      }
    }
    return;
  }
  if (state.paused) return;
  const { ts, ox, oy } = origin(state.level);
  const tx = Math.floor((mx - ox) / ts), ty = Math.floor((my - oy) / ts);
  if (tx < 0 || ty < 0 || tx >= state.level.W || ty >= state.level.H) return;
  // clicking a mirror beside you rotates it; clicking elsewhere walks
  const m = state.level.mirrors.find(mm => mm.x === tx && mm.y === ty);
  if (m && Math.abs(tx - state.player.x) + Math.abs(ty - state.player.y) === 1) {
    rotateMirror(); return;
  }
  state.pathTarget = { x: tx, y: ty };
  state.path = findPath(state.player.x, state.player.y, tx, ty) || [];
});

// Read-only summary for play-testing drivers (plans real clicks/keys).
window.Mirrorforge = {
  summary() {
    const L = state.level;
    return {
      mode: state.mode, level: L.cfg.n, levelIndex: state.levelIndex,
      W: L.W, H: L.H, grid: L.grid.map(r => r.join('')),
      player: { ...state.player }, exit: { ...L.exit }, emitter: { ...L.emitter },
      mirrors: L.mirrors.map(m => ({ x: m.x, y: m.y, orient: m.orient, solution: m.solution })),
      prisms: L.prisms, receptors: L.receptors,
      charged: [...state.charged], beamHit: [...state.beamHit],
      gate: L.gate, gateOpen: state.gateOpen, goldKey: L.goldKey,
      hasKey: state.hasKey, keyLeft: state.keyLeft,
      shardsLeft: state.shardsLeft, shardsGot: state.shardsGot,
      shutters: L.shutters.map(sh => ({ x: sh.x, y: sh.y, open: state.shutterOpen(sh, now) })),
      sentinels: state.sentinels.map(s => ({ x: s.x, y: s.y, boss: s.boss })),
      time: state.time, steps: state.steps, rotates: state.rotates,
      mapPct: state.mapPct(), exitOpen: state.exitOpen(),
      stars: state.save.stars, totalStars: totalStars(state.save),
      grade: state.grade, finalScore: state.finalScore, pathLen: state.path.length,
    };
  },
};

startLevel(0);
requestAnimationFrame(frame);
