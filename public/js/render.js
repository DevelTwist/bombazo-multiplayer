// Renderizado de la escena de juego en canvas.
import {
  W, H, T_WALL, T_CRATE, F_ICE, F_CONV_U, F_CONV_R, F_CONV_D, F_CONV_L, F_PORTAL, F_LAVA, F_BUSH, F_GRAVE,
  FLAME_TIME, EMOTES,
} from '/shared/constants.js';
import { drawFrijolito, drawBomb, drawItem, drawEnemy, shade } from './draw.js';
import { drawIcon, EMOTE_ICONS } from './icons.js';
import { t } from './i18n.js';
import { prefs } from './prefs.js';

export const TS = 48;

export const THEMES = {
  patio: {
    bg: '#2f6b2a', floor: ['#8fd16f', '#86c965'], detail: '#6fb552',
    wall: ['#c3c8d1', '#9aa1ad', '#6b7280'], crate: 'wood', crateCol: ['#e0a05c', '#b87333', '#7a4a22'],
  },
  glaciar: {
    bg: '#1b4f72', floor: ['#bcdff2', '#b2d8ee'], detail: '#d8eef9', ice: '#8fd0f2',
    wall: ['#c9ebfb', '#79b8dc', '#3f7ea6'], crate: 'snow', crateCol: ['#ffffff', '#d6ecf8', '#93bfd9'],
  },
  fabrica: {
    bg: '#1f2329', floor: ['#6b7280', '#646b78'], detail: '#535a66',
    wall: ['#6a7180', '#454b58', '#2a2f3a'], crate: 'box', crateCol: ['#ddb376', '#b98a4c', '#7d5a2c'], hazard: true,
  },
  volcan: {
    bg: '#1a0d0d', floor: ['#4d3330', '#47302d'], detail: '#2e1d1b',
    wall: ['#4a3742', '#2b1f24', '#140d10'], crate: 'rock', crateCol: ['#a1887f', '#795548', '#4e342e'], magma: true,
  },
  barco: {
    bg: '#0b4f6c', floor: ['#c08a52', '#b8824b'], detail: '#8d5e33',
    wall: ['#a1887f', '#6d4c41', '#3e2723'], crate: 'barrel', crateCol: ['#d39a5c', '#a0612c', '#5d3510'], ship: true,
  },
  cementerio: {
    bg: '#120d22', floor: ['#3d4a40', '#38453b'], detail: '#2c3830',
    wall: ['#b3b3c6', '#7a7a92', '#3c3c50'], crate: 'tomb', crateCol: ['#d8d8e4', '#a8a8bb', '#5f5f74'], fog: true, crypt: true,
  },
  jardin: {
    bg: '#1d2b3a', floor: ['#3f6b55', '#3a644f'], detail: '#4f8566',
    wall: ['#9d8fe8', '#6a5acd', '#3f3391'], crate: 'hedge', crateCol: ['#74c069', '#4c9a45', '#2b6b29'],
  },
};

const PORTAL_COLORS = ['#e599f7', '#74c0fc', '#ffd43b', '#63e6be', '#ff8787'];
// Estilos de explosión que elige cada jugador para sus bombas
export const BOOM_STYLES = {
  clasica: ['#ff6b00', '#ffb000', '#fff7c2'],
  confeti: ['#ff5c8a', '#ffd43b', '#ffffff'],
  toxica: ['#2b8a3e', '#94d82d', '#f4fce3'],
  hielo: ['#1864ab', '#74c0fc', '#ffffff'],
  plasma: ['#5f3dc4', '#e599f7', '#ffffff'],
  arcoiris: ['#ff5c5c', '#ffd43b', '#ffffff'],
  sombra: ['#1a1a2e', '#7048e8', '#d0bfff'],
  dorada: ['#e67700', '#ffd43b', '#fffbe6'],
};
const FLAME_STYLES = {
  normal: ['#ff6b00', '#ffb000', '#fff7c2'],
  mega: ['#ff1f5a', '#ff7eb3', '#ffffff'],
  lava: ['#b3001b', '#ff4d00', '#ffd27a'],
  burp: ['#5c940d', '#a9e34b', '#f4fce3'],
};

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.dpr = 1;
    this.staticCv = document.createElement('canvas');
    this.theme = THEMES.patio;
    this.shake = 0;
    this.W = W;
    this.H = H;
    this.fit = null;
    this.tiltAngle = 0;
  }

  resize(maxW, maxH) {
    this.fit = { maxW, maxH };
    const scale = Math.max(0.3, Math.min(maxW / (this.W * TS), maxH / (this.H * TS)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = scale;
    this.dpr = dpr;
    const cssW = Math.floor(this.W * TS * scale), cssH = Math.floor(this.H * TS * scale);
    this.cv.style.width = cssW + 'px';
    this.cv.style.height = cssH + 'px';
    this.cv.width = Math.round(cssW * dpr);
    this.cv.height = Math.round(cssH * dpr);
    if (this.map) this.buildStatic();
    return { cssW, cssH };
  }

  setMap(themeId, grid, floor, portals, w = W, h = H) {
    const resized = w !== this.W || h !== this.H;
    this.W = w;
    this.H = h;
    this.theme = THEMES[themeId] || THEMES.patio;
    this.map = { grid, floor, portals };
    this.portalColor = {};
    let k = 0;
    const seen = new Set();
    for (const a in portals) {
      const ai = +a;
      if (seen.has(ai)) continue;
      const b = portals[a];
      seen.add(ai); seen.add(b);
      this.portalColor[ai] = this.portalColor[b] = PORTAL_COLORS[k++ % PORTAL_COLORS.length];
    }
    if (resized && this.fit) this.resize(this.fit.maxW, this.fit.maxH);
    else this.buildStatic();
  }

  buildStatic() {
    const c = this.staticCv;
    c.width = this.cv.width;
    c.height = this.cv.height;
    const ctx = c.getContext('2d');
    const k = this.scale * this.dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const th = this.theme;
    const { grid, floor } = this.map;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const i = y * this.W + x;
        const px = x * TS, py = y * TS;
        if (grid[i] === T_WALL) continue;
        ctx.fillStyle = th.floor[(x + y) & 1];
        ctx.fillRect(px, py, TS, TS);
        this.floorDetail(ctx, px, py, x, y);
        if (floor[i] === F_ICE) {
          ctx.fillStyle = th.ice || '#a5dcf7';
          ctx.fillRect(px + 1, py + 1, TS - 2, TS - 2);
          ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(px + 8, py + TS - 14); ctx.lineTo(px + 20, py + 10); ctx.moveTo(px + 22, py + TS - 8); ctx.lineTo(px + 30, py + 22); ctx.stroke();
        }
      }
    }
    // sombras de muros sobre el suelo
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (grid[y * this.W + x] === T_WALL && y + 1 < this.H && grid[(y + 1) * this.W + x] !== T_WALL) ctx.fillRect(x * TS, (y + 1) * TS, TS, 7);
    }
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (grid[y * this.W + x] === T_WALL) this.drawWall(ctx, x * TS, y * TS, x, y);
    }
  }

  floorDetail(ctx, px, py, x, y) {
    const th = this.theme, r = hash(x, y);
    ctx.fillStyle = th.detail;
    if (th === THEMES.patio) {
      if (r < 0.5) { for (let k = 0; k < 3; k++) ctx.fillRect(px + 8 + r * 24 + k * 4, py + 14 + hash(y, x) * 20 - (k % 2) * 3, 2, 6); }
      if (r > 0.92) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + 30, py + 30, 3, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(px + 30, py + 30, 1.4, 0, 7); ctx.fill(); }
    } else if (th === THEMES.glaciar) {
      if (r < 0.35) { ctx.fillRect(px + r * 40, py + hash(y, x) * 40, 3, 3); }
    } else if (th === THEMES.fabrica) {
      ctx.strokeStyle = th.detail; ctx.lineWidth = 1;
      ctx.strokeRect(px + 2.5, py + 2.5, TS - 5, TS - 5);
      for (const [a, b] of [[6, 6], [TS - 6, 6], [6, TS - 6], [TS - 6, TS - 6]]) { ctx.beginPath(); ctx.arc(px + a, py + b, 1.6, 0, 7); ctx.fill(); }
    } else if (th === THEMES.volcan) {
      if (r < 0.45) {
        ctx.strokeStyle = r < 0.12 ? 'rgba(255,90,0,.45)' : th.detail; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px + 6 + r * 20, py + 8); ctx.lineTo(px + 20, py + 22 + r * 10); ctx.lineTo(px + 34, py + 26); ctx.stroke();
      }
    } else if (th === THEMES.barco) {
      // tablones de cubierta con clavos
      ctx.strokeStyle = th.detail; ctx.lineWidth = 2;
      for (const yy of [TS / 3, (TS * 2) / 3]) { ctx.beginPath(); ctx.moveTo(px, py + yy); ctx.lineTo(px + TS, py + yy); ctx.stroke(); }
      const off = (y % 2) * TS * 0.5 + r * 8;
      ctx.beginPath(); ctx.moveTo(px + off, py); ctx.lineTo(px + off, py + TS / 3); ctx.stroke();
      ctx.fillStyle = '#5d3510';
      ctx.beginPath(); ctx.arc(px + 4, py + TS / 6, 1.5, 0, 7); ctx.arc(px + TS - 4, py + TS / 2, 1.5, 0, 7); ctx.fill();
    } else if (th === THEMES.cementerio) {
      if (r < 0.45) { for (let k = 0; k < 3; k++) ctx.fillRect(px + 6 + r * 26 + k * 4, py + 12 + hash(y, x) * 22 - (k % 2) * 3, 2, 6); }
      if (r > 0.94) { ctx.fillStyle = '#d8d2c0'; ctx.fillRect(px + 14, py + 30, 14, 3); ctx.beginPath(); ctx.arc(px + 14, py + 31.5, 2.5, 0, 7); ctx.arc(px + 28, py + 31.5, 2.5, 0, 7); ctx.fill(); }
    } else if (th === THEMES.jardin) {
      if (r < 0.4) { ctx.beginPath(); ctx.arc(px + 10 + r * 28, py + 12 + hash(y, x) * 24, 4 + r * 4, 0, 7); ctx.fill(); }
    }
  }

  drawWall(ctx, px, py, x, y) {
    const [top, mid, dark] = this.theme.wall;
    ctx.fillStyle = dark;
    ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = mid;
    ctx.beginPath(); ctx.roundRect(px + 2, py + 2, TS - 4, TS - 9, 6); ctx.fill();
    ctx.fillStyle = top;
    ctx.beginPath(); ctx.roundRect(px + 5, py + 4, TS - 10, 8, 4); ctx.fill();
    const th = this.theme;
    const border = x === 0 || y === 0 || x === this.W - 1 || y === this.H - 1;
    if (th.ship) {
      if (border) {
        // barandilla del barco
        ctx.fillStyle = '#4e342e'; ctx.fillRect(px, py + 6, TS, 7);
        for (const xx of [8, 24, 40]) { ctx.fillStyle = '#795548'; ctx.fillRect(px + xx - 3, py + 12, 6, TS - 20); }
      } else {
        // mástil con cuerda enrollada
        ctx.fillStyle = '#4e342e'; ctx.beginPath(); ctx.arc(px + TS / 2, py + TS / 2 - 3, 12, 0, 7); ctx.fill();
        ctx.fillStyle = '#8d6e63'; ctx.beginPath(); ctx.arc(px + TS / 2, py + TS / 2 - 5, 9, 0, 7); ctx.fill();
        ctx.strokeStyle = '#d7b98e'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px + TS / 2, py + TS / 2 - 5, 14, 0.4, 2.7); ctx.stroke();
      }
      return;
    }
    if (th.crypt) {
      if (border) {
        const corner = (x === 0 || x === this.W - 1) && (y === 0 || y === this.H - 1);
        ctx.fillStyle = '#1d1a2b'; ctx.fillRect(px, py, TS, TS);
        if (corner) {
          // pilar de piedra con farolillo
          ctx.fillStyle = '#4a4a5e'; ctx.beginPath(); ctx.roundRect(px + 6, py + 6, TS - 12, TS - 10, 5); ctx.fill();
          ctx.fillStyle = '#7a7a92'; ctx.beginPath(); ctx.roundRect(px + 3, py + 3, TS - 6, 10, 4); ctx.fill();
          ctx.fillStyle = 'rgba(255,214,120,.9)'; ctx.beginPath(); ctx.arc(px + TS / 2, py + TS / 2 + 4, 5, 0, 7); ctx.fill();
          const glow = ctx.createRadialGradient(px + TS / 2, py + TS / 2 + 4, 2, px + TS / 2, py + TS / 2 + 4, TS * 0.6);
          glow.addColorStop(0, 'rgba(255,200,100,.35)'); glow.addColorStop(1, 'rgba(255,200,100,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(px + TS / 2, py + TS / 2 + 4, TS * 0.6, 0, 7); ctx.fill();
        } else {
          // verja orientada: las puntas miran hacia fuera del mapa y la base de piedra hacia dentro
          const rot = y === 0 ? 0 : y === this.H - 1 ? Math.PI : x === 0 ? -Math.PI / 2 : Math.PI / 2;
          ctx.save();
          ctx.translate(px + TS / 2, py + TS / 2);
          ctx.rotate(rot);
          const h = TS / 2;
          ctx.fillStyle = '#5c5c70'; ctx.fillRect(-h, h - 13, TS, 13);
          ctx.fillStyle = '#7a7a92'; ctx.fillRect(-h, h - 13, TS, 3);
          ctx.fillStyle = 'rgba(0,0,0,.25)';
          for (const xx of [-h + 12, 4]) ctx.fillRect(xx, h - 10, 1.5, 10);
          ctx.fillStyle = '#121019';
          ctx.fillRect(-h, -h + 13, TS, 3.5);
          ctx.fillRect(-h, h - 20, TS, 3.5);
          for (const xx of [-h + 6, -h + 18, -h + 30, -h + 42]) {
            ctx.fillRect(xx - 1.8, -h + 7, 3.6, TS - 18);
            ctx.beginPath(); ctx.moveTo(xx - 4, -h + 9); ctx.lineTo(xx, -h + 1); ctx.lineTo(xx + 4, -h + 9); ctx.fill();
          }
          ctx.fillStyle = 'rgba(160,160,200,.25)';
          for (const xx of [-h + 6, -h + 18, -h + 30, -h + 42]) ctx.fillRect(xx - 1.8, -h + 7, 1.2, TS - 18);
          ctx.restore();
        }
      } else {
        // cripta con cruz
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(px + TS / 2 - 3, py + 14, 6, 20); ctx.fillRect(px + TS / 2 - 9, py + 19, 18, 5);
        ctx.fillStyle = 'rgba(120,200,120,.35)'; ctx.beginPath(); ctx.arc(px + 9, py + TS - 12, 4, 0, 7); ctx.arc(px + 13, py + TS - 10, 3, 0, 7); ctx.fill();
      }
      return;
    }
    if (th.hazard && border) {
      ctx.save(); ctx.beginPath(); ctx.rect(px + 2, py + TS - 16, TS - 4, 7); ctx.clip();
      ctx.fillStyle = '#fcc419'; ctx.fillRect(px, py + TS - 16, TS, 7);
      ctx.fillStyle = '#212529';
      for (let k = -2; k < 6; k++) { ctx.beginPath(); ctx.moveTo(px + k * 12, py + TS - 9); ctx.lineTo(px + k * 12 + 6, py + TS - 9); ctx.lineTo(px + k * 12 + 13, py + TS - 16); ctx.lineTo(px + k * 12 + 7, py + TS - 16); ctx.fill(); }
      ctx.restore();
    } else if (th.magma && hash(x, y) < 0.35) {
      ctx.strokeStyle = '#ff6a00'; ctx.lineWidth = 2; ctx.shadowColor = '#ff4500'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(px + 10, py + 16); ctx.lineTo(px + 22, py + 26); ctx.lineTo(px + 18, py + 36); ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      if (hash(x, y) < 0.5) ctx.fillRect(px + 10, py + 22, 12, 3);
      else ctx.fillRect(px + 24, py + 28, 10, 3);
    }
  }

  drawCrate(ctx, px, py, burnT, x, y) {
    const [light, base, dark] = this.theme.crateCol;
    ctx.save();
    if (burnT != null) {
      const k = burnT; // 0..1
      ctx.globalAlpha = 1 - k;
      ctx.translate(px + TS / 2, py + TS / 2);
      ctx.scale(1 + k * 0.3, 1 - k * 0.5);
      ctx.translate(-px - TS / 2, -py - TS / 2);
    }
    const st = this.theme.crate;
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(px + 4, py + TS - 6, TS - 6, 5);
    if (st === 'wood' || st === 'box') {
      ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(px + 3, py + 3, TS - 6, TS - 7, 5); ctx.fill();
      ctx.fillStyle = base; ctx.beginPath(); ctx.roundRect(px + 5, py + 5, TS - 10, TS - 12, 4); ctx.fill();
      if (st === 'wood') {
        ctx.strokeStyle = dark; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(px + 7, py + 8); ctx.lineTo(px + TS - 7, py + TS - 10); ctx.moveTo(px + TS - 7, py + 8); ctx.lineTo(px + 7, py + TS - 10); ctx.stroke();
        ctx.fillStyle = light; ctx.fillRect(px + 6, py + 6, TS - 12, 4);
      } else {
        ctx.fillStyle = light; ctx.fillRect(px + 5, py + 5, TS - 10, 6);
        ctx.fillStyle = '#c4a46b'; ctx.fillRect(px + TS / 2 - 4, py + 5, 8, TS - 12);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.font = "900 9px Nunito, sans-serif"; ctx.textAlign = 'center';
        ctx.fillText(t('FRÁGIL'), px + TS / 2, py + TS / 2 + 10);
      }
    } else if (st === 'snow') {
      ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(px + 3, py + 4, TS - 6, TS - 8, 10); ctx.fill();
      ctx.fillStyle = base; ctx.beginPath(); ctx.roundRect(px + 3, py + 3, TS - 6, TS - 11, 10); ctx.fill();
      ctx.fillStyle = light; ctx.beginPath(); ctx.roundRect(px + 6, py + 5, TS - 12, 12, 6); ctx.fill();
      ctx.fillStyle = '#9cc7e0'; ctx.fillRect(px + 12, py + 24, 6, 3); ctx.fillRect(px + 28, py + 30, 6, 3);
    } else if (st === 'rock') {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(px + 6, py + TS - 6); ctx.lineTo(px + 3, py + 18); ctx.lineTo(px + 14, py + 4); ctx.lineTo(px + 34, py + 3); ctx.lineTo(px + TS - 3, py + 16); ctx.lineTo(px + TS - 5, py + TS - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = base;
      ctx.beginPath(); ctx.moveTo(px + 8, py + TS - 10); ctx.lineTo(px + 6, py + 18); ctx.lineTo(px + 15, py + 7); ctx.lineTo(px + 33, py + 6); ctx.lineTo(px + TS - 7, py + 17); ctx.lineTo(px + TS - 8, py + TS - 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(px + 15, py + 8); ctx.lineTo(px + 32, py + 8); ctx.lineTo(px + 26, py + 15); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 20, py + 20); ctx.lineTo(px + 26, py + 30); ctx.lineTo(px + 22, py + 36); ctx.stroke();
    } else if (st === 'barrel') {
      // Barril en perspectiva: duelas curvas, aros de hierro y tapa de madera
      const cx = px + TS / 2, top = py + 9, bot = py + TS - 5, rw = TS * 0.34, bulge = TS * 0.06;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(cx + 2, bot + 1, rw + 2, 5, 0, 0, 7); ctx.fill();
      const side = ctx.createLinearGradient(cx - rw - bulge, 0, cx + rw + bulge, 0);
      side.addColorStop(0, dark); side.addColorStop(0.3, base); side.addColorStop(0.45, light); side.addColorStop(0.7, base); side.addColorStop(1, dark);
      ctx.fillStyle = side;
      ctx.beginPath();
      ctx.moveTo(cx - rw, top);
      ctx.quadraticCurveTo(cx - rw - bulge * 2, (top + bot) / 2, cx - rw, bot);
      ctx.ellipse(cx, bot, rw, 5, 0, Math.PI, 0, true);
      ctx.quadraticCurveTo(cx + rw + bulge * 2, (top + bot) / 2, cx + rw, top);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,5,.35)'; ctx.lineWidth = 1.4;
      for (const k of [-0.62, -0.25, 0.12, 0.5]) {
        ctx.beginPath(); ctx.moveTo(cx + k * rw, top + 2);
        ctx.quadraticCurveTo(cx + k * (rw + bulge * 2), (top + bot) / 2, cx + k * rw, bot + 3); ctx.stroke();
      }
      for (const f of [0.22, 0.78]) {
        const yy = top + (bot - top) * f, w = rw + bulge * 1.5 * Math.sin(Math.PI * f);
        ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(cx, yy, w, 4.5, 0, 0, Math.PI); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(cx, yy - 1.5, w - 1, 4, 0, Math.PI * 0.15, Math.PI * 0.55); ctx.stroke();
      }
      ctx.fillStyle = light; ctx.strokeStyle = dark; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(cx, top, rw, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(80,40,10,.4)'; ctx.lineWidth = 1;
      for (const k of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.moveTo(cx + k * rw - 3, top - 4); ctx.lineTo(cx + k * rw + 3, top + 4); ctx.stroke(); }
    } else if (st === 'tomb') {
      // Lápida con hierba y una cruz grabada
      const cx = px + TS / 2;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(cx + 2, py + TS - 6, TS * 0.36, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(px + 8, py + 6, TS - 16, TS - 12, [14, 14, 3, 3]); ctx.fill();
      const g2 = ctx.createLinearGradient(px + 8, 0, px + TS - 8, 0);
      g2.addColorStop(0, base); g2.addColorStop(0.4, light); g2.addColorStop(1, base);
      ctx.fillStyle = g2; ctx.beginPath(); ctx.roundRect(px + 10, py + 6, TS - 20, TS - 15, [12, 12, 2, 2]); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, py + 13); ctx.lineTo(cx, py + 29); ctx.moveTo(cx - 6, py + 19); ctx.lineTo(cx + 6, py + 19); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px + 14, py + 34); ctx.lineTo(px + TS - 14, py + 34); ctx.stroke();
      ctx.fillStyle = '#4c7a46';
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(px + 9 + k * 6, py + TS - 6); ctx.lineTo(px + 11 + k * 6, py + TS - 13); ctx.lineTo(px + 13 + k * 6, py + TS - 6); ctx.fill(); }
    } else if (st === 'hedge') {
      ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(px + 3, py + 4, TS - 6, TS - 8, 12); ctx.fill();
      for (const [a, b, r] of [[16, 16, 11], [32, 15, 11], [24, 26, 13], [14, 30, 9], [34, 30, 9]]) {
        ctx.fillStyle = base; ctx.beginPath(); ctx.arc(px + a, py + b, r, 0, 7); ctx.fill();
        ctx.fillStyle = light; ctx.beginPath(); ctx.arc(px + a - 3, py + b - 3, r * 0.45, 0, 7); ctx.fill();
      }
      const fc = ['#ff8fab', '#ffe066', '#f8f9fa'][Math.floor(hash(x, y) * 3)];
      for (const [a, b] of [[14, 14], [33, 24], [22, 33]]) { ctx.fillStyle = fc; ctx.beginPath(); ctx.arc(px + a, py + b, 3, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  // ---------- Fotograma ----------
  draw(v) {
    const ctx = this.ctx;
    const k = this.scale * this.dpr;
    const t = v.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.theme.bg;
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    let sx = 0, sy = 0;
    if (!prefs.shake || prefs.reduceMotion) this.shake = 0;
    if (this.shake > 0.05) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= 0.88;
    } else this.shake = 0;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);
    // Barco: la escena se inclina suavemente cuando hay ola
    this.tiltAngle += ((prefs.reduceMotion ? 0 : v.tiltTarget || 0) - this.tiltAngle) * 0.06;
    if (Math.abs(this.tiltAngle) > 0.0005) {
      const cx = (this.W * TS) / 2, cy = (this.H * TS) / 2;
      ctx.translate(cx, cy); ctx.rotate(this.tiltAngle); ctx.translate(-cx, -cy);
    }
    ctx.drawImage(this.staticCv, 0, 0, this.W * TS, this.H * TS);

    const { grid, floor, portals } = this.map;
    // suelos animados
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const i = y * this.W + x;
      const f = floor[i];
      if (f >= F_CONV_U && f <= F_CONV_L) this.drawConveyor(ctx, x * TS, y * TS, f, t);
      else if (f === F_PORTAL) this.drawPortal(ctx, x * TS + TS / 2, y * TS + TS / 2, this.portalColor[i] || '#e599f7', t);
      else if (f === F_LAVA) this.drawVent(ctx, x * TS + TS / 2, y * TS + TS / 2, v.ventWarn?.[v.ventIndex?.[i]] || 0, t);
      else if (f === F_GRAVE) this.drawGrave(ctx, x * TS + TS / 2, y * TS + TS / 2, v.graveState?.[v.graveIndex?.[i]] || 0, t);
    }
    // pintura (Pintabombas)
    if (v.paint) {
      for (let i = 0; i < v.paint.length; i++) {
        const o = v.paint[i];
        if (o < 0 || grid[i] === T_WALL) continue;
        const x = i % this.W, y = (i / this.W) | 0, r = hash(x, y);
        ctx.fillStyle = v.paintColors[o] || '#fff';
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.roundRect(x * TS + 3, y * TS + 3, TS - 6, TS - 6, 12); ctx.fill();
        ctx.globalAlpha = 0.65;
        ctx.beginPath(); ctx.arc(x * TS + 10 + r * 26, y * TS + 12 + hash(y, x) * 22, 5 + r * 4, 0, 7); ctx.arc(x * TS + 36 - r * 14, y * TS + 34, 3 + r * 3, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // marcas de quemado de las explosiones
    if (v.scorch) {
      for (const [i, t0] of v.scorch) {
        const a = 0.32 * (1 - (t - t0) / 9);
        if (a <= 0 || grid[i] === T_WALL) continue;
        const x = i % this.W, y = (i / this.W) | 0, r = hash(x, y);
        ctx.fillStyle = `rgba(20,10,10,${a})`;
        ctx.beginPath(); ctx.ellipse(x * TS + TS / 2, y * TS + TS / 2 + 3, TS * (0.32 + r * 0.1), TS * (0.24 + r * 0.08), r * 3, 0, 7); ctx.fill();
      }
    }
    // cajas
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const i = y * this.W + x;
      if (grid[i] === T_CRATE) this.drawCrate(ctx, x * TS, y * TS, v.burning.get(i), x, y);
    }
    for (const [i, b] of v.burning) {
      if (grid[i] !== T_CRATE) this.drawCrate(ctx, (i % this.W) * TS, Math.floor(i / this.W) * TS, b, i % this.W, Math.floor(i / this.W));
    }
    // casilla donde caerá tu bomba
    if (v.meCell) {
      const { x, y } = v.meCell;
      const pulse = 0.35 + Math.sin(t * 5) * 0.12;
      ctx.strokeStyle = `rgba(255,212,59,${pulse})`;
      ctx.fillStyle = `rgba(255,212,59,${pulse * 0.25})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.roundRect(x * TS + 4, y * TS + 4, TS - 8, TS - 8, 9); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }
    // objetos
    for (const it of v.items) drawItem(ctx, it.x * TS + TS / 2, it.y * TS + TS / 2, TS, it.type, t);
    // sombras del cielo
    for (const s of v.shadows) {
      const p = 1 - s.t / 1.2;
      ctx.fillStyle = `rgba(0,0,0,${0.15 + p * 0.3})`;
      ctx.beginPath(); ctx.ellipse(s.x * TS + TS / 2, s.y * TS + TS * 0.62, TS * 0.12 + p * TS * 0.25, TS * 0.06 + p * TS * 0.1, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = `rgba(255,60,60,${0.4 + Math.sin(t * 20) * 0.3})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x * TS + TS / 2, s.y * TS + TS / 2, TS * 0.42, 0, 7); ctx.stroke();
      if (p > 0.55) drawBomb(ctx, s.x * TS + TS / 2, s.y * TS + TS / 2 - (1 - p) * TS * 8, TS, 'regalo', { t, frac: 1 });
    }
    // bombas
    for (const b of v.bombs) {
      if (!b.fly) { drawBomb(ctx, b.x * TS, b.y * TS, TS, b.skin, { t: t + b.id, frac: b.frac, mega: b.mega, remote: b.remote }); continue; }
      // Bomba lanzada con el guante: sombra en el suelo y la bomba en arco por encima
      const h = b.h || 0;
      ctx.fillStyle = `rgba(0,0,0,${0.3 - h * 0.15})`;
      ctx.beginPath(); ctx.ellipse(b.x * TS, b.y * TS + TS * 0.3, TS * (0.28 - h * 0.1), TS * 0.08, 0, 0, 7); ctx.fill();
    }
    for (const b of v.ghostBombs) { ctx.globalAlpha = 0.55; drawBomb(ctx, b.x * TS, b.y * TS, TS, b.skin, { t, frac: 1 }); ctx.globalAlpha = 1; }

    // entidades ordenadas por profundidad
    const ents = [];
    for (const e of v.enemies) ents.push({ y: e.y, f: () => drawEnemy(ctx, e.x * TS, e.y * TS, TS, e, t) });
    // señuelos: un Frijolito idéntico al de su dueño (el dueño lo ve marcado)
    for (const d of v.decoys || []) {
      if (!d.look) continue;
      ents.push({
        y: d.y, f: () => {
          if (d.mine) {
            ctx.strokeStyle = 'rgba(255,212,59,.8)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.arc(d.x * TS, d.y * TS, TS * 0.44, 0, 7); ctx.stroke(); ctx.setLineDash([]);
          }
          drawFrijolito(ctx, d.x * TS, d.y * TS, TS, d.look, { t: t + d.id, dir: d.dir, moving: true, alpha: d.mine ? 0.7 : 1 });
        },
      });
    }
    for (const p of v.players) {
      if (p.ghost) continue;
      if (p.hidden) continue;
      ents.push({
        y: p.y, f: () => {
          const blink = p.inv && Math.sin(t * 30) > 0;
          if (p.teamColor) {
            ctx.strokeStyle = p.teamColor; ctx.lineWidth = 3.5; ctx.globalAlpha = 0.9;
            ctx.beginPath(); ctx.ellipse(p.x * TS, p.y * TS + TS * 0.34, TS * 0.36, TS * 0.13, 0, 0, 7); ctx.stroke();
            ctx.globalAlpha = 1;
          }
          if (p.shield) {
            ctx.strokeStyle = `rgba(99,230,190,${0.6 + Math.sin(t * 6) * 0.25})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS - 2, TS * 0.46, 0, 7); ctx.stroke();
          }
          drawFrijolito(ctx, p.x * TS, p.y * TS, TS, p.look, {
            t: t + p.seed, dir: p.dir, moving: p.moving, alpha: (blink ? 0.4 : 1) * (p.inBush ? 0.55 : 1),
            face: p.curse || p.slip ? 'scared' : null,
          });
          if (p.stuck > 0) this.drawHand(ctx, p.x * TS, p.y * TS + TS * 0.32, t, 0.8);
          if (p.curse === 'potato') {
            // la patata caliente bien visible, con su cuenta atrás
            const px = p.x * TS, py = p.y * TS - TS * 0.95;
            drawIcon(ctx, 'potato', px, py, 34, t * (p.curseT <= 3 ? 3 : 1));
            ctx.font = "16px 'Lilita One', sans-serif"; ctx.textAlign = 'center';
            ctx.lineWidth = 4; ctx.strokeStyle = '#2a1446'; ctx.strokeText(String(p.curseT), px, py + 6);
            ctx.fillStyle = p.curseT <= 3 ? '#ff6b6b' : '#fff'; ctx.fillText(String(p.curseT), px, py + 6);
          } else if (p.curse) {
            drawIcon(ctx, p.curse, p.x * TS + Math.sin(t * 5) * 8, p.y * TS - TS * 0.7, 20, t);
          }
        },
      });
    }
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.f();

    // arbustos encima
    for (let i = 0; i < this.W * this.H; i++) if (floor[i] === F_BUSH) this.drawBush(ctx, (i % this.W) * TS + TS / 2, Math.floor(i / this.W) * TS + TS / 2, t, v.bushShake?.get(i) || 0);

    // niebla del cementerio
    if (this.theme.fog) this.drawFog(ctx, t);
    // llamas
    for (const bl of v.blasts) this.drawBlast(ctx, bl, t);

    // bombas en el aire (guante)
    for (const b of v.bombs) {
      if (!b.fly) continue;
      const h = b.h || 0;
      ctx.save();
      ctx.translate(b.x * TS, b.y * TS - h * TS * 1.3);
      ctx.rotate(t * 10);
      drawBomb(ctx, 0, 0, TS * (1 + h * 0.25), b.skin, { t: t + b.id, frac: b.frac });
      ctx.restore();
    }

    // fantasmas (encima de todo)
    for (const p of v.players) {
      if (!p.ghost) continue;
      drawFrijolito(ctx, p.x * TS, p.y * TS, TS, p.look, { t: t + p.seed, dir: p.dir, ghost: true, alpha: p.boo > 0 ? 0.45 : 0.9 });
    }

    // partículas
    for (const pt of v.particles) this.drawParticle(ctx, pt);

    // etiquetas y emotes
    ctx.textAlign = 'center';
    for (const p of v.players) {
      if (p.hidden) continue;
      const lx = p.x * TS, ly = p.y * TS - TS * (p.ghost ? 0.78 : 0.68);
      if (p.label && (p.me || prefs.names) && (!v.dark || p.me || p.lit)) {
        ctx.font = "800 11px Nunito, sans-serif";
        const w = ctx.measureText(p.name).width + 12;
        ctx.fillStyle = p.me ? 'rgba(255,212,59,.95)' : 'rgba(20,20,35,.66)';
        ctx.beginPath(); ctx.roundRect(lx - w / 2, ly - 9, w, 15, 7); ctx.fill();
        if (p.teamColor) { ctx.strokeStyle = p.teamColor; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.fillStyle = p.me ? '#1a1a2e' : '#fff';
        ctx.fillText(p.name, lx, ly + 2.5);
      }
      if (p.emote >= 0) {
        const by = ly - 26 - Math.sin(t * 6) * 2;
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.roundRect(lx - 17, by - 16, 34, 30, 12); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx - 5, by + 13); ctx.lineTo(lx, by + 21); ctx.lineTo(lx + 5, by + 13); ctx.fill();
        drawIcon(ctx, EMOTE_ICONS[p.emote] || 'e_laugh', lx, by - 1, 26, t);
      }
    }
    if (v.meArrow) {
      const { x, y } = v.meArrow;
      const a = y * TS - TS * 1.2 - Math.abs(Math.sin(t * 6)) * 8;
      ctx.fillStyle = '#ffd43b'; ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x * TS - 10, a - 12); ctx.lineTo(x * TS + 10, a - 12); ctx.lineTo(x * TS, a); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = "14px 'Lilita One', sans-serif"; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = 3;
      ctx.strokeText(t('¡TÚ!'), x * TS, a - 17); ctx.fillText(t('¡TÚ!'), x * TS, a - 17);
    }
    if (v.sudden) {
      ctx.fillStyle = `rgba(255,0,60,${0.06 + Math.sin(t * 4) * 0.04})`;
      ctx.fillRect(0, 0, this.W * TS, this.H * TS);
    }
    if (v.dark) this.drawDarkness(ctx, v, t);
  }

  // Apagón: todo a oscuras salvo un círculo de luz alrededor de ti, las explosiones y las mechas
  drawDarkness(ctx, v, t) {
    const c = this.darkCv || (this.darkCv = document.createElement('canvas'));
    const k = this.scale * this.dpr;
    if (c.width !== this.cv.width || c.height !== this.cv.height) { c.width = this.cv.width; c.height = this.cv.height; }
    const d = c.getContext('2d');
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, c.width, c.height);
    d.fillStyle = 'rgba(6,4,18,0.94)';
    d.fillRect(0, 0, c.width, c.height);
    d.setTransform(k, 0, 0, k, 0, 0);
    d.globalCompositeOperation = 'destination-out';
    const light = (x, y, r) => {
      const g = d.createRadialGradient(x * TS, y * TS, r * TS * 0.25, x * TS, y * TS, r * TS);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(x * TS, y * TS, r * TS, 0, 7); d.fill();
    };
    const me = v.players.find((p) => p.me);
    if (me) light(me.x, me.y, 2.9 + Math.sin(t * 3) * 0.08);
    for (const b of v.bombs) light(b.x, b.y, 0.9);
    for (const bl of v.blasts) light(bl.x + 0.5, bl.y + 0.5, 3.2);
    for (const s of v.shadows) light(s.x + 0.5, s.y + 0.5, 0.9);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  }

  drawConveyor(ctx, px, py, f, t) {
    ctx.fillStyle = '#2b2f36'; ctx.fillRect(px + 2, py + 2, TS - 4, TS - 4);
    ctx.save();
    ctx.beginPath(); ctx.rect(px + 4, py + 4, TS - 8, TS - 8); ctx.clip();
    ctx.translate(px + TS / 2, py + TS / 2);
    ctx.rotate({ [F_CONV_U]: -Math.PI / 2, [F_CONV_R]: 0, [F_CONV_D]: Math.PI / 2, [F_CONV_L]: Math.PI }[f]);
    const off = (t * 34) % 16;
    ctx.strokeStyle = '#fcc419'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let k = -3; k < 3; k++) {
      const x = k * 16 + off;
      ctx.beginPath(); ctx.moveTo(x - 4, -9); ctx.lineTo(x + 3, 0); ctx.lineTo(x - 4, 9); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#495057'; ctx.fillRect(px + 2, py + 2, TS - 4, 2); ctx.fillRect(px + 2, py + TS - 4, TS - 4, 2);
  }

  drawPortal(ctx, cx, cy, col, t) {
    ctx.save();
    ctx.translate(cx, cy);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, TS * 0.45);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, TS * 0.45, 0, 7); ctx.fill();
    ctx.strokeStyle = shade(col.length === 7 ? col : '#e599f7', -0.3); ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath(); ctx.arc(0, 0, TS * (0.18 + k * 0.08), t * (3 - k) + k * 2, t * (3 - k) + k * 2 + 3.5); ctx.stroke();
    }
    ctx.restore();
  }

  drawVent(ctx, cx, cy, warn, t) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#1a0a08'; ctx.beginPath(); ctx.ellipse(0, 2, TS * 0.4, TS * 0.32, 0, 0, 7); ctx.fill();
    const glow = warn ? 0.6 + Math.sin(t * 25) * 0.4 : 0.35 + Math.sin(t * 2) * 0.1;
    const g = ctx.createRadialGradient(0, 2, 1, 0, 2, TS * 0.32);
    g.addColorStop(0, `rgba(255,220,120,${glow})`); g.addColorStop(0.5, `rgba(255,80,0,${glow})`); g.addColorStop(1, 'rgba(120,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 2, TS * 0.32, TS * 0.25, 0, 0, 7); ctx.fill();
    if (warn) {
      ctx.strokeStyle = `rgba(255,80,0,${0.5 + Math.sin(t * 25) * 0.4})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, TS * 0.46 + Math.sin(t * 25) * 2, 0, 7); ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const ph = (t * 2 + k / 3) % 1;
        ctx.fillStyle = `rgba(255,${120 + k * 40},0,${1 - ph})`;
        ctx.beginPath(); ctx.arc((k - 1) * 8, -ph * 20, 3 - ph * 2, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }

  drawBush(ctx, cx, cy, t, shake) {
    ctx.save();
    ctx.translate(cx, cy + TS * 0.4);
    // Hierba alta: briznas que se mecen (y tiemblan si alguien se mueve dentro)
    const sway = Math.sin(t * 1.8 + cx * 0.1) * 0.12 + Math.sin(t * 30) * shake * 0.25;
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath(); ctx.ellipse(0, -2, TS * 0.46, TS * 0.12, 0, 0, 7); ctx.fill();
    const cols = ['#9ccc3d', '#7cb82f', '#5c9e28', '#b5dc4f'];
    for (let k = 0; k < 13; k++) {
      const bx = -TS * 0.44 + (k / 12) * TS * 0.88;
      const h = TS * (0.62 + ((k * 37) % 7) / 22);
      const lean = sway + (k - 6) * 0.04;
      ctx.fillStyle = cols[k % cols.length];
      ctx.beginPath();
      ctx.moveTo(bx - 5, 0);
      ctx.quadraticCurveTo(bx + lean * h * 0.5, -h * 0.55, bx + lean * h, -h);
      ctx.quadraticCurveTo(bx + lean * h * 0.4 + 2, -h * 0.5, bx + 5, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  drawGrave(ctx, cx, cy, state, t) {
    ctx.save();
    const sh = state === 1 ? Math.sin(t * 50) * 2 : 0;
    ctx.translate(cx + sh, cy);
    ctx.fillStyle = '#4a3423'; ctx.beginPath(); ctx.ellipse(0, 6, TS * 0.38, TS * 0.22, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6b4b31'; ctx.beginPath(); ctx.ellipse(0, 3, TS * 0.32, TS * 0.16, 0, 0, 7); ctx.fill();
    for (const [x, y] of [[-8, 2], [6, 5], [0, -1]]) { ctx.fillStyle = '#3b2a1c'; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
    if (state === 1) {
      const g = ctx.createRadialGradient(0, 3, 2, 0, 3, TS * 0.5);
      g.addColorStop(0, `rgba(140,255,120,${0.5 + Math.sin(t * 20) * 0.2})`); g.addColorStop(1, 'rgba(140,255,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 3, TS * 0.5, 0, 7); ctx.fill();
    }
    ctx.restore();
    if (state === 2) this.drawHand(ctx, cx, cy + 6, t, 1);
  }

  // Mano de zombi saliendo del suelo
  drawHand(ctx, x, y, t, k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    const w = Math.sin(t * 12) * 0.12;
    ctx.rotate(w);
    ctx.fillStyle = '#7bbf5c'; ctx.strokeStyle = '#2f5a22'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-7, -14, 14, 16, 4); ctx.fill(); ctx.stroke();
    for (const [fx, h] of [[-7, 12], [-2.5, 15], [2, 14], [6, 10]]) { ctx.beginPath(); ctx.roundRect(fx - 2, -14 - h, 4.5, h + 2, 2); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.roundRect(-12, -12, 5, 9, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c4033'; ctx.fillRect(-9, -2, 18, 5);
    ctx.restore();
  }

  drawFog(ctx, t) {
    ctx.save();
    for (let k = 0; k < 7; k++) {
      const span = this.W * TS + 300;
      const x = ((t * (10 + k * 4) + k * 260) % span) - 150;
      const y = ((k * 137) % (this.H * TS)) + Math.sin(t * 0.4 + k) * 20;
      const r = TS * (2.2 + (k % 3));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(210,220,240,0.16)'); g.addColorStop(1, 'rgba(210,220,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  drawBlast(ctx, bl, t) {
    const age = (t - bl.t0) / FLAME_TIME;
    if (age < 0 || age > 1) return;
    // sube rápido y se apaga con suavidad
    const env = age < 0.12 ? age / 0.12 : 1 - Math.pow((age - 0.12) / 0.88, 1.7);
    const cols = bl.cols || FLAME_STYLES[bl.style] || FLAME_STYLES.normal;
    const cx = bl.x * TS + TS / 2, cy = bl.y * TS + TS / 2;
    const big = bl.style === 'mega' ? 1.25 : 1;

    // 1) destello y onda expansiva
    if (age < 0.4) {
      const k = age / 0.4;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, cy, TS * (0.35 + k * 0.7) * big, 0, 7); ctx.fill();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = cols[1]; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(cx, cy, TS * (0.5 + k * 1.6) * big, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 2) brazos: capa continua + bolas de fuego por casilla que palpitan
    const colFor = (li, i) => (bl.rainbow ? `hsl(${(i * 47 + t * 400) % 360} ${[90, 95, 100][li]}% ${[50, 62, 88][li]}%)` : cols[li]);
    const layers = [1, 0.66, 0.34];
    layers.forEach((lw, li) => {
      const th = TS * 0.8 * env * lw * big;
      ctx.fillStyle = colFor(li, 0);
      if (li === 0) { ctx.shadowColor = cols[1]; ctx.shadowBlur = 16; }
      const pad = TS * 0.1;
      ctx.beginPath();
      ctx.roundRect(bl.minX * TS + pad, cy - th / 2, (bl.maxX - bl.minX + 1) * TS - pad * 2, th, th / 2);
      ctx.roundRect(cx - th / 2, bl.minY * TS + pad, th, (bl.maxY - bl.minY + 1) * TS - pad * 2, th / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      (bl.cells || []).forEach(([x, y], i) => {
        const tip = (x === bl.minX || x === bl.maxX) && y === bl.y && x !== bl.x || (y === bl.minY || y === bl.maxY) && x === bl.x && y !== bl.y;
        const wob = 1 + Math.sin(t * 38 + i * 1.9 + li * 2) * 0.16;
        const r = th * (tip ? 0.72 : 0.6) * wob;
        ctx.fillStyle = colFor(li, i);
        ctx.beginPath(); ctx.arc(x * TS + TS / 2, y * TS + TS / 2, r, 0, 7); ctx.fill();
      });
      // centro más grande
      ctx.fillStyle = colFor(li, 0);
      ctx.beginPath(); ctx.arc(cx, cy, th * 0.75 * (1 + Math.sin(t * 30) * 0.08), 0, 7); ctx.fill();
    });

    // 3) remolinos en las puntas al final
    if (age > 0.45) {
      ctx.globalAlpha = (1 - age) * 1.4;
      ctx.strokeStyle = cols[2]; ctx.lineWidth = 2;
      for (const [x, y] of [[bl.minX, bl.y], [bl.maxX, bl.y], [bl.x, bl.minY], [bl.x, bl.maxY]]) {
        if (x === bl.x && y === bl.y) continue;
        ctx.beginPath(); ctx.arc(x * TS + TS / 2, y * TS + TS / 2, TS * 0.25 * (age + 0.3), t * 9, t * 9 + 4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  drawParticle(ctx, p) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = p.type === 'text' ? Math.min(1, a * 2) : a;
    if (p.type === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, p.size * (1.6 - a), 0, 7); ctx.fill();
    } else if (p.type === 'text') {
      ctx.font = `${p.size + 1}px 'Lilita One', sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,20,35,.85)'; ctx.strokeText(p.text, p.x * TS, p.y * TS);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x * TS + (p.icon ? p.size * 0.6 : 0), p.y * TS);
      if (p.icon) {
        const w = ctx.measureText(p.text).width;
        drawIcon(ctx, p.icon, p.x * TS - w / 2 - p.size * 0.15 + (p.text ? 0 : p.size * 0.6), p.y * TS - p.size * 0.35, p.size * 1.45, p.life);
      }
    } else if (p.type === 'icon') {
      drawIcon(ctx, p.icon, p.x * TS, p.y * TS, p.size, p.life);
    } else if (p.type === 'confetti') {
      ctx.save(); ctx.translate(p.x * TS, p.y * TS); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x * TS - p.size / 2, p.y * TS - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}
