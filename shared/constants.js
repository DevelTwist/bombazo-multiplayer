// Constantes compartidas entre servidor y cliente.
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const TICK_MS = 1000 / TICK_RATE;
export const MAX_PLAYERS = 8;
export const W = 17;
export const H = 13;

// Capa sólida
export const T_FLOOR = 0;
export const T_WALL = 1;
export const T_CRATE = 2;

// Capa de suelo especial
export const F_NONE = 0;
export const F_ICE = 1;
export const F_CONV_U = 2;
export const F_CONV_R = 3;
export const F_CONV_D = 4;
export const F_CONV_L = 5;
export const F_PORTAL = 6;
export const F_LAVA = 7;
export const F_BUSH = 8;
export const F_GRAVE = 9;

// 0 = quieto, 1 arriba, 2 derecha, 3 abajo, 4 izquierda
export const DIRS = [null, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
export const OPP = [0, 3, 4, 1, 2];
export const convDir = (f) => (f >= F_CONV_U && f <= F_CONV_L ? f - 1 : 0);

export const BASE_SPEED = 3.3;
export const SPEED_STEP = 0.42;
export const MAX_SPEED_LVL = 7;
export const GHOST_SPEED = 2.4;
export const CONV_SPEED = 1.7;
export const SLIP_SPEED = 7;
export const KICK_SPEED = 9;
export const ICE_BOOST = 1.25;
export const BOMB_FUSE = 2.6;
export const FLAME_TIME = 0.55;
export const MAX_BOMBS = 8;
export const MAX_FIRE = 9;
export const ROUND_TIME = 120;
export const CURSE_TIME = 12;

export function speedOf(p) {
  if (p.curse === 'slow') return 1.7;
  if (p.curse === 'hyper') return 7.2;
  return BASE_SPEED + SPEED_STEP * Math.min(p.speedLvl || 0, MAX_SPEED_LVL);
}

export const ITEM_INFO = {
  bomb: { icon: '💣', name: 'Bomba extra', desc: '+1 bomba a la vez', color: '#3b3b58' },
  fire: { icon: '🔥', name: 'Más fuego', desc: '+1 de alcance de explosión', color: '#c2410c' },
  speed: { icon: '👟', name: 'Zapatillas', desc: 'Corres más rápido', color: '#0e7490' },
  kick: { icon: '🦵', name: 'Patada', desc: 'Camina contra una bomba para lanzarla', color: '#7c3aed' },
  pierce: { icon: '☄️', name: 'Fuego perforante', desc: 'Tus explosiones atraviesan cajas', color: '#be123c' },
  shield: { icon: '🛡️', name: 'Escudo', desc: 'Aguanta un golpe', color: '#0f766e' },
  remote: { icon: '📡', name: 'Detonador', desc: 'Especial: explota tus bombas cuando quieras', color: '#1d4ed8' },
  banana: { icon: '🍌', name: 'Plátanos', desc: 'Especial: 3 cáscaras. Quien las pisa sale patinando', color: '#a16207' },
  mega: { icon: '☢️', name: 'Megabomba', desc: 'Especial: bomba gigante que lo atraviesa todo', color: '#b91c1c' },
  glove: { icon: '🧤', name: 'Guante', desc: 'Especial: lanza bombas por encima de muros y cajas', color: '#c2410c' },
  decoy: { icon: '🎭', name: 'Señuelo', desc: 'Especial: un Frijolito falso con tu aspecto que camina y explota al tocarlo', color: '#9c36b5' },
  magnet: { icon: '🧲', name: 'Imán', desc: 'Especial: atrae los objetos cercanos y aparta las bombas', color: '#c92a2a' },
  skull: { icon: '💀', name: 'Maldición', desc: 'Algo malo te pasará… pásasela a otro tocándole', color: '#4c1d95' },
};

export const CURSE_INFO = {
  reverse: { icon: '🔄', name: 'Controles al revés', desc: 'Arriba es abajo y derecha es izquierda' },
  slow: { icon: '🐌', name: 'Modo caracol', desc: 'Vas lentísimo' },
  diarrhea: { icon: '💩', name: 'Diarrea explosiva', desc: 'Vas soltando bombas sin querer' },
  tiny: { icon: '🤏', name: 'Fuego enano', desc: 'Tus bombas solo alcanzan 1 casilla' },
  hyper: { icon: '⚡', name: 'Hiperactivo', desc: 'Velocidad máxima y no puedes parar' },
  nobomb: { icon: '🚫', name: 'Estreñimiento', desc: 'No puedes poner bombas' },
  potato: { icon: '🥔', name: 'Patata caliente', desc: 'Explota en 8 s: pásasela a otro tocándole' },
  butter: { icon: '🧈', name: 'Pies de mantequilla', desc: 'Resbalas como en hielo en todo el mapa' },
};
export const POTATO_TIME = 8;

// Ruleta: un modificador al azar en cada ronda.
export const MODIFIERS = {
  gigantes: { icon: '💥', name: 'Bombas gigantes', desc: 'Todas las explosiones tienen +2 de alcance' },
  turbo: { icon: '👟', name: 'Turbo', desc: 'Todo el mundo empieza supersónico' },
  pista: { icon: '🧊', name: 'Pista de hielo', desc: 'Todo el suelo resbala' },
  lluvia: { icon: '🎁', name: 'Lluvia de regalos', desc: 'Caen bombas del cielo desde el principio' },
  mecha: { icon: '⏳', name: 'Mecha corta', desc: 'Las bombas explotan mucho antes' },
  futbol: { icon: '🦵', name: 'Fútbol bomba', desc: 'Todos empiezan con patada y 3 bombas' },
  apagon: { icon: '🌙', name: 'Apagón', desc: 'Solo ves lo que tienes cerca' },
};

// Modos de juego (texto que se ve en la sala)
export const MODES = {
  versus: { icon: '⚔️', name: 'Todos contra todos', desc: 'El último Frijolito en pie gana la ronda. A los 2 minutos empieza la muerte súbita.' },
  paint: { icon: '🎨', name: 'Pintabombas', desc: 'Tus explosiones pintan el suelo de tu color. Si caes, reapareces. Gana quien más pinte en 2 minutos.' },
  coop: { icon: '🤝', name: 'Cazamonstruos', desc: 'Todos juntos contra oleadas de monstruos y un jefe final. Si caes, vuelves al acabar la oleada.' },
};

// Colores de pintura por jugador en Pintabombas (sin equipos)
export const PAINT_COLORS = ['#ff5c8a', '#4dabf7', '#51cf66', '#ffd43b', '#cc5de8', '#ff922b', '#20c997', '#ffffff'];

export const TEAMS = [
  { name: 'Rojo', color: '#ff5c5c' },
  { name: 'Azul', color: '#4dabf7' },
  { name: 'Verde', color: '#51cf66' },
  { name: 'Amarillo', color: '#ffd43b' },
];

// Repartos de equipos que tienen sentido con n jugadores:
// 2 equipos desde 3 jugadores (si es impar queda desigual); 3 o 4 equipos solo si salen exactos y de 2 o más.
export function validTeamCounts(n) {
  const out = [];
  if (n >= 3) out.push(2);
  for (const k of [3, 4]) if (n % k === 0 && n / k >= 2) out.push(k);
  return out;
}

export const ENEMY_INFO = {
  chispa: { name: 'Chispa', desc: 'Bolita eléctrica que deambula sin rumbo. No la toques.' },
  tragon: { name: 'Tragón', desc: 'Se come tus bombas. Al tercer bocado… eructa una explosión.' },
  espectro: { name: 'Espectro', desc: 'Atraviesa cajas y te persigue lentamente.' },
  topo: { name: 'Topo', desc: 'Viaja bajo tierra y asoma junto a ti. Solo es vulnerable fuera.' },
  petardero: { name: 'Petardero', desc: 'Va dejando sus propias bombas por el mapa.' },
  jefe: { name: 'Rey Petardo', desc: 'Jefe final: grande, terco y muy explosivo.' },
};

// Dificultad: escala cuántos monstruos hay, lo rápidos/duros que son y si reaparecen.
export const DIFFICULTY = {
  facil: { name: '😌 Fácil', mult: 0.6, speed: 0.85, hp: 0, bossHp: 0.7, bombEvery: 1.4, respawn: 0, extra: [] },
  normal: { name: '🙂 Normal', mult: 1, speed: 1, hp: 0, bossHp: 1, bombEvery: 1, respawn: 0, extra: [] },
  dificil: { name: '😤 Difícil', mult: 1.5, speed: 1.12, hp: 0, bossHp: 1.3, bombEvery: 0.8, respawn: 25, extra: ['petardero'] },
  pesadilla: { name: '😈 Pesadilla', mult: 2.2, speed: 1.25, hp: 1, bossHp: 1.6, bombEvery: 0.6, respawn: 14, extra: ['petardero', 'espectro'] },
};
const diffOf = (d) => DIFFICULTY[d] || DIFFICULTY.normal;

// Monstruos al empezar una ronda versus (crece con el número de jugadores).
export function versusEnemyCount(difficulty, players) {
  return Math.min(14, Math.round(diffOf(difficulty).mult * (1 + 0.75 * players)));
}

// Monstruos de una oleada cooperativa.
export function coopWaveCount(difficulty, players, wave) {
  return Math.min(22, Math.max(2, Math.round((3 + 1.5 * (wave - 1)) * diffOf(difficulty).mult * (0.7 + 0.15 * players))));
}

// Vida del jefe final según jugadores y dificultad.
export function bossHp(difficulty, players) {
  return Math.round((6 + 2 * players) * diffOf(difficulty).bossHp);
}

export const EMOTES =['😂', '😡', '👋', '💩', '😱', '🤡', '❤️', '👑'];
