// Iconos propios de BOMBAZO! dibujados con canvas en el estilo del juego:
// contorno morado oscuro grueso, colores vivos y un brillo blanco.
// La misma función sirve para el canvas del juego y para la interfaz HTML (como imagen).

const INK = '#2a1446';
const LW = 6; // grosor del contorno en el espacio de 100×100

let C; // contexto activo
const P = Math.PI;

function begin() { C.beginPath(); }
function fs(fill, stroke = true) {
  if (fill) { C.fillStyle = fill; C.fill(); }
  if (stroke) { C.strokeStyle = INK; C.lineWidth = LW; C.stroke(); }
}
function circle(x, y, r, fill, stroke = true) { begin(); C.arc(x, y, r, 0, P * 2); fs(fill, stroke); }
function ellipse(x, y, rx, ry, fill, stroke = true, rot = 0) { begin(); C.ellipse(x, y, rx, ry, rot, 0, P * 2); fs(fill, stroke); }
function rrect(x, y, w, h, r, fill, stroke = true) { begin(); C.roundRect(x, y, w, h, r); fs(fill, stroke); }
function poly(pts, fill, stroke = true) {
  begin();
  pts.forEach(([x, y], i) => (i ? C.lineTo(x, y) : C.moveTo(x, y)));
  C.closePath();
  fs(fill, stroke);
}
function path(d, fill, stroke = true) { const p = new Path2D(d); if (fill) { C.fillStyle = fill; C.fill(p); } if (stroke) { C.strokeStyle = INK; C.lineWidth = LW; C.stroke(p); } }
function line(pts, color = INK, w = LW) {
  begin();
  pts.forEach(([x, y], i) => (i ? C.lineTo(x, y) : C.moveTo(x, y)));
  C.strokeStyle = color; C.lineWidth = w; C.stroke();
}
// trazo grueso con contorno (flechas, mechas)
function fatLine(pts, color, w = 10) { line(pts, INK, w + LW * 1.4); line(pts, color, w); }
function gloss(x, y, rx, ry, a = 0.6) { ellipse(x, y, rx, ry, `rgba(255,255,255,${a})`, false, -0.5); }
function grad(x0, y0, x1, y1, stops) {
  const g = C.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function rgrad(x, y, r, stops) {
  const g = C.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function star(x, y, r1, r2, n, fill, rot = -P / 2, stroke = true) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1; const a = rot + (i * P) / n; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  poly(pts, fill, stroke);
}
function text(s, x, y, size, fill) {
  C.font = `${size}px 'Lilita One', 'Arial Rounded MT Bold', system-ui, sans-serif`;
  C.textAlign = 'center'; C.textBaseline = 'middle';
  C.lineJoin = 'round';
  C.strokeStyle = INK; C.lineWidth = LW; C.strokeText(s, x, y);
  C.fillStyle = fill; C.fillText(s, x, y);
}
function eyes(x1, x2, y, r = 6) { circle(x1, y, r, INK, false); circle(x2, y, r, INK, false); circle(x1 - 2, y - 2, r * 0.35, '#fff', false); circle(x2 - 2, y - 2, r * 0.35, '#fff', false); }

// ---------------- Piezas reutilizables ----------------
function bombBody(x, y, r, colA, colB, t) {
  rrect(x - r * 0.32, y - r - 9, r * 0.64, 13, 3, '#8f8fb0');
  begin(); C.moveTo(x, y - r - 9); C.quadraticCurveTo(x + r * 0.35, y - r - 26, x + r * 0.62, y - r - 24);
  C.strokeStyle = INK; C.lineWidth = 9; C.stroke(); C.strokeStyle = '#d6a96a'; C.lineWidth = 4; C.stroke();
  circle(x, y, r, rgrad(x, y, r, [colA, colB]));
  gloss(x - r * 0.38, y - r * 0.38, r * 0.3, r * 0.18);
  const sp = 1 + Math.sin(t * 20) * 0.15;
  star(x + r * 0.66, y - r - 25, 11 * sp, 4.5, 6, '#ffd43b', t * 3, false);
  circle(x + r * 0.66, y - r - 25, 3.5, '#fff', false);
}

function flame(x, y, s, cols = ['#ff7a1a', '#ffd43b', '#fff6d0'], stroke = true) {
  const f = (k, col, st) => {
    C.save(); C.translate(x, y + (1 - k) * 18 * s); C.scale(s * k, s * k);
    path('M0,-46 C14,-30 34,-14 32,10 C30,32 14,44 0,44 C-14,44 -30,32 -32,10 C-33,-6 -22,-14 -14,-30 C-10,-18 -4,-16 0,-46 Z', col, st);
    C.restore();
  };
  f(1, cols[0], stroke); f(0.68, cols[1], false); f(0.36, cols[2], false);
}

function face(col, x = 0, y = 2, r = 42) {
  circle(x, y, r, rgrad(x, y, r, [shadeHex(col, 0.35), col, shadeHex(col, -0.15)]));
  gloss(x - r * 0.42, y - r * 0.48, r * 0.24, r * 0.14);
}

function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; } else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function heart(x, y, s, fill) {
  C.save(); C.translate(x, y); C.scale(s, s);
  path('M0,40 C-10,30 -44,10 -44,-12 C-44,-30 -30,-40 -18,-40 C-8,-40 -2,-33 0,-28 C2,-33 8,-40 18,-40 C30,-40 44,-30 44,-12 C44,10 10,30 0,40 Z', fill);
  gloss(-24, -22, 9, 6);
  C.restore();
}

function ghostShape(x, y, s, fill, t) {
  C.save(); C.translate(x, y + Math.sin(t * 3) * 2); C.scale(s, s);
  begin();
  C.moveTo(-34, 40); C.lineTo(-34, -8); C.arc(0, -8, 34, P, 0); C.lineTo(34, 40);
  for (let i = 0; i < 4; i++) { const x1 = 34 - (i + 0.5) * 17, x2 = 34 - (i + 1) * 17; C.quadraticCurveTo(x1, 52 + Math.sin(t * 6 + i) * 3, x2, 40); }
  C.closePath(); fs(fill);
  ellipse(-12, -6, 6, 9, INK, false); ellipse(12, -6, 6, 9, INK, false);
  ellipse(0, 14, 6, 7, INK, false);
  gloss(-18, -26, 8, 5);
  C.restore();
}

function crownShape(x, y, s) {
  C.save(); C.translate(x, y); C.scale(s, s);
  poly([[-40, 26], [-44, -22], [-20, 2], [0, -34], [20, 2], [44, -22], [40, 26]], grad(0, -34, 0, 26, ['#fff3bf', '#ffd43b', '#f59f00']));
  rrect(-40, 18, 80, 14, 4, '#f59f00');
  circle(0, 4, 7, '#ff5c8a'); circle(-24, 10, 5, '#4dabf7'); circle(24, 10, 5, '#51cf66');
  circle(-44, -24, 5, '#fff3bf'); circle(0, -36, 5, '#fff3bf'); circle(44, -24, 5, '#fff3bf');
  C.restore();
}

function speaker() {
  poly([[-40, -14], [-22, -14], [0, -34], [0, 34], [-22, 14], [-40, 14]], '#e9e2ff');
}

// ---------------- Catálogo ----------------
const ICONS = {
  // Objetos
  bomb: (t) => bombBody(-4, 10, 32, '#6b6b8f', '#1c1c2b', t),
  fire: () => flame(0, 2, 1.02),
  speed: () => {
    line([[-46, -8], [-30, -8]], '#74c0fc', 6); line([[-48, 6], [-34, 6]], '#74c0fc', 6);
    path('M-30,18 L-30,-6 C-30,-18 -16,-22 -8,-14 L8,-2 C22,2 38,6 42,16 L42,24 L-30,24 Z', grad(0, -20, 0, 24, ['#74c0fc', '#1c7ed6']));
    rrect(-34, 20, 80, 12, 5, '#fff');
    line([[-4, -8], [4, -14]], '#fff', 4); line([[4, -2], [12, -8]], '#fff', 4);
    path('M-26,-14 C-40,-30 -30,-44 -16,-40 C-20,-32 -16,-26 -10,-22 Z', '#fff');
    path('M-20,-22 C-40,-34 -40,-20 -30,-14 Z', '#e9ecef');
  },
  kick: () => {
    path('M-24,-42 L6,-42 L6,4 L32,10 C44,13 44,30 34,32 L-24,32 Z', grad(0, -42, 0, 32, ['#b197fc', '#7048e8']));
    rrect(-28, 26, 66, 12, 5, '#3b2a6a');
    line([[-24, -26], [6, -26]], '#e5dbff', 4);
    star(42, -8, 14, 6, 6, '#ffd43b', 0.2);
  },
  pierce: () => {
    C.save(); C.rotate(-P / 4);
    for (const [w, col, len] of [[24, '#ff922b', 52], [14, '#ffd43b', 46], [6, '#fff3bf', 38]]) {
      C.beginPath(); C.moveTo(-len, 0); C.quadraticCurveTo(-10, -w, 8, -w * 0.7); C.lineTo(8, w * 0.7); C.quadraticCurveTo(-10, w, -len, 0);
      C.fillStyle = col; C.fill();
    }
    C.restore();
    circle(18, -18, 18, rgrad(18, -18, 18, ['#ffc9de', '#ff5c8a', '#c2255c']));
    gloss(12, -24, 6, 4);
  },
  shield: () => {
    path('M0,-44 L38,-32 C38,4 26,30 0,46 C-26,30 -38,4 -38,-32 Z', grad(0, -44, 0, 46, ['#63e6be', '#0ca678']));
    path('M0,-30 L26,-22 C26,2 18,20 0,32 Z', 'rgba(255,255,255,.35)', false);
    star(0, 2, 15, 7, 5, '#fff3bf');
  },
  remote: (t) => {
    line([[16, -10], [26, -40]], INK, 8); line([[16, -10], [26, -40]], '#adb5bd', 3);
    circle(26, -42, 7, Math.sin(t * 8) > 0 ? '#ff2d55' : '#c92a2a');
    for (const r of [14, 24]) { begin(); C.arc(26, -42, r, -P * 0.85, -P * 0.15); C.strokeStyle = 'rgba(255,255,255,.75)'; C.lineWidth = 4; C.stroke(); }
    rrect(-32, -12, 60, 52, 12, grad(0, -12, 0, 40, ['#5c7cfa', '#364fc7']));
    circle(-2, 14, 15, rgrad(-2, 14, 15, ['#ffa8a8', '#f03e3e', '#a51111']));
    gloss(-7, 8, 5, 3);
  },
  banana: () => {
    path('M-40,-18 C-34,26 22,42 42,4 C44,0 38,-2 36,2 C20,22 -16,16 -30,-22 Z', grad(-40, -20, 40, 30, ['#fff3a3', '#ffd43b', '#f59f00']));
    circle(-36, -22, 5, '#7a5200'); circle(41, 2, 4, '#7a5200', false);
    line([[-22, -4], [4, 14]], 'rgba(255,255,255,.7)', 4);
  },
  mega: (t) => {
    star(0, 6, 48, 34, 10, '#ffd43b', t);
    circle(0, 8, 30, rgrad(0, 8, 30, ['#ff8787', '#c92a2a', '#5c0a0a']));
    gloss(-11, -4, 9, 5);
    text('M', 0, 10, 34, '#fff');
  },
  skull: () => {
    circle(0, 0, 46, 'rgba(204,93,232,.35)', false);
    path('M-30,4 C-34,-30 -14,-38 0,-38 C14,-38 34,-30 30,4 C28,14 22,16 20,22 L20,32 L-20,32 L-20,22 C-22,16 -28,14 -30,4 Z', '#f8f0ff');
    ellipse(-12, -4, 9, 10, INK, false); ellipse(12, -4, 9, 10, INK, false);
    poly([[0, 8], [-5, 16], [5, 16]], INK, false);
    for (const x of [-10, 0, 10]) line([[x, 24], [x, 32]], INK, 4);
  },
  glove: () => {
    rrect(-30, 14, 52, 26, 8, '#c2410c');
    path('M-28,16 L-28,-14 C-28,-22 -18,-22 -18,-14 L-18,-30 C-18,-38 -6,-38 -6,-30 L-6,-36 C-6,-44 6,-44 6,-36 L6,-30 C6,-38 18,-38 18,-30 L18,4 C24,-6 36,-4 32,8 L20,22 Z', grad(0, -44, 0, 22, ['#ffa94d', '#e8590c']));
    line([[-18, -14], [-18, 2]], 'rgba(0,0,0,.25)', 3); line([[-6, -26], [-6, 2]], 'rgba(0,0,0,.25)', 3); line([[6, -26], [6, 2]], 'rgba(0,0,0,.25)', 3);
    gloss(-20, -16, 4, 8);
    star(36, -30, 10, 4, 5, '#ffd43b', 0.3);
  },
  potato: (t) => {
    const sh = Math.sin(t * 30) * 2;
    ellipse(sh, 6, 38, 30, rgrad(sh, 6, 38, ['#f2c48d', '#c98b4b', '#8d5a2b']), true, -0.25);
    for (const [x, y] of [[-14, -4], [10, 14], [16, -8], [-6, 18]]) circle(x + sh, y, 3, '#7a4a1f', false);
    for (let k = 0; k < 3; k++) { const ph = (t * 1.4 + k / 3) % 1; begin(); C.moveTo(-14 + k * 14, -24 - ph * 18); C.quadraticCurveTo(-8 + k * 14, -30 - ph * 18, -14 + k * 14, -36 - ph * 18); C.strokeStyle = `rgba(255,120,60,${1 - ph})`; C.lineWidth = 4; C.stroke(); }
    gloss(-12 + sh, -6, 9, 5);
  },
  butter: () => {
    path('M-40,10 L-8,-14 L40,-6 L40,14 L8,38 L-40,30 Z', '#ffe066');
    path('M-40,10 L-8,-14 L40,-6 L8,18 Z', '#fff3a3');
    line([[8, 18], [8, 38]], INK, 4);
    ellipse(-18, 40, 14, 4, 'rgba(255,224,102,.6)', false);
    gloss(-4, -4, 10, 4);
  },
  ship: () => {
    line([[0, -44], [0, 14]], INK, 6);
    path('M4,-40 C28,-30 30,-6 4,4 Z', '#f8f0ff');
    path('M-4,-34 C-22,-24 -22,-6 -4,0 Z', '#ff8787');
    path('M-44,12 L44,12 L34,36 L-34,36 Z', grad(0, 12, 0, 36, ['#c47a3d', '#7a4a1f']));
    for (const x of [-20, 0, 20]) circle(x, 24, 3.5, INK, false);
    line([[-46, 42], [46, 42]], '#74c0fc', 5);
  },
  roulette: (t) => {
    circle(0, 0, 42, '#2a1446');
    for (let k = 0; k < 8; k++) {
      begin(); C.moveTo(0, 0); C.arc(0, 0, 38, t + (k * P) / 4, t + ((k + 1) * P) / 4); C.closePath();
      C.fillStyle = ['#ff5c5c', '#ffd43b', '#4dabf7', '#51cf66'][k % 4]; C.fill();
    }
    circle(0, 0, 10, '#fff');
    poly([[0, -50], [-8, -36], [8, -36]], '#fff');
  },
  moon: () => {
    path('M10,-42 C-20,-40 -38,-16 -34,10 C-30,34 -4,48 22,40 C-2,32 -14,10 -8,-12 C-4,-28 6,-38 10,-42 Z', grad(0, -42, 0, 42, ['#fff3bf', '#ffd43b']));
    star(26, -20, 8, 3, 4, '#fff3bf', 0, false); star(32, 8, 5, 2, 4, '#fff3bf', 0, false);
  },
  flag: () => {
    line([[-26, -42], [-26, 44]], INK, 8); line([[-26, -42], [-26, 44]], '#adb5bd', 3);
    path('M-24,-40 C-4,-48 10,-30 34,-38 L34,6 C10,14 -4,-4 -24,4 Z', grad(-24, 0, 34, 0, ['#ff8787', '#e03131']));
  },
  // Señuelo: un Frijolito de juguete con antifaz y llave de cuerda
  decoy: (t) => {
    const k = Math.sin(t * 6) * 0.25;
    C.save(); C.translate(32, 4); C.rotate(k);
    rrect(-4, -4, 14, 8, 3, '#adb5bd');
    ellipse(14, -6, 7, 9, '#dee2e6'); ellipse(14, 6, 7, 9, '#dee2e6');
    C.restore();
    ellipse(-12, 40, 9, 5, '#7048e8'); ellipse(10, 40, 9, 5, '#7048e8');
    ellipse(0, 4, 32, 36, rgrad(0, 4, 36, ['#e5dbff', '#b197fc', '#7048e8']));
    gloss(-14, -16, 8, 5);
    path('M-28,-10 C-18,-18 -6,-14 0,-8 C6,-14 18,-18 28,-10 C28,2 18,6 8,2 C4,0 -4,0 -8,2 C-18,6 -28,2 -28,-10 Z', '#2a1446', false);
    circle(-13, -6, 4, '#fff', false); circle(13, -6, 4, '#fff', false);
    begin(); C.arc(0, 14, 9, P * 0.15, P * 0.85); C.strokeStyle = INK; C.lineWidth = 4; C.stroke();
  },
  // Imán de herradura con líneas de atracción
  magnet: () => {
    for (const r of [44, 36]) { begin(); C.arc(0, 6, r, P * 1.15, P * 1.85); C.strokeStyle = 'rgba(255,255,255,.55)'; C.lineWidth = 3; C.stroke(); }
    begin(); C.arc(0, 4, 26, P, 0, true); C.strokeStyle = INK; C.lineWidth = 30; C.stroke();
    begin(); C.arc(0, 4, 26, P, 0, true); C.strokeStyle = '#f03e3e'; C.lineWidth = 20; C.stroke();
    rrect(-36, -30, 20, 24, 3, '#e9ecef'); rrect(16, -30, 20, 24, 3, '#e9ecef');
    rrect(-36, -6, 20, 10, 2, '#e03131'); rrect(16, -6, 20, 10, 2, '#e03131');
    gloss(-18, 18, 8, 4, 0.45);
  },
  // Mano de zombi saliendo de la tierra
  zombie: (t) => {
    ellipse(0, 34, 40, 12, '#6b4b31');
    C.save(); C.rotate(Math.sin(t * 8) * 0.08);
    for (const [x, h] of [[-18, 26], [-6, 34], [6, 32], [17, 24]]) rrect(x - 6, 2 - h, 12, h + 8, 6, '#8ce99a');
    rrect(-24, -4, 46, 36, 12, '#8ce99a');
    path('M-30,10 C-40,0 -34,-12 -24,-6 L-22,6 Z', '#8ce99a');
    rrect(-26, 22, 50, 10, 3, '#5c4033');
    C.restore();
  },
  // Lápida con cruz
  tomb: () => {
    ellipse(0, 40, 40, 8, '#4c7a46');
    path('M-28,40 L-28,-14 C-28,-38 28,-38 28,-14 L28,40 Z', grad(-28, 0, 28, 0, ['#a8a8bb', '#e0e0ea', '#9a9aae']));
    fatLine([[0, -24], [0, 14]], '#6c6c84', 5); fatLine([[-12, -10], [12, -10]], '#6c6c84', 5);
    for (const x of [-22, -10, 2, 14]) poly([[x, 40], [x + 4, 30], [x + 8, 40]], '#69a35f', false);
  },
  gift: () => {
    rrect(-34, -8, 68, 48, 6, grad(0, -8, 0, 40, ['#ff8787', '#e03131']));
    rrect(-40, -22, 80, 18, 5, '#f03e3e');
    rrect(-8, -22, 16, 62, 2, '#ffd43b');
    path('M0,-22 C-24,-48 -38,-24 -10,-22 Z', '#ffd43b'); path('M0,-22 C24,-48 38,-24 10,-22 Z', '#ffd43b');
  },

  // Maldiciones
  reverse: () => {
    begin(); C.arc(0, 0, 28, P * 0.15, P * 0.95); C.strokeStyle = INK; C.lineWidth = 20; C.stroke(); C.strokeStyle = '#ff922b'; C.lineWidth = 11; C.stroke();
    begin(); C.arc(0, 0, 28, P * 1.15, P * 1.95); C.strokeStyle = INK; C.lineWidth = 20; C.stroke(); C.strokeStyle = '#4dabf7'; C.lineWidth = 11; C.stroke();
    poly([[-38, -6], [-14, -6], [-26, 14]], '#ff922b');
    poly([[38, 6], [14, 6], [26, -14]], '#4dabf7');
  },
  slow: () => {
    path('M-44,30 C-44,18 -30,16 -12,16 L30,16 C40,16 44,24 44,30 Z', '#b2f2bb');
    line([[34, 16], [30, -10]], INK, 5); line([[42, 16], [44, -8]], INK, 5);
    circle(30, -12, 5, '#fff'); circle(44, -10, 5, '#fff');
    circle(-4, -4, 26, rgrad(-4, -4, 26, ['#ffd8a8', '#e8a33d', '#a8650d']));
    begin(); for (let a = 0; a < P * 4; a += 0.2) { const r = 3 + a * 3.2; C.lineTo(-4 + Math.cos(a) * r, -4 + Math.sin(a) * r); }
    C.strokeStyle = INK; C.lineWidth = 4; C.stroke();
  },
  diarrhea: (t) => {
    for (let k = 0; k < 3; k++) { begin(); C.moveTo(-26 + k * 22, 2); for (let y = 0; y > -40; y -= 4) C.lineTo(-26 + k * 22 + Math.sin(y * 0.25 + t * 6 + k) * 5, y - 8); C.strokeStyle = '#94d82d'; C.lineWidth = 6; C.stroke(); }
    bombBody(0, 18, 24, '#6b6b8f', '#1c1c2b', t);
  },
  tiny: () => {
    flame(0, 10, 0.55);
    poly([[-48, 10], [-28, -2], [-28, 22]], '#e599f7');
    poly([[48, 10], [28, -2], [28, 22]], '#e599f7');
  },
  hyper: () => poly([[10, -46], [-26, 6], [-2, 6], [-12, 46], [28, -8], [4, -8]], grad(0, -46, 0, 46, ['#fff3bf', '#ffd43b', '#f59f00'])),
  nobomb: (t) => {
    bombBody(-2, 8, 26, '#6b6b8f', '#1c1c2b', t);
    begin(); C.arc(0, 0, 40, 0, P * 2); C.strokeStyle = INK; C.lineWidth = 16; C.stroke(); C.strokeStyle = '#ff4d4d'; C.lineWidth = 9; C.stroke();
    fatLine([[-28, -28], [28, 28]], '#ff4d4d', 9);
  },

  // Emotes
  e_laugh: () => {
    face('#ffd43b');
    for (const x of [-15, 15]) { begin(); C.arc(x, -8, 9, P * 1.1, P * 1.9); C.strokeStyle = INK; C.lineWidth = 5; C.stroke(); }
    path('M-24,8 L24,8 C22,32 -22,32 -24,8 Z', '#7a1f3d');
    path('M-14,20 C-6,14 6,14 14,20 C8,28 -8,28 -14,20 Z', '#ff8fab', false);
    ellipse(-36, 2, 6, 10, '#74c0fc', true, 0.3); ellipse(36, 2, 6, 10, '#74c0fc', true, -0.3);
  },
  e_angry: () => {
    face('#ff6b6b');
    fatLine([[-26, -20], [-8, -10]], INK, 1); fatLine([[26, -20], [8, -10]], INK, 1);
    eyes(-14, 14, -2, 6);
    begin(); C.arc(0, 26, 12, P * 1.15, P * 1.85); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
    for (const s of [-1, 1]) { circle(s * 40, -36, 7, '#e9ecef'); circle(s * 46, -46, 5, '#e9ecef'); }
  },
  e_wave: (t) => {
    const a = Math.sin(t * 6) * 0.15;
    C.save(); C.rotate(a);
    for (const [x, h] of [[-24, 30], [-10, 40], [4, 42], [18, 36]]) rrect(x - 6, -h + 4, 13, h, 7, '#ffc078');
    path('M-34,6 C-38,-6 -28,-10 -22,0 L-20,4 Z', '#ffc078');
    rrect(-30, -6, 56, 44, 16, '#ffc078');
    gloss(-16, 4, 8, 5, 0.4);
    C.restore();
    for (const r of [44, 52]) { begin(); C.arc(0, 0, r, -P * 0.25, -P * 0.05); C.strokeStyle = '#fff'; C.lineWidth = 4; C.stroke(); }
  },
  e_poop: () => {
    ellipse(0, 28, 38, 14, '#8d5524'); ellipse(0, 10, 30, 13, '#a0612c'); ellipse(0, -6, 22, 11, '#b87333');
    path('M-6,-14 C-4,-30 10,-34 8,-44 C20,-34 14,-18 6,-14 Z', '#b87333');
    eyes(-11, 11, 10, 5);
    begin(); C.arc(0, 22, 8, P * 0.15, P * 0.85); C.strokeStyle = INK; C.lineWidth = 4; C.stroke();
  },
  e_scared: () => {
    face('#a5d8ff');
    circle(-15, -6, 11, '#fff'); circle(15, -6, 11, '#fff');
    circle(-15, -6, 3.5, INK, false); circle(15, -6, 3.5, INK, false);
    ellipse(0, 24, 9, 12, '#3b0a45');
    path('M30,-34 C40,-20 44,-12 36,-8 C28,-8 28,-20 30,-34 Z', '#74c0fc');
  },
  e_silly: () => {
    face('#ffd43b');
    circle(-14, -8, 7, INK, false);
    begin(); C.arc(15, -8, 8, P * 1.1, P * 1.9); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
    begin(); C.arc(0, 10, 18, P * 0.1, P * 0.9); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
    path('M-6,24 L10,24 C12,40 -8,40 -6,24 Z', '#ff8fab');
    line([[2, 26], [2, 34]], '#e64980', 3);
  },
  e_heart: () => heart(0, 4, 1, grad(0, -40, 0, 40, ['#ffa8c5', '#ff5c8a', '#d6336c'])),
  e_crown: () => crownShape(0, 4, 1),

  // Caras de dificultad
  face_calm: () => {
    face('#8ce99a');
    for (const x of [-14, 14]) { begin(); C.arc(x, -4, 8, P * 0.15, P * 0.85); C.strokeStyle = INK; C.lineWidth = 5; C.stroke(); }
    begin(); C.arc(0, 14, 12, P * 0.2, P * 0.8); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
  },
  face_smile: () => {
    face('#ffd43b'); eyes(-14, 14, -6, 6);
    begin(); C.arc(0, 8, 18, P * 0.15, P * 0.85); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
  },
  face_angry: () => ICONS.e_angry(),
  face_sad: () => {
    face('#74c0fc'); eyes(-14, 14, -6, 6);
    begin(); C.arc(0, 30, 14, P * 1.2, P * 1.8); C.strokeStyle = INK; C.lineWidth = 5; C.stroke();
  },
  face_sick: () => {
    face('#a9e34b'); eyes(-14, 14, -6, 5);
    path('M-16,16 C-8,10 0,22 8,14 C12,10 16,14 16,18', null);
  },
  nightmare: () => {
    path('M-34,-14 C-46,-30 -40,-44 -30,-46 C-30,-34 -24,-26 -18,-24 Z', '#c92a2a');
    path('M34,-14 C46,-30 40,-44 30,-46 C30,-34 24,-26 18,-24 Z', '#c92a2a');
    face('#9775fa');
    fatLine([[-26, -20], [-8, -10]], INK, 1); fatLine([[26, -20], [8, -10]], INK, 1);
    circle(-14, -2, 6, '#ffe066'); circle(14, -2, 6, '#ffe066');
    path('M-20,16 L-12,26 L-4,16 L4,26 L12,16 L20,26', null);
  },

  // Interfaz
  ghost: (t) => ghostShape(0, -2, 1, grad(0, -42, 0, 46, ['#ffffff', '#e5dbff']), t),
  trophy: () => {
    for (const s of [-1, 1]) { begin(); C.arc(s * 30, -14, 14, s > 0 ? -P / 2 : P / 2, s > 0 ? P / 2 : P * 1.5); C.strokeStyle = INK; C.lineWidth = 14; C.stroke(); C.strokeStyle = '#ffd43b'; C.lineWidth = 6; C.stroke(); }
    path('M-30,-38 L30,-38 L28,-8 C26,10 12,18 0,18 C-12,18 -26,10 -28,-8 Z', grad(0, -38, 0, 18, ['#fff3bf', '#ffd43b', '#f59f00']));
    rrect(-8, 16, 16, 14, 3, '#f59f00');
    rrect(-24, 28, 48, 14, 5, '#a0612c');
    gloss(-16, -24, 6, 10);
    star(0, -14, 11, 5, 5, '#fff3bf', -P / 2, false);
  },
  star: () => { star(0, 4, 46, 21, 5, grad(0, -42, 0, 42, ['#fff3bf', '#ffd43b', '#f59f00'])); gloss(-10, -10, 7, 5); },
  star_empty: () => star(0, 4, 46, 21, 5, 'rgba(255,255,255,.12)'),
  crown: () => crownShape(0, 4, 1),
  robot: (t) => {
    line([[0, -30], [0, -44]], INK, 5); circle(0, -44, 6, Math.sin(t * 6) > 0 ? '#ff6b6b' : '#ffd43b');
    rrect(-46, -6, 10, 22, 4, '#868e96'); rrect(36, -6, 10, 22, 4, '#868e96');
    rrect(-36, -30, 72, 64, 16, grad(0, -30, 0, 34, ['#dee2e6', '#adb5bd']));
    rrect(-24, -16, 48, 24, 10, '#2a1446', false);
    circle(-11, -4, 6, '#66d9e8', false); circle(11, -4, 6, '#66d9e8', false);
    for (const x of [-12, 0, 12]) rrect(x - 4, 16, 8, 10, 2, '#fff');
  },
  party: () => {
    poly([[-38, 40], [-10, -24], [22, 8]], grad(-38, 40, 22, -24, ['#7950f2', '#cc5de8']));
    line([[-28, 18], [-12, 30]], '#ffd43b', 5); line([[-20, 0], [2, 16]], '#ffd43b', 5);
    for (const [x, y, c] of [[14, -30, '#ff6b6b'], [34, -14, '#51cf66'], [28, -40, '#4dabf7'], [40, 6, '#ffd43b'], [-2, -42, '#ff922b']]) rrect(x - 5, y - 3, 11, 7, 2, c, false);
    for (const [x, y] of [[20, -18], [36, -30]]) circle(x, y, 4, '#fff', false);
  },
  music: () => {
    line([[-14, 24], [-14, -30], [30, -40], [30, 14]], INK, 12); line([[-14, 24], [-14, -30], [30, -40], [30, 14]], '#e599f7', 5);
    ellipse(-24, 26, 14, 11, '#cc5de8', true, -0.3); ellipse(20, 16, 14, 11, '#cc5de8', true, -0.3);
  },
  sound: () => { speaker(); for (const r of [16, 30]) { begin(); C.arc(4, 0, r, -P / 4, P / 4); C.strokeStyle = INK; C.lineWidth = 11; C.stroke(); C.strokeStyle = '#fff'; C.lineWidth = 5; C.stroke(); } },
  mute: () => { speaker(); fatLine([[14, -16], [42, 16]], '#ff6b6b', 7); fatLine([[42, -16], [14, 16]], '#ff6b6b', 7); },
  door: () => {
    rrect(-30, -44, 60, 88, 6, '#5c3a1a');
    path('M-24,-38 L20,-44 L20,44 L-24,38 Z', grad(-24, 0, 20, 0, ['#c47a3d', '#8d5524']));
    circle(10, 2, 5, '#ffd43b');
  },
  link: () => {
    C.save(); C.rotate(-P / 4);
    for (const x of [-16, 16]) { rrect(x - 22, -12, 44, 24, 12, null); C.strokeStyle = INK; C.lineWidth = 16; C.stroke(); C.strokeStyle = x < 0 ? '#74c0fc' : '#ffd43b'; C.lineWidth = 8; C.stroke(); }
    C.restore();
  },
  help: () => { circle(0, 0, 42, grad(0, -42, 0, 42, ['#74c0fc', '#1c7ed6'])); gloss(-18, -22, 9, 6); text('?', 0, 4, 56, '#fff'); },
  palette: () => {
    path('M0,-42 C30,-42 46,-20 44,2 C42,22 26,22 18,18 C8,14 2,22 6,32 C10,42 -2,46 -12,42 C-34,36 -46,18 -44,-4 C-42,-26 -24,-42 0,-42 Z', '#ffe8cc');
    for (const [x, y, c] of [[-22, -14, '#ff6b6b'], [-4, -26, '#ffd43b'], [18, -22, '#51cf66'], [26, -2, '#4dabf7'], [-26, 10, '#cc5de8']]) circle(x, y, 7, c);
  },
  rocket: (t) => {
    flame(-24, 26, 0.38 + Math.sin(t * 20) * 0.03);
    C.save(); C.rotate(P / 4);
    path('M0,-46 C16,-30 18,-6 14,18 L-14,18 C-18,-6 -16,-30 0,-46 Z', grad(-16, 0, 16, 0, ['#ffffff', '#dee2e6']));
    path('M-14,4 L-26,22 L-14,18 Z', '#ff6b6b'); path('M14,4 L26,22 L14,18 Z', '#ff6b6b');
    circle(0, -14, 8, '#74c0fc');
    C.restore();
  },
  check: () => { circle(0, 0, 42, grad(0, -42, 0, 42, ['#8ce99a', '#2f9e44'])); fatLine([[-20, 0], [-6, 16], [22, -16]], '#fff', 9); },
  hand: () => {
    for (const [x, h] of [[-24, 30], [-10, 40], [4, 42], [18, 36]]) rrect(x - 6, -h + 4, 13, h, 7, '#ffc078');
    path('M-34,6 C-40,-8 -28,-12 -22,0 L-20,4 Z', '#ffc078');
    rrect(-30, -6, 56, 44, 16, '#ffc078');
  },
  chat: () => {
    path('M-40,-30 C-40,-38 -34,-40 -28,-40 L30,-40 C38,-40 42,-36 42,-28 L42,10 C42,18 38,20 30,20 L-6,20 L-26,38 L-22,20 L-28,20 C-34,20 -40,18 -40,10 Z', '#f8f0ff');
    for (const x of [-18, 0, 18]) circle(x, -10, 5, INK, false);
  },
  swords: () => {
    for (const s of [-1, 1]) {
      C.save(); C.scale(s, 1); C.rotate(-P / 4);
      rrect(-6, -48, 12, 64, 4, grad(-6, 0, 6, 0, ['#f1f3f5', '#adb5bd']));
      rrect(-18, 14, 36, 9, 4, '#ffd43b');
      rrect(-5, 22, 10, 18, 3, '#8d5524');
      C.restore();
    }
  },
  team: () => {
    for (const [x, c] of [[-16, '#4dabf7'], [16, '#ff6b6b']]) {
      ellipse(x, 6, 24, 30, rgrad(x, 6, 30, [shadeHex(c, 0.4), c]));
      circle(x - 7, -2, 4, INK, false); circle(x + 7, -2, 4, INK, false);
      begin(); C.arc(x, 8, 7, P * 0.15, P * 0.85); C.strokeStyle = INK; C.lineWidth = 4; C.stroke();
    }
    heart(0, -36, 0.25, '#ff5c8a');
  },
  monster: () => {
    ellipse(0, 6, 44, 38, rgrad(0, 6, 44, ['#e599f7', '#9c36b5']));
    circle(-16, -10, 9, '#fff'); circle(16, -10, 9, '#fff'); circle(-14, -9, 4, INK, false); circle(18, -9, 4, INK, false);
    path('M-24,14 C-12,30 12,30 24,14 Z', '#3b0a45');
    for (const x of [-14, 0, 14]) poly([[x - 5, 15], [x + 5, 15], [x, 23]], '#fff', false);
  },
  wave: () => {
    path('M-46,20 C-30,0 -20,-36 6,-36 C26,-36 32,-18 22,-8 C14,0 4,-8 10,-16 C-8,-14 -8,20 18,20 L46,20 L46,40 L-46,40 Z', grad(0, -36, 0, 40, ['#99e9f2', '#1098ad']));
    line([[-30, 30], [30, 30]], 'rgba(255,255,255,.5)', 4);
  },
  clock: () => { circle(0, 0, 42, '#f8f0ff'); fatLine([[0, 0], [0, -26]], '#2a1446', 2); fatLine([[0, 0], [18, 8]], '#ff6b6b', 2); circle(0, 0, 5, INK, false); },
  hourglass: () => {
    rrect(-34, -44, 68, 12, 4, '#a0612c'); rrect(-34, 32, 68, 12, 4, '#a0612c');
    path('M-26,-32 L26,-32 C26,-12 6,-6 6,0 C6,6 26,12 26,32 L-26,32 C-26,12 -6,6 -6,0 C-6,-6 -26,-12 -26,-32 Z', 'rgba(220,240,255,.85)');
    path('M-16,-22 L16,-22 L0,-4 Z', '#ffd43b', false); path('M-18,30 L18,30 L0,14 Z', '#ffd43b', false);
  },
  warning: () => { path('M0,-44 C4,-44 6,-42 8,-38 L44,32 C46,38 42,42 36,42 L-36,42 C-42,42 -46,38 -44,32 L-8,-38 C-6,-42 -4,-44 0,-44 Z', grad(0, -44, 0, 42, ['#ffe066', '#fab005'])); text('!', 0, 10, 50, INK); },
  target: () => { circle(0, 0, 42, '#fff'); circle(0, 0, 30, '#ff6b6b'); circle(0, 0, 18, '#fff'); circle(0, 0, 8, '#ff6b6b'); },
  medal1: () => medal('#ffd43b', '#f59f00', '1'),
  medal2: () => medal('#e9ecef', '#adb5bd', '2'),
  medal3: () => medal('#ffc078', '#d9480f', '3'),
  lock: () => { begin(); C.arc(0, -10, 20, P, 0); C.strokeStyle = INK; C.lineWidth = 16; C.stroke(); C.strokeStyle = '#adb5bd'; C.lineWidth = 8; C.stroke(); rrect(-30, -12, 60, 50, 10, grad(0, -12, 0, 38, ['#ffe066', '#f59f00'])); circle(0, 10, 7, INK, false); },
  unlock: () => { begin(); C.arc(-20, -16, 20, P, 0); C.strokeStyle = INK; C.lineWidth = 16; C.stroke(); C.strokeStyle = '#adb5bd'; C.lineWidth = 8; C.stroke(); rrect(-20, -12, 60, 50, 10, grad(0, -12, 0, 38, ['#8ce99a', '#2f9e44'])); circle(10, 10, 7, INK, false); },
  gamepad: () => {
    path('M-30,-22 L30,-22 C44,-22 50,-6 48,14 C46,32 36,38 28,30 L18,18 L-18,18 L-28,30 C-36,38 -46,32 -48,14 C-50,-6 -44,-22 -30,-22 Z', grad(0, -22, 0, 36, ['#e9e2ff', '#9775fa']));
    rrect(-32, -6, 22, 8, 2, INK, false); rrect(-25, -13, 8, 22, 2, INK, false);
    circle(20, -8, 5, '#51cf66'); circle(30, 2, 5, '#ff6b6b'); circle(10, 2, 5, '#4dabf7'); circle(20, 12, 5, '#ffd43b');
  },
  phone: () => { rrect(-24, -44, 48, 88, 10, '#495057'); rrect(-17, -34, 34, 60, 4, '#74c0fc'); circle(0, 35, 4, '#fff', false); },
  eye: () => { path('M-46,0 C-26,-30 26,-30 46,0 C26,30 -26,30 -46,0 Z', '#fff'); circle(0, 0, 17, '#4dabf7'); circle(0, 0, 8, INK, false); circle(-5, -5, 4, '#fff', false); },
  dice: () => {
    rrect(-38, -38, 76, 76, 16, grad(0, -38, 0, 38, ['#ffffff', '#dee2e6']));
    for (const [x, y] of [[-18, -18], [18, -18], [0, 0], [-18, 18], [18, 18]]) circle(x, y, 7, x || y ? INK : '#ff6b6b', false);
  },
  tree: () => {
    rrect(-8, 8, 16, 34, 4, '#8d5524');
    circle(0, -16, 30, rgrad(0, -16, 30, ['#b2f2bb', '#51cf66', '#2b8a3e']));
    circle(-24, 0, 18, '#40c057'); circle(24, 0, 18, '#40c057');
    circle(-10, -26, 4, '#ff8fab', false); circle(14, -12, 4, '#ffe066', false);
  },
  ice: () => {
    for (let k = 0; k < 3; k++) { C.save(); C.rotate((k * P) / 3); fatLine([[0, -44], [0, 44]], '#a5d8ff', 7); for (const s of [-1, 1]) { fatLine([[0, s * 28], [12, s * 40]], '#a5d8ff', 5); fatLine([[0, s * 28], [-12, s * 40]], '#a5d8ff', 5); } C.restore(); }
    circle(0, 0, 9, '#fff');
  },
  factory: () => {
    rrect(18, -44, 16, 40, 3, '#868e96');
    path('M-44,40 L-44,-4 L-22,-18 L-22,-4 L0,-18 L0,-4 L22,-18 L22,-4 L44,-18 L44,40 Z', grad(0, -18, 0, 40, ['#ffc078', '#e8590c']));
    for (const x of [-30, -8, 14]) rrect(x, 10, 14, 12, 2, '#ffe066');
    circle(26, -52, 6, '#dee2e6', false); circle(34, -58, 8, '#dee2e6', false);
  },
  volcano: (t) => {
    path('M-46,40 L-14,-24 L14,-24 L46,40 Z', grad(0, -24, 0, 40, ['#a0522d', '#5c2b12']));
    path('M-14,-24 C-6,-14 6,-14 14,-24 L8,-8 L2,-14 L-4,-6 L-8,-14 Z', '#ff6b00', false);
    for (let k = 0; k < 3; k++) { const ph = (t * 1.5 + k / 3) % 1; circle(-10 + k * 10, -30 - ph * 18, 7 - ph * 4, ph < 0.5 ? '#ffd43b' : '#ff922b', false); }
  },
  portal: (t) => {
    for (let k = 0; k < 3; k++) {
      begin(); C.arc(0, 0, 40 - k * 12, t * (2 + k) + k, t * (2 + k) + k + 4.2);
      C.strokeStyle = INK; C.lineWidth = 14; C.stroke(); C.strokeStyle = ['#e599f7', '#74c0fc', '#ffe066'][k]; C.lineWidth = 7; C.stroke();
    }
    circle(0, 0, 6, '#fff');
  },
  tornado: () => {
    for (let k = 0; k < 5; k++) { const w = 44 - k * 8; ellipse(k * 2 - 4, -32 + k * 16, w, 8, k % 2 ? '#c5f6fa' : '#99e9f2'); }
  },
  boom: (t) => {
    star(0, 0, 48, 26, 12, '#ff922b', t);
    star(0, 0, 32, 18, 10, '#ffd43b', -t, false);
    circle(0, 0, 12, '#fff6d0', false);
  },
  bag: () => {
    begin(); C.arc(0, -14, 14, P, 0); C.strokeStyle = INK; C.lineWidth = 12; C.stroke(); C.strokeStyle = '#ffd43b'; C.lineWidth = 5; C.stroke();
    rrect(-34, -18, 68, 60, 8, grad(0, -18, 0, 42, ['#ff8fab', '#e64980']));
    star(0, 12, 14, 6, 5, '#fff3bf');
  },
  germ: () => { star(0, 0, 42, 30, 12, '#94d82d'); circle(0, 0, 26, '#c0eb75', false); eyes(-9, 9, -2, 5); },
  sparkle: () => star(0, 0, 46, 12, 4, '#fff3bf'),
  heart: () => heart(0, 4, 1, grad(0, -40, 0, 40, ['#ffa8c5', '#ff5c8a', '#d6336c'])),
  dot_green: () => circle(0, 0, 30, '#51cf66'),
  dot_red: () => circle(0, 0, 30, '#ff6b6b'),
  cross: () => { circle(0, 0, 42, '#ff6b6b'); fatLine([[-16, -16], [16, 16]], '#fff', 8); fatLine([[16, -16], [-16, 16]], '#fff', 8); },
};

function medal(c1, c2, n) {
  poly([[-26, -46], [-8, -46], [4, -16], [-14, -16]], '#4dabf7');
  poly([[26, -46], [8, -46], [-4, -16], [14, -16]], '#ff6b6b');
  circle(0, 12, 30, grad(0, -18, 0, 42, [c1, c2]));
  text(n, 0, 14, 36, '#fff');
}

export const ICON_NAMES = Object.keys(ICONS);

// Dibuja un icono centrado en (cx, cy) con un tamaño total `size`.
export function drawIcon(ctx, name, cx, cy, size, t = 0) {
  const fn = ICONS[name];
  if (!fn) return;
  const prev = C;
  C = ctx;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  fn(t);
  ctx.restore();
  C = prev;
}

// ---------------- Iconos en la interfaz HTML ----------------
const urlCache = new Map();
export function iconURL(name, px = 48) {
  const key = name + '@' + px;
  if (urlCache.has(key)) return urlCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = px * 2;
  drawIcon(c.getContext('2d'), name, px, px, px * 1.84, 0.6);
  const url = c.toDataURL();
  urlCache.set(key, url);
  return url;
}

export function ico(name, cls = '') {
  if (!ICONS[name]) return '';
  return `<img class="ico ${cls}" src="${iconURL(name)}" alt="" draggable="false">`;
}

// Equivalencias emoji → icono propio (null = se quita).
const EMOJI = {
  '💣': 'bomb', '🔥': 'fire', '👟': 'speed', '🦵': 'kick', '☄': 'pierce', '🛡': 'shield', '📡': 'remote', '🍌': 'banana',
  '☢': 'mega', '💀': 'skull', '🎁': 'gift', '🔄': 'reverse', '🐌': 'slow', '💩': 'e_poop', '🤏': 'tiny', '⚡': 'hyper',
  '🚫': 'nobomb', '😂': 'e_laugh', '😡': 'e_angry', '😤': 'e_angry', '👋': 'e_wave', '😱': 'e_scared', '🤡': 'e_silly',
  '❤': 'heart', '♥': 'heart', '👑': 'crown', '😌': 'face_calm', '🙂': 'face_smile', '😢': 'face_sad', '🤢': 'face_sick',
  '👻': 'ghost', '🏆': 'trophy', '★': 'star', '⭐': 'star', '☆': 'star_empty', '🤖': 'robot', '🎉': 'party', '🎵': 'music',
  '🔊': 'sound', '🔇': 'mute', '🚪': 'door', '🔗': 'link', '❓': 'help', '🎨': 'palette', '🚀': 'rocket', '✅': 'check',
  '✋': 'hand', '🙅': 'cross', '💬': 'chat', '⚔': 'swords', '🤝': 'team', '👾': 'monster', '🌊': 'wave', '⏳': 'hourglass',
  '⚠': 'warning', '🎯': 'target', '🥇': 'medal1', '🥈': 'medal2', '🥉': 'medal3', '🔒': 'lock', '🔓': 'unlock',
  '🎮': 'gamepad', '📱': 'phone', '👀': 'eye', '🎲': 'dice', '🌳': 'tree', '🧊': 'ice', '🏭': 'factory', '🌋': 'volcano',
  '🌀': 'portal', '🌪': 'tornado', '💥': 'boom', '🛍': 'bag', '🦠': 'germ', '💫': 'sparkle', '🤦': 'boom', '😈': 'nightmare', '🧨': 'boom', '🧤': 'glove', '🥔': 'potato', '🧈': 'butter', '⛵': 'ship', '🎰': 'roulette', '🌙': 'moon', '🚩': 'flag', '🎭': 'decoy', '🧲': 'magnet', '🧟': 'zombie', '🪦': 'tomb', '🟢': 'dot_green',
  '🔴': 'dot_red', '🍞': null, '🍿': null, '💅': null, '⚽': null,
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EMOJI_RE = new RegExp(Object.keys(EMOJI).sort((a, b) => b.length - a.length).map(esc).join('|'), 'gu');

export function emojiToIcon(ch) { return EMOJI[ch.replace(/️/g, '')] ?? null; }

// Sustituye los emojis de un HTML por los iconos del juego.
export function emo(html) {
  return String(html).replace(/️/g, '').replace(EMOJI_RE, (m) => (EMOJI[m] ? ico(EMOJI[m]) : '')).replace(/ {2,}/g, ' ');
}

// Separa el primer emoji de un texto para dibujarlo como icono en el canvas.
export function splitIcon(str) {
  const s = String(str).replace(/️/g, '');
  let icon = null;
  const clean = s.replace(EMOJI_RE, (m) => { if (!icon && EMOJI[m]) icon = EMOJI[m]; return ''; }).replace(/\s{2,}/g, ' ').trim();
  return { icon, text: clean };
}

// Convierte los emojis del HTML estático de la página.
export function hydrateEmoji(root = document.body) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.parentElement && /SCRIPT|STYLE|TEXTAREA|INPUT/.test(n.parentElement.tagName)) continue;
    EMOJI_RE.lastIndex = 0;
    if (EMOJI_RE.test(n.nodeValue.replace(/️/g, ''))) nodes.push(n);
  }
  for (const n of nodes) {
    const span = document.createElement('span');
    span.innerHTML = emo(n.nodeValue.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])));
    n.replaceWith(...span.childNodes);
  }
}

// Iconos de los emotes, en el mismo orden que EMOTES del servidor.
export const EMOTE_ICONS = ['e_laugh', 'e_angry', 'e_wave', 'e_poop', 'e_scared', 'e_silly', 'e_heart', 'e_crown'];
