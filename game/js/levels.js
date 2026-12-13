// levels.js — the 24 numbered mazes of MIRRORFORGE: 4 worlds of 6,
// 72 stars, and the Eclipse Sentinel waiting in maze 24. Pure data +
// a seeded generator that CONSTRUCTS a solvable beam route first
// (emitter -> mirror turns -> receptor crystal), then checks the
// walking route, key detour and mirror access before accepting a seed.

export const WORLDS = [
  { name: 'DAWN COURT', sky: '#f7e8c8', floorA: '#f3dfae', floorB: '#ecd29a',
    wall: '#2e6f6a', wallTop: '#3f9189', wallDark: '#1d4a47', accent: '#e07b2a' },
  { name: 'VERDIGRIS GARDEN', sky: '#dff0d2', floorA: '#e6efc4', floorB: '#d8e6ab',
    wall: '#3c6e35', wallTop: '#578f4b', wallDark: '#274a22', accent: '#b87333' },
  { name: 'VIOLET OBSERVATORY', sky: '#e4dcf7', floorA: '#e9e1f8', floorB: '#d9cbf2',
    wall: '#5b3a8c', wallTop: '#7a55b3', wallDark: '#3c2560', accent: '#e8a13a' },
  { name: 'ECLIPSE FORGE', sky: '#d8dde8', floorA: '#e3e7ef', floorB: '#ccd3e2',
    wall: '#33405c', wallTop: '#4c5d82', wallDark: '#202a40', accent: '#f0b429' },
];

export const LEVELS = [];
for (let i = 0; i < 24; i++) {
  const world = Math.floor(i / 6), slot = i % 6;
  LEVELS.push({
    n: i + 1, world, slot,
    name: ['First Reflection','Two Turns','Shard Detour','The Brass Gate','Sentinel Watch','Court of Dawn',
           'Prism Garden','Split Light','Verdigris Vault','Shutter Timing','Twin Receptors','Garden Crown',
           'Violet Angles','Observatory Maze','Triple Bend','Eclipse Shutters','Star Chart','Violet Crown',
           'Forge Approach','Prism Crossfire','Sentinel Pair','The Long Beam','Forge Heart','ECLIPSE SENTINEL'][i],
    W: (i === 23 ? 31 : 21 + world * 2 + (slot > 3 ? 2 : 0)),          // 21..29 wide
    H: 15 + world + (slot > 3 ? 2 : 0),              // 15..20 tall
    mirrors: i === 23 ? 5 : 2 + Math.min(4, world + (slot > 2 ? 1 : 0)),
    receptors: i === 23 ? 3 : (slot >= 4 ? 2 : 1),
    prism: world >= 1,
    shutter: world >= 1 && slot >= 3,
    sentinels: i === 23 ? 2 : Math.min(3, world + (slot >= 4 ? 1 : 0)),
    shards: 5 + world * 2 + slot,
    keyGate: slot >= 2,
    boss: i === 23,
    par: 40 + i * 4,
    // Maze 24 seed was searched over 70,000 candidates for the widest
    // honest beam: it spans x2..29 / y1..17, splits cyan at two prisms,
    // charges crystals in three corners and ends beside the EXIT side,
    // with the Eclipse Sentinel patrolling the centre of the frame.
    seed: i === 23 ? 4599576 : 7919 * (i + 1) + 104729,
  });
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const key = (x, y) => x + ',' + y;
export const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
// mirror orientation 0 = '/' , 1 = '\' ; reflect(dir, orient) -> new dir index
export function reflect(dir, orient) {
  // '/' : E->N, N->E, W->S, S->W   '\' : E->S, S->E, W->N, N->W
  return orient === 0 ? [3, 2, 1, 0][dir] : [1, 0, 3, 2][dir];
}
export function orientFor(dirIn, dirOut) {
  return reflect(dirIn, 0) === dirOut ? 0 : 1;
}

function genMaze(W, H, rand) {
  const g = Array.from({ length: H }, () => Array(W).fill(0));
  const stack = [[1, 1]]; g[1][1] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIRS.map(d => [x + d.x * 2, y + d.y * 2])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1 && !g[ny][nx]);
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny] = opts[Math.floor(rand() * opts.length)];
    g[(y + ny) / 2][(x + nx) / 2] = 1; g[ny][nx] = 1; stack.push([nx, ny]);
  }
  // braid: knock out ~14% of interior walls so routes loop (mirrors and
  // sentinels must never seal the only path)
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!g[y][x] && rand() < 0.18 &&
        ((g[y][x - 1] && g[y][x + 1]) || (g[y - 1][x] && g[y + 1][x]))) g[y][x] = 1;
  }
  return g;
}

function bfsDist(g, W, H, sx, sy, blocked) {
  const dist = new Map([[key(sx, sy), 0]]); const q = [[sx, sy]];
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const d of DIRS) {
      const nx = x + d.x, ny = y + d.y;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || !g[ny][nx]) continue;
      if (blocked.has(key(nx, ny)) || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), dist.get(key(x, y)) + 1); q.push([nx, ny]);
    }
  }
  return dist;
}

// Trace a beam. mirrors/prisms/receptors/shutters are Maps keyed "x,y".
// Returns {segments:[{x1,y1,x2,y2,color}], hit:Set of receptor keys}
export function traceBeam(level, mirrors, prisms, receptors, shuttersOpen) {
  const { grid, W, H, emitter } = level;
  const segments = [], hit = new Set();
  const queue = [{ x: emitter.x, y: emitter.y, dir: emitter.dir, color: '#ffd23e', depth: 0 }];
  const seen = new Set();
  while (queue.length) {
    const b = queue.shift();
    let { x, y, dir } = b; const color = b.color;
    let sx = x, sy = y, guard = 0;
    while (guard++ < 400) {
      const nx = x + DIRS[dir].x, ny = y + DIRS[dir].y;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || !grid[ny][nx]) break;
      x = nx; y = ny; const k = key(x, y);
      if (receptors.has(k)) { hit.add(k); break; }
      if (shuttersOpen && shuttersOpen.has(k) && !shuttersOpen.get(k)) break;
      if (mirrors.has(k)) {
        segments.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        dir = reflect(dir, mirrors.get(k).orient); sx = x; sy = y;
        const sk = k + ':' + dir;
        if (seen.has(sk)) { sx = null; break; } seen.add(sk);
        continue;
      }
      if (prisms.has(k)) {
        segments.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        // prism: beam continues AND splits both perpendicular ways
        for (const pd of [(dir + 1) % 4, (dir + 3) % 4]) {
          const pk = k + ':p' + pd;
          if (!seen.has(pk)) { seen.add(pk); queue.push({ x, y, dir: pd, color: pd % 2 ? '#37d5e8' : '#f06fd8', depth: b.depth + 1 }); }
        }
        sx = x; sy = y; continue;
      }
    }
    if (sx !== null && (sx !== x || sy !== y)) segments.push({ x1: sx, y1: sy, x2: x, y2: y, color });
  }
  return { segments, hit };
}

function tryBuild(cfg, seed) {
  const rand = rng(seed);
  const W = cfg.W % 2 ? cfg.W : cfg.W + 1, H = cfg.H % 2 ? cfg.H : cfg.H + 1;
  const grid = genMaze(W, H, rand);
  const corridors = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (grid[y][x]) corridors.push({ x, y });
  const start = { x: 1, y: 1 };
  const dist0 = bfsDist(grid, W, H, start.x, start.y, new Set());
  // exit: farthest corridor
  let exit = start, best = -1;
  for (const c of corridors) { const d = dist0.get(key(c.x, c.y)) ?? 0; if (d > best) { best = d; exit = c; } }
  // --- construct the beam route: emitter fires east from a west cell,
  // turns at mirror cells, ends on receptor(s) near the exit half.
  const emitterCands = corridors.filter(c => c.x <= 4 && grid[c.y][c.x + 1] && grid[c.y][c.x + 2]);
  if (!emitterCands.length) return null;
  const emitterCell = emitterCands[Math.floor(rand() * emitterCands.length)];
  const emitter = { x: emitterCell.x, y: emitterCell.y, dir: 0 };
  const mirrors = [], beamCells = new Set([key(emitter.x, emitter.y)]);
  let cx = emitter.x, cy = emitter.y, dir = 0;
  const receptors = [];
  for (let turn = 0; turn < cfg.mirrors; turn++) {
    // walk straight, collect cells where a perpendicular turn is possible
    const options = [];
    let x = cx, y = cy;
    for (let step = 0; step < 60; step++) {
      const nx = x + DIRS[dir].x, ny = y + DIRS[dir].y;
      if (!grid[ny]?.[nx]) break;
      x = nx; y = ny;
      if (step >= 2) {
        for (const nd of [(dir + 1) % 4, (dir + 3) % 4]) {
          const tx = x + DIRS[nd].x, ty = y + DIRS[nd].y;
          if (grid[ty]?.[tx] && grid[ty + DIRS[nd].y]?.[tx + DIRS[nd].x] &&
              !mirrors.some(m => m.x === x && m.y === y) &&
              !(x === exit.x && y === exit.y) && !(x === start.x && y === start.y))
            options.push({ x, y, nd, len: step });
        }
      }
    }
    if (!options.length) return null;
    // prefer longer legs so the beam visibly crosses the maze
    options.sort((a, b) => b.len - a.len);
    const pick = options[Math.floor(rand() * Math.min(4, options.length))];
    // record beam cells along this leg
    let bx = cx, by = cy;
    while (bx !== pick.x || by !== pick.y) { bx += DIRS[dir].x; by += DIRS[dir].y; beamCells.add(key(bx, by)); }
    mirrors.push({ x: pick.x, y: pick.y, solution: orientFor(dir, pick.nd), orient: 0 });
    cx = pick.x; cy = pick.y; dir = pick.nd;
  }
  // final leg ends on the main receptor
  {
    let x = cx, y = cy, end = null;
    for (let step = 0; step < 60; step++) {
      const nx = x + DIRS[dir].x, ny = y + DIRS[dir].y;
      if (!grid[ny]?.[nx]) break;
      x = nx; y = ny; beamCells.add(key(x, y));
      if (step >= 2 && !(x === exit.x && y === exit.y)) end = { x, y };
    }
    if (!end) return null;
    receptors.push(end);
  }
  // extra receptors sit on prism split branches / later beam legs:
  // place them on beam cells' perpendicular lines (prism) or accept
  // fewer only if construction proves them hittable below.
  const prisms = [];
  if (cfg.prism || cfg.receptors > 1) {
    // find a beam cell (not mirror/emitter) with a clear perpendicular
    // corridor run of >=3 ending in a free cell -> prism + receptor
    const cells = [...beamCells].map(k => k.split(',').map(Number));
    outer:
    for (let tries = 0; tries < 80 && prisms.length < Math.max(1, cfg.receptors - 1); tries++) {
      const [px, py] = cells[Math.floor(rand() * cells.length)];
      if (mirrors.some(m => m.x === px && m.y === py) || (px === emitter.x && py === emitter.y)) continue;
      if (receptors.some(r => r.x === px && r.y === py)) continue;
      for (const pd of [0, 1, 2, 3]) {
        let x = px, y = py, end = null;
        for (let s = 0; s < 30; s++) {
          const nx = x + DIRS[pd].x, ny = y + DIRS[pd].y;
          if (!grid[ny]?.[nx]) break;
          x = nx; y = ny;
          if (mirrors.some(m => m.x === x && m.y === y)) { end = null; break; }
          if (s >= 2 && !beamCells.has(key(x, y)) && !(x === exit.x && y === exit.y)) end = { x, y };
        }
        if (end && !receptors.some(r => r.x === end.x && r.y === end.y)) {
          prisms.push({ x: px, y: py });
          if (receptors.length < cfg.receptors) receptors.push(end);
          continue outer;
        }
      }
    }
    if (cfg.receptors > 1 && receptors.length < cfg.receptors) return null;
    if (cfg.prism && !prisms.length) return null;
  }
  // initial orientations: flip most mirrors so the player must rotate
  mirrors.forEach((m, i) => { m.orient = (i % 3 === 2) ? m.solution : 1 - m.solution; });
  // --- walking route checks (mirrors/prisms/receptors/emitter block)
  const blocked = new Set([...mirrors, ...prisms, ...receptors, emitter].map(c => key(c.x, c.y)));
  const dist = bfsDist(grid, W, H, start.x, start.y, blocked);
  if (!dist.has(key(exit.x, exit.y))) return null;
  for (const m of mirrors) {
    const adj = DIRS.some(d => dist.has(key(m.x + d.x, m.y + d.y)));
    if (!adj) return null;
  }
  // key + gate: gate on a chokepoint-ish cell near exit, key at a dead end
  let gate = null, goldKey = null;
  if (cfg.keyGate) {
    const nearExit = corridors.filter(c => {
      const d = dist.get(key(c.x, c.y)); const de = Math.abs(c.x - exit.x) + Math.abs(c.y - exit.y);
      return d !== undefined && de >= 2 && de <= 5 && !blocked.has(key(c.x, c.y)) &&
             !(c.x === start.x && c.y === start.y);
    });
    const deadEnds = corridors.filter(c =>
      DIRS.filter(d => grid[c.y + d.y]?.[c.x + d.x]).length === 1 &&
      dist.has(key(c.x, c.y)) && !blocked.has(key(c.x, c.y)) &&
      !(c.x === exit.x && c.y === exit.y) && (dist.get(key(c.x, c.y)) > 8));
    if (!nearExit.length || !deadEnds.length) return null;
    gate = nearExit[Math.floor(rand() * nearExit.length)];
    goldKey = deadEnds[Math.floor(rand() * deadEnds.length)];
    // gate must not seal mirrors/key: reachable without passing gate
    const distNoGate = bfsDist(grid, W, H, start.x, start.y, new Set([...blocked, key(gate.x, gate.y)]));
    if (!distNoGate.has(key(goldKey.x, goldKey.y))) return null;
    for (const m of mirrors) if (!DIRS.some(d => distNoGate.has(key(m.x + d.x, m.y + d.y)))) return null;
  }
  // shutter on a beam leg (not mirror/prism/receptor): cycles shut,
  // beam must wait for the open window to charge the receptor
  const shutters = [];
  if (cfg.shutter) {
    const cells = [...beamCells].filter(k => !blocked.has(k) && k !== key(start.x, start.y) &&
      !(gate && k === key(gate.x, gate.y)));
    if (!cells.length) return null;
    const [sx, sy] = cells[Math.floor(rand() * cells.length)].split(',').map(Number);
    shutters.push({ x: sx, y: sy, phase: rand() * 7 });
  }
  // shards on reachable corridors, spread out, some in dead ends
  const shards = [];
  const shardCands = corridors.filter(c => dist.has(key(c.x, c.y)) && !blocked.has(key(c.x, c.y)) &&
    !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y) &&
    !(gate && c.x === gate.x && c.y === gate.y) && !(goldKey && c.x === goldKey.x && c.y === goldKey.y));
  for (let i = 0; i < cfg.shards && shardCands.length; i++) {
    const idx = Math.floor(rand() * shardCands.length);
    shards.push(shardCands.splice(idx, 1)[0]);
  }
  // sentinels patrol between two reachable cells far from start
  const sentinels = [];
  for (let i = 0; i < cfg.sentinels; i++) {
    const far = corridors.filter(c => (dist.get(key(c.x, c.y)) ?? 0) > 12 && !blocked.has(key(c.x, c.y)));
    if (!far.length) break;
    const a = far[Math.floor(rand() * far.length)];
    const dA = bfsDist(grid, W, H, a.x, a.y, blocked);
    const bs = far.filter(c => { const d = dA.get(key(c.x, c.y)); return d >= 6 && d <= 14; });
    if (!bs.length) continue;
    sentinels.push({ a, b: bs[Math.floor(rand() * bs.length)], boss: cfg.boss && i === 0 });
  }
  const level = { cfg, W, H, grid, start, exit, emitter, mirrors, prisms,
                  receptors, gate, goldKey, shutters, shards, sentinels, beamCells };
  // prove the solution: set mirrors to solution, beam must hit all receptors
  const mMap = new Map(mirrors.map(m => [key(m.x, m.y), { orient: m.solution }]));
  const pMap = new Map(prisms.map(p => [key(p.x, p.y), p]));
  const rSet = new Set(receptors.map(r => key(r.x, r.y)));
  const proof = traceBeam(level, mMap, pMap, rSet, null);
  if (proof.hit.size < receptors.length) return null;
  // and the starting position must NOT already solve it (work to do)
  const mStart = new Map(mirrors.map(m => [key(m.x, m.y), m]));
  const startTrace = traceBeam(level, mStart, pMap, rSet, null);
  if (startTrace.hit.size >= receptors.length) return null;
  return level;
}

export function buildLevel(index) {
  const cfg = LEVELS[index];
  for (let attempt = 0; attempt < 3000; attempt++) {
    const level = tryBuild(cfg, cfg.seed + attempt * 131);
    if (level) return level;
  }
  throw new Error('no solvable seed for level ' + cfg.n);
}
