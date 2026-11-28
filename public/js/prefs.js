// Preferencias del jugador (se guardan en este navegador).
const KEY = 'bombazo.prefs.v1';

const DEFAULTS = {
  lang: null, // null = detectar por el idioma del navegador
  master: 80, // volumen general (0-100)
  sfx: 90, // efectos
  music: 60, // música
  shake: true, // temblor de pantalla
  particles: 'full', // 'full' | 'reduced'
  names: true, // nombres sobre los jugadores
  myTile: true, // marcar la casilla donde caerá tu bomba
  ping: true, // mostrar el ping en la partida
  vibration: true, // vibración del mando
  reduceMotion: false, // menos destellos, temblores, inclinaciones y partículas
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export const prefs = { ...DEFAULTS, ...load() };
const listeners = new Set();

export function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* nada */ }
  for (const fn of listeners) fn(k, v);
}

export const onPrefs = (fn) => listeners.add(fn);
