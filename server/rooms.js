// Gestión de salas: código de 4 letras, anfitrión, ajustes, bots y chat.
import { Game } from './game.js';
import { MAX_PLAYERS, TICK_MS, ITEM_INFO, CURSE_INFO, validTeamCounts } from '../shared/constants.js';
import { MAPS } from '../shared/maps.js';

// Letras y números sin los que se confunden (0/O, 1/I/L)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const cleanCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const BOT_NAMES = ['Robotito', 'Doña Mecha', 'Tuerca', 'Pepe Bot', 'Bum-Bum', 'Sr. Fusible', 'La Bombi', 'Chatarrín', 'Petaca', 'Mecánica Lola'];
const BOT_COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f06595'];
const BOT_HATS = ['gorra', 'fiesta', 'chef', 'helice', 'vaquero', 'vikingo', 'brote', 'copa'];
const BOT_EYES = ['normal', 'angry', 'sleepy', 'cute'];
const DEFAULT_LOOK = { color: '#ff6b6b', hat: 'none', eyes: 'normal', bomb: 'clasica', body: 'alubia', pattern: 'none', boom: 'clasica' };
const BOT_BODIES = ['alubia', 'bola', 'pepino', 'cubito', 'gota', 'pera'];
const BOT_PATTERNS = ['none', 'none', 'lunares', 'rayas', 'manchas'];
const BOT_BOOMS = ['clasica', 'confeti', 'toxica', 'hielo', 'plasma'];
const MAP_IDS = new Set(['random', ...MAPS.map((m) => m.id)]);

let nextId = 1;
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const pickOne = (a) => a[(Math.random() * a.length) | 0];
const clean = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);

function cleanLook(l) {
  const look = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return look;
  if (/^#[0-9a-fA-F]{6}$/.test(l.color)) look.color = l.color;
  for (const k of ['hat', 'eyes', 'bomb', 'body', 'pattern', 'boom']) if (/^[a-z]{1,16}$/.test(l[k])) look[k] = l[k];
  return look;
}

// Límites para no abusar del servidor (se pueden cambiar con variables de entorno en Render)
export const LIMITS = {
  maxRooms: Number(process.env.MAX_ROOMS) || 5, // salas a la vez
  perIp: Number(process.env.MAX_CONN_PER_IP) || 12, // conexiones desde la misma IP (amigos en la misma casa comparten IP)
  idleMin: Number(process.env.ROOM_IDLE_MIN) || 30, // minutos sin actividad antes de cerrar una sala que no está jugando
};

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.ips = new Map();
    this.sockets = 0;
    setInterval(() => this.sweep(), 60000);
  }

  // Estado público para la portada
  status() {
    let players = 0;
    for (const r of this.rooms.values()) players += r.humanCount();
    return { rooms: this.rooms.size, maxRooms: LIMITS.maxRooms, players, online: this.sockets };
  }

  // Cierra las salas abandonadas (sin partida y sin actividad)
  sweep() {
    const limit = LIMITS.idleMin * 60000;
    for (const r of [...this.rooms.values()]) {
      if (r.game || Date.now() - r.lastActivity < limit) continue;
      for (const m of [...r.members.values()]) {
        if (m.bot) continue;
        send(m.client.ws, { t: 'closed', msg: 'La sala se cerró tras {n} minutos sin actividad.', p: { n: LIMITS.idleMin } });
        this.leave(m.client);
      }
      if (this.rooms.has(r.code)) { r.destroy(); this.rooms.delete(r.code); }
    }
  }

  onConnection(ws, ip = '') {
    const n = (this.ips.get(ip) || 0) + 1;
    if (ip && n > LIMITS.perIp) {
      send(ws, { t: 'error', msg: 'Demasiadas conexiones desde tu red. Cierra alguna pestaña del juego.' });
      ws.close(1008, 'too many connections');
      return;
    }
    this.ips.set(ip, n);
    this.sockets++;
    ws.on('close', () => {
      this.sockets--;
      const k = (this.ips.get(ip) || 1) - 1;
      if (k <= 0) this.ips.delete(ip); else this.ips.set(ip, k);
    });
    const c = { id: 'p' + nextId++, ws, name: 'Frijolito', look: { ...DEFAULT_LOOK }, level: 1, room: null };
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      try { this.handle(c, m); } catch (err) { console.error('Error manejando mensaje', m.t, err); }
    });
    ws.on('close', () => this.leave(c));
    send(ws, { t: 'welcome', id: c.id });
  }

  handle(c, m) {
    switch (m.t) {
      case 'hello':
        c.name = clean(m.name, 14) || 'Frijolito';
        c.look = cleanLook(m.look);
        c.level = Math.max(1, Math.min(99, m.level | 0));
        if (c.room) c.room.updateMember(c);
        break;
      case 'create': {
        if (this.rooms.size >= LIMITS.maxRooms) {
          return send(c.ws, { t: 'error', msg: 'El servidor está lleno ({n} salas en uso). Prueba en un rato o únete a una sala que ya exista.', p: { n: LIMITS.maxRooms } });
        }
        this.leave(c);
        const room = new Room(this.newCode(), this);
        this.rooms.set(room.code, room);
        room.join(c);
        break;
      }
      case 'join': {
        const code = cleanCode(m.code);
        const room = this.rooms.get(code);
        if (!room) return send(c.ws, { t: 'error', msg: 'No existe ninguna sala con ese código.' });
        if (c.room === room) return room.sendRoom();
        if (room.members.size >= MAX_PLAYERS) return send(c.ws, { t: 'error', msg: 'La sala está llena (máximo {n}).', p: { n: MAX_PLAYERS } });
        this.leave(c);
        room.join(c);
        break;
      }
      case 'leave':
        this.leave(c);
        send(c.ws, { t: 'left' });
        break;
      case 'ping':
        send(c.ws, { t: 'pong', ts: m.ts });
        break;
      default:
        if (c.room) c.room.handle(c, m);
    }
  }

  leave(c) {
    const r = c.room;
    if (!r) return;
    r.leave(c);
    if (r.humanCount() === 0) {
      r.destroy();
      this.rooms.delete(r.code);
    }
  }

  newCode() {
    for (;;) {
      // 6 caracteres con letras y números (siempre al menos una letra y un número)
      let code = '';
      for (let i = 0; i < 6; i++) code += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
      if (!/[A-Z]/.test(code) || !/[0-9]/.test(code)) continue;
      if (!this.rooms.has(code)) return code;
    }
  }

  heartbeat(wss) {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignorar */ }
    }
  }
}

class Room {
  constructor(code, manager) {
    this.code = code;
    this.manager = manager;
    this.members = new Map();
    this.hostId = null;
    this.settings = { mode: 'versus', map: 'random', rounds: 3, waves: 5, enemies: 'on', items: 'normal', difficulty: 'normal', size: 'auto', itemsOff: [], cursesOff: [], teams: 'off', roulette: 'on', friendlyFire: 'off', roundTime: 'auto', sudden: 'on' };
    this.game = null;
    this.timer = null;
    this.botN = 0;
  }

  teamCount() {
    return this.settings.mode !== 'coop' && ['2', '3', '4'].includes(this.settings.teams) ? +this.settings.teams : 0;
  }

  smallestTeam() {
    const n = this.teamCount();
    if (!n) return 0;
    const count = Array(n).fill(0);
    for (const m of this.members.values()) if (m.team < n) count[m.team]++;
    return count.indexOf(Math.min(...count));
  }

  // Reparte a todos en equipos equilibrados (personas primero, luego bots)
  // Si el reparto de equipos ya no cuadra con los jugadores que hay, elige el más cercano que sí cuadre
  fixTeams() {
    const cur = this.teamCount();
    if (!cur || this.game) return;
    const valid = validTeamCounts(this.members.size);
    if (valid.includes(cur)) return;
    const next = valid.length ? valid.reduce((a, b) => (Math.abs(b - cur) < Math.abs(a - cur) ? b : a)) : 0;
    this.settings.teams = next ? String(next) : 'off';
    this.rebalance();
    this.system(next ? '🚩 Con {n} jugadores los equipos pasan a ser {k}' : '🚩 Con {n} jugadores no hay equipos posibles: cada uno a lo suyo', { n: this.members.size, k: next });
  }

  rebalance() {
    const n = this.teamCount();
    if (!n) return;
    const list = [...this.members.values()].sort((a, b) => a.bot - b.bot);
    list.forEach((m, k) => { m.team = k % n; });
  }

  humanCount() { let n = 0; for (const m of this.members.values()) if (!m.bot) n++; return n; }

  join(c) {
    this.lastActivity = Date.now();
    c.room = this;
    this.members.set(c.id, { id: c.id, name: c.name, look: c.look, level: c.level, ready: false, bot: false, client: c, team: this.smallestTeam() });
    if (!this.hostId) this.hostId = c.id;
    this.system('{name} ha entrado en la sala', { name: c.name });
    this.sendRoom();
    if (this.game) send(c.ws, { t: 'roundStart', ...this.game.fullState(), spectator: true });
  }

  leave(c) {
    const m = this.members.get(c.id);
    this.members.delete(c.id);
    c.room = null;
    if (this.game) this.game.removePlayer(c.id);
    if (this.hostId === c.id) {
      const next = [...this.members.values()].find((o) => !o.bot);
      this.hostId = next ? next.id : null;
      if (next) this.system('{name} es el nuevo anfitrión', { name: next.name });
    }
    if (m) this.system('{name} se ha ido', { name: m.name });
    this.sendRoom();
  }

  updateMember(c) {
    const m = this.members.get(c.id);
    if (!m) return;
    m.name = c.name; m.look = c.look; m.level = c.level;
    this.sendRoom();
  }

  handle(c, m) {
    if (m.t !== 'in' && m.t !== 'ping') this.lastActivity = Date.now();
    const me = this.members.get(c.id);
    if (!me) return;
    const isHost = c.id === this.hostId;
    switch (m.t) {
      case 'in':
        if (this.game) this.game.input(c.id, m);
        break;
      case 'emote':
        if (this.game) this.game.emote(c.id, m.e);
        break;
      case 'chat': {
        const text = clean(m.text, 140);
        if (text) this.broadcast({ t: 'chat', from: me.name, color: me.look.color, text });
        break;
      }
      case 'ready':
        me.ready = !!m.v;
        this.sendRoom();
        break;
      case 'settings': {
        if (!isHost || this.game) return;
        const s = this.settings;
        const v = m.s || {};
        if (['versus', 'coop', 'paint'].includes(v.mode) && v.mode !== s.mode) { s.mode = v.mode; this.rebalance(); }
        if (MAP_IDS.has(v.map)) s.map = v.map;
        if ([1, 2, 3, 5].includes(+v.rounds)) s.rounds = +v.rounds;
        if ([3, 5, 8].includes(+v.waves)) s.waves = +v.waves;
        if (['on', 'off'].includes(v.enemies)) s.enemies = v.enemies;
        if (['facil', 'normal', 'dificil', 'pesadilla'].includes(v.difficulty)) s.difficulty = v.difficulty;
        if (['auto', 'normal', 'big', 'xl'].includes(v.size)) s.size = v.size;
        if (['on', 'off'].includes(v.friendlyFire)) s.friendlyFire = v.friendlyFire;
        if (['auto', '90', '120', '180', '240'].includes(String(v.roundTime))) s.roundTime = String(v.roundTime);
        if (['on', 'off'].includes(v.sudden)) s.sudden = v.sudden;
        if (Array.isArray(v.itemsOff)) s.itemsOff = [...new Set(v.itemsOff.filter((x) => x in ITEM_INFO))];
        if (Array.isArray(v.cursesOff)) s.cursesOff = [...new Set(v.cursesOff.filter((x) => x in CURSE_INFO))];
        if (['on', 'off'].includes(v.roulette)) s.roulette = v.roulette;
        if (['off', '2', '3', '4'].includes(String(v.teams)) && String(v.teams) !== s.teams
          && (String(v.teams) === 'off' || validTeamCounts(this.members.size).includes(+v.teams))) { s.teams = String(v.teams); this.rebalance(); }
        if (['normal', 'lots', 'chaos'].includes(v.items)) s.items = v.items;
        this.sendRoom();
        break;
      }
      case 'team': {
        const n = this.teamCount();
        const target = this.members.get(m.id);
        if (!n || this.game || !target) return;
        if (target.id !== c.id && !isHost) return; // cada uno elige el suyo; el anfitrión puede mover a cualquiera
        target.team = (((m.team | 0) % n) + n) % n;
        this.sendRoom();
        break;
      }
      case 'addBot': {
        if (!isHost || this.game || this.members.size >= MAX_PLAYERS) return;
        const used = new Set([...this.members.values()].map((o) => o.name));
        const name = BOT_NAMES.find((n) => !used.has(n)) || `Bot ${++this.botN}`;
        const id = 'b' + nextId++;
        this.members.set(id, {
          id, name, level: 1 + ((Math.random() * 20) | 0), ready: true, bot: true, team: this.smallestTeam(),
          look: { color: pickOne(BOT_COLORS), hat: pickOne(BOT_HATS), eyes: pickOne(BOT_EYES), bomb: 'clasica', body: pickOne(BOT_BODIES), pattern: pickOne(BOT_PATTERNS), boom: pickOne(BOT_BOOMS) },
        });
        this.system('🤖 {name} se une a la fiesta', { name });
        this.sendRoom();
        break;
      }
      case 'kick': {
        if (!isHost || this.game) return;
        const target = this.members.get(m.id);
        if (!target || target.id === c.id) return;
        if (target.bot) {
          this.members.delete(target.id);
          this.system('🤖 {name} ha sido desconectado', { name: target.name });
          this.sendRoom();
        } else {
          send(target.client.ws, { t: 'kicked' });
          this.manager.leave(target.client);
        }
        break;
      }
      case 'start': {
        if (!isHost || this.game) return;
        if (this.settings.mode !== 'coop' && this.members.size < 2) {
          return send(c.ws, { t: 'error', msg: 'Para jugar contra otros hacen falta al menos 2 jugadores. ¡Añade un bot!' });
        }
        if (this.teamCount() && new Set([...this.members.values()].map((o) => o.team)).size < 2) {
          return send(c.ws, { t: 'error', msg: 'Con equipos hacen falta jugadores en al menos 2 equipos.' });
        }
        this.startGame();
        break;
      }
    }
  }

  startGame() {
    const players = [...this.members.values()].map((m) => ({ id: m.id, name: m.name, look: m.look, bot: m.bot, team: m.team }));
    this.inGame = new Set(players.map((p) => p.id));
    this.game = new Game({
      players,
      settings: { ...this.settings },
      broadcast: (msg) => this.broadcast(msg),
      onMatchEnd: () => this.endGame(),
    });
    this.sendRoom();
    let last = performance.now();
    let acc = 0;
    this.timer = setInterval(() => {
      const now = performance.now();
      acc += now - last;
      last = now;
      let n = 0;
      while (acc >= TICK_MS && n < 4) {
        acc -= TICK_MS; n++;
        try { this.game?.tick(); } catch (err) { console.error('Error en tick', err); }
        if (!this.game) break;
      }
      if (acc > TICK_MS * 4) acc = 0;
    }, 8);
  }

  endGame() {
    clearInterval(this.timer);
    this.timer = null;
    this.game = null;
    for (const m of this.members.values()) if (!m.bot) m.ready = false;
    this.sendRoom();
  }

  destroy() {
    clearInterval(this.timer);
    this.game = null;
  }

  // Mensaje del sistema: plantilla en español + parámetros (el cliente lo traduce)
  system(text, p = {}) { this.broadcast({ t: 'chat', system: true, text, p }); }

  sendRoom() {
    this.fixTeams();
    this.broadcast({
      t: 'room',
      room: {
        code: this.code,
        hostId: this.hostId,
        settings: this.settings,
        inGame: !!this.game,
        players: [...this.members.values()].map((m) => ({ id: m.id, name: m.name, look: m.look, level: m.level, ready: m.ready, bot: m.bot, team: m.team })),
      },
    });
  }

  broadcast(msg) {
    const s = typeof msg === 'string' ? msg : JSON.stringify(msg);
    for (const m of this.members.values()) {
      if (!m.bot && m.client.ws.readyState === 1) m.client.ws.send(s);
    }
  }
}
