// Prueba de carga: simula salas llenas de jugadores contra un servidor real y mide cuándo empieza a sufrir.
//
//   node test/load.js --url https://tu-juego.onrender.com
//   node test/load.js --url http://localhost:3000 --max 4 --step 15
//
// Opciones:
//   --url    servidor (http/https o ws/wss). Por defecto http://localhost:3000
//   --max    máximo de salas (de 6 jugadores cada una). Por defecto 10
//   --step   segundos por escalón antes de añadir otra sala. Por defecto 30
//   --size   tamaño de mapa: auto | normal | big | xl. Por defecto big
//   --per    jugadores por sala (2-8). Por defecto 6
//
// En cada escalón mide, desde estos clientes:
//   - actualizaciones por segundo que llegan a cada jugador (el servidor envía 30/s)
//   - huecos entre actualizaciones (p95 y % por encima de 100 ms = tirones visibles)
//   - ping (ida y vuelta)
// y para cuando el servidor deja de dar la talla.
import WebSocket from 'ws';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1]]);
  return acc;
}, []));
const BASE = (args.url || 'http://localhost:3000').replace(/\/$/, '');
const WS_URL = BASE.replace(/^http/, 'ws');
const HTTP_URL = BASE.replace(/^ws/, 'http');
const MAX_ROOMS = +args.max || 10;
const STEP = (+args.step || 30) * 1000;
const SIZE = args.size || 'big';
const PER_ROOM = Math.max(2, Math.min(8, +args.per || 6));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((s.length * p) / 100))]; };

// ---------- un jugador falso ----------
class Bot {
  constructor(name) {
    this.name = name;
    this.seq = 0;
    this.dir = 0;
    this.gaps = [];
    this.pings = [];
    this.snaps = 0;
    this.bytes = 0;
    this.lastSnap = 0;
    this.closed = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(WS_URL);
      this.ws.on('open', () => {
        this.send({ t: 'hello', name: this.name, look: { color: '#4dabf7', hat: 'gorra', eyes: 'normal', bomb: 'clasica' }, level: 1 });
        resolve();
      });
      this.ws.on('error', reject);
      this.ws.on('close', () => { this.closed = true; });
      this.ws.on('message', (raw) => this.onMessage(raw));
    });
  }

  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  onMessage(raw) {
    this.bytes += raw.length;
    const m = JSON.parse(raw);
    if (m.t === 's') {
      const now = performance.now();
      if (this.lastSnap) this.gaps.push(now - this.lastSnap);
      this.lastSnap = now;
      this.snaps++;
    } else if (m.t === 'room') {
      this.room = m.room;
      this.onRoom?.(m.room);
    } else if (m.t === 'pong') {
      this.pings.push(performance.now() - m.ts);
    } else if (m.t === 'welcome') this.id = m.id;
    else if (m.t === 'error') this.onError?.(m.msg.replace('{n}', m.p?.n ?? ''));
  }

  // entradas como un jugador: dirección que cambia a ratos y alguna bomba
  startPlaying() {
    this.inputTimer = setInterval(() => {
      if (Math.random() < 0.08) this.dir = (Math.random() * 5) | 0;
      this.send({ t: 'in', s: ++this.seq, d: this.dir, b: Math.random() < 0.015 ? 1 : 0, e: 0 });
    }, 1000 / 30);
    this.pingTimer = setInterval(() => this.send({ t: 'ping', ts: performance.now() }), 2000);
  }

  takeStats() {
    const s = { gaps: this.gaps, pings: this.pings, snaps: this.snaps, bytes: this.bytes };
    this.gaps = []; this.pings = []; this.snaps = 0; this.bytes = 0;
    return s;
  }

  close() { clearInterval(this.inputTimer); clearInterval(this.pingTimer); this.ws?.close(); }
}

// ---------- una sala de 6 ----------
async function openRoom(n) {
  const host = new Bot(`Carga${n}-0`);
  await host.connect();
  const code = await new Promise((resolve, reject) => {
    host.onRoom = (room) => resolve(room.code);
    host.onError = (msg) => reject(new Error(msg));
    host.send({ t: 'create' });
    setTimeout(() => reject(new Error('el servidor no respondió al crear la sala')), 10000);
  });
  host.send({ t: 'settings', s: { mode: 'versus', map: 'random', rounds: 5, enemies: 'on', items: 'normal', difficulty: 'normal', size: SIZE, roulette: 'on' } });
  const bots = [host];
  for (let i = 1; i < PER_ROOM; i++) {
    const b = new Bot(`Carga${n}-${i}`);
    await b.connect();
    b.send({ t: 'join', code });
    bots.push(b);
  }
  await sleep(500);
  // el anfitrión empieza y, si la partida termina, vuelve a empezar
  host.onRoom = (room) => { if (!room.inGame) setTimeout(() => host.send({ t: 'start' }), 300); };
  host.send({ t: 'start' });
  for (const b of bots) b.startPlaying();
  return { code, bots };
}

// ---------- programa ----------
async function main() {
  console.log(`\n💣 Prueba de carga contra ${HTTP_URL}`);
  process.stdout.write('   Comprobando que el servidor está despierto… ');
  const t0 = Date.now();
  for (;;) {
    try {
      const r = await fetch(`${HTTP_URL}/health`);
      if (r.ok) break;
    } catch { /* aún dormido */ }
    if (Date.now() - t0 > 120000) { console.log('no responde en 2 minutos. ¿URL correcta?'); process.exit(1); }
    await sleep(2000);
  }
  console.log(`listo (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  try { const v = await (await fetch(`${HTTP_URL}/version`)).json(); console.log(`   Versión del servidor: v${v.version} · ${v.commit} · ${v.env}`); } catch { /* sin /version */ }
  console.log(`   Hasta ${MAX_ROOMS} salas de ${PER_ROOM} jugadores, una sala más cada ${STEP / 1000} s, mapa ${SIZE}\n`);
  console.log(' Salas | Jugad. | Actualiz./s | Hueco p95 | Tirones >100ms | Ping p50/p95 | Tráfico total | Estado');
  console.log('-------+--------+-------------+-----------+----------------+--------------+---------------+--------');

  const rooms = [];
  let limit = null;
  let healthy = 0;
  const all = () => rooms.flatMap((r) => r.bots);
  process.on('SIGINT', () => { console.log('\nInterrumpido.'); for (const b of all()) b.close(); process.exit(0); });

  for (let n = 1; n <= MAX_ROOMS; n++) {
    try { rooms.push(await openRoom(n)); } catch (err) {
      console.log(`\nNo se pudo abrir la sala ${n}: ${err.message}`);
      console.log('Si es por el límite de salas o de conexiones por IP, sube temporalmente en Render las variables');
      console.log(`MAX_ROOMS y MAX_CONN_PER_IP (por ejemplo a ${MAX_ROOMS} y ${MAX_ROOMS * PER_ROOM + 5}) y vuelve a lanzar la prueba.`);
      break;
    }
    await sleep(3000); // dejar que arranque la cuenta atrás
    for (const b of all()) b.takeStats();
    await sleep(STEP);
    const secs = STEP / 1000;
    const stats = all().map((b) => b.takeStats());
    const gaps = stats.flatMap((s) => s.gaps);
    const pings = stats.flatMap((s) => s.pings);
    const rate = stats.reduce((a, s) => a + s.snaps, 0) / stats.length / secs;
    const bytes = stats.reduce((a, s) => a + s.bytes, 0) / secs;
    const late = gaps.length ? (gaps.filter((g) => g > 100).length / gaps.length) * 100 : 100;
    const p95 = pct(gaps, 95);
    const ok = rate >= 27 && p95 < 80 && late < 2;
    const meh = !ok && rate >= 24 && late < 6;
    const state = ok ? '✅ fluido' : meh ? '⚠️ justo' : '❌ sufre';
    console.log(
      ` ${String(rooms.length).padStart(5)} | ${String(rooms.length * PER_ROOM).padStart(6)} | ${rate.toFixed(1).padStart(11)} | ${p95.toFixed(0).padStart(6)} ms | ${late.toFixed(1).padStart(12)} % | ${pct(pings, 50).toFixed(0).padStart(5)}/${pct(pings, 95).toFixed(0).padEnd(4)} ms | ${(bytes / 1024 / 1024).toFixed(2).padStart(8)} MB/s | ${state}`,
    );
    if (ok) healthy = rooms.length;
    if (!ok && !meh) { limit = rooms.length; break; }
  }

  console.log('');
  if (limit) console.log(`Resultado: fluido hasta ${healthy} salas (${healthy * PER_ROOM} jugadores); con ${limit} salas (${limit * PER_ROOM}) el servidor ya sufre.`);
  else console.log(`Resultado: aguantó las ${rooms.length} salas (${rooms.length * PER_ROOM} jugadores) sin problemas. Sube --max para seguir probando.`);
  console.log('Nota: los clientes de la prueba también usan tu conexión; si tu internet es lento, los tirones pueden ser tuyos y no del servidor.\n');
  for (const b of all()) b.close();
  setTimeout(() => process.exit(0), 500);
}

main();
