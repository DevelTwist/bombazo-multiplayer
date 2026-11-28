// Mapas originales. Leyenda:
//  #  muro indestructible      .  suelo (puede salir caja)   ,  suelo siempre libre
//  *  caja segura              S  salida de jugador          i  hielo (puede salir caja)
//  ^ > v <  cinta transportadora   1-9  portales emparejados   L  grieta de lava
//  b  arbusto (te esconde)
import {
  W, H, T_WALL, T_CRATE, F_ICE, F_CONV_U, F_CONV_R, F_CONV_D, F_CONV_L,
  F_PORTAL, F_LAVA, F_BUSH, F_GRAVE,
} from './constants.js';

export const MAPS = [
  {
    id: 'patio',
    name: 'Patio de Recreo',
    emoji: '🌳',
    desc: 'El de toda la vida: cajas, césped y cero piedad.',
    theme: 'patio',
    enemies: ['chispa', 'tragon'],
    rows: [
      '#################',
      '#S......S......S#',
      '#.#.#.#.#.#.#.#.#',
      '#...............#',
      '#.#.#.#.#.#.#.#.#',
      '#.......,.......#',
      '#.#.#.#,#,#.#.#.#',
      '#.......,.......#',
      '#.#.#.#.#.#.#.#.#',
      '#...............#',
      '#.#.#.#.#.#.#.#.#',
      '#S......S......S#',
      '#################',
    ],
  },
  {
    id: 'glaciar',
    name: 'Glaciar Resbalín',
    emoji: '🧊',
    desc: 'Pistas de hielo: cuando empiezas a correr, ya no frenas.',
    theme: 'glaciar',
    enemies: ['chispa', 'espectro'],
    rows: [
      '#################',
      '#S..iiiiSiiii..S#',
      '#.#.#i#.#.#i#.#.#',
      '#..iiiiiiiiiii..#',
      '#.#i#.#.#.#.#i#.#',
      '#..i...iii...i..#',
      '#.#i#.#i#i#.#i#.#',
      '#..i...iii...i..#',
      '#.#i#.#.#.#.#i#.#',
      '#..iiiiiiiiiii..#',
      '#.#.#i#.#.#i#.#.#',
      '#S..iiiiSiiii..S#',
      '#################',
    ],
  },
  {
    id: 'fabrica',
    name: 'Fábrica Loca',
    emoji: '🏭',
    desc: 'Cintas transportadoras que arrastran jugadores… y bombas.',
    theme: 'fabrica',
    enemies: ['tragon', 'petardero'],
    rows: [
      '#################',
      '#S......S......S#',
      '#.#.#.#.#.#.#.#.#',
      '#..>>>>>>>>>>v..#',
      '#.#^#.#.#.#.#v#.#',
      '#..^.v<<<<<<.v..#',
      '#.#^#v#.#.#^#v#.#',
      '#..^.>>>>>>^.v..#',
      '#.#^#.#.#.#.#v#.#',
      '#..^<<<<<<<<<<..#',
      '#.#.#.#.#.#.#.#.#',
      '#S......S......S#',
      '#################',
    ],
  },
  {
    id: 'volcan',
    name: 'Volcán Cosquillas',
    emoji: '🌋',
    desc: 'Las grietas de lava escupen fuego cada pocos segundos.',
    theme: 'volcan',
    enemies: ['topo', 'chispa', 'petardero'],
    rows: [
      '#################',
      '#S......S......S#',
      '#.#.#.#...#.#.#.#',
      '#...L.......L...#',
      '#.#.#.##.##.#.#.#',
      '#.......L.......#',
      '#.#.L.#...#.L.#.#',
      '#.......L.......#',
      '#.#.#.##.##.#.#.#',
      '#...L.......L...#',
      '#.#.#.#...#.#.#.#',
      '#S......S......S#',
      '#################',
    ],
  },
  {
    id: 'jardin',
    name: 'Jardín Cuántico',
    emoji: '🌀',
    desc: 'Portales y arbustos para emboscar. Nada es lo que parece.',
    theme: 'jardin',
    enemies: ['espectro', 'topo', 'tragon'],
    rows: [
      '#################',
      '#S..b...S...b..S#',
      '#.#.#.#.#.#.#.#.#',
      '#.b.....1.....b.#',
      '#.#.###.#.###.#.#',
      '#2..#.......#..3#',
      '#.#.#.#b#b#.#.#.#',
      '#3..#.......#..2#',
      '#.#.###.#.###.#.#',
      '#.b.....1.....b.#',
      '#.#.#.#.#.#.#.#.#',
      '#S..b...S...b..S#',
      '#################',
    ],
  },
  {
    id: 'barco',
    name: 'Barco Pirata',
    emoji: '⛵',
    desc: 'Cada pocos segundos el barco se inclina y todas las bombas ruedan.',
    theme: 'barco',
    tilt: true,
    enemies: ['petardero', 'chispa'],
    rows: [
      '#################',
      '#S......S......S#',
      '#.#.#.#.#.#.#.#.#',
      '#.......,.......#',
      '#.#.##.....##.#.#',
      '#...#..#.#..#...#',
      '#.#...........#.#',
      '#...#..#.#..#...#',
      '#.#.##.....##.#.#',
      '#.......,.......#',
      '#.#.#.#.#.#.#.#.#',
      '#S......S......S#',
      '#################',
    ],
  },
  {
    id: 'cementerio',
    name: 'Cementerio Encantado',
    emoji: '🪦',
    desc: 'Entre la niebla, las tumbas tiemblan: sale una mano de zombi que te agarra un momento.',
    theme: 'cementerio',
    enemies: ['espectro', 'topo', 'chispa'],
    rows: [
      '#################',
      '#S......S......S#',
      '#.#.#.#.#.#.#.#.#',
      '#..G....,....G..#',
      '#.#.#.##.##.#.#.#',
      '#....G#...#G....#',
      '#.#.#...,...#.#.#',
      '#....G#...#G....#',
      '#.#.#.##.##.#.#.#',
      '#..G....,....G..#',
      '#.#.#.#.#.#.#.#.#',
      '#S......S......S#',
      '#################',
    ],
  },
];

export const mapById = (id) => MAPS.find((m) => m.id === id) || MAPS[0];

// Columnas/filas que se duplican para la versión grande de cada mapa (mantienen el patrón de pilares).
const GROW = { fabrica: { cols: [7, 8], rows: [1, 2] } };
const DEFAULT_GROW = { cols: [7, 8], rows: [3, 4] };
export const BIG_SIZE = { w: W + 4, h: H + 2 };
export const XL_SIZE = { w: W + 8, h: H + 4 };

// Devuelve las filas del mapa según el tamaño: normal 17×13, big 21×15, xl 25×17.
// (big=true se acepta como "big" por compatibilidad)
export function mapRows(def, size) {
  if (size === true) size = 'big';
  if (!size || size === 'normal') return def.rows;
  const times = size === 'xl' ? 4 : 2; // copias del par de columnas
  const rowTimes = size === 'xl' ? 2 : 1;
  const g = GROW[def.id] || DEFAULT_GROW;
  // En las copias no se duplican salidas ni portales
  const fix = (ch) => (ch === 'S' ? '.' : ch >= '1' && ch <= '9' ? ',' : ch);
  const colAt = Math.max(...g.cols) + 1;
  let rows = def.rows.map((r) => {
    const copy = g.cols.map((c) => fix(r[c])).join('');
    return r.slice(0, colAt) + copy.repeat(times) + r.slice(colAt);
  });
  const rowAt = Math.max(...g.rows) + 1;
  const pair = g.rows.map((ri) => [...rows[ri]].map(fix).join(''));
  const extra = Array.from({ length: rowTimes }, () => pair).flat();
  rows = [...rows.slice(0, rowAt), ...extra, ...rows.slice(rowAt)];
  return rows;
}

const FLOOR_CH = { i: F_ICE, '^': F_CONV_U, '>': F_CONV_R, v: F_CONV_D, '<': F_CONV_L, L: F_LAVA, b: F_BUSH, G: F_GRAVE };

export function parseMap(def, rand = Math.random, density = 0.72, size = 'normal') {
  const rows = mapRows(def, size);
  const W = rows[0].length;
  const H = rows.length;
  const grid = new Array(W * H).fill(0);
  const floor = new Array(W * H).fill(0);
  const spawns = [];
  const portals = {};
  const vents = [];
  const graves = [];
  const noCrate = new Set();
  const maybe = [];
  const pairs = {};

  rows.forEach((row, y) => {
    for (let x = 0; x < W; x++) {
      const ch = row[x];
      const i = y * W + x;
      if (ch === '#') grid[i] = T_WALL;
      else if (ch === '*') grid[i] = T_CRATE;
      else if (ch === 'S') { spawns.push({ x, y }); noCrate.add(i); }
      else if (ch === ',') noCrate.add(i);
      else if (ch === '.') maybe.push(i);
      else if (ch === 'i') { floor[i] = F_ICE; maybe.push(i); }
      else if (FLOOR_CH[ch] !== undefined) { floor[i] = FLOOR_CH[ch]; noCrate.add(i); if (ch === 'L') vents.push({ x, y }); if (ch === 'G') graves.push({ x, y }); }
      else if (ch >= '1' && ch <= '9') { floor[i] = F_PORTAL; noCrate.add(i); (pairs[ch] ||= []).push(i); }
    }
  });
  for (const k in pairs) {
    const [a, b] = pairs[k];
    if (b !== undefined) { portals[a] = b; portals[b] = a; }
  }
  // Salidas 7 y 8 (para salas de 8): en mitad de los laterales izquierdo y derecho,
  // en la fila libre más cercana al centro
  const mid = Math.floor(H / 2);
  for (const x of [1, W - 2]) {
    for (let d = 0; d < H / 2; d++) {
      const y = [mid + d, mid - d].find((yy) => yy > 0 && yy < H - 1 && grid[yy * W + x] === 0 && floor[yy * W + x] === 0
        && !spawns.some((sp) => sp.x === x && Math.abs(sp.y - yy) < 3));
      if (y !== undefined) { spawns.push({ x, y }); noCrate.add(y * W + x); break; }
    }
  }
  // Zona segura alrededor de cada salida (la casilla y dos en cada dirección)
  for (const s of spawns) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let d = 1; d <= 2; d++) {
        const x = s.x + dx * d, y = s.y + dy * d;
        if (x < 0 || y < 0 || x >= W || y >= H || grid[y * W + x] === T_WALL) break;
        noCrate.add(y * W + x);
      }
    }
  }
  for (const i of maybe) if (!noCrate.has(i) && rand() < density) grid[i] = T_CRATE;
  return { w: W, h: H, grid, floor, spawns: orderSpawns(spawns), portals, vents, graves };
}

// Ordena las salidas para que los jugadores empiecen lo más separados posible.
function orderSpawns(list) {
  if (!list.length) return list;
  const rest = [...list];
  rest.sort((a, b) => a.x + a.y - (b.x + b.y));
  const out = [rest.shift()];
  while (rest.length) {
    let best = 0, bestD = -1;
    rest.forEach((s, k) => {
      const d = Math.min(...out.map((o) => Math.hypot(o.x - s.x, o.y - s.y)));
      if (d > bestD) { bestD = d; best = k; }
    });
    out.push(rest.splice(best, 1)[0]);
  }
  return out;
}
