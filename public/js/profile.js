// Perfil local: nombre, aspecto, experiencia, niveles y desbloqueos.
import { t } from './i18n.js';
const KEY = 'bombazo.profile.v1';

export const COLORS = [
  { id: '#ff6b6b', name: 'Tomate', lvl: 1 },
  { id: '#4dabf7', name: 'Cielo', lvl: 1 },
  { id: '#51cf66', name: 'Lechuga', lvl: 1 },
  { id: '#fcc419', name: 'Mostaza', lvl: 1 },
  { id: '#cc5de8', name: 'Uva', lvl: 1 },
  { id: '#ff922b', name: 'Mandarina', lvl: 1 },
  { id: '#20c997', name: 'Menta', lvl: 1 },
  { id: '#f06595', name: 'Chicle', lvl: 1 },
  { id: '#94d82d', name: 'Lima', lvl: 1 },
  { id: '#15aabf', name: 'Turquesa', lvl: 1 },
  { id: '#b197fc', name: 'Lavanda', lvl: 1 },
  { id: '#ff8787', name: 'Coral', lvl: 1 },
  { id: '#ffa94d', name: 'Melocotón', lvl: 2 },
  { id: '#c0eb75', name: 'Pistacho', lvl: 2 },
  { id: '#e64980', name: 'Cereza', lvl: 3 },
  { id: '#1971c2', name: 'Océano', lvl: 3 },
  { id: '#868e96', name: 'Hormigón', lvl: 4 },
  { id: '#862e9c', name: 'Berenjena', lvl: 5 },
  { id: '#3b2f2f', name: 'Chocolate', lvl: 6 },
  { id: '#343a40', name: 'Carbón', lvl: 7 },
  { id: '#f8f9fa', name: 'Nube', lvl: 8 },
  { id: '#ff6bcb', name: 'Neón rosa', lvl: 10 },
  { id: '#7048e8', name: 'Galaxia', lvl: 12 },
  { id: '#0b7285', name: 'Abisal', lvl: 15 },
  { id: '#e8b923', name: 'Oro puro', lvl: 20 },
];

// Forma del cuerpo del Frijolito
export const BODIES = [
  { id: 'alubia', name: 'Alubia', lvl: 1 },
  { id: 'bola', name: 'Bolita', lvl: 1 },
  { id: 'pepino', name: 'Pepino', lvl: 1 },
  { id: 'cubito', name: 'Cubito', lvl: 1 },
  { id: 'gota', name: 'Gota', lvl: 2 },
  { id: 'pera', name: 'Pera', lvl: 4 },
  { id: 'gordo', name: 'Bollito', lvl: 7 },
  { id: 'estrella', name: 'Estrellita', lvl: 12 },
];

// Estampado sobre el cuerpo
export const PATTERNS = [
  { id: 'none', name: 'Liso', lvl: 1 },
  { id: 'lunares', name: 'Lunares', lvl: 1 },
  { id: 'rayas', name: 'Rayas', lvl: 1 },
  { id: 'manchas', name: 'Vaquita', lvl: 2 },
  { id: 'corazones', name: 'Corazones', lvl: 4 },
  { id: 'estrellas', name: 'Estrellas', lvl: 6 },
  { id: 'cuadros', name: 'Cuadros', lvl: 9 },
  { id: 'tigre', name: 'Tigre', lvl: 13 },
];

export const HATS = [
  { id: 'none', name: 'Nada', lvl: 1 },
  { id: 'gorra', name: 'Gorra', lvl: 1 },
  { id: 'lazo', name: 'Lazo', lvl: 1 },
  { id: 'brote', name: 'Brote', lvl: 1 },
  { id: 'fiesta', name: 'Gorro de fiesta', lvl: 1 },
  { id: 'chef', name: 'Chef', lvl: 1 },
  { id: 'helice', name: 'Hélice', lvl: 3 },
  { id: 'vaquero', name: 'Vaquero', lvl: 5 },
  { id: 'copa', name: 'Chistera', lvl: 7 },
  { id: 'corona', name: 'Corona', lvl: 10 },
  { id: 'vikingo', name: 'Vikingo', lvl: 11 },
  { id: 'bruja', name: 'Bruja', lvl: 13 },
  { id: 'pirata', name: 'Pirata', lvl: 14 },
  { id: 'pollito', name: 'Pollito', lvl: 16 },
  { id: 'diablo', name: 'Cuernitos', lvl: 18 },
  { id: 'aureola', name: 'Aureola', lvl: 22 },
];

export const EYES = [
  { id: 'normal', name: 'Normales', lvl: 1 },
  { id: 'cute', name: 'Achuchables', lvl: 1 },
  { id: 'angry', name: 'Enfadado', lvl: 1 },
  { id: 'sleepy', name: 'Dormilón', lvl: 1 },
  { id: 'shades', name: 'Gafas de sol', lvl: 4 },
  { id: 'cyclops', name: 'Cíclope', lvl: 7 },
  { id: 'star', name: 'Estrella', lvl: 10 },
  { id: 'bigote', name: 'Bigotón', lvl: 14 },
];

export const BOMBS = [
  { id: 'clasica', name: 'Clásica', lvl: 1 },
  { id: 'sandia', name: 'Sandía', lvl: 1 },
  { id: 'calabaza', name: 'Calabaza', lvl: 1 },
  { id: 'pato', name: 'Patito', lvl: 5 },
  { id: 'regalo', name: 'Regalo', lvl: 9 },
  { id: 'calavera', name: 'Calavera', lvl: 13 },
  { id: 'dorada', name: 'Dorada', lvl: 20 },
];

// Estilo de la explosión de tus bombas
export const BOOMS = [
  { id: 'clasica', name: 'Fuego', lvl: 1 },
  { id: 'confeti', name: 'Confeti', lvl: 1 },
  { id: 'toxica', name: 'Tóxica', lvl: 1 },
  { id: 'hielo', name: 'Escarcha', lvl: 3 },
  { id: 'plasma', name: 'Plasma', lvl: 6 },
  { id: 'arcoiris', name: 'Arcoíris', lvl: 10 },
  { id: 'sombra', name: 'Sombra', lvl: 15 },
  { id: 'dorada', name: 'Oro', lvl: 20 },
];

export const TITLES = [
  [1, 'Novato del petardo'], [3, 'Aprendiz de mecha'], [5, 'Rompecajas'], [8, 'Pirotécnico'],
  [11, 'Dinamitero'], [14, 'Señor de las mechas'], [18, 'Terror del barrio'], [22, 'Leyenda explosiva'], [28, 'Bombazo supremo'],
];

export const MAX_LEVEL = 30;
export const xpToNext = (lvl) => 100 + (lvl - 1) * 60;

export function levelInfo(xp) {
  let lvl = 1, rest = xp;
  while (lvl < MAX_LEVEL && rest >= xpToNext(lvl)) { rest -= xpToNext(lvl); lvl++; }
  return { lvl, into: rest, need: lvl >= MAX_LEVEL ? 0 : xpToNext(lvl) };
}
export const titleFor = (lvl) => TITLES.filter(([l]) => l <= lvl).pop()[1];

const NAMES = ['Frijolín', 'Garbancito', 'Lentejita', 'Habichuela', 'Judía Loca', 'Pochito', 'Alubio'];

export function loadProfile() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(KEY)); } catch { /* nada */ }
  if (!p || typeof p !== 'object') {
    p = {
      name: NAMES[(Math.random() * NAMES.length) | 0],
      look: { color: COLORS[(Math.random() * 12) | 0].id, hat: 'none', eyes: 'normal', bomb: 'clasica', body: 'alubia', pattern: 'none', boom: 'clasica' },
      xp: 0,
      totals: { matches: 0, wins: 0, kills: 0, deaths: 0, enemies: 0, suicides: 0 },
      sound: true, music: true,
    };
  }
  p.look = { body: 'alubia', pattern: 'none', boom: 'clasica', ...p.look };
  p.totals ||= { matches: 0, wins: 0, kills: 0, deaths: 0, enemies: 0, suicides: 0 };
  return p;
}

export function saveProfile(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* nada */ }
}

export function unlocksAt(lvl) {
  const out = [];
  for (const [list, kind] of [[COLORS, 'Color'], [BODIES, 'Cuerpo'], [PATTERNS, 'Estampado'], [HATS, 'Sombrero'], [EYES, 'Cara'], [BOMBS, 'Bomba'], [BOOMS, 'Explosión']]) {
    for (const o of list) if (o.lvl === lvl) out.push(`${t(kind)}: ${o.name}`);
  }
  const ti = TITLES.find(([l]) => l === lvl);
  if (ti) out.push(`${t('Título')}: ${ti[1]}`);
  return out;
}

// Experiencia ganada en una partida.
export function xpFromMatch(summary, myId) {
  const me = summary.players.find((p) => p.id === myId);
  if (!me) return { total: 0, lines: [] };
  const s = me.stats;
  const lines = [[t('Participar'), 25]];
  if (summary.mode === 'coop') {
    if (s.waves) lines.push([t('Oleadas superadas ×{n}', { n: s.waves }), s.waves * 30]);
    if (summary.coop?.result === 'win') lines.push([t('¡Victoria en equipo!'), 150]);
  } else {
    if (s.wins) lines.push([t('Rondas ganadas ×{n}', { n: s.wins }), s.wins * 40]);
    if (summary.winnerId === myId) lines.push([t('¡Campeón de la partida!'), 100]);
    if (summary.teams && summary.winnerTeam === me.team) lines.push([t('¡Tu equipo ganó la partida!'), 80]);
    if (summary.mode === 'paint' && s.paint) lines.push([t('Pintura ×{n}', { n: s.paint }), Math.round(s.paint / 4)]);
  }
  if (s.kills) lines.push([t('Eliminaciones ×{n}', { n: s.kills }), s.kills * 15]);
  if (s.enemies) lines.push([t('Monstruos ×{n}', { n: s.enemies }), s.enemies * 6]);
  if (s.items) lines.push([t('Objetos ×{n}', { n: s.items }), s.items * 2]);
  if (s.boos) lines.push([t('Sustos de fantasma ×{n}', { n: s.boos }), s.boos * 5]);
  return { total: lines.reduce((a, [, v]) => a + v, 0), lines };
}

// Premios graciosos al final de la partida.
export function awards(summary) {
  const ps = summary.players;
  if (!ps.length) return [];
  const best = (key, min = 1) => {
    const top = ps.reduce((a, b) => ((b.stats[key] || 0) > (a.stats[key] || 0) ? b : a));
    return (top.stats[key] || 0) >= min ? top : null;
  };
  const out = [];
  const k = best('kills'); if (k) out.push(['🎯', t('Francotirador'), k.name, t('{n} eliminaciones', { n: k.stats.kills })]);
  const su = best('suicides'); if (su) out.push(['🤦', t('Kamikaze oficial'), su.name, t(su.stats.suicides === 1 ? 'se voló {n} vez' : 'se voló {n} veces', { n: su.stats.suicides })]);
  const it = best('items', 3); if (it) out.push(['🛍️', t('Compradora compulsiva'), it.name, t('{n} objetos', { n: it.stats.items })]);
  const en = best('enemies'); if (en) out.push(['👾', t('Exterminador'), en.name, t('{n} monstruos', { n: en.stats.enemies })]);
  const bo = best('boos'); if (bo) out.push(['👻', t('Fantasma pesado'), bo.name, t('{n} sustos', { n: bo.stats.boos })]);
  const bm = best('bombs', 5); if (bm) out.push(['💣', t('Gatillo fácil'), bm.name, t('{n} bombas puestas', { n: bm.stats.bombs })]);
  if (summary.mode === 'paint') { const pa = best('paint', 10); if (pa) out.push(['🎨', t('Picasso'), pa.name, t('{n} casillas pintadas', { n: pa.stats.paint })]); }
  return out;
}
