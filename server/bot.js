// IA de bots: huyen del peligro, buscan objetos, rompen cajas y cazan jugadores.
// No son perfectos a propósito: dudan, se equivocan y sufren las maldiciones.
import { DIRS, OPP, BOMB_FUSE, FLAME_TIME, F_ICE, speedOf } from '../shared/constants.js';

const rnd = Math.random;
const GOOD_ITEMS = new Set(['bomb', 'fire', 'speed', 'kick', 'pierce', 'shield', 'remote', 'banana', 'mega', 'glove', 'decoy', 'magnet']);
// Casillas donde se puede parar (en el hielo no se frena)
const canStop = (g, i) => g.floor[i] !== F_ICE || g.mod === 'pista';

function unsafe(D, j, tArr, tLeave) {
  const d = D[j];
  if (d === Infinity) return false;
  return tArr < d + FLAME_TIME + 0.2 && tLeave > d - 0.3;
}

// Casillas que el bot no pisa: bombas y calaveras (sí, los bots también temen las maldiciones)
function bombCells(g) {
  const s = new Set();
  for (const b of g.bombs) if (!b.dead) s.add(Math.floor(b.y) * g.W + Math.floor(b.x));
  for (const it of g.items) if (it.type === 'skull' || it.type === 'peel') s.add(it.y * g.W + it.x);
  return s;
}

// BFS con tiempos de llegada; devuelve la ruta (sin la casilla inicial) o null.
function bfs(g, start, D, speed, goal, maxDepth = 30, bombs = bombCells(g)) {
  const prev = new Int16Array(g.W * g.H).fill(-1);
  const depth = new Int16Array(g.W * g.H).fill(-1);
  const q = [start];
  depth[start] = 0;
  const tile = 1 / speed;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (goal(i, depth[i])) {
      const path = [];
      for (let c = i; c !== start; c = prev[c]) path.unshift(c);
      return path;
    }
    if (depth[i] >= maxDepth) continue;
    for (let d = 1; d <= 4; d++) {
      const j = i + DIRS[d].x + DIRS[d].y * g.W;
      if (depth[j] !== -1 || g.grid[j] !== 0 || bombs.has(j)) continue;
      const k = depth[i] + 1;
      if (unsafe(D, j, (k - 0.6) * tile, (k + 0.6) * tile)) continue;
      depth[j] = k; prev[j] = i; q.push(j);
    }
  }
  return null;
}

function dirToCell(g, p, j) {
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  const dx = (j % g.W) - cx, dy = ((j / g.W) | 0) - cy;
  if (dx) return dx > 0 ? 2 : 4;
  if (dy) return dy > 0 ? 3 : 1;
  return 0;
}

function dirToward(p, tx, ty) {
  const dx = tx - p.x, dy = ty - p.y;
  if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) return 0;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : dy > 0 ? 3 : 1;
}

function attackValue(g, p, ci, range) {
  const cx = ci % g.W, cy = (ci / g.W) | 0;
  let v = 0;
  const foes = [...g.players.values()].filter((o) => o.alive && o !== p && !g.sameTeam(o, p));
  for (let d = 1; d <= 4; d++) {
    for (let r = 1; r <= range; r++) {
      const x = cx + DIRS[d].x * r, y = cy + DIRS[d].y * r;
      if (x < 0 || y < 0 || x >= g.W || y >= g.H) break;
      const i = y * g.W + x;
      const t = g.grid[i];
      if (t === 1) break;
      if (t === 2) { if (!g.burning.some((b) => b.i === i)) v += 1; if (!p.pierce) break; continue; }
      if (foes.some((o) => Math.floor(o.x) === x && Math.floor(o.y) === y)) v += 3;
      if (g.enemies.some((e) => !e.dead && Math.floor(e.x) === x && Math.floor(e.y) === y)) v += 2;
    }
  }
  return v;
}

function escapeAfterBomb(g, p, ci, D, speed, range, pierce) {
  // Simula la bomba nueva con reacciones en cadena incluidas
  const D2 = g.dangerMap([{ x: ci % g.W, y: (ci / g.W) | 0, range, pierce, timer: BOMB_FUSE }]);
  const bombs = bombCells(g);
  return bfs(g, ci, D2, speed * 0.85, (i) => D2[i] === Infinity && canStop(g, i), 9, bombs);
}

function finish(p, inp) {
  // Los bots compensan los controles invertidos… casi siempre
  if (p.curse === 'reverse' && inp.d && rnd() < 0.85) inp.d = OPP[inp.d];
  return inp;
}

export function botInput(g, p) {
  const inp = { d: 0, b: false, e: false };
  if (!p.alive) {
    if (!p.ghost) return inp;
    let best = null, bd = 1e9;
    for (const o of g.players.values()) {
      if (!o.alive || g.sameTeam(o, p)) continue;
      const d = Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
      if (d < bd) { bd = d; best = o; }
    }
    if (best) inp.d = dirToward(p, best.x, best.y);
    return inp;
  }

  const brain = p.brain || (p.brain = { path: null, think: 0, cool: 0, wander: 0, mood: rnd() });
  if (brain.cool > 0) brain.cool--;
  const D = g.dangerMap();
  const speed = Math.max(1.5, speedOf(p));
  const ci = Math.floor(p.y) * g.W + Math.floor(p.x);
  const bombs = bombCells(g);

  // 1) ¡Peligro! Huir a la casilla segura más cercana.
  if (D[ci] < 4.5) {
    const path = bfs(g, ci, D, speed, (i) => D[i] === Infinity && canStop(g, i), 30, bombs)
      || bfs(g, ci, D, speed, (i) => D[i] === Infinity, 30, bombs);
    if (path && path.length) inp.d = dirToCell(g, p, path[0]);
    else if (!path) {
      // Sin salida limpia: al menos intenta alejarse
      const alt = bfs(g, ci, new Float32Array(g.W * g.H).fill(Infinity), speed, (i) => D[i] > D[ci] + 0.5, 6, bombs);
      if (alt && alt.length) inp.d = dirToCell(g, p, alt[0]);
    }
    brain.path = null;
    return finish(p, inp);
  }

  // 2) Detonador: explota cuando pilla a alguien y yo estoy a salvo.
  if (p.special === 'remote') {
    for (const b of g.bombs) {
      if (b.owner !== p.id || b.dead) continue;
      const cells = g.blastCells(Math.floor(b.x), Math.floor(b.y), b.range, b.pierce);
      if (cells.includes(ci)) continue;
      const hit = [...g.players.values()].some((o) => o.alive && o !== p && !g.sameTeam(o, p) && cells.includes(Math.floor(o.y) * g.W + Math.floor(o.x)));
      if (hit) { inp.e = true; break; }
    }
  }

  // 2b) Patata caliente: correr hacia el rival más cercano para pasársela
  if (p.curse === 'potato') {
    const foes = [...g.players.values()].filter((o) => o.alive && o !== p);
    const path = bfs(g, ci, D, speed, (i) => foes.some((o) => Math.floor(o.y) * g.W + Math.floor(o.x) === i), 40, bombs);
    if (path && path.length) inp.d = dirToCell(g, p, path[0]);
    else if (foes.length) inp.d = dirToward(p, foes[0].x, foes[0].y);
    return finish(p, inp);
  }

  // 2c) Guante: si hay un rival a 3-4 casillas en línea recta, le lanza una bomba
  if (p.special === 'glove' && brain.cool <= 0 && rnd() < 0.3) {
    for (const o of g.players.values()) {
      if (!o.alive || o === p || g.sameTeam(o, p)) continue;
      const dx = Math.floor(o.x) - Math.floor(p.x), dy = Math.floor(o.y) - Math.floor(p.y);
      const dist = Math.abs(dx) + Math.abs(dy);
      if ((dx === 0 || dy === 0) && dist >= 3 && dist <= 4) {
        inp.d = dx > 0 ? 2 : dx < 0 ? 4 : dy > 0 ? 3 : 1; // mirar hacia él
        if (p.dir === inp.d) { inp.e = true; brain.cool = 10; }
        return finish(p, inp);
      }
    }
  }

  // 3) ¿Merece la pena poner bomba aquí?
  if (brain.cool <= 0 && p.curse !== 'nobomb') {
    const mine = g.bombs.filter((b) => b.owner === p.id && !b.dead && !b.mega).length;
    if (mine < p.bombs && !bombs.has(ci)) {
      const range = p.curse === 'tiny' ? 1 : p.fire;
      const val = attackValue(g, p, ci, range);
      if (val > 0 && rnd() < 0.85 && escapeAfterBomb(g, p, ci, D, speed, range, p.pierce)) {
        if (p.special === 'mega' && val >= 3 && escapeAfterBomb(g, p, ci, D, speed, 8, true)) inp.e = true;
        else inp.b = true;
        brain.cool = 6;
        brain.path = null;
        return inp;
      }
    }
  }

  // 4b) Imán: si hay 2 o más objetos cerca, los atrae
  if (p.special === 'magnet') {
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    const near = g.items.filter((it) => it.type !== 'peel' && it.type !== 'skull' && Math.abs(it.x - cx) + Math.abs(it.y - cy) <= 4).length;
    if (near >= 2) inp.e = true;
  }
  // 4c) Señuelo: lo suelta cuando hay un rival cerca
  if (p.special === 'decoy' && rnd() < 0.03) {
    const close = [...g.players.values()].some((o) => o.alive && o !== p && !g.sameTeam(o, p) && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 6);
    if (close) inp.e = true;
  }

  // 4) Plátanos: suelta cáscaras de vez en cuando mientras corre.
  if (p.special === 'banana' && p.moving && rnd() < 0.015) inp.e = true;

  // 5) Planificar destino.
  if (--brain.think <= 0 || !brain.path) {
    brain.think = 5 + ((rnd() * 5) | 0);
    const range = p.curse === 'tiny' ? 1 : p.fire;
    if (brain.wander > 0) brain.wander--;
    else if (rnd() < 0.06) brain.wander = 3;
    let path = null;
    if (!brain.wander) {
      path = bfs(g, ci, D, speed, (i, k) => k > 0 && D[i] === Infinity && canStop(g, i) && (
        g.items.some((it) => GOOD_ITEMS.has(it.type) && it.y * g.W + it.x === i) || attackValue(g, p, i, range) > 0
      ), 18, bombs);
      if (!path) {
        const foes = [...g.players.values()].filter((o) => o.alive && o !== p && !g.sameTeam(o, p));
        path = bfs(g, ci, D, speed, (i, k) => k > 0 && foes.some((o) => Math.abs(Math.floor(o.x) - (i % g.W)) + Math.abs(Math.floor(o.y) - ((i / g.W) | 0)) <= 2), 30, bombs);
      }
    }
    if (!path) {
      const opts = [];
      for (let d = 1; d <= 4; d++) {
        const j = ci + DIRS[d].x + DIRS[d].y * g.W;
        if (g.grid[j] === 0 && !bombs.has(j) && D[j] === Infinity) opts.push(j);
      }
      path = opts.length ? [opts[(rnd() * opts.length) | 0]] : [];
    }
    brain.path = path;
  }

  while (brain.path.length && brain.path[0] === ci) brain.path.shift();
  if (brain.path.length) {
    const nxt = brain.path[0];
    const ncx = nxt % g.W, ncy = (nxt / g.W) | 0;
    const adjacent = Math.abs(ncx - Math.floor(p.x)) + Math.abs(ncy - Math.floor(p.y)) === 1;
    if (!adjacent || g.grid[nxt] !== 0 || bombs.has(nxt) || unsafe(D, nxt, 0, 1.2 / speed)) brain.path = null;
    else inp.d = dirToCell(g, p, nxt);
  } else if (!canStop(g, ci) && p.lastDir) {
    // En el hielo: empujar contra una pared para frenar
    for (let d = 1; d <= 4; d++) {
      const j = ci + DIRS[d].x + DIRS[d].y * g.W;
      if (g.grid[j] !== 0) { inp.d = d; break; }
    }
  } else {
    // Centrarse en la casilla para no quedarse a medio camino
    const ox = p.x - Math.floor(p.x) - 0.5, oy = p.y - Math.floor(p.y) - 0.5;
    if (Math.abs(ox) > 0.15) inp.d = ox > 0 ? 4 : 2;
    else if (Math.abs(oy) > 0.15) inp.d = oy > 0 ? 1 : 3;
  }
  return finish(p, inp);
}
