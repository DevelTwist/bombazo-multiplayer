// Dibujo procedural de personajes, sombreros, enemigos, bombas y objetos.
// Todas las funciones dibujan centradas en (0,0) tras un translate; s = tamaño de casilla.
import { ITEM_INFO } from '/shared/constants.js';
import { drawIcon } from './icons.js';

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function ell(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function star(ctx, x, y, r1, r2, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = rot + (i * Math.PI) / n;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

// ---------------- Formas de cuerpo ----------------
// w/h: semiancho y semialto del cuerpo (en casillas), y: desplazamiento vertical del centro
export const BODY_SHAPES = {
  alubia: { w: 0.31, h: 0.34, y: -0.02, path: (c, w, h, y) => { c.beginPath(); c.ellipse(0, y, w, h, 0, 0, Math.PI * 2); } },
  bola: { w: 0.32, h: 0.32, y: 0, path: (c, w, h, y) => { c.beginPath(); c.arc(0, y, w, 0, Math.PI * 2); } },
  pepino: { w: 0.25, h: 0.4, y: -0.06, path: (c, w, h, y) => { c.beginPath(); c.roundRect(-w, y - h, w * 2, h * 2, w); } },
  cubito: { w: 0.31, h: 0.31, y: 0, path: (c, w, h, y, s) => { c.beginPath(); c.roundRect(-w, y - h, w * 2, h * 2, s * 0.12); } },
  gordo: { w: 0.38, h: 0.28, y: 0.04, path: (c, w, h, y) => { c.beginPath(); c.ellipse(0, y, w, h, 0, 0, Math.PI * 2); } },
  gota: {
    w: 0.3, h: 0.36, y: -0.06,
    path: (c, w, h, y) => {
      c.beginPath(); c.moveTo(0, y - h);
      c.bezierCurveTo(w * 0.6, y - h * 0.55, w * 1.05, y - h * 0.05, w, y + h * 0.35);
      c.arc(0, y + h * 0.35, w, 0, Math.PI);
      c.bezierCurveTo(-w * 1.05, y - h * 0.05, -w * 0.6, y - h * 0.55, 0, y - h);
      c.closePath();
    },
  },
  pera: {
    w: 0.32, h: 0.36, y: -0.06,
    path: (c, w, h, y) => {
      c.beginPath(); c.moveTo(0, y - h);
      c.bezierCurveTo(w * 0.75, y - h, w * 0.45, y - h * 0.2, w, y + h * 0.3);
      c.arc(0, y + h * 0.3, w, 0, Math.PI);
      c.bezierCurveTo(-w * 0.45, y - h * 0.2, -w * 0.75, y - h, 0, y - h);
      c.closePath();
    },
  },
  estrella: {
    w: 0.3, h: 0.38, y: 0,
    path: (c, w, h, y, s) => {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * 0.24 : s * 0.4;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        c.lineTo(Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.closePath();
    },
  },
};

// Estampados (se dibujan recortados dentro del cuerpo)
function drawPattern(ctx, kind, col, bw, bh, by, s) {
  const dark = shade(col, -0.55);
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * 0.55;
  if (kind === 'lunares') {
    ctx.fillStyle = '#fff';
    for (let yy = -2; yy <= 2; yy++) for (let xx = -2; xx <= 2; xx++) {
      ctx.beginPath(); ctx.arc(xx * s * 0.15 + (yy % 2 ? s * 0.075 : 0), by + yy * s * 0.14, s * 0.035, 0, 7); ctx.fill();
    }
  } else if (kind === 'rayas') {
    ctx.fillStyle = dark;
    for (let k = -4; k <= 4; k++) ctx.fillRect(-bw * 1.2, by + k * s * 0.12, bw * 2.4, s * 0.05);
  } else if (kind === 'manchas') {
    ctx.fillStyle = '#1a1a2e';
    for (const [x, y, r] of [[-0.16, -0.14, 0.09], [0.14, 0.06, 0.11], [-0.08, 0.2, 0.07], [0.2, -0.22, 0.06]]) {
      ctx.beginPath(); ctx.ellipse(x * s, by + y * s, r * s, r * s * 0.75, x * 3, 0, 7); ctx.fill();
    }
  } else if (kind === 'corazones' || kind === 'estrellas') {
    ctx.globalAlpha = base * 0.85;
    for (const [x, y] of [[-0.16, -0.12], [0.14, -0.2], [0.18, 0.1], [-0.12, 0.16], [0.02, 0.0]]) {
      if (kind === 'corazones') {
        ctx.fillStyle = '#ff8fab';
        const px = x * s, py = by + y * s, r = s * 0.035;
        ctx.beginPath(); ctx.arc(px - r * 0.6, py, r * 0.7, 0, 7); ctx.arc(px + r * 0.6, py, r * 0.7, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(px - r * 1.25, py + r * 0.2); ctx.lineTo(px, py + r * 1.6); ctx.lineTo(px + r * 1.25, py + r * 0.2); ctx.fill();
      } else {
        star(ctx, x * s, by + y * s, s * 0.05, s * 0.022);
        ctx.fillStyle = '#fff3bf'; ctx.fill();
      }
    }
  } else if (kind === 'cuadros') {
    ctx.fillStyle = dark;
    const q = s * 0.11;
    for (let yy = -4; yy <= 4; yy++) for (let xx = -4; xx <= 4; xx++) if ((xx + yy) & 1) ctx.fillRect(xx * q, by + yy * q, q, q);
  } else if (kind === 'tigre') {
    ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.035; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) for (const k of [-0.18, -0.04, 0.1, 0.22]) {
      ctx.beginPath(); ctx.moveTo(sx * bw * 1.05, by + k * s); ctx.quadraticCurveTo(sx * bw * 0.55, by + k * s - s * 0.03, sx * bw * 0.35, by + k * s + s * 0.04); ctx.stroke();
    }
  }
}

// ---------------- Frijolito ----------------
export function drawFrijolito(ctx, x, y, s, look, o = {}) {
  const t = o.t || 0;
  const dir = o.dir || 3;
  const moving = !!o.moving;
  const col = look.color || '#ff6b6b';
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= o.alpha ?? 1;

  if (o.ghost) {
    drawGhostBody(ctx, s, col, t, dir, look);
    ctx.restore();
    return;
  }

  const step = moving ? Math.sin(t * 16) : 0;
  const bob = moving ? Math.abs(step) * s * 0.05 : Math.sin(t * 3) * s * 0.012;
  const squash = o.squash || 0;

  // sombra
  ell(ctx, 0, s * 0.37, s * 0.27, s * 0.08, 'rgba(0,0,0,.22)');
  // pies
  const foot = shade(col, -0.42);
  ell(ctx, -s * 0.13, s * 0.33 - Math.max(0, step) * s * 0.06, s * 0.1, s * 0.065, foot);
  ell(ctx, s * 0.13, s * 0.33 - Math.max(0, -step) * s * 0.06, s * 0.1, s * 0.065, foot);

  ctx.translate(0, -bob);
  const sx = 1 + squash * 0.25, sy = 1 - squash * 0.25;
  ctx.scale(sx, sy);
  const tilt = moving ? (dir === 2 ? 0.08 : dir === 4 ? -0.08 : 0) : 0;
  ctx.rotate(tilt);

  // cuerpo según la forma elegida
  const shape = BODY_SHAPES[look.body] || BODY_SHAPES.alubia;
  const bw = s * shape.w, bh = s * shape.h, by = s * shape.y;
  const g = ctx.createRadialGradient(-bw * 0.35, by - bh * 0.45, s * 0.03, 0, by, bh * 1.15);
  g.addColorStop(0, shade(col, 0.45));
  g.addColorStop(0.45, col);
  g.addColorStop(1, shade(col, -0.35));
  ctx.lineJoin = 'round';
  shape.path(ctx, bw, bh, by, s);
  ctx.fillStyle = g;
  ctx.fill();
  if (look.pattern && look.pattern !== 'none') {
    ctx.save();
    ctx.clip();
    drawPattern(ctx, look.pattern, col, bw, bh, by, s);
    ctx.restore();
    shape.path(ctx, bw, bh, by, s);
  }
  ctx.lineWidth = s * 0.025;
  ctx.strokeStyle = shade(col, -0.55);
  ctx.stroke();
  // barriguita
  ell(ctx, 0, by + bh * 0.42, bw * 0.55, bh * 0.36, 'rgba(255,255,255,.18)');
  // brillo
  ell(ctx, -bw * 0.42, by - bh * 0.5, bw * 0.18, bh * 0.12, 'rgba(255,255,255,.55)');

  // brazos
  const arm = shade(col, -0.2);
  const swing = moving ? step * s * 0.05 : 0;
  ell(ctx, -bw * 1.02, by + bh * 0.25 + swing, s * 0.07, s * 0.055, arm);
  ell(ctx, bw * 1.02, by + bh * 0.25 - swing, s * 0.07, s * 0.055, arm);

  if (dir !== 1) drawFace(ctx, s, look, dir, t, by, o.face);
  else {
    // de espaldas: rabito y sin cara
    ell(ctx, 0, by + bh * 0.55, s * 0.05, s * 0.04, shade(col, -0.3));
  }
  drawHat(ctx, s, look.hat, by - bh, t, dir, col);
  ctx.restore();
}

function drawFace(ctx, s, look, dir, t, by, face) {
  const ex = dir === 2 ? s * 0.07 : dir === 4 ? -s * 0.07 : 0;
  const ey = by - s * 0.07;
  const sep = s * 0.1;
  const blink = Math.sin(t * 1.7 + 1) > 0.985;
  const eyes = look.eyes || 'normal';
  const pdx = dir === 2 ? s * 0.02 : dir === 4 ? -s * 0.02 : 0;
  const lk = face === 'scared' ? 'scared' : eyes;

  const normalEye = (cx, big = 1) => {
    if (blink) { ctx.fillStyle = '#1a1a2e'; ctx.fillRect(cx - s * 0.05, ey - s * 0.005, s * 0.1, s * 0.018); return; }
    ell(ctx, cx, ey, s * 0.058 * big, s * 0.07 * big, '#fff');
    ell(ctx, cx + pdx, ey + s * 0.01, s * 0.03 * big, s * 0.038 * big, '#1a1a2e');
    ell(ctx, cx + pdx - s * 0.01, ey - s * 0.005, s * 0.011 * big, s * 0.011 * big, '#fff');
  };

  if (lk === 'cyclops') normalEye(ex, 1.6);
  else if (lk === 'cute') {
    for (const k of [-1, 1]) {
      const cx = ex + k * sep;
      if (blink) { ctx.fillStyle = '#1a1a2e'; ctx.fillRect(cx - s * 0.05, ey, s * 0.1, s * 0.018); continue; }
      ell(ctx, cx, ey, s * 0.055, s * 0.065, '#1a1a2e');
      ell(ctx, cx - s * 0.018, ey - s * 0.022, s * 0.02, s * 0.02, '#fff');
      ell(ctx, cx + s * 0.015, ey + s * 0.02, s * 0.01, s * 0.01, '#fff');
    }
    ell(ctx, ex - sep * 1.55, ey + s * 0.07, s * 0.035, s * 0.02, 'rgba(255,120,150,.6)');
    ell(ctx, ex + sep * 1.55, ey + s * 0.07, s * 0.035, s * 0.02, 'rgba(255,120,150,.6)');
  } else if (lk === 'sleepy') {
    for (const k of [-1, 1]) {
      const cx = ex + k * sep;
      ell(ctx, cx, ey, s * 0.055, s * 0.06, '#fff');
      ell(ctx, cx + pdx, ey + s * 0.02, s * 0.028, s * 0.028, '#1a1a2e');
      ctx.fillStyle = shade(look.color, -0.15);
      ctx.fillRect(cx - s * 0.06, ey - s * 0.07, s * 0.12, s * 0.07);
      ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.015;
      ctx.beginPath(); ctx.moveTo(cx - s * 0.06, ey); ctx.lineTo(cx + s * 0.06, ey); ctx.stroke();
    }
  } else if (lk === 'shades') {
    ctx.fillStyle = '#111';
    rrect(ctx, ex - sep - s * 0.075, ey - s * 0.045, s * 0.15, s * 0.09, s * 0.03); ctx.fill();
    rrect(ctx, ex + sep - s * 0.075, ey - s * 0.045, s * 0.15, s * 0.09, s * 0.03); ctx.fill();
    ctx.fillRect(ex - sep, ey - s * 0.03, sep * 2, s * 0.02);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(ex - sep - s * 0.05, ey - s * 0.03, s * 0.03, s * 0.015);
    ctx.fillRect(ex + sep - s * 0.05, ey - s * 0.03, s * 0.03, s * 0.015);
  } else if (lk === 'star') {
    for (const k of [-1, 1]) {
      star(ctx, ex + k * sep, ey, s * 0.07, s * 0.032);
      ctx.fillStyle = '#ffd43b'; ctx.fill();
      ctx.strokeStyle = '#e67700'; ctx.lineWidth = s * 0.012; ctx.stroke();
    }
  } else if (lk === 'scared') {
    for (const k of [-1, 1]) {
      ell(ctx, ex + k * sep, ey, s * 0.065, s * 0.08, '#fff');
      ell(ctx, ex + k * sep, ey, s * 0.018, s * 0.018, '#1a1a2e');
    }
  } else {
    normalEye(ex - sep); normalEye(ex + sep);
  }

  if (lk === 'angry') {
    ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - sep - s * 0.06, ey - s * 0.1); ctx.lineTo(ex - sep + s * 0.05, ey - s * 0.06);
    ctx.moveTo(ex + sep + s * 0.06, ey - s * 0.1); ctx.lineTo(ex + sep - s * 0.05, ey - s * 0.06);
    ctx.stroke();
  }

  // boca
  const my = ey + s * 0.11;
  ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.02; ctx.lineCap = 'round';
  if (lk === 'scared') {
    ell(ctx, ex, my + s * 0.01, s * 0.035, s * 0.045, '#1a1a2e');
  } else if (lk === 'angry') {
    ctx.beginPath(); ctx.arc(ex, my + s * 0.04, s * 0.04, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(ex, my - s * 0.015, s * 0.045, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  if (lk === 'bigote') {
    ctx.fillStyle = '#2b1d14';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(ex + k * s * 0.045, my - s * 0.03, s * 0.055, s * 0.022, k * -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGhostBody(ctx, s, col, t, dir, look) {
  const fl = Math.sin(t * 3) * s * 0.05;
  ctx.translate(0, -s * 0.05 + fl);
  ctx.globalAlpha *= 0.72;
  const w = s * 0.3, top = -s * 0.32, bot = s * 0.26;
  ctx.beginPath();
  ctx.moveTo(-w, bot);
  ctx.lineTo(-w, top + w);
  ctx.arc(0, top + w, w, Math.PI, 0);
  ctx.lineTo(w, bot);
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x1 = w - ((i + 0.5) * 2 * w) / n, x2 = w - ((i + 1) * 2 * w) / n;
    ctx.quadraticCurveTo(x1, bot + Math.sin(t * 8 + i) * s * 0.05 + s * 0.06, x2, bot);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, shade(col, 0.55));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = s * 0.02; ctx.stroke();
  const ex = dir === 2 ? s * 0.06 : dir === 4 ? -s * 0.06 : 0;
  ell(ctx, ex - s * 0.09, -s * 0.07, s * 0.045, s * 0.065, '#1a1a2e');
  ell(ctx, ex + s * 0.09, -s * 0.07, s * 0.045, s * 0.065, '#1a1a2e');
  ell(ctx, ex, s * 0.04, s * 0.045, s * 0.05, '#1a1a2e');
  drawHat(ctx, s, look.hat, top, t, dir, col);
}

// ---------------- Sombreros ----------------
export function drawHat(ctx, s, hat, top, t, dir, col) {
  if (!hat || hat === 'none') return;
  ctx.save();
  ctx.translate(0, top + s * 0.03);
  ctx.lineJoin = 'round';
  const k = s;
  switch (hat) {
    case 'gorra': {
      const face = dir === 4 ? -1 : 1;
      ctx.fillStyle = '#e03131';
      ctx.beginPath(); ctx.arc(0, k * 0.02, k * 0.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#c92a2a';
      if (dir !== 1) { ctx.beginPath(); ctx.ellipse(face * k * 0.12, k * 0.02, k * 0.17, k * 0.045, 0, 0, Math.PI * 2); ctx.fill(); }
      ell(ctx, 0, -k * 0.17, k * 0.03, k * 0.025, '#fff');
      break;
    }
    case 'lazo': {
      ctx.fillStyle = '#f06595';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(k * 0.08, -k * 0.02);
        ctx.lineTo(k * 0.08 + sx * k * 0.13, -k * 0.1); ctx.lineTo(k * 0.08 + sx * k * 0.13, k * 0.06); ctx.closePath(); ctx.fill();
      }
      ell(ctx, k * 0.08, -k * 0.02, k * 0.04, k * 0.04, '#d6336c');
      break;
    }
    case 'brote': {
      ctx.strokeStyle = '#2f9e44'; ctx.lineWidth = k * 0.03;
      ctx.beginPath(); ctx.moveTo(0, k * 0.02); ctx.lineTo(0, -k * 0.12); ctx.stroke();
      const sway = Math.sin(t * 3) * 0.2;
      ctx.fillStyle = '#51cf66';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(sx * k * 0.07, -k * 0.15, k * 0.08, k * 0.04, sx * (0.5 + sway), 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'fiesta': {
      ctx.fillStyle = '#7950f2';
      ctx.beginPath(); ctx.moveTo(-k * 0.13, k * 0.03); ctx.lineTo(0, -k * 0.32); ctx.lineTo(k * 0.13, k * 0.03); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = k * 0.03;
      ctx.beginPath(); ctx.moveTo(-k * 0.09, -k * 0.06); ctx.lineTo(k * 0.07, -k * 0.11); ctx.moveTo(-k * 0.04, -k * 0.19); ctx.lineTo(k * 0.04, -k * 0.21); ctx.stroke();
      ell(ctx, 0, -k * 0.33, k * 0.045, k * 0.045, '#ff6b6b');
      break;
    }
    case 'chef': {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ced4da'; ctx.lineWidth = k * 0.015;
      ctx.fillRect(-k * 0.13, -k * 0.08, k * 0.26, k * 0.11); ctx.strokeRect(-k * 0.13, -k * 0.08, k * 0.26, k * 0.11);
      for (const [x, y, r] of [[-0.1, -0.15, 0.09], [0.1, -0.15, 0.09], [0, -0.21, 0.11]]) { ell(ctx, x * k, y * k, r * k, r * k, '#fff'); ctx.stroke(); }
      break;
    }
    case 'helice': {
      ctx.fillStyle = '#1c7ed6';
      ctx.beginPath(); ctx.arc(0, k * 0.03, k * 0.17, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fcc419';
      ctx.beginPath(); ctx.arc(0, k * 0.03, k * 0.17, Math.PI, Math.PI * 1.33); ctx.lineTo(0, k * 0.03); ctx.fill();
      ctx.beginPath(); ctx.arc(0, k * 0.03, k * 0.17, Math.PI * 1.66, 0); ctx.lineTo(0, k * 0.03); ctx.fill();
      ctx.fillStyle = '#495057'; ctx.fillRect(-k * 0.012, -k * 0.2, k * 0.024, k * 0.08);
      const w = Math.cos(t * 25) * k * 0.2;
      ctx.fillStyle = '#e03131';
      ctx.beginPath(); ctx.ellipse(0, -k * 0.2, Math.abs(w), k * 0.03, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'vaquero': {
      ctx.fillStyle = '#8d5524';
      ctx.beginPath(); ctx.ellipse(0, k * 0.02, k * 0.3, k * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a0612c';
      rrect(ctx, -k * 0.14, -k * 0.17, k * 0.28, k * 0.19, k * 0.06); ctx.fill();
      ctx.fillStyle = '#4a2c10'; ctx.fillRect(-k * 0.14, -k * 0.04, k * 0.28, k * 0.04);
      break;
    }
    case 'copa': {
      ctx.fillStyle = '#212529';
      ctx.beginPath(); ctx.ellipse(0, k * 0.02, k * 0.22, k * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-k * 0.13, -k * 0.27, k * 0.26, k * 0.29);
      ctx.fillStyle = '#c92a2a'; ctx.fillRect(-k * 0.13, -k * 0.06, k * 0.26, k * 0.05);
      break;
    }
    case 'corona': {
      ctx.fillStyle = '#fcc419'; ctx.strokeStyle = '#e67700'; ctx.lineWidth = k * 0.015;
      ctx.beginPath();
      ctx.moveTo(-k * 0.15, k * 0.03); ctx.lineTo(-k * 0.15, -k * 0.12); ctx.lineTo(-k * 0.075, -k * 0.05);
      ctx.lineTo(0, -k * 0.16); ctx.lineTo(k * 0.075, -k * 0.05); ctx.lineTo(k * 0.15, -k * 0.12); ctx.lineTo(k * 0.15, k * 0.03);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ell(ctx, 0, -k * 0.02, k * 0.03, k * 0.03, '#e03131');
      ell(ctx, -k * 0.09, -k * 0.01, k * 0.02, k * 0.02, '#4dabf7');
      ell(ctx, k * 0.09, -k * 0.01, k * 0.02, k * 0.02, '#51cf66');
      break;
    }
    case 'vikingo': {
      ctx.fillStyle = '#f1f3f5';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * k * 0.14, -k * 0.02);
        ctx.quadraticCurveTo(sx * k * 0.3, -k * 0.05, sx * k * 0.26, -k * 0.24);
        ctx.quadraticCurveTo(sx * k * 0.22, -k * 0.1, sx * k * 0.1, -k * 0.08); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#868e96';
      ctx.beginPath(); ctx.arc(0, k * 0.03, k * 0.17, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#adb5bd'; ctx.fillRect(-k * 0.17, k * 0.0, k * 0.34, k * 0.04);
      break;
    }
    case 'bruja': {
      ctx.fillStyle = '#5f3dc4';
      ctx.beginPath(); ctx.ellipse(0, k * 0.02, k * 0.27, k * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-k * 0.14, k * 0.02); ctx.quadraticCurveTo(-k * 0.02, -k * 0.2, k * 0.12, -k * 0.38);
      ctx.quadraticCurveTo(k * 0.08, -k * 0.15, k * 0.14, k * 0.02); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fcc419'; ctx.fillRect(-k * 0.05, -k * 0.05, k * 0.1, k * 0.06);
      ctx.fillStyle = '#5f3dc4'; ctx.fillRect(-k * 0.025, -k * 0.035, k * 0.05, k * 0.03);
      break;
    }
    case 'pirata': {
      ctx.fillStyle = '#212529';
      ctx.beginPath(); ctx.moveTo(-k * 0.26, k * 0.02); ctx.quadraticCurveTo(0, -k * 0.34, k * 0.26, k * 0.02);
      ctx.quadraticCurveTo(0, -k * 0.06, -k * 0.26, k * 0.02); ctx.fill();
      ell(ctx, 0, -k * 0.1, k * 0.04, k * 0.035, '#fff');
      ctx.fillStyle = '#212529'; ctx.fillRect(-k * 0.022, -k * 0.11, k * 0.014, k * 0.012); ctx.fillRect(k * 0.008, -k * 0.11, k * 0.014, k * 0.012);
      break;
    }
    case 'pollito': {
      const hop = Math.abs(Math.sin(t * 5)) * k * 0.03;
      ctx.translate(0, -hop);
      ell(ctx, 0, -k * 0.07, k * 0.1, k * 0.085, '#ffd43b');
      ell(ctx, k * 0.03, -k * 0.16, k * 0.065, k * 0.06, '#ffd43b');
      ell(ctx, k * 0.05, -k * 0.17, k * 0.012, k * 0.012, '#1a1a2e');
      ctx.fillStyle = '#ff922b'; ctx.beginPath(); ctx.moveTo(k * 0.09, -k * 0.16); ctx.lineTo(k * 0.14, -k * 0.145); ctx.lineTo(k * 0.09, -k * 0.13); ctx.fill();
      ell(ctx, -k * 0.06, -k * 0.07, k * 0.04, k * 0.025, '#fab005');
      break;
    }
    case 'diablo': {
      ctx.fillStyle = '#e03131';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * k * 0.06, k * 0.03); ctx.quadraticCurveTo(sx * k * 0.2, -k * 0.03, sx * k * 0.16, -k * 0.16);
        ctx.quadraticCurveTo(sx * k * 0.12, -k * 0.05, sx * k * 0.15, k * 0.04); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'aureola': {
      const fl = Math.sin(t * 3) * k * 0.02;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = k * 0.035;
      ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = k * 0.2;
      ctx.beginPath(); ctx.ellipse(0, -k * 0.13 + fl, k * 0.16, k * 0.05, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

// ---------------- Bombas ----------------
export function drawBomb(ctx, x, y, s, skin, o = {}) {
  const t = o.t || 0;
  const frac = o.frac ?? 1; // 1 recién puesta → 0 a punto de explotar
  const urgency = 1 - frac;
  const pulse = 1 + Math.sin(t * (8 + urgency * 26)) * (0.04 + urgency * 0.07);
  const mega = !!o.mega;
  const r = s * (mega ? 0.4 : 0.3) * pulse;
  ctx.save();
  ctx.translate(x, y);
  ell(ctx, 0, s * 0.3, r * 0.9, r * 0.28, 'rgba(0,0,0,.25)');
  if (mega) {
    ctx.shadowColor = '#ff2d55'; ctx.shadowBlur = s * 0.4;
  }
  const by = -s * 0.02;
  switch (skin) {
    case 'sandia': {
      ell(ctx, 0, by, r, r * 0.92, '#2b8a3e');
      ctx.strokeStyle = '#69db7c'; ctx.lineWidth = s * 0.035;
      for (const k of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.ellipse(k * r, by, r * 0.18, r * 0.88, 0, 0, Math.PI * 2); ctx.stroke(); }
      break;
    }
    case 'calabaza': {
      for (const k of [-0.45, 0.45, 0]) ell(ctx, k * r, by, r * 0.62, r * 0.88, k ? '#e8590c' : '#fd7e14');
      ctx.fillStyle = '#2f9e44'; ctx.fillRect(-s * 0.025, by - r * 1.05, s * 0.05, r * 0.3);
      ctx.fillStyle = '#5c2b00';
      ctx.beginPath(); ctx.moveTo(-r * 0.4, by - r * 0.1); ctx.lineTo(-r * 0.2, by - r * 0.35); ctx.lineTo(-r * 0.05, by - r * 0.1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.4, by - r * 0.1); ctx.lineTo(r * 0.2, by - r * 0.35); ctx.lineTo(r * 0.05, by - r * 0.1); ctx.fill();
      ctx.beginPath(); ctx.arc(0, by + r * 0.2, r * 0.38, 0.1, Math.PI - 0.1); ctx.fill();
      break;
    }
    case 'pato': {
      ell(ctx, 0, by + r * 0.15, r, r * 0.75, '#ffd43b');
      ell(ctx, r * 0.35, by - r * 0.55, r * 0.5, r * 0.48, '#ffd43b');
      ctx.fillStyle = '#ff922b'; ctx.beginPath(); ctx.ellipse(r * 0.85, by - r * 0.45, r * 0.28, r * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ell(ctx, r * 0.45, by - r * 0.68, r * 0.08, r * 0.08, '#1a1a2e');
      ell(ctx, -r * 0.3, by + r * 0.1, r * 0.4, r * 0.25, '#fab005');
      break;
    }
    case 'regalo': {
      ctx.fillStyle = '#e03131'; rrect(ctx, -r, by - r * 0.85, r * 2, r * 1.8, r * 0.2); ctx.fill();
      ctx.fillStyle = '#ffd43b'; ctx.fillRect(-r * 0.15, by - r * 0.85, r * 0.3, r * 1.8); ctx.fillRect(-r, by - r * 0.12, r * 2, r * 0.26);
      ell(ctx, -r * 0.25, by - r * 1.0, r * 0.28, r * 0.17, '#ffd43b'); ell(ctx, r * 0.25, by - r * 1.0, r * 0.28, r * 0.17, '#ffd43b');
      break;
    }
    case 'calavera': {
      ell(ctx, 0, by, r, r * 0.95, '#f1f3f5');
      ell(ctx, -r * 0.35, by - r * 0.05, r * 0.25, r * 0.28, '#1a1a2e');
      ell(ctx, r * 0.35, by - r * 0.05, r * 0.25, r * 0.28, '#1a1a2e');
      ctx.fillStyle = '#1a1a2e'; ctx.beginPath(); ctx.moveTo(0, by + r * 0.2); ctx.lineTo(-r * 0.1, by + r * 0.4); ctx.lineTo(r * 0.1, by + r * 0.4); ctx.fill();
      break;
    }
    case 'dorada': {
      const g = ctx.createRadialGradient(-r * 0.4, by - r * 0.4, r * 0.1, 0, by, r);
      g.addColorStop(0, '#fff3bf'); g.addColorStop(0.5, '#fcc419'); g.addColorStop(1, '#b8860b');
      ell(ctx, 0, by, r, r, g);
      break;
    }
    default: {
      const g = ctx.createRadialGradient(-r * 0.4, by - r * 0.4, r * 0.1, 0, by, r);
      g.addColorStop(0, '#6c6c8a'); g.addColorStop(0.6, '#2b2b3d'); g.addColorStop(1, '#14141f');
      ell(ctx, 0, by, r, r, g);
      ell(ctx, -r * 0.38, by - r * 0.4, r * 0.22, r * 0.14, 'rgba(255,255,255,.45)');
    }
  }
  ctx.shadowBlur = 0;
  // flash rojo cuando está a punto
  if (urgency > 0.6 && Math.sin(t * 30) > 0) { ell(ctx, 0, by, r * 1.02, r * 1.02, 'rgba(255,40,40,.35)'); }
  if (mega) {
    ctx.fillStyle = '#fff'; ctx.font = `${s * 0.3}px 'Lilita One', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('M', 0, by + s * 0.01);
  }
  // mecha
  if (skin !== 'pato' && skin !== 'regalo') {
    ctx.fillStyle = '#495057'; ctx.fillRect(-s * 0.05, by - r - s * 0.04, s * 0.1, s * 0.06);
    ctx.strokeStyle = '#c9a26b'; ctx.lineWidth = s * 0.025;
    ctx.beginPath(); ctx.moveTo(0, by - r - s * 0.03); ctx.quadraticCurveTo(s * 0.08, by - r - s * 0.1, s * 0.1, by - r - s * 0.16); ctx.stroke();
    const sp = (Math.sin(t * 40) + 1) * 0.5;
    star(ctx, s * 0.1, by - r - s * 0.17, s * (0.06 + sp * 0.04), s * 0.025, 6, t * 10);
    ctx.fillStyle = sp > 0.5 ? '#fff3bf' : '#ffa94d'; ctx.fill();
  }
  if (o.remote) {
    ctx.strokeStyle = '#adb5bd'; ctx.lineWidth = s * 0.02;
    ctx.beginPath(); ctx.moveTo(-r * 0.6, by - r * 0.6); ctx.lineTo(-r * 0.95, by - r * 1.25); ctx.stroke();
    ell(ctx, -r * 0.95, by - r * 1.25, s * 0.035, s * 0.035, Math.sin(t * 12) > 0 ? '#ff2d55' : '#7a0a1f');
  }
  ctx.restore();
}

// ---------------- Objetos ----------------
export function drawItem(ctx, x, y, s, type, t) {
  ctx.save();
  if (type === 'peel') {
    ctx.translate(x, y + s * 0.1);
    ctx.fillStyle = '#ffd43b'; ctx.strokeStyle = '#a07400'; ctx.lineWidth = s * 0.02;
    for (const a of [-0.9, 0, 0.9]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0, -s * 0.13, s * 0.06, s * 0.15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ell(ctx, 0, 0, s * 0.06, s * 0.05, '#8d6e00');
    ctx.restore();
    return;
  }
  const info = ITEM_INFO[type] || { icon: '?', color: '#555' };
  const bob = Math.sin(t * 4 + x) * s * 0.04;
  ctx.translate(x, y + bob);
  ell(ctx, 0, s * 0.32 - bob, s * 0.22, s * 0.06, 'rgba(0,0,0,.25)');
  const w = s * 0.72;
  const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  g.addColorStop(0, shade(info.color, 0.35)); g.addColorStop(1, info.color);
  rrect(ctx, -w / 2, -w / 2, w, w, s * 0.14);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = s * 0.04; ctx.strokeStyle = type === 'skull' ? '#e599f7' : '#fff'; ctx.stroke();
  drawIcon(ctx, type, 0, s * 0.01, s * 0.56, t);
  const sh = (t * 0.8 + x * 0.3) % 2;
  if (sh < 0.4) {
    ctx.globalAlpha = 0.5 * Math.sin((sh / 0.4) * Math.PI);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-w / 2 + sh * w * 2, -w / 2); ctx.lineTo(-w / 2 + sh * w * 2 + s * 0.12, -w / 2); ctx.lineTo(-w / 2 + sh * w * 2 - s * 0.1, w / 2); ctx.lineTo(-w / 2 + sh * w * 2 - s * 0.22, w / 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------- Enemigos ----------------
export function drawEnemy(ctx, x, y, s, e, t) {
  ctx.save();
  ctx.translate(x, y);
  if (e.state === 'spawn') {
    const a = t * 6;
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ['#e599f7', '#74c0fc', '#ffe066'][i]; ctx.lineWidth = s * 0.05;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.15 + i * 0.1), a + i, a + i + 4); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (e.inv && Math.sin(t * 40) > 0) ctx.globalAlpha = 0.45;
  const dir = e.dir;
  const fx = dir === 2 ? 1 : dir === 4 ? -1 : 0;
  switch (e.type) {
    case 'chispa': {
      ell(ctx, 0, s * 0.32, s * 0.2, s * 0.06, 'rgba(0,0,0,.2)');
      const jit = Math.sin(t * 30) * s * 0.02;
      ctx.translate(jit, -s * 0.04);
      ctx.save(); ctx.rotate(t * 4);
      star(ctx, 0, 0, s * 0.34, s * 0.2, 8);
      ctx.fillStyle = '#ffe066'; ctx.shadowColor = '#fcc419'; ctx.shadowBlur = s * 0.3; ctx.fill();
      ctx.restore();
      ell(ctx, 0, 0, s * 0.2, s * 0.2, '#fab005');
      ell(ctx, -s * 0.07 + fx * s * 0.04, -s * 0.03, s * 0.04, s * 0.055, '#1a1a2e');
      ell(ctx, s * 0.07 + fx * s * 0.04, -s * 0.03, s * 0.04, s * 0.055, '#1a1a2e');
      ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.moveTo(-s * 0.06, s * 0.08); ctx.lineTo(-s * 0.02, s * 0.06); ctx.lineTo(s * 0.02, s * 0.09); ctx.lineTo(s * 0.06, s * 0.07); ctx.stroke();
      break;
    }
    case 'tragon': {
      const swell = e.state === 'swell';
      const grow = 1 + (e.eaten || 0) * 0.12 + (swell ? 0.25 + Math.sin(t * 25) * 0.08 : 0);
      ell(ctx, 0, s * 0.33, s * 0.28 * grow, s * 0.07, 'rgba(0,0,0,.22)');
      ctx.scale(grow, grow);
      const col = swell && Math.sin(t * 20) > 0 ? '#ff6b6b' : '#9c36b5';
      const g = ctx.createRadialGradient(-s * 0.1, -s * 0.15, s * 0.02, 0, 0, s * 0.38);
      g.addColorStop(0, shade(col, 0.4)); g.addColorStop(1, col);
      ell(ctx, 0, 0, s * 0.33, s * 0.3, g);
      const open = (Math.sin(t * 6) + 1) * 0.5;
      ctx.fillStyle = '#3b0a45';
      ctx.beginPath(); ctx.ellipse(fx * s * 0.05, s * 0.07, s * 0.2, s * (0.04 + open * 0.1), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      for (const k of [-0.1, 0, 0.1]) { ctx.beginPath(); ctx.moveTo(fx * s * 0.05 + k * s - s * 0.025, s * 0.07 - s * (0.04 + open * 0.1)); ctx.lineTo(fx * s * 0.05 + k * s + s * 0.025, s * 0.07 - s * (0.04 + open * 0.1)); ctx.lineTo(fx * s * 0.05 + k * s, s * 0.11 - s * 0.04); ctx.fill(); }
      ell(ctx, -s * 0.1 + fx * s * 0.05, -s * 0.13, s * 0.06, s * 0.06, '#fff');
      ell(ctx, s * 0.1 + fx * s * 0.05, -s * 0.13, s * 0.06, s * 0.06, '#fff');
      ell(ctx, -s * 0.1 + fx * s * 0.07, -s * 0.12, s * 0.03, s * 0.03, '#1a1a2e');
      ell(ctx, s * 0.1 + fx * s * 0.07, -s * 0.12, s * 0.03, s * 0.03, '#1a1a2e');
      if (e.hp > 1) { for (let k = 0; k < Math.min(e.hp, 4); k++) drawIcon(ctx, 'heart', (k - (Math.min(e.hp, 4) - 1) / 2) * s * 0.17, -s * 0.38, s * 0.16); }
      break;
    }
    case 'espectro': {
      ctx.globalAlpha *= 0.82;
      const fl = Math.sin(t * 2.5) * s * 0.05;
      ctx.translate(0, fl - s * 0.04);
      const w = s * 0.3, top = -s * 0.3, bot = s * 0.26;
      ctx.beginPath(); ctx.moveTo(-w, bot); ctx.lineTo(-w, top + w); ctx.arc(0, top + w, w, Math.PI, 0); ctx.lineTo(w, bot);
      for (let i = 0; i < 3; i++) { const x1 = w - ((i + 0.5) * 2 * w) / 3, x2 = w - ((i + 1) * 2 * w) / 3; ctx.quadraticCurveTo(x1, bot + s * 0.08 + Math.sin(t * 6 + i) * s * 0.04, x2, bot); }
      ctx.closePath();
      ctx.fillStyle = '#3bc9db'; ctx.fill();
      ctx.strokeStyle = '#0b7285'; ctx.lineWidth = s * 0.025; ctx.stroke();
      ell(ctx, -s * 0.1 + fx * s * 0.05, -s * 0.06, s * 0.05, s * 0.06, '#fff');
      ell(ctx, s * 0.1 + fx * s * 0.05, -s * 0.06, s * 0.05, s * 0.06, '#fff');
      ell(ctx, -s * 0.1 + fx * s * 0.07, -s * 0.05, s * 0.025, s * 0.03, '#1a1a2e');
      ell(ctx, s * 0.1 + fx * s * 0.07, -s * 0.05, s * 0.025, s * 0.03, '#1a1a2e');
      ctx.strokeStyle = '#0b3d45'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.17, -s * 0.15); ctx.lineTo(-s * 0.04, -s * 0.11); ctx.moveTo(s * 0.17, -s * 0.15); ctx.lineTo(s * 0.04, -s * 0.11); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.07, s * 0.09); ctx.quadraticCurveTo(0, s * 0.04, s * 0.07, s * 0.09); ctx.stroke();
      break;
    }
    case 'topo': {
      if (e.state === 'under') break;
      ell(ctx, 0, s * 0.24, s * 0.32, s * 0.12, '#6b4226');
      for (let i = 0; i < 5; i++) ell(ctx, Math.cos(i * 1.3) * s * 0.28, s * 0.22 + Math.sin(i * 2.1) * s * 0.05, s * 0.06, s * 0.04, '#8b5a2b');
      if (e.state === 'rising') {
        const sh = Math.sin(t * 40) * s * 0.03;
        ell(ctx, sh, s * 0.12, s * 0.24, s * 0.16, '#8b5a2b');
        for (let i = 0; i < 3; i++) ell(ctx, sh + (i - 1) * s * 0.12, s * 0.02 - Math.abs(Math.sin(t * 15 + i)) * s * 0.06, s * 0.04, s * 0.04, '#a0522d');
        break;
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(-s, -s, s * 2, s * 1.22); ctx.clip();
      ell(ctx, 0, 0, s * 0.25, s * 0.3, '#7f5539');
      ell(ctx, 0, s * 0.06, s * 0.16, s * 0.18, '#b08968');
      ell(ctx, -s * 0.09, -s * 0.1, s * 0.035, s * 0.035, '#1a1a2e');
      ell(ctx, s * 0.09, -s * 0.1, s * 0.035, s * 0.035, '#1a1a2e');
      ell(ctx, 0, -s * 0.02, s * 0.06, s * 0.045, '#ff8fab');
      ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.03, s * 0.03, s * 0.025, s * 0.04); ctx.fillRect(s * 0.005, s * 0.03, s * 0.025, s * 0.04);
      ell(ctx, -s * 0.26, s * 0.05, s * 0.07, s * 0.05, '#ff8fab'); ell(ctx, s * 0.26, s * 0.05, s * 0.07, s * 0.05, '#ff8fab');
      ctx.restore();
      break;
    }
    case 'petardero':
    case 'jefe': {
      const boss = e.type === 'jefe';
      const k = boss ? 1.55 : 1;
      const step = Math.sin(t * 12);
      ell(ctx, 0, s * 0.35 * k * 0.9, s * 0.26 * k, s * 0.07 * k, 'rgba(0,0,0,.25)');
      ctx.scale(k, k);
      ctx.translate(0, -Math.abs(step) * s * 0.03 - (boss ? s * 0.1 : 0));
      ell(ctx, -s * 0.12, s * 0.28, s * 0.08, s * 0.05, '#5c1a1a'); ell(ctx, s * 0.12, s * 0.28, s * 0.08, s * 0.05, '#5c1a1a');
      const col = boss ? '#c92a2a' : '#f76707';
      const g = ctx.createRadialGradient(-s * 0.1, -s * 0.12, s * 0.02, 0, 0, s * 0.36);
      g.addColorStop(0, shade(col, 0.35)); g.addColorStop(1, shade(col, -0.2));
      ell(ctx, 0, 0, s * 0.28, s * 0.29, g);
      // casco con mecha
      ctx.fillStyle = boss ? '#fcc419' : '#495057';
      if (boss) {
        ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.18); ctx.lineTo(-s * 0.2, -s * 0.36); ctx.lineTo(-s * 0.1, -s * 0.26); ctx.lineTo(0, -s * 0.4); ctx.lineTo(s * 0.1, -s * 0.26); ctx.lineTo(s * 0.2, -s * 0.36); ctx.lineTo(s * 0.2, -s * 0.18); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.22, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = '#c9a26b'; ctx.lineWidth = s * 0.025;
        ctx.beginPath(); ctx.moveTo(0, -s * 0.33); ctx.quadraticCurveTo(s * 0.1, -s * 0.42, s * 0.06, -s * 0.48); ctx.stroke();
        star(ctx, s * 0.06, -s * 0.5, s * 0.06, s * 0.025, 6, t * 12); ctx.fillStyle = '#ffd43b'; ctx.fill();
      }
      ell(ctx, -s * 0.09 + fx * s * 0.05, -s * 0.02, s * 0.05, s * 0.05, '#fff');
      ell(ctx, s * 0.09 + fx * s * 0.05, -s * 0.02, s * 0.05, s * 0.05, '#fff');
      ell(ctx, -s * 0.09 + fx * s * 0.07, -s * 0.01, s * 0.025, s * 0.025, '#1a1a2e');
      ell(ctx, s * 0.09 + fx * s * 0.07, -s * 0.01, s * 0.025, s * 0.025, '#1a1a2e');
      ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.15, -s * 0.1); ctx.lineTo(-s * 0.04, -s * 0.06); ctx.moveTo(s * 0.15, -s * 0.1); ctx.lineTo(s * 0.04, -s * 0.06); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx * s * 0.03, s * 0.14, s * 0.06, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      if (boss) {
        ctx.fillStyle = '#212529'; ctx.fillRect(-s * 0.3, -s * 0.55, s * 0.6, s * 0.06);
        ctx.fillStyle = '#ff6b6b'; ctx.fillRect(-s * 0.3, -s * 0.55, s * 0.6 * Math.max(0, e.hp / (e.maxHp || 10)), s * 0.06);
      }
      break;
    }
  }
  ctx.restore();
}

// Avatar para la interfaz (lobby, menú, marcador)
export function renderAvatar(canvas, look, opts = {}) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const s = Math.min(w, h) * (opts.scale || 0.95);
  drawFrijolito(ctx, w / 2, h / 2 + s * 0.08, s, look, { t: opts.t || 0, dir: opts.dir || 3, moving: !!opts.moving, ghost: !!opts.ghost });
}
