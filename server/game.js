// Simulación autoritativa de una partida. El servidor es la única verdad:
// los clientes solo envían entradas (dirección, bomba, especial).
import {
  W, H, DT, TICK_RATE, DIRS, T_WALL, T_CRATE, F_LAVA, F_PORTAL, F_NONE, convDir,
  BOMB_FUSE, FLAME_TIME, MAX_BOMBS, MAX_FIRE, MAX_SPEED_LVL, ROUND_TIME, CURSE_TIME,
  CONV_SPEED, KICK_SPEED, EMOTES, DIFFICULTY, versusEnemyCount, coopWaveCount, bossHp,
  CURSE_INFO, MODIFIERS, POTATO_TIME, F_ICE,
} from '../shared/constants.js';
import { MAPS, mapById, parseMap } from '../shared/maps.js';
import { movePlayer } from '../shared/movement.js';
import { botInput } from './bot.js';

const FLAME_TICKS = Math.round(FLAME_TIME * TICK_RATE);
const CURSES = Object.keys(CURSE_INFO);
const POWERUPS = new Set(['bomb', 'fire', 'speed', 'kick', 'pierce', 'shield']);
const ITEM_TABLE = {
  normal: [['bomb', 22], ['fire', 22], ['speed', 14], ['kick', 7], ['pierce', 4], ['shield', 6], ['remote', 4], ['banana', 6], ['mega', 3], ['glove', 5], ['decoy', 4], ['magnet', 4], ['skull', 7]],
  chaos: [['bomb', 16], ['fire', 16], ['speed', 10], ['kick', 8], ['pierce', 6], ['shield', 6], ['remote', 7], ['banana', 10], ['mega', 7], ['glove', 8], ['decoy', 7], ['magnet', 7], ['skull', 12]],
};
const MOD_IDS = Object.keys(MODIFIERS);
const ITEM_CHANCE = { normal: 0.38, lots: 0.6, chaos: 0.7 };
const ENEMY_DEF = {
  chispa: { hp: 1, speed: 2.3 },
  tragon: { hp: 2, speed: 1.4 },
  espectro: { hp: 1, speed: 1.25 },
  topo: { hp: 1, speed: 0 },
  petardero: { hp: 1, speed: 1.8 },
  jefe: { hp: 10, speed: 1.15 },
};
const rnd = Math.random;
const pick = (a) => a[(rnd() * a.length) | 0];
const r3 = (v) => Math.round(v * 1000) / 1000;

// Reparte jugadores ordenados por equipo alternando equipos: R, A, V, R, A, V…
function interleave(sorted, teams) {
  const byTeam = Array.from({ length: teams }, () => []);
  for (const p of sorted) byTeam[p.team].push(p);
  const out = [];
  for (let k = 0; out.length < sorted.length; k++) for (const t of byTeam) if (t[k]) out.push(t[k]);
  return out;
}

function weighted(table) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [k, w] of table) { r -= w; if (r <= 0) return k; }
  return table[0][0];
}

export class Game {
  constructor({ players, settings, broadcast, onMatchEnd }) {
    this.settings = settings;
    this.mode = ['coop', 'paint'].includes(settings.mode) ? settings.mode : 'versus';
    this.pvp = this.mode !== 'coop'; // versus y pintabombas: jugadores contra jugadores
    this.ff = settings.friendlyFire === 'on'; // fuego amigo entre compañeros de equipo
    this.broadcast = broadcast;
    this.onMatchEnd = onMatchEnd;
    this.tickN = 0;
    this.nid = 1;
    this.players = new Map();
    // Equipos (versus y pintabombas): 0 = sin equipos, 2, 3 o 4 equipos (según validTeamCounts)
    this.teams = this.pvp && ['2', '3', '4'].includes(String(settings.teams)) ? +settings.teams : 0;
    this.teamWins = Array(this.teams).fill(0);
    for (const pl of players) {
      const p = this.makePlayer(pl);
      p.team = this.teams ? Math.abs(pl.team | 0) % this.teams : -1;
      this.players.set(pl.id, p);
    }
    this.lastMod = null;
    // Objetos y maldiciones elegidos en la sala (por defecto, todos)
    const itemsOff = new Set(settings.itemsOff || []);
    this.curseList = CURSES.filter((c) => !(settings.cursesOff || []).includes(c));
    if (!this.curseList.length) itemsOff.add('skull');
    this.itemTable = (settings.items === 'chaos' ? ITEM_TABLE.chaos : ITEM_TABLE.normal).filter(([t]) => !itemsOff.has(t));
    this.dropTable = this.itemTable.filter(([t]) => t !== 'skull');
    // Los sustos de fantasma usan las maldiciones suaves activadas; si no hay, cualquier activada
    const mild = this.curseList.filter((c) => c === 'reverse' || c === 'slow');
    this.booCurses = mild.length ? mild : this.curseList.filter((c) => !['hyper', 'diarrhea', 'potato'].includes(c));
    this.round = 0;
    this.matchOver = false;
    this.finished = false;
    this.startRound();
  }

  id() { return this.nid++; }
  sameTeam(a, b) { return this.teams > 0 && a && b && a !== b && a.team === b.team; }
  ev(e) { this.events.push(e); }
  cellOf(o) { return Math.floor(o.y) * this.W + Math.floor(o.x); }

  makePlayer(pl) {
    return {
      id: pl.id, name: pl.name, look: pl.look, bot: !!pl.bot,
      stats: { kills: 0, deaths: 0, suicides: 0, enemies: 0, items: 0, wins: 0, bombs: 0, boos: 0, waves: 0, paint: 0 },
      inputQ: [], ack: 0, x: 1.5, y: 1.5,
    };
  }

  resetPlayer(p, spawn) {
    Object.assign(p, {
      x: spawn.x + 0.5, y: spawn.y + 0.5, spawn,
      alive: true, ghost: false, dir: 3, lastDir: 0, moving: false, slip: 0, portalLock: false,
      bombs: 1, fire: 2, speedLvl: 0, kick: false, pierce: false, shield: false,
      special: null, charges: 0, curse: null, curseT: 0, curseLock: 0,
      inv: 0, booCd: 0, booImmune: 0, emote: -1, emoteT: 0, emoteCd: 0, stuck: 0, respawnT: 0,
      cell: spawn.y * this.W + spawn.x, collected: [], inputQ: [], brain: null,
    });
  }

  // ---------- Rondas ----------
  startRound() {
    this.round++;
    const s = this.settings;
    this.mapDef = s.map === 'random' ? pick(MAPS) : mapById(s.map);
    // Tamaño automático: normal hasta 4, grande con 5-6 y extra grande con 7-8
    const auto = this.players.size >= 7 ? 'xl' : this.players.size >= 5 ? 'big' : 'normal';
    this.size = s.size === 'xl' ? 'xl' : s.size === 'big' ? 'big' : s.size === 'normal' ? 'normal' : auto;
    this.big = this.size !== 'normal';
    const m = parseMap(this.mapDef, rnd, s.items === 'chaos' ? 0.78 : 0.72, this.size);
    this.W = m.w;
    this.H = m.h;
    this.grid = m.grid;
    this.floor = m.floor;
    this.spawns = m.spawns;
    this.portals = m.portals;
    this.vents = m.vents.map((v, k) => ({ x: v.x, y: v.y, t: 4 + k * 1.3 + rnd() * 2, warn: false }));
    this.graves = m.graves.map((g, k) => ({ x: g.x, y: g.y, t: 6 + k * 2.3 + rnd() * 6, state: 0 }));
    this.decoys = [];
    // Pintabombas: dueño de la pintura de cada casilla (-1 = sin pintar)
    this.paint = this.mode === 'paint' ? new Int8Array(m.w * m.h).fill(-1) : null;
    this.paintOwners = this.teams ? [] : [...this.players.keys()];
    this.bombs = [];
    this.items = [];
    this.enemies = [];
    this.flames = new Map();
    this.burning = [];
    this.shadows = [];
    this.events = [];
    this.itemsVer = 1;
    this.sentItemsVer = 0;
    // Duración de la ronda: elegida en la sala, o automática según el tamaño del mapa (2:00 / 2:30 / 3:00)
    const chosen = Number(s.roundTime);
    this.timeLeft = chosen >= 60 ? chosen : ROUND_TIME + (this.size === 'xl' ? 60 : this.big ? 30 : 0);
    this.suddenOn = s.sudden !== 'off';
    this.diff = DIFFICULTY[s.difficulty] || DIFFICULTY.normal;
    this.respawnT = this.diff.respawn;
    this.sudden = false;
    this.suddenT = 0;
    this.skyT = 1.5;
    this.phase = 'countdown';
    this.phaseT = 3.2;
    this.breakT = 0;
    this.wave = 0;
    this.waves = [3, 5, 8].includes(+s.waves) ? +s.waves : 5;
    this.world = {
      w: this.W,
      h: this.H,
      solid: (x, y) => this.grid[y * this.W + x] !== 0,
      bombAt: (x, y) => this.bombAtCell(x, y),
      floor: (x, y) => this.floor[y * this.W + x],
      portal: (x, y) => {
        const j = this.portals[y * this.W + x];
        return j === undefined ? null : { x: j % this.W, y: (j / this.W) | 0 };
      },
    };
    // Ruleta de ronda: un modificador distinto al de la ronda anterior
    this.mod = null;
    if (s.roulette !== 'off') {
      const pool = MOD_IDS.filter((m) => m !== this.lastMod && !(m === 'lluvia' && this.mode === 'coop'));
      this.mod = pick(pool);
      this.lastMod = this.mod;
    }
    if (this.mod === 'pista') {
      for (let i = 0; i < this.W * this.H; i++) if (this.floor[i] === F_NONE && this.grid[i] !== T_WALL) this.floor[i] = F_ICE;
    }
    this.fuse = this.mod === 'mecha' ? 1.6 : BOMB_FUSE;
    // Barco: se inclina cada pocos segundos y las bombas ruedan
    this.tilt = this.mapDef.tilt ? { t: 12 + rnd() * 5, warn: false, dir: 0 } : null;

    // Salidas: con equipos, los compañeros empiezan repartidos entre los rivales
    const order = [...this.players.values()];
    if (this.teams) order.sort((a, b) => a.team - b.team);
    const teamOrder = this.teams ? interleave(order, this.teams) : order;
    teamOrder.forEach((p, k) => this.resetPlayer(p, this.spawns[k % this.spawns.length]));
    for (const p of this.players.values()) {
      if (this.mod === 'turbo') p.speedLvl = 4;
      if (this.mod === 'futbol') { p.kick = true; p.bombs = 3; }
    }

    if (this.pvp) {
      this.versusEnemies = s.enemies === 'off' || s.enemies === 'none' ? 0
        : Math.round(versusEnemyCount(s.difficulty, this.players.size) * (this.size === 'xl' ? 1.4 : 1));
      for (let i = 0; i < this.versusEnemies; i++) this.spawnEnemy(pick(this.roster()));
    } else {
      this.nextWave(true);
    }
    this.broadcast({ t: 'roundStart', ...this.fullState() });
  }

  fullState() {
    return {
      mapId: this.mapDef.id,
      w: this.W,
      h: this.H,
      difficulty: this.settings.difficulty || 'normal',
      mode: this.mode,
      round: this.round,
      target: this.settings.rounds,
      wave: this.wave,
      waves: this.waves,
      grid: this.grid.join(''),
      floor: this.floor,
      portals: this.portals,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, look: p.look, bot: p.bot, wins: p.stats.wins, team: p.team })),
      items: this.items.map((it) => [it.id, it.x, it.y, it.type]),
      mod: this.mod,
      size: this.size,
      ff: this.ff,
      paint: this.paint ? Array.from(this.paint) : null,
      paintOwners: this.paintOwners,
      teams: this.teams,
      teamWins: this.teamWins,
    };
  }

  nextWave(initial) {
    this.wave++;
    const roster = this.roster();
    const count = coopWaveCount(this.settings.difficulty, this.players.size, this.wave);
    if (!initial) {
      for (const p of this.players.values()) {
        if (p.alive) { p.stats.waves++; continue; }
        p.alive = true; p.ghost = false; p.inv = 60; p.curse = null; p.slip = 0;
        p.x = p.spawn.x + 0.5; p.y = p.spawn.y + 0.5; p.cell = this.cellOf(p);
        this.ev({ type: 'revive', id: p.id });
      }
      this.refillCrates();
    }
    for (let i = 0; i < count; i++) this.spawnEnemy(roster[(i + this.wave) % roster.length]);
    if (this.wave === this.waves) this.spawnEnemy('jefe');
    this.ev({ type: 'wave', n: this.wave, of: this.waves, boss: this.wave === this.waves });
  }

  refillCrates() {
    const players = [...this.players.values()];
    for (let i = 0; i < this.W * this.H; i++) {
      if (this.grid[i] !== 0 || this.floor[i] !== F_NONE || this.itemAt(i) || this.bombAtIdx(i)) continue;
      const x = i % this.W, y = (i / this.W) | 0;
      if (players.some((p) => Math.abs(p.x - 0.5 - x) + Math.abs(p.y - 0.5 - y) < 3)) continue;
      if (this.spawns.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 3)) continue;
      if (rnd() < 0.3) { this.grid[i] = T_CRATE; this.ev({ type: 'tile', i, v: T_CRATE }); }
    }
  }

  spawnEnemy(type) {
    const def = ENEMY_DEF[type];
    const players = [...this.players.values()].filter((p) => p.alive);
    const minDist = this.phase === 'countdown' ? 7 : 6;
    const far = (x, y) => players.every((p) => Math.abs(p.x - 0.5 - x) + Math.abs(p.y - 0.5 - y) >= minDist);
    const cand = [], crateCand = [];
    for (let i = 0; i < this.W * this.H; i++) {
      const x = i % this.W, y = (i / this.W) | 0;
      if (this.grid[i] === T_WALL || this.floor[i] === F_PORTAL || this.floor[i] === F_LAVA || this.bombAtIdx(i)) continue;
      if (!far(x, y)) continue;
      if (this.enemies.some((e) => this.cellOf(e) === i)) continue;
      (this.grid[i] === 0 ? cand : crateCand).push(i);
    }
    let i = cand.length ? pick(cand) : crateCand.length ? pick(crateCand) : -1;
    if (i < 0) return;
    if (this.grid[i] === T_CRATE) { this.grid[i] = 0; this.ev({ type: 'tile', i, v: 0 }); }
    const x = i % this.W, y = (i / this.W) | 0;
    const d = this.diff;
    const hp = type === 'jefe' ? bossHp(this.settings.difficulty, this.players.size) : def.hp + d.hp;
    const e = {
      id: this.id(), type, x: x + 0.5, y: y + 0.5, tx: x, ty: y, dir: 3,
      hp, maxHp: hp, inv: 0, speed: def.speed * d.speed, state: 'walk', t: 0, eaten: 0,
      bombT: (3 + rnd() * 4) * d.bombEvery, spawnT: 1.3, from: -1, dead: false,
    };
    if (type === 'topo') { e.state = 'under'; e.t = 1.5 + rnd() * 2; }
    this.enemies.push(e);
  }

  // Tipos de monstruo del mapa + los que añade la dificultad
  roster() {
    return [...new Set([...this.mapDef.enemies, ...this.diff.extra])];
  }

  // ---------- Entradas ----------
  input(id, m) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    const d = m.d | 0;
    p.inputQ.push({ s: m.s | 0, d: d >= 0 && d <= 4 ? d : 0, b: !!m.b, e: !!m.e });
    if (p.inputQ.length > 12) p.inputQ.splice(0, p.inputQ.length - 12);
  }

  emote(id, e) {
    const p = this.players.get(id);
    if (!p || p.emoteCd > 0) return;
    const k = e | 0;
    if (k < 0 || k >= EMOTES.length) return;
    p.emote = k; p.emoteT = 70; p.emoteCd = 25;
    this.ev({ type: 'emote', id, e: k });
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.ev({ type: 'left', id, name: p.name });
  }

  // ---------- Bucle ----------
  tick() {
    if (this.finished) return;
    this.tickN++;
    this.events = [];
    this._dk = -1;
    if (this.phase === 'countdown') {
      this.phaseT -= DT;
      for (const p of this.players.values()) this.drainInputs(p);
      if (this.phaseT <= 0) { this.phase = 'play'; this.ev({ type: 'go' }); }
    } else if (this.phase === 'play' || this.phase === 'ending') {
      this.simulate();
    } else if (this.phase === 'roundOver') {
      for (const p of this.players.values()) this.drainInputs(p);
      this.phaseT -= DT;
      if (this.phaseT <= 0) {
        if (this.matchOver) return this.finishMatch();
        this.startRound();
        return;
      }
    }
    this.sendSnapshot();
  }

  drainInputs(p) {
    if (p.inputQ.length) { p.ack = p.inputQ[p.inputQ.length - 1].s; p.inputQ.length = 0; }
  }

  simulate() {
    for (const p of this.players.values()) {
      if (p.emoteT > 0) p.emoteT--;
      if (p.emoteCd > 0) p.emoteCd--;
      if (p.inv > 0) p.inv--;
      if (p.curseLock > 0) p.curseLock--;
      if (p.curse) {
        p.curseT -= DT;
        if (p.curseT <= 0) {
          const wasPotato = p.curse === 'potato';
          p.curse = null;
          this.ev({ type: 'uncurse', id: p.id });
          if (wasPotato && p.alive) this.explodePotato(p);
        }
      }
      if (p.booCd > 0) p.booCd -= DT;
      if (p.booImmune > 0) p.booImmune -= DT;
      if (this.mode === 'paint' && !p.alive && p.respawnT > 0) {
        p.respawnT -= DT;
        if (p.respawnT <= 0) this.respawn(p);
      }

      if (p.bot) {
        this.applyInput(p, botInput(this, p));
      } else {
        const n = p.inputQ.length > 4 ? 2 : 1;
        for (let k = 0; k < n && p.inputQ.length; k++) {
          const inp = p.inputQ.shift();
          p.ack = inp.s;
          this.applyInput(p, inp);
        }
      }
    }
    this.updateBombs();
    this.updateBurning();
    this.updateFlames();
    this.updateEnemies();
    this.updateVents();
    this.updateSky();
    this.updateTilt();
    this.updateDecoys();
    this.updateGraves();
    this.checkContacts();
    this.checkEnd();
  }

  applyInput(p, inp) {
    const res = movePlayer(this.world, p, inp.d | 0, DT);
    if (!p.alive) return;
    if (res.hit && !res.hit.assisted && p.kick) {
      const b = this.bombAtCell(res.hit.x, res.hit.y);
      if (b && !b.mv) this.kickBomb(b, res.dir);
    }
    if (res.tp) this.ev({ type: 'tp', id: p.id });
    const ci = this.cellOf(p);
    if (ci !== p.cell) {
      p.cell = ci;
      const peel = this.items.find((it) => it.type === 'peel' && it.y * this.W + it.x === ci);
      if (peel && !p.slip) {
        this.removeItem(peel);
        p.slip = p.lastDir || p.dir || 3;
        this.ev({ type: 'slip', id: p.id });
      }
    }
    this.pickup(p, ci);
    if (inp.b || p.curse === 'diarrhea') this.placeBomb(p, !inp.b);
    if (inp.e) this.useSpecial(p);
  }

  // ---------- Bombas ----------
  bombAtCell(x, y) {
    for (const b of this.bombs) if (!b.dead && !b.fly && Math.floor(b.x) === x && Math.floor(b.y) === y) return b;
    return null;
  }
  bombAtIdx(i) { return this.bombAtCell(i % this.W, (i / this.W) | 0); }

  placeBomb(p, auto) {
    if (p.curse === 'nobomb') return null;
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    if (this.grid[cy * this.W + cx] !== 0 || this.bombAtCell(cx, cy)) return null;
    let mine = 0;
    for (const b of this.bombs) if (b.owner === p.id && !b.mega && !b.dead) mine++;
    if (mine >= p.bombs) return null;
    const remote = p.special === 'remote';
    const b = {
      id: this.id(), owner: p.id, x: cx + 0.5, y: cy + 0.5,
      timer: remote ? 12 : this.fuse, fuse: remote ? 12 : this.fuse,
      range: (p.curse === 'tiny' ? 1 : p.fire) + (this.mod === 'gigantes' ? 2 : 0), pierce: p.pierce, remote, mega: false,
      mv: 0, sp: 0, conv: false, plock: false, skin: p.look.bomb, dead: false,
    };
    this.bombs.push(b);
    p.stats.bombs++;
    this.ev({ type: 'place', x: cx, y: cy, auto: !!auto });
    return b;
  }

  // Guante: lanza la bomba de tu casilla (o una nueva) 3 casillas por encima de todo.
  throwBomb(p) {
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    const v = DIRS[p.dir || 3];
    let b = this.bombAtCell(cx, cy);
    if (b && (b.mv || b.fly)) return;
    const land = this.landingCell(cx, cy, v, 3);
    if (!land) return; // no hay dónde caer: no se lanza ni se pone bomba
    if (!b) b = this.placeBomb(p, false);
    if (!b) return;
    const dist = Math.abs(land.x - cx) + Math.abs(land.y - cy);
    b.fly = { fx: cx + 0.5, fy: cy + 0.5, tx: land.x + 0.5, ty: land.y + 0.5, t: 0, dur: Math.max(0.35, dist * 0.11), v };
    this.ev({ type: 'throw', id: p.id, x: cx, y: cy });
  }

  // Primera casilla libre a partir de `from` casillas en la dirección v (si no, la última libre antes).
  landingCell(cx, cy, v, from) {
    const free = (x, y) => x > 0 && y > 0 && x < this.W - 1 && y < this.H - 1 && this.grid[y * this.W + x] === 0 && !this.bombAtCell(x, y);
    for (let k = from; k <= from + 5; k++) {
      const x = cx + v.x * k, y = cy + v.y * k;
      if (x <= 0 || y <= 0 || x >= this.W - 1 || y >= this.H - 1) break;
      if (free(x, y)) return { x, y };
    }
    for (let k = from - 1; k >= 1; k--) if (free(cx + v.x * k, cy + v.y * k)) return { x: cx + v.x * k, y: cy + v.y * k };
    return null;
  }

  updateFlying(b) {
    const f = b.fly;
    f.t += DT / f.dur;
    if (f.t < 1) {
      b.x = f.fx + (f.tx - f.fx) * f.t;
      b.y = f.fy + (f.ty - f.fy) * f.t;
      return;
    }
    // Aterriza; si la casilla se ha ocupado, rebota una más
    const tx = Math.floor(f.tx), ty = Math.floor(f.ty);
    b.fly = null;
    b.x = f.tx; b.y = f.ty;
    if (this.grid[ty * this.W + tx] !== 0 || this.bombs.some((o) => o !== b && !o.dead && !o.fly && Math.floor(o.x) === tx && Math.floor(o.y) === ty)) {
      const land = this.landingCell(tx, ty, f.v, 1);
      if (land) { b.fly = { fx: b.x, fy: b.y, tx: land.x + 0.5, ty: land.y + 0.5, t: 0, dur: 0.25, v: f.v }; return; }
    }
    this.ev({ type: 'land', x: tx, y: ty });
  }

  useSpecial(p) {
    const cx = Math.floor(p.x), cy = Math.floor(p.y), ci = cy * this.W + cx;
    if (p.special === 'remote') {
      let any = false;
      for (const b of this.bombs) if (b.owner === p.id && b.remote && !b.dead) { b.timer = 0; any = true; }
      if (any) this.ev({ type: 'click', id: p.id });
    } else if (p.special === 'banana') {
      if (this.itemAt(ci) || p.charges <= 0) return;
      this.addItem(cx, cy, 'peel');
      p.charges--;
      if (p.charges <= 0) p.special = null;
      this.ev({ type: 'peel', x: cx, y: cy });
    } else if (p.special === 'decoy') {
      this.spawnDecoy(p);
    } else if (p.special === 'magnet') {
      this.useMagnet(p);
    } else if (p.special === 'glove') {
      this.throwBomb(p);
    } else if (p.special === 'mega') {
      if (this.grid[ci] !== 0 || this.bombAtCell(cx, cy)) return;
      this.bombs.push({
        id: this.id(), owner: p.id, x: cx + 0.5, y: cy + 0.5, timer: this.fuse + 0.4, fuse: this.fuse + 0.4,
        range: 8, pierce: true, remote: false, mega: true, mv: 0, sp: 0, conv: false, plock: false,
        skin: p.look.bomb, dead: false,
      });
      p.special = null; p.charges = 0;
      this.ev({ type: 'place', x: cx, y: cy, mega: true });
    }
  }

  bombBlocked(b, d) {
    const v = DIRS[d];
    const nx = Math.floor(b.x) + v.x, ny = Math.floor(b.y) + v.y;
    if (nx < 0 || ny < 0 || nx >= this.W || ny >= this.H) return true;
    if (this.grid[ny * this.W + nx] !== 0) return true;
    if (this.bombAtCell(nx, ny)) return true;
    for (const p of this.players.values()) if (p.alive && Math.floor(p.x) === nx && Math.floor(p.y) === ny) return true;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0 || (e.type === 'topo' && e.state === 'under')) continue;
      if (this.cellOf(e) === ny * this.W + nx) return true;
    }
    return false;
  }

  kickBomb(b, d) {
    if (this.bombBlocked(b, d)) return;
    b.mv = d; b.sp = KICK_SPEED; b.conv = false;
    this.ev({ type: 'kick', x: Math.floor(b.x), y: Math.floor(b.y) });
  }

  moveBomb(b) {
    const v = DIRS[b.mv];
    const cx = Math.floor(b.x), cy = Math.floor(b.y);
    const ccx = cx + 0.5, ccy = cy + 0.5;
    const nx = b.x + v.x * b.sp * DT, ny = b.y + v.y * b.sp * DT;
    const before = (ccx - b.x) * v.x + (ccy - b.y) * v.y;
    const after = (ccx - nx) * v.x + (ccy - ny) * v.y;
    if (before >= 0 && after <= 0) {
      const ci = cy * this.W + cx;
      if (this.floor[ci] === F_PORTAL && !b.plock) {
        const j = this.portals[ci];
        if (j !== undefined) {
          b.x = (j % this.W) + 0.5; b.y = ((j / this.W) | 0) + 0.5; b.plock = true;
          this.ev({ type: 'btp', x: j % this.W, y: (j / this.W) | 0 });
          return;
        }
      }
      const cd = convDir(this.floor[ci]);
      if (b.conv) {
        if (!cd) { b.x = ccx; b.y = ccy; b.mv = 0; b.conv = false; return; }
        if (cd !== b.mv) { b.x = ccx; b.y = ccy; b.mv = cd; return; }
      }
      if (this.bombBlocked(b, b.mv)) {
        b.x = ccx; b.y = ccy; b.mv = 0; b.conv = false;
        return;
      }
    }
    b.x = nx; b.y = ny;
    if (Math.floor(b.x) !== cx || Math.floor(b.y) !== cy) b.plock = false;
  }

  updateBombs() {
    for (const b of this.bombs) {
      if (b.dead) continue;
      if (b.fly) { this.updateFlying(b); continue; } // la mecha se pausa en el aire
      if (b.mv) this.moveBomb(b);
      else {
        const cd = convDir(this.floor[this.cellOf(b)]);
        if (cd && !this.bombBlocked(b, cd)) { b.mv = cd; b.sp = CONV_SPEED; b.conv = true; }
      }
      b.timer -= DT;
    }
    for (const b of this.bombs) if (!b.dead && !b.fly && b.timer <= 0) this.explodeBomb(b);
    this.bombs = this.bombs.filter((b) => !b.dead);
  }

  explodeBomb(b) {
    b.dead = true;
    const src = { pid: b.owner && this.players.has(b.owner) ? b.owner : null, kind: b.kind || 'bomb' };
    if (b.owner && !src.pid) src.kind = 'ghostbomb';
    this.explosionAt(Math.floor(b.x), Math.floor(b.y), b.range, b.pierce, src, b.mega ? 'mega' : 'normal');
  }

  // Patata caliente: explota en quien la tenga. El mérito es de quien se la pasó (si no es compañero).
  explodePotato(p) {
    const from = p.potatoFrom ? this.players.get(p.potatoFrom) : null;
    const pid = from && !this.sameTeam(from, p) ? from.id : null;
    this.ev({ type: 'potato', id: p.id });
    this.explosionAt(Math.floor(p.x), Math.floor(p.y), 2, false, { pid, kind: 'potato', forced: p.id }, 'mega');
  }

  // Pintabombas: reaparecer en la salida más alejada de los rivales
  respawn(p) {
    const foes = [...this.players.values()].filter((o) => o.alive && o !== p && !this.sameTeam(o, p));
    let best = this.spawns[0], bd = -1;
    for (const s of this.spawns) {
      const d = foes.length ? Math.min(...foes.map((o) => Math.abs(o.x - s.x - 0.5) + Math.abs(o.y - s.y - 0.5))) : rnd();
      if (d > bd) { bd = d; best = s; }
    }
    const i = best.y * this.W + best.x;
    if (this.grid[i] === T_CRATE) { this.grid[i] = 0; this.ev({ type: 'tile', i, v: 0 }); }
    this.resetPlayer(p, best);
    if (this.mod === 'turbo') p.speedLvl = 4;
    if (this.mod === 'futbol') { p.kick = true; p.bombs = 3; }
    p.inv = 75;
    this.ev({ type: 'revive', id: p.id });
  }

  // Señuelo: un Frijolito falso con tu aspecto que camina recto y explota al tocarlo
  spawnDecoy(p) {
    if (p.charges <= 0) return;
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    this.decoys.push({ id: this.id(), owner: p.id, x: cx + 0.5, y: cy + 0.5, tx: cx, ty: cy, dir: p.dir || 3, t: 7, from: -1 });
    p.charges--;
    if (p.charges <= 0) p.special = null;
    this.ev({ type: 'decoy', id: p.id, x: cx, y: cy });
  }

  updateDecoys() {
    for (const d of this.decoys) {
      d.t -= DT;
      // moverse de casilla en casilla
      const tx = d.tx + 0.5, ty = d.ty + 0.5, step = 3.2 * DT;
      if (Math.abs(tx - d.x) + Math.abs(ty - d.y) <= step) {
        d.x = tx; d.y = ty;
        const ci = d.ty * this.W + d.tx;
        const free = (j) => this.grid[j] === 0 && !this.bombAtIdx(j);
        const ahead = ci + DIRS[d.dir].x + DIRS[d.dir].y * this.W;
        let next = free(ahead) ? ahead : -1;
        if (next < 0) {
          const opts = [1, 2, 3, 4].map((k) => ({ k, j: ci + DIRS[k].x + DIRS[k].y * this.W })).filter((o) => free(o.j) && o.j !== d.from);
          const o = opts.length ? pick(opts) : null;
          if (o) { d.dir = o.k; next = o.j; }
        }
        if (next >= 0) { d.from = ci; d.tx = next % this.W; d.ty = (next / this.W) | 0; }
      } else {
        d.x += Math.sign(tx - d.x) * Math.min(step, Math.abs(tx - d.x));
        d.y += Math.sign(ty - d.y) * Math.min(step, Math.abs(ty - d.y));
      }
      // ¿explota?
      const owner = this.players.get(d.owner);
      const touched = [...this.players.values()].some((o) => o.alive && o.id !== d.owner && !this.sameTeam(o, owner)
        && Math.abs(o.x - d.x) < 0.6 && Math.abs(o.y - d.y) < 0.6);
      if (d.t <= 0 || touched || this.flames.has(this.cellOf(d))) {
        d.dead = true;
        this.ev({ type: 'decoyBoom', x: d.x, y: d.y, id: d.owner });
        this.explosionAt(Math.floor(d.x), Math.floor(d.y), 2, false, { pid: owner ? d.owner : null, kind: 'decoy' }, 'normal');
      }
    }
    this.decoys = this.decoys.filter((d) => !d.dead);
  }

  // Imán: recoge los objetos a 4 casillas o menos y aparta las bombas alineadas cercanas
  useMagnet(p) {
    if (p.charges <= 0) return;
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    const pulled = this.items.filter((it) => it.type !== 'peel' && Math.abs(it.x - cx) + Math.abs(it.y - cy) <= 4);
    const from = pulled.map((it) => [it.x, it.y, it.type]);
    for (const it of pulled) this.collect(p, it);
    let pushed = 0;
    for (const b of this.bombs) {
      if (b.dead || b.fly || b.mv) continue;
      const bx = Math.floor(b.x), by = Math.floor(b.y);
      const dx = bx - cx, dy = by - cy;
      if ((dx !== 0 && dy !== 0) || (dx === 0 && dy === 0) || Math.abs(dx) + Math.abs(dy) > 3) continue;
      const d = dx > 0 ? 2 : dx < 0 ? 4 : dy > 0 ? 3 : 1;
      if (!this.bombBlocked(b, d)) { b.mv = d; b.sp = KICK_SPEED; b.conv = false; pushed++; }
    }
    p.charges--;
    if (p.charges <= 0) p.special = null;
    this.ev({ type: 'magnet', id: p.id, x: cx, y: cy, items: from, pushed });
  }

  // Cementerio: las tumbas tiemblan y sale una mano de zombi que agarra a quien esté cerca
  updateGraves() {
    for (const g of this.graves) {
      g.t -= DT;
      if (g.state === 0 && g.t < 1.5) { g.state = 1; this.ev({ type: 'gwarn', x: g.x, y: g.y }); }
      else if (g.state === 1 && g.t <= 0) {
        g.state = 2; g.t = 1.6;
        const near = (o) => Math.abs(Math.floor(o.x) - g.x) + Math.abs(Math.floor(o.y) - g.y) <= 1;
        for (const p of this.players.values()) {
          if (!p.alive || p.inv > 0 || !near(p)) continue;
          p.stuck = 1.4;
          this.ev({ type: 'grab', id: p.id, x: g.x, y: g.y });
        }
        this.ev({ type: 'hand', x: g.x, y: g.y });
        // a veces se escapa un espectro de la tumba
        if (this.settings.enemies !== 'off' && this.enemies.length < 8 && rnd() < 0.3) {
          const e = { id: this.id(), type: 'espectro', x: g.x + 0.5, y: g.y + 0.5, tx: g.x, ty: g.y, dir: 3, hp: 1 + this.diff.hp, maxHp: 1 + this.diff.hp,
            inv: 0, speed: 1.25 * this.diff.speed, state: 'walk', t: 0, eaten: 0, bombT: 99, spawnT: 1.0, from: -1, dead: false };
          this.enemies.push(e);
        }
      } else if (g.state === 2 && g.t <= 0) { g.state = 0; g.t = 12 + rnd() * 8; }
    }
  }

  // Barco: aviso, inclinación y todas las bombas ruedan hacia ese lado
  updateTilt() {
    const tl = this.tilt;
    if (!tl) return;
    tl.t -= DT;
    if (!tl.warn && tl.t < 2) {
      tl.warn = true;
      tl.dir = rnd() < 0.5 ? 2 : 4;
      this.ev({ type: 'tiltWarn', dir: tl.dir });
    }
    if (tl.t <= 0) {
      let n = 0;
      for (const b of this.bombs) {
        if (b.dead || b.fly || b.mv) continue;
        if (!this.bombBlocked(b, tl.dir)) { b.mv = tl.dir; b.sp = 4.5; b.conv = false; n++; }
      }
      this.ev({ type: 'tilt', dir: tl.dir, n });
      tl.t = 14 + rnd() * 6; tl.warn = false;
    }
  }

  blastCells(cx, cy, range, pierce) {
    const cells = [cy * this.W + cx];
    for (let d = 1; d <= 4; d++) {
      const v = DIRS[d];
      for (let r = 1; r <= range; r++) {
        const x = cx + v.x * r, y = cy + v.y * r;
        if (x < 0 || y < 0 || x >= this.W || y >= this.H) break;
        const i = y * this.W + x;
        const t = this.grid[i];
        if (t === T_WALL) break;
        cells.push(i);
        if (t === T_CRATE && !pierce) break;
      }
    }
    return cells;
  }

  explosionAt(cx, cy, range, pierce, src, style) {
    const cells = this.blastCells(cx, cy, range, pierce);
    for (const i of cells) {
      if (this.grid[i] === T_CRATE) this.breakCrate(i);
      this.flames.set(i, { t: FLAME_TICKS, src });
      const ob = this.bombAtIdx(i);
      if (ob && ob.timer > 0.1) ob.timer = 0.1;
      const it = this.itemAt(i);
      if (it && this.tickN - it.born > 12) { this.removeItem(it); this.ev({ type: 'burnItem', x: it.x, y: it.y }); }
    }
    // Pintabombas: las explosiones de un jugador pintan el suelo de su color
    let pi = -1;
    if (this.paint && src.pid) {
      pi = this.paintIdx(src.pid);
      const who = this.players.get(src.pid);
      if (pi >= 0) {
        for (const i of cells) {
          if (this.grid[i] === T_WALL || this.paint[i] === pi) continue;
          this.paint[i] = pi;
          if (who) who.stats.paint++;
        }
      }
    }
    // o: dueño (para el estilo de explosión del cliente), p: índice de pintura
    this.ev({ type: 'boom', x: cx, y: cy, c: cells, s: style, o: src.pid || null, p: pi });
  }

  breakCrate(i) {
    if (this.burning.some((b) => b.i === i)) return;
    this.burning.push({ i, t: 12 });
    this.ev({ type: 'crate', i });
  }

  updateBurning() {
    for (const b of this.burning) {
      if (--b.t > 0) continue;
      this.grid[b.i] = 0;
      this.ev({ type: 'tile', i: b.i, v: 0 });
      if (this.itemTable.length && rnd() < (ITEM_CHANCE[this.settings.items] || ITEM_CHANCE.normal)) {
        this.addItem(b.i % this.W, (b.i / this.W) | 0, weighted(this.itemTable));
      }
    }
    this.burning = this.burning.filter((b) => b.t > 0);
  }

  updateFlames() {
    for (const [i, f] of this.flames) {
      if (--f.t <= 0) this.flames.delete(i);
    }
  }

  // ---------- Objetos ----------
  itemAt(i) { return this.items.find((it) => it.y * this.W + it.x === i) || null; }
  addItem(x, y, type) {
    this.items.push({ id: this.id(), x, y, type, born: this.tickN });
    this.itemsVer++;
  }
  removeItem(it) {
    const k = this.items.indexOf(it);
    if (k >= 0) { this.items.splice(k, 1); this.itemsVer++; }
  }

  pickup(p, ci) {
    const it = this.items.find((o) => o.type !== 'peel' && o.y * this.W + o.x === ci);
    if (it) this.collect(p, it);
  }

  collect(p, it) {
    this.removeItem(it);
    p.stats.items++;
    switch (it.type) {
      case 'bomb': p.bombs = Math.min(MAX_BOMBS, p.bombs + 1); break;
      case 'fire': p.fire = Math.min(MAX_FIRE, p.fire + 1); break;
      case 'speed': p.speedLvl = Math.min(MAX_SPEED_LVL, p.speedLvl + 1); break;
      case 'kick': p.kick = true; break;
      case 'pierce': p.pierce = true; break;
      case 'shield': p.shield = true; break;
      case 'remote': p.special = 'remote'; p.charges = 0; break;
      case 'banana': p.special = 'banana'; p.charges = 3; break;
      case 'mega': p.special = 'mega'; p.charges = 1; break;
      case 'glove': p.special = 'glove'; p.charges = 0; break;
      case 'decoy': p.special = 'decoy'; p.charges = 2; break;
      case 'magnet': p.special = 'magnet'; p.charges = 3; break;
      case 'skull': {
        if (!this.curseList.length) break;
        const c = pick(this.curseList);
        p.potatoFrom = null;
        this.curse(p, c, c === 'potato' ? POTATO_TIME : CURSE_TIME);
        break;
      }
    }
    if (POWERUPS.has(it.type)) p.collected.push(it.type);
    this.ev({ type: 'pick', id: p.id, it: it.type, x: it.x, y: it.y });
  }

  curse(p, kind, time) {
    p.curse = kind; p.curseT = time; p.curseLock = 30;
    this.ev({ type: 'curse', id: p.id, c: kind });
  }

  scatter(p) {
    const bag = p.collected.sort(() => rnd() - 0.5).slice(0, 3);
    for (const type of bag) {
      for (let tries = 0; tries < 40; tries++) {
        const i = (rnd() * this.W * this.H) | 0;
        if (this.grid[i] !== 0 || this.itemAt(i) || this.bombAtIdx(i) || this.flames.has(i) || this.floor[i] === F_LAVA || this.floor[i] === F_PORTAL) continue;
        this.addItem(i % this.W, (i / this.W) | 0, type);
        this.items[this.items.length - 1].born = this.tickN;
        break;
      }
    }
  }

  // ---------- Daño ----------
  hurtPlayer(p, src) {
    if (!p.alive || p.inv > 0) return;
    // Fuego amigo (ajuste de la sala): si está apagado, las bombas de un compañero no te dañan
    if (!this.ff && src.pid && src.pid !== p.id && this.sameTeam(this.players.get(src.pid), p)) return;
    if (p.shield) {
      p.shield = false; p.inv = 50;
      this.ev({ type: 'shield', id: p.id });
      return;
    }
    p.alive = false; p.ghost = this.mode !== 'paint'; p.booCd = 4; p.diedAt = this.tickN; p.stuck = 0;
    p.slip = 0; p.curse = null; p.moving = false;
    if (this.mode === 'paint') p.respawnT = 3; // en Pintabombas vuelves a los 3 s
    p.stats.deaths++;
    let how = src.kind, killer = null;
    if (src.pid) {
      if (src.pid === p.id) { how = 'self'; p.stats.suicides++; }
      else {
        how = 'kill'; killer = src.pid;
        const k = this.players.get(src.pid);
        if (k) k.stats.kills++;
      }
    }
    this.ev({ type: 'die', id: p.id, k: killer, how, x: p.x, y: p.y });
    this.scatter(p);
  }

  checkContacts() {
    const list = [...this.players.values()];
    for (const p of list) {
      if (!p.alive) continue;
      const f = this.flames.get(this.cellOf(p));
      if (f) this.hurtPlayer(p, f.src);
    }
    for (const p of list) {
      if (!p.alive || p.inv > 0) continue;
      for (const e of this.enemies) {
        if (e.dead || !this.enemyDangerous(e)) continue;
        const reach = e.type === 'jefe' ? 0.95 : 0.7;
        if (Math.abs(e.x - p.x) < reach && Math.abs(e.y - p.y) < reach) { this.hurtPlayer(p, { kind: e.type }); break; }
      }
    }
    // Maldiciones contagiosas y abucheos de fantasmas
    for (const a of list) {
      for (const b of list) {
        if (a === b || Math.abs(a.x - b.x) > 0.65 || Math.abs(a.y - b.y) > 0.65) continue;
        if (a.alive && b.alive && a.curse && !b.curse && a.curseLock <= 0 && b.curseLock <= 0) {
          this.curse(b, a.curse, a.curseT);
          if (a.curse === 'potato') b.potatoFrom = a.id;
          a.curse = null; a.curseLock = 30;
          this.ev({ type: 'pass', from: a.id, to: b.id, c: b.curse });
        }
        if (a.ghost && b.alive && a.booCd <= 0 && b.inv <= 0 && this.booCurses.length && !this.sameTeam(a, b)) {
          if (b.shield) { this.scareGhost(a, b.x, b.y, b.id); continue; } // el escudo espanta
          if (b.booImmune > 0 || b.curse) continue; // recién asustado o ya maldito
          const ghosts = list.filter((g) => g.ghost).length;
          a.booCd = 8 + 3 * (ghosts - 1); a.stats.boos++;
          b.booImmune = 7;
          this.curse(b, pick(this.booCurses), 2.5);
          this.ev({ type: 'boo', from: a.id, to: b.id });
        }
      }
    }
    // Las explosiones espantan a los fantasmas
    for (const g of list) {
      if (g.ghost && this.tickN - (g.diedAt || 0) > 36 && this.flames.has(this.cellOf(g))) this.scareGhost(g, g.x, g.y, null);
    }
  }

  // Manda al fantasma a la esquina más lejana y le reinicia el enfriamiento del susto.
  scareGhost(g, fromX, fromY, by) {
    const corners = [[1.5, 1.5], [this.W - 1.5, 1.5], [1.5, this.H - 1.5], [this.W - 1.5, this.H - 1.5]];
    let best = corners[0], bd = -1;
    for (const c of corners) {
      const d = Math.abs(c[0] - fromX) + Math.abs(c[1] - fromY);
      if (d > bd) { bd = d; best = c; }
    }
    this.ev({ type: 'scare', id: g.id, x: g.x, y: g.y, by });
    g.x = best[0]; g.y = best[1];
    g.booCd = Math.max(g.booCd, 10);
  }

  // ---------- Enemigos ----------
  enemyDangerous(e) {
    if (e.spawnT > 0) return false;
    if (e.type === 'topo') return e.state === 'up';
    return true;
  }
  enemyVulnerable(e) {
    if (e.spawnT > 0 || e.inv > 0) return false;
    if (e.type === 'topo') return e.state === 'up';
    return true;
  }

  passableE(e, i) {
    const x = i % this.W, y = (i / this.W) | 0;
    if (x < 1 || y < 1 || x >= this.W - 1 || y >= this.H - 1) return false;
    const t = this.grid[i];
    if (t === T_WALL) return false;
    if (t === T_CRATE) return e.type === 'espectro';
    if (this.bombAtIdx(i)) return e.type === 'tragon' || e.type === 'espectro';
    return true;
  }

  updateEnemies() {
    // Difícil/Pesadilla: en versus van llegando refuerzos hasta el máximo inicial
    if (this.pvp && this.versusEnemies > 0 && this.diff.respawn > 0) {
      this.respawnT -= DT;
      if (this.respawnT <= 0) {
        this.respawnT = this.diff.respawn;
        if (this.enemies.length < this.versusEnemies) { this.spawnEnemy(pick(this.roster())); this.ev({ type: 'reinforce' }); }
      }
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.inv > 0) e.inv--;
      if (e.spawnT > 0) { e.spawnT -= DT; continue; }
      if (e.type === 'topo') this.updTopo(e);
      else this.updWalker(e);
    }
    for (const e of this.enemies) {
      if (e.dead || !this.enemyVulnerable(e)) continue;
      const f = this.flames.get(this.cellOf(e));
      if (f) this.hurtEnemy(e, f.src);
    }
    const before = this.enemies.length;
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.mode === 'coop' && before > 0 && this.enemies.length === 0 && this.phase === 'play') {
      if (this.wave >= this.waves) {
        this.coopResult = 'win';
        for (const p of this.players.values()) if (p.alive) p.stats.waves++;
        this.phase = 'ending'; this.endT = 1.5;
      } else {
        this.breakT = 3.5;
        this.ev({ type: 'cleared', n: this.wave });
      }
    }
    if (this.breakT > 0) {
      this.breakT -= DT;
      if (this.breakT <= 0 && this.phase === 'play') this.nextWave(false);
    }
  }

  hurtEnemy(e, src) {
    e.hp--; e.inv = 24;
    this.ev({ type: 'ehit', id: e.id });
    if (e.hp > 0) return;
    e.dead = true;
    const k = src.pid ? this.players.get(src.pid) : null;
    if (k) k.stats.enemies += e.type === 'jefe' ? 5 : 1;
    this.ev({ type: 'ekill', t: e.type, x: e.x, y: e.y, by: src.pid || null });
    const ci = this.cellOf(e);
    if (this.dropTable.length && this.grid[ci] === 0 && !this.itemAt(ci) && rnd() < (e.type === 'jefe' ? 1 : 0.3)) {
      this.addItem(ci % this.W, (ci / this.W) | 0, weighted(this.dropTable));
      this.items[this.items.length - 1].born = this.tickN;
    }
  }

  updWalker(e) {
    if (e.state === 'swell') {
      e.t -= DT;
      if (e.t <= 0) {
        e.dead = true;
        this.explosionAt(Math.floor(e.x), Math.floor(e.y), 3, false, { kind: 'tragon' }, 'burp');
        this.ev({ type: 'burp', x: e.x, y: e.y });
      }
      return;
    }
    if (e.type === 'petardero' || e.type === 'jefe') e.bombT -= DT;
    const tx = e.tx + 0.5, ty = e.ty + 0.5;
    const dx = tx - e.x, dy = ty - e.y;
    const stepLen = e.speed * DT;
    if (Math.abs(dx) + Math.abs(dy) <= stepLen) {
      e.x = tx; e.y = ty;
      this.enemyArrive(e);
    } else {
      e.x += Math.sign(dx) * Math.min(stepLen, Math.abs(dx));
      e.y += Math.sign(dy) * Math.min(stepLen, Math.abs(dy));
    }
  }

  enemyArrive(e) {
    const ci = e.ty * this.W + e.tx;
    if (e.type === 'tragon') {
      const b = this.bombAtIdx(ci);
      if (b) {
        b.dead = true;
        this.bombs = this.bombs.filter((o) => o !== b);
        e.eaten++;
        this.ev({ type: 'gulp', x: e.x, y: e.y, n: e.eaten });
        if (e.eaten >= 3) { e.state = 'swell'; e.t = 1.6; return; }
      }
    }
    if ((e.type === 'petardero' || e.type === 'jefe') && e.bombT <= 0 && !this.bombAtIdx(ci) && this.grid[ci] === 0) {
      const boss = e.type === 'jefe';
      this.bombs.push({
        id: this.id(), owner: null, kind: e.type, x: e.tx + 0.5, y: e.ty + 0.5, timer: BOMB_FUSE, fuse: BOMB_FUSE,
        range: boss ? 3 : 2, pierce: false, remote: false, mega: false, mv: 0, sp: 0, conv: false, plock: false,
        skin: boss ? 'calavera' : 'clasica', dead: false,
      });
      e.bombT = (boss ? 2.5 + rnd() * 1.5 : 5 + rnd() * 3) * this.diff.bombEvery;
      this.ev({ type: 'place', x: e.tx, y: e.ty, enemy: true });
    }
    const next = this.chooseEnemyStep(e, ci);
    if (next < 0) return;
    e.from = ci;
    e.tx = next % this.W; e.ty = (next / this.W) | 0;
    const ddx = e.tx - (ci % this.W), ddy = e.ty - ((ci / this.W) | 0);
    e.dir = ddx > 0 ? 2 : ddx < 0 ? 4 : ddy > 0 ? 3 : 1;
  }

  chooseEnemyStep(e, ci) {
    const opts = [];
    for (let d = 1; d <= 4; d++) {
      const j = ci + DIRS[d].x + DIRS[d].y * this.W;
      if (this.passableE(e, j)) opts.push({ j, d });
    }
    if (!opts.length) return -1;
    let pool = opts.length > 1 ? opts.filter((o) => o.j !== e.from) : opts;
    if (e.type === 'petardero' || e.type === 'jefe') {
      const D = this.dangerMap();
      const safe = pool.filter((o) => D[o.j] > 1.2);
      if (safe.length) pool = safe;
    }
    const alive = [...this.players.values()].filter((p) => p.alive);
    if (e.type === 'tragon') {
      const target = this.bfsFirstStep(e, ci, (j) => !!this.bombAtIdx(j), 12);
      if (target >= 0) return target;
    }
    if ((e.type === 'espectro' || e.type === 'jefe') && alive.length && rnd() > 0.22) {
      if (e.type === 'jefe') {
        const t = this.bfsFirstStep(e, ci, (j) => alive.some((p) => this.cellOf(p) === j), 30);
        if (t >= 0) return t;
      }
      let best = null, bd = 1e9;
      for (const o of pool) {
        const ox = o.j % this.W, oy = (o.j / this.W) | 0;
        for (const p of alive) {
          const dd = Math.abs(p.x - 0.5 - ox) + Math.abs(p.y - 0.5 - oy);
          if (dd < bd) { bd = dd; best = o; }
        }
      }
      if (best) return best.j;
    }
    const straight = pool.find((o) => o.d === e.dir);
    if (straight && rnd() < 0.7) return straight.j;
    return pick(pool).j;
  }

  bfsFirstStep(e, start, goal, maxDepth) {
    const prev = new Int16Array(this.W * this.H).fill(-1);
    const depth = new Int16Array(this.W * this.H).fill(-1);
    const q = [start];
    depth[start] = 0;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (i !== start && goal(i)) {
        let c = i;
        while (prev[c] !== start) c = prev[c];
        return c;
      }
      if (depth[i] >= maxDepth) continue;
      for (let d = 1; d <= 4; d++) {
        const j = i + DIRS[d].x + DIRS[d].y * this.W;
        if (depth[j] !== -1 || !this.passableE(e, j)) continue;
        depth[j] = depth[i] + 1; prev[j] = i; q.push(j);
      }
    }
    return -1;
  }

  updTopo(e) {
    e.t -= DT;
    if (e.t > 0) return;
    if (e.state === 'under') {
      const alive = [...this.players.values()].filter((p) => p.alive);
      if (!alive.length) { e.t = 1; return; }
      const target = pick(alive);
      const px = Math.floor(target.x), py = Math.floor(target.y);
      const cand = [];
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const dist = Math.abs(dx) + Math.abs(dy);
          if (dist < 1 || dist > 3) continue;
          const x = px + dx, y = py + dy;
          if (x < 1 || y < 1 || x >= this.W - 1 || y >= this.H - 1) continue;
          const i = y * this.W + x;
          if (this.grid[i] !== 0 || this.bombAtIdx(i) || this.floor[i] === F_PORTAL) continue;
          cand.push(i);
        }
      }
      if (!cand.length) { e.t = 1; return; }
      const i = pick(cand);
      e.x = (i % this.W) + 0.5; e.y = ((i / this.W) | 0) + 0.5; e.tx = i % this.W; e.ty = (i / this.W) | 0;
      e.state = 'rising'; e.t = 0.9;
      this.ev({ type: 'dirt', x: e.x, y: e.y });
    } else if (e.state === 'rising') {
      e.state = 'up'; e.t = 2.6;
    } else {
      e.state = 'under'; e.t = 1.6 + rnd() * 1.4;
    }
  }

  // ---------- Peligros del mapa ----------
  updateVents() {
    for (const v of this.vents) {
      v.t -= DT;
      if (!v.warn && v.t < 1.4) { v.warn = true; this.ev({ type: 'vwarn', x: v.x, y: v.y }); }
      if (v.t <= 0) {
        this.explosionAt(v.x, v.y, 2, false, { kind: 'lava' }, 'lava');
        v.t = 7 + rnd() * 3; v.warn = false;
      }
    }
  }

  updateSky() {
    if (this.mode === 'coop') return;
    if (this.mode === 'paint') {
      // Pintabombas: sin muerte súbita, la ronda acaba cuando se agota el tiempo
      this.timeLeft = Math.max(0, this.timeLeft - DT);
      if (this.mod !== 'lluvia') return;
    }
    if (!this.sudden && this.mode === 'versus') {
      this.timeLeft -= DT;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (!this.suddenOn) {
          // Sin muerte súbita: se acaba la ronda (gana quien quede solo en pie; si no, empate)
          if (this.phase === 'play') { this.phase = 'ending'; this.endT = 1.2; this.ev({ type: 'timeup' }); }
          return;
        }
        this.sudden = true; this.ev({ type: 'sudden' });
      }
      if (this.mod !== 'lluvia') return; // la ruleta "Lluvia de regalos" la adelanta (más suave)
    }
    if (this.sudden) this.suddenT += DT;
    this.skyT -= DT;
    if (this.skyT <= 0) {
      this.skyT = this.sudden ? Math.max(0.35, 1.8 - this.suddenT * 0.05) : 2.6;
      // En muerte súbita los regalos persiguen cada vez más a los vivos, para que la ronda acabe
      const aim = this.sudden ? Math.min(0.85, 0.45 + this.suddenT * 0.01) : 0.2;
      const alive = [...this.players.values()].filter((p) => p.alive);
      const target = alive.length && rnd() < aim ? pick(alive) : null;
      for (let tries = 0; tries < 30; tries++) {
        let i = (rnd() * this.W * this.H) | 0;
        if (target) {
          const ox = tries < 3 ? 0 : ((rnd() * 3) | 0) - 1, oy = tries < 3 ? 0 : ((rnd() * 3) | 0) - 1;
          const x = Math.floor(target.x) + ox, y = Math.floor(target.y) + oy;
          if (x < 0 || y < 0 || x >= this.W || y >= this.H) continue;
          i = y * this.W + x;
        }
        if (this.grid[i] !== 0 || this.bombAtIdx(i) || this.shadows.some((s) => s.i === i)) continue;
        this.shadows.push({ i, x: i % this.W, y: (i / this.W) | 0, t: 1.2 });
        break;
      }
    }
    for (const s of this.shadows) {
      s.t -= DT;
      if (s.t <= 0) {
        if (this.grid[s.i] === 0 && !this.bombAtIdx(s.i)) {
          this.bombs.push({
            id: this.id(), owner: null, kind: 'sky', x: s.x + 0.5, y: s.y + 0.5, timer: 1.4, fuse: 1.4,
            range: 2, pierce: false, remote: false, mega: false, mv: 0, sp: 0, conv: false, plock: false,
            skin: 'regalo', dead: false,
          });
          this.ev({ type: 'thud', x: s.x, y: s.y });
        }
      }
    }
    this.shadows = this.shadows.filter((s) => s.t > 0);
  }

  // Mapa de peligro: segundos hasta que cada casilla explote (lo usan bots y enemigos).
  // `extra`: bombas hipotéticas [{x, y, range, pierce, timer}] para que los bots simulen antes de actuar.
  dangerMap(extra = null) {
    if (!extra && this._dk === this.tickN && this._danger) return this._danger;
    const D = new Float32Array(this.W * this.H).fill(Infinity);
    const bs = this.bombs.filter((b) => !b.dead).map((b) => {
      const cx = Math.floor(b.fly ? b.fly.tx : b.x), cy = Math.floor(b.fly ? b.fly.ty : b.y); // en vuelo: donde aterrizará
      const cells = this.blastCells(cx, cy, b.range, b.pierce);
      if (b.mv) {
        // bomba en movimiento (patada o cinta): proyectar su recorrido
        const v = DIRS[b.mv];
        const reach = Math.min(6, Math.ceil(b.sp * b.timer));
        for (let k = 1, x = cx, y = cy; k <= reach; k++) {
          x += v.x; y += v.y;
          if (x < 1 || y < 1 || x >= this.W - 1 || y >= this.H - 1 || this.grid[y * this.W + x] !== 0) break;
          for (const i of this.blastCells(x, y, b.range, b.pierce)) if (!cells.includes(i)) cells.push(i);
        }
      }
      return { ci: cy * this.W + cx, t: b.remote ? Math.min(b.timer, 1.2) : b.timer, cells };
    });
    if (extra) {
      for (const b of extra) bs.push({ ci: b.y * this.W + b.x, t: b.timer, cells: this.blastCells(b.x, b.y, b.range, b.pierce) });
    }
    for (let guard = 0, changed = true; changed && guard < 8; guard++) {
      changed = false;
      for (const o of bs) for (const q of bs) {
        if (q !== o && q.t > o.t && o.cells.includes(q.ci)) { q.t = o.t; changed = true; }
      }
    }
    for (const o of bs) for (const i of o.cells) if (o.t < D[i]) D[i] = o.t;
    for (const [i, f] of this.flames) D[i] = Math.min(D[i], f.t * DT - FLAME_TIME);
    for (const v of this.vents) if (v.t < 2.5) for (const i of this.blastCells(v.x, v.y, 2, false)) D[i] = Math.min(D[i], v.t);
    for (const s of this.shadows) for (const i of this.blastCells(s.x, s.y, 2, false)) D[i] = Math.min(D[i], s.t + 1.4);
    for (const g of this.graves) {
      if (g.state !== 1) continue;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = (g.y + dy) * this.W + g.x + dx; D[i] = Math.min(D[i], g.t); }
    }
    for (const e of this.enemies) {
      if (e.dead || !this.enemyDangerous(e) && !(e.type === 'topo' && e.state === 'rising')) continue;
      const i = this.cellOf(e);
      D[i] = Math.min(D[i], 0.2 - FLAME_TIME);
      const j = e.ty * this.W + e.tx;
      if (j !== i) D[j] = Math.min(D[j], 0.2 - FLAME_TIME);
    }
    if (!extra) { this._danger = D; this._dk = this.tickN; }
    return D;
  }

  // ---------- Fin de ronda ----------
  checkEnd() {
    if (this.phase === 'ending') {
      this.endT -= DT;
      if (this.endT <= 0) this.endRound();
      return;
    }
    const all = [...this.players.values()];
    const alive = all.filter((p) => p.alive);
    // Pintabombas: la ronda acaba cuando se agota el tiempo (o si se quedan sin rivales)
    if (this.mode === 'paint') {
      if (this.timeLeft <= 0 || all.length === 0) { this.phase = 'ending'; this.endT = 0.8; }
      return;
    }
    // Red de seguridad: una muerte súbita eterna acaba en empate
    if (this.mode === 'versus' && this.sudden && this.suddenT > 150) { this.phase = 'ending'; this.endT = 1.3; return; }
    if (this.mode === 'versus' && this.teams) {
      const teamsIn = new Set(all.map((p) => p.team));
      const teamsAlive = new Set(alive.map((p) => p.team));
      if (teamsIn.size >= 2 ? teamsAlive.size <= 1 : alive.length === 0) { this.phase = 'ending'; this.endT = 1.3; }
    } else if (this.mode === 'versus') {
      if (all.length >= 2 ? alive.length <= 1 : alive.length === 0) { this.phase = 'ending'; this.endT = 1.3; }
    } else if (alive.length === 0) {
      this.coopResult = 'lose';
      this.phase = 'ending'; this.endT = 1.5;
    }
  }

  // Casillas pintadas por cada dueño (jugador o equipo)
  paintScores() {
    const n = this.teams || this.paintOwners.length;
    const sc = Array(n).fill(0);
    if (!this.paint) return sc;
    for (let i = 0; i < this.paint.length; i++) if (this.paint[i] >= 0 && this.paint[i] < n) sc[this.paint[i]]++;
    return sc;
  }

  // Índice de pintura de un jugador: su equipo, o su posición en la lista de jugadores
  paintIdx(pid) {
    const p = this.players.get(pid);
    if (!p) return -1;
    return this.teams ? p.team : this.paintOwners.indexOf(pid);
  }

  endRound() {
    this.phase = 'roundOver';
    this.phaseT = 4.2;
    if (this.mode === 'paint') {
      const sc = this.paintScores();
      const best = Math.max(0, ...sc);
      const tops = sc.map((v, k) => (v === best ? k : -1)).filter((k) => k >= 0);
      const win = best > 0 && tops.length === 1 ? tops[0] : null;
      const all = [...this.players.values()];
      let winnerId = null, winnerTeam = null;
      if (win !== null) {
        if (this.teams) { winnerTeam = win; this.teamWins[win]++; for (const p of all) if (p.team === win) p.stats.wins++; }
        else { winnerId = this.paintOwners[win]; const w = this.players.get(winnerId); if (w) w.stats.wins++; }
      }
      const target = +this.settings.rounds || 3;
      const leader = this.teams ? Math.max(...this.teamWins) : Math.max(0, ...all.map((p) => p.stats.wins));
      if (leader >= target || all.length < 1) this.matchOver = true;
      this.broadcast({
        t: 'roundEnd', paint: sc, owners: this.paintOwners, winner: winnerId, winnerTeam, teamWins: this.teamWins,
        matchOver: this.matchOver, wins: Object.fromEntries(all.map((p) => [p.id, p.stats.wins])),
      });
      return;
    }
    if (this.mode === 'versus' && this.teams) {
      const all = [...this.players.values()];
      const teamsAlive = [...new Set(all.filter((p) => p.alive).map((p) => p.team))];
      const winnerTeam = teamsAlive.length === 1 ? teamsAlive[0] : null;
      if (winnerTeam !== null) {
        this.teamWins[winnerTeam]++;
        for (const p of all) if (p.team === winnerTeam) p.stats.wins++;
      }
      const target = +this.settings.rounds || 3;
      if ((winnerTeam !== null && this.teamWins[winnerTeam] >= target) || new Set(all.map((p) => p.team)).size < 2) this.matchOver = true;
      this.broadcast({
        t: 'roundEnd', winnerTeam, teamWins: this.teamWins, matchOver: this.matchOver,
        wins: Object.fromEntries(all.map((p) => [p.id, p.stats.wins])),
      });
    } else if (this.mode === 'versus') {
      const alive = [...this.players.values()].filter((p) => p.alive);
      const winner = alive.length === 1 ? alive[0] : null;
      if (winner) winner.stats.wins++;
      const target = +this.settings.rounds || 3;
      if ((winner && winner.stats.wins >= target) || this.players.size < 2) this.matchOver = true;
      this.broadcast({
        t: 'roundEnd', winner: winner ? winner.id : null, matchOver: this.matchOver,
        wins: Object.fromEntries([...this.players.values()].map((p) => [p.id, p.stats.wins])),
      });
    } else {
      this.matchOver = true;
      this.phaseT = 3;
      this.broadcast({ t: 'roundEnd', coop: this.coopResult, wave: this.wave, waves: this.waves, matchOver: true });
    }
  }

  finishMatch() {
    this.finished = true;
    const list = [...this.players.values()];
    let winnerId = null, winnerTeam = null;
    if (this.pvp && this.teams) {
      const best = Math.max(...this.teamWins);
      const tops = this.teamWins.map((w, t) => (w === best ? t : -1)).filter((t) => t >= 0);
      winnerTeam = best > 0 && tops.length === 1 ? tops[0] : null;
    } else if (this.pvp && list.length) {
      const best = list.reduce((a, b) => (b.stats.wins > a.stats.wins ? b : a));
      winnerId = best.stats.wins > 0 ? best.id : null;
    }
    const summary = {
      mode: this.mode, rounds: this.round, winnerId, winnerTeam,
      teams: this.teams ? { count: this.teams, wins: this.teamWins } : null,
      coop: this.mode === 'coop' ? { result: this.coopResult, wave: this.wave, waves: this.waves } : null,
      players: list.map((p) => ({ id: p.id, name: p.name, look: p.look, bot: p.bot, team: p.team, stats: p.stats })),
    };
    this.broadcast({ t: 'matchEnd', summary });
    this.onMatchEnd(summary);
  }

  // ---------- Red ----------
  sendSnapshot() {
    const s = {
      t: 's', k: this.tickN, ph: this.phase, tl: Math.ceil(this.timeLeft), sd: this.sudden ? 1 : 0, w: this.wave,
      p: [...this.players.values()].map((p) => [
        p.id, r3(p.x), r3(p.y), p.dir,
        (p.alive ? 1 : 0) | (p.ghost ? 2 : 0) | (p.moving ? 4 : 0) | (p.shield ? 8 : 0) | (p.inv > 0 ? 16 : 0) | (p.kick ? 32 : 0) | (p.pierce ? 64 : 0) | (p.portalLock ? 128 : 0),
        p.ack, p.bombs, p.fire, p.speedLvl, p.special || '', p.charges, p.curse || '', Math.ceil(p.curseT),
        p.slip, p.lastDir, p.emoteT > 0 ? p.emote : -1, p.ghost ? Math.max(0, Math.ceil(p.booCd)) : 0,
        r3(p.stuck || 0), p.respawnT > 0 ? Math.ceil(p.respawnT) : 0,
      ]),
      b: this.bombs.map((b) => [b.id, r3(b.x), r3(b.y), b.owner || '', r3(Math.max(0, b.timer / b.fuse)), (b.remote ? 1 : 0) | (b.mega ? 2 : 0) | (b.fly ? 4 : 0), b.skin || 'clasica', b.fly ? r3(Math.sin(Math.PI * Math.min(1, b.fly.t))) : 0]),
      e: this.enemies.map((e) => [e.id, e.type, r3(e.x), r3(e.y), e.dir, e.spawnT > 0 ? 'spawn' : e.state, e.hp, e.inv > 0 ? 1 : 0, e.eaten, e.maxHp]),
      sh: this.shadows.map((o) => [o.x, o.y, r3(o.t)]),
      v: this.vents.map((v) => (v.warn ? 1 : 0)),
      gv: this.graves.map((g) => g.state),
      dc: this.decoys.map((d) => [d.id, r3(d.x), r3(d.y), d.dir, d.owner]),
      ps: this.paint && this.tickN % 10 === 0 ? this.paintScores() : undefined,
      ev: this.events,
    };
    if (this.itemsVer !== this.sentItemsVer || this.tickN % 30 === 0) {
      s.it = this.items.map((it) => [it.id, it.x, it.y, it.type]);
      this.sentItemsVer = this.itemsVer;
    }
    this.broadcast(s);
  }
}
