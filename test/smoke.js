// Test de humo: simula partidas completas con 6 bots en todos los mapas y modos.
import { Game } from '../server/game.js';
import { MAPS } from '../shared/maps.js';

const looks = { color: '#ff6b6b', hat: 'none', eyes: 'normal', bomb: 'clasica' };
let failures = 0;

function run(settings, maxTicks = 30 * 60 * 12) {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, name: 'Bot' + i, look: looks, bot: true }));
  let ended = null;
  const counts = { boom: 0, die: 0, pick: 0, ekill: 0, rounds: 0, bytes: 0, snaps: 0 };
  const g = new Game({
    players,
    settings,
    broadcast: (msg) => {
      if (msg.t === 's') {
        counts.snaps++;
        counts.bytes += JSON.stringify(msg).length;
        for (const e of msg.ev) if (counts[e.type] !== undefined) counts[e.type]++;
      }
      if (msg.t === 'roundEnd') counts.rounds++;
    },
    onMatchEnd: (s) => { ended = s; },
  });
  let t = 0;
  for (; t < maxTicks && !ended; t++) g.tick();
  return { ended, ticks: t, counts };
}

const configs = [];
for (const m of MAPS) configs.push({ mode: 'versus', map: m.id, rounds: 2, waves: 3, enemies: 'some', items: 'normal' });
for (const m of MAPS) configs.push({ mode: 'coop', map: m.id, rounds: 2, waves: 3, enemies: 'none', items: 'lots' });
configs.push({ mode: 'versus', map: 'random', rounds: 1, waves: 3, enemies: 'lots', items: 'chaos' });

for (const s of configs) {
  const t0 = performance.now();
  try {
    const { ended, ticks, counts } = run(s);
    const ms = performance.now() - t0;
    const kb = (counts.bytes / counts.snaps / 1024).toFixed(2);
    const res = ended ? (ended.coop ? `coop ${ended.coop.result} oleada ${ended.coop.wave}/${ended.coop.waves}` : `ganador ${ended.winnerId}`) : 'SIN TERMINAR';
    console.log(`${s.mode.padEnd(6)} ${s.map.padEnd(8)} ${String(ticks).padStart(6)} ticks  ${(ms / ticks).toFixed(3)} ms/tick  ${kb} KB/snap  rondas=${counts.rounds} explosiones=${counts.boom} muertes=${counts.die} objetos=${counts.pick} enemigos=${counts.ekill}  → ${res}`);
  } catch (err) {
    failures++;
    console.error('FALLO', s, err);
  }
}
if (failures) { console.error(`${failures} configuraciones fallaron`); process.exit(1); }
console.log('OK');

// Tamaños y dificultad
import { parseMap } from '../shared/maps.js';
import { versusEnemyCount, coopWaveCount, bossHp } from '../shared/constants.js';
for (const m of MAPS) {
  const big = parseMap(m, Math.random, 0.7, true);
  const portals = Object.keys(big.portals).length;
  const ok = big.w === 21 && big.h === 15 && big.spawns.length === 6 && portals === Object.keys(parseMap(m).portals).length;
  console.log(`${ok ? '✔' : '✘'} ${m.id} grande ${big.w}×${big.h}, ${big.spawns.length} salidas, ${portals} portales`);
  if (!ok) process.exitCode = 1;
}
for (const d of ['facil', 'normal', 'dificil', 'pesadilla']) {
  console.log(`${d.padEnd(9)} versus 2p=${versusEnemyCount(d, 2)} 4p=${versusEnemyCount(d, 4)} 6p=${versusEnemyCount(d, 6)} · coop 4p oleada1=${coopWaveCount(d, 4, 1)} oleada5=${coopWaveCount(d, 4, 5)} jefe=${bossHp(d, 4)}hp`);
}
const t4 = run({ mode: 'versus', map: 'random', rounds: 1, waves: 3, enemies: 'on', items: 'normal', difficulty: 'pesadilla', size: 'big' });
console.log(`pesadilla grande 6 bots: ${t4.ticks} ticks, monstruos muertos ${t4.counts.ekill} → ${t4.ended ? 'ok' : 'sin terminar'}`);

// Novedades: equipos, ruleta, barco, guante y patata
for (const extra of [
  { map: 'barco', teams: '2', roulette: 'on' },
  { map: 'random', teams: '3', roulette: 'on', items: 'chaos' },
  { map: 'random', roulette: 'on', cursesOff: ['reverse', 'slow', 'diarrhea', 'tiny', 'hyper', 'nobomb'] },
]) {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: 'b' + i, name: 'Bot' + i, look: looks, bot: true, team: i }));
  let end = null; const mods = new Set(); const evs = {};
  const g = new Game({ players, settings: { mode: 'versus', rounds: 2, enemies: 'on', items: 'normal', ...extra },
    broadcast: (m) => { if (m.t === 'roundStart') mods.add(m.mod); if (m.t === 's') for (const e of m.ev) evs[e.type] = (evs[e.type] || 0) + 1; },
    onMatchEnd: (s) => { end = s; } });
  let t = 0;
  for (; t < 30 * 60 * 12 && !end; t++) g.tick();
  const ok = !!end;
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? '✔' : '✘'} ${JSON.stringify(extra)} → ${end?.teams ? 'equipo ganador ' + end.winnerTeam : 'ganador ' + end?.winnerId}, ruleta: ${[...mods].join(',')}, inclinaciones ${evs.tilt || 0}, lanzamientos ${evs.throw || 0}, patatas ${evs.potato || 0}`);
}
