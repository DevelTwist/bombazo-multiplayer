// Test de red: arranca el servidor, conecta clientes WebSocket, crea sala, añade bots,
// juega enviando entradas y comprueba que la predicción local coincide con el servidor.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { W, DT } from '../shared/constants.js';
import { movePlayer } from '../shared/movement.js';

const PORT = 3999;
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.once('data', r));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(name) {
  const ws = new WebSocket(`ws://localhost:${PORT}`);
  const c = { ws, name, msgs: [], on: {} };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    c.msgs.push(m);
    (c.on[m.t] || (() => {}))(m);
  });
  c.send = (m) => ws.send(JSON.stringify(m));
  c.ready = new Promise((r) => ws.once('open', r));
  return c;
}

let fail = 0;
const check = (cond, msg) => { console.log(`${cond ? '✔' : '✘'} ${msg}`); if (!cond) fail++; };

const a = client('Ana');
const b = client('Beto');
await Promise.all([a.ready, b.ready]);
await sleep(100);
const aId = a.msgs.find((m) => m.t === 'welcome').id;
a.send({ t: 'hello', name: 'Ana', look: { color: '#ff6b6b', hat: 'corona', eyes: 'cute', bomb: 'pato' }, level: 3 });
b.send({ t: 'hello', name: '<b>Beto</b>', look: { color: 'javascript:alert(1)', hat: '../../x' }, level: 999 });
a.send({ t: 'create' });
await sleep(150);
const room = a.msgs.filter((m) => m.t === 'room').pop().room;
check(room && /^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{6}$/.test(room.code), `sala creada con código alfanumérico ${room?.code}`);
b.send({ t: 'join', code: room.code.toLowerCase() });
b.send({ t: 'join', code: room.code });
b.send({ t: 'join', code: 'ZZZZ' });
await sleep(150);
const bRoom = b.msgs.filter((m) => m.t === 'room').pop()?.room;
check(bRoom?.players.length === 2, 'segundo jugador se une a la sala');
const beto = bRoom.players.find((p) => p.id !== aId);
check(!beto.name.includes('<') && beto.look.color === '#ff6b6b' && beto.look.hat === 'none' && beto.level === 99, 'nombre y aspecto saneados');
check(b.msgs.some((m) => m.t === 'error'), 'código inexistente da error');
b.send({ t: 'settings', s: { mode: 'coop' } });
b.send({ t: 'start' });
await sleep(100);
check(!b.msgs.some((m) => m.t === 'roundStart'), 'un invitado no puede empezar la partida');
a.send({ t: 'settings', s: { mode: 'versus', map: 'fabrica', enemies: 'off', rounds: 1, size: 'big', difficulty: 'dificil' } });
a.send({ t: 'addBot' });
await sleep(100);
a.send({ t: 'chat', text: 'hola <script>' });
await sleep(50);
check(b.msgs.some((m) => m.t === 'chat' && m.text === 'hola script'), 'chat llega y se limpia');

// --- Partida: Ana se mueve con predicción ---
let grid, floor, portals, me = null, phase = 'countdown';
const pending = [];
let seq = 0, errs = [], bombs = [];
const world = {
  w: W, h: 13,
  solid: (x, y) => grid[y * world.w + x] !== 0,
  bombAt: (x, y) => bombs.find((bb) => Math.floor(bb[1]) === x && Math.floor(bb[2]) === y) || null,
  floor: (x, y) => floor[y * world.w + x],
  portal: (x, y) => { const j = portals[y * world.w + x]; return j === undefined ? null : { x: j % world.w, y: (j / world.w) | 0 }; },
};
a.on.roundStart = (m) => { console.log("  (mapa " + m.mapId + " " + m.w + "x" + m.h + ")"); world.w = m.w; world.h = m.h; grid = m.grid.split('').map(Number); floor = m.floor; portals = m.portals; };
a.on.s = (s) => {
  phase = s.ph;
  bombs = s.b;
  for (const e of s.ev) if (e.type === 'tile') grid[e.i] = e.v;
  const r = s.p.find((p) => p[0] === aId);
  if (!r) return;
  while (pending.length && pending[0].s <= r[5]) {
    const inp = pending.shift();
    if (inp.s === r[5] && inp.pred) errs.push(Math.hypot(inp.pred.x - r[1], inp.pred.y - r[2]));
  }
  const P = { x: r[1], y: r[2], dir: r[3], lastDir: r[14], slip: r[13], portalLock: !!(r[4] & 128), speedLvl: r[8], curse: r[11] || null, alive: !!(r[4] & 1), ghost: !!(r[4] & 2) };
  for (const inp of pending) movePlayer(world, P, inp.d, DT);
  me = P;
};
a.send({ t: 'start' });
await sleep(3600);
check(phase === 'play', 'la cuenta atrás termina y empieza el juego');
const plan = [2, 2, 2, 2, 3, 3, 3, 2, 2, 1, 1, 4, 4, 3, 3, 3, 3, 2, 2, 2, 0, 0, 4, 4, 1];
const t0 = Date.now();
for (let k = 0; k < 150; k++) {
  const d = plan[Math.floor(k / 6) % plan.length];
  const msg = { t: 'in', s: ++seq, d, b: k === 40 ? 1 : 0, e: 0 };
  a.send(msg);
  if (me) {
    movePlayer(world, me, d, DT);
    pending.push({ s: seq, d, pred: { x: me.x, y: me.y } });
  }
  await sleep(1000 / 30);
}
await sleep(300);
const maxErr = Math.max(...errs);
const avgErr = errs.reduce((x, y) => x + y, 0) / errs.length;
check(errs.length > 100, `${errs.length} entradas confirmadas por el servidor en ${((Date.now() - t0) / 1000).toFixed(1)}s`);
check(avgErr < 0.01, `error medio de predicción ${avgErr.toFixed(4)} casillas`);
check(maxErr < 0.2, `error máximo de predicción ${maxErr.toFixed(4)} casillas`);
check(a.msgs.some((m) => m.t === 's' && m.ev.some((e) => e.type === 'place')), 'la bomba de Ana se coloca');

// Beto se va a mitad de partida
b.ws.close();
await sleep(300);
const last = a.msgs.filter((m) => m.t === 'room').pop().room;
check(last.players.length === 2, 'al irse un jugador la sala sigue (Ana + bot)');

a.ws.close();
srv.kill();
console.log(fail ? `\n${fail} comprobaciones fallaron` : '\nTodo OK');
process.exit(fail ? 1 : 0);
