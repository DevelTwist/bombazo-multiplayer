// Movimiento determinista compartido: el servidor lo usa como verdad
// y el cliente lo usa para predecir su propio personaje sin lag.
import {
  DIRS, F_ICE, F_PORTAL, convDir, speedOf,
  GHOST_SPEED, CONV_SPEED, SLIP_SPEED, ICE_BOOST,
} from './constants.js';

// world: { w, h, solid(x,y), bombAt(x,y), floor(x,y), portal(x,y) -> {x,y}|null }
export function blockedFor(world, p, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return true;
  if (world.solid(cx, cy)) return true;
  if (world.bombAt(cx, cy) && !(Math.floor(p.x) === cx && Math.floor(p.y) === cy)) return true;
  return false;
}

// Avanza `dist` casillas en la dirección d con ayuda en las esquinas.
// Devuelve null si el camino estaba libre, o la casilla que bloqueó.
export function step(world, p, d, dist) {
  const v = DIRS[d];
  const horiz = v.x !== 0;
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  const tx = cx + v.x;
  const ty = cy + v.y;
  const off = horiz ? p.y - (cy + 0.5) : p.x - (cx + 0.5);

  if (!blockedFor(world, p, tx, ty)) {
    if (Math.abs(off) > 1e-6) {
      const s = Math.min(Math.abs(off), dist);
      if (horiz) p.y -= Math.sign(off) * s;
      else p.x -= Math.sign(off) * s;
      dist -= s;
    }
    if (dist > 0) {
      p.x += v.x * dist;
      p.y += v.y * dist;
    }
    return null;
  }

  // Bloqueado de frente: ¿podemos deslizarnos por la esquina?
  const sg = off > 0 ? 1 : -1;
  if (Math.abs(off) > 0.1) {
    const nx = horiz ? cx : cx + sg;
    const ny = horiz ? cy + sg : cy;
    const ntx = horiz ? tx : tx + sg;
    const nty = horiz ? ty + sg : ty;
    if (!blockedFor(world, p, nx, ny) && !blockedFor(world, p, ntx, nty)) {
      const s = Math.min(dist, 1 - Math.abs(off));
      if (horiz) p.y += sg * s;
      else p.x += sg * s;
      return { x: tx, y: ty, assisted: true };
    }
  }

  // Avanzar hasta el centro de la casilla actual.
  const c = horiz ? cx + 0.5 : cy + 0.5;
  const cur = horiz ? p.x : p.y;
  const sgn = horiz ? v.x : v.y;
  const rem = (c - cur) * sgn;
  if (rem > 0) {
    const s = Math.min(rem, dist);
    if (horiz) p.x += sgn * s;
    else p.y += sgn * s;
  }
  return { x: tx, y: ty };
}

// Al soltar la tecla: si ya habías pasado el centro de tu casilla hacia donde ibas y la
// siguiente está libre, terminas el paso hasta su centro; si no, vuelves al de la tuya.
// Así nunca te quedas entre dos casillas y cada toque avanza exactamente una.
export function snapToCell(world, p, dist) {
  const v = DIRS[p.lastDir];
  const horiz = v.x !== 0;
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  const ccx = cx + 0.5, ccy = cy + 0.5;
  const ahead = horiz ? (p.x - ccx) * v.x : (p.y - ccy) * v.y;
  let tx = ccx, ty = ccy;
  if (ahead > 0.02 && !blockedFor(world, p, cx + v.x, cy + v.y)) { tx = ccx + v.x; ty = ccy + v.y; }
  const ox = p.x, oy = p.y;
  const dx = tx - p.x, dy = ty - p.y;
  // primero el eje perpendicular (alinearse), luego el de avance
  if (horiz) {
    const a = Math.min(Math.abs(dy), dist);
    p.y += Math.sign(dy) * a;
    p.x += Math.sign(dx) * Math.min(Math.abs(dx), dist - a);
  } else {
    const a = Math.min(Math.abs(dx), dist);
    p.x += Math.sign(dx) * a;
    p.y += Math.sign(dy) * Math.min(Math.abs(dy), dist - a);
  }
  return Math.abs(p.x - ox) + Math.abs(p.y - oy) > 1e-6;
}

// p usa: x, y, alive, ghost, dir, lastDir, moving, slip, portalLock, speedLvl, curse
export function movePlayer(world, p, inDir, dt) {
  const res = { hit: null, dir: 0, tp: false };
  if (p.ghost) {
    if (inDir) {
      const v = DIRS[inDir];
      p.x = Math.min(world.w - 0.6, Math.max(0.6, p.x + v.x * GHOST_SPEED * dt));
      p.y = Math.min(world.h - 0.6, Math.max(0.6, p.y + v.y * GHOST_SPEED * dt));
      p.dir = inDir;
      p.moving = true;
    } else p.moving = false;
    return res;
  }
  if (!p.alive) return res;
  // Agarrado por una mano de zombi: no te puedes mover un momento
  if (p.stuck > 0) { p.stuck = Math.max(0, p.stuck - dt); p.moving = false; return res; }

  let d = inDir || 0;
  if (d && p.curse === 'reverse') d = ((d + 1) % 4) + 1;
  const fl = world.floor(Math.floor(p.x), Math.floor(p.y));
  // Hielo real, o maldición de pies de mantequilla (todo resbala)
  const icy = fl === F_ICE || p.curse === 'butter';
  let speed = speedOf(p);

  if (p.slip) {
    d = p.slip;
    speed = SLIP_SPEED;
  } else if (icy) {
    if (!d) d = p.lastDir || 0;
    if (fl === F_ICE) speed *= ICE_BOOST;
  } else if (p.curse === 'hyper' && !d) {
    d = p.lastDir || p.dir || 0;
  }

  if (d) {
    const ox = p.x;
    const oy = p.y;
    res.hit = step(world, p, d, speed * dt);
    const moved = Math.abs(p.x - ox) + Math.abs(p.y - oy) > 1e-6;
    p.dir = d;
    res.dir = d;
    p.moving = moved;
    if (moved) p.lastDir = d;
    else {
      p.slip = 0;
      if (icy) p.lastDir = 0;
    }
  } else if (p.lastDir && !icy && !convDir(fl)) {
    // Sin tecla pulsada: terminar el paso y quedar centrado en una casilla.
    p.moving = snapToCell(world, p, speed * dt);
  } else p.moving = false;

  const cd = convDir(world.floor(Math.floor(p.x), Math.floor(p.y)));
  if (cd) step(world, p, cd, CONV_SPEED * dt);

  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  if (world.floor(cx, cy) === F_PORTAL) {
    if (!p.portalLock && Math.abs(p.x - cx - 0.5) < 0.22 && Math.abs(p.y - cy - 0.5) < 0.22) {
      const dst = world.portal(cx, cy);
      if (dst) {
        p.x = dst.x + 0.5;
        p.y = dst.y + 0.5;
        p.portalLock = true;
        res.tp = true;
      }
    }
  } else p.portalLock = false;
  return res;
}
