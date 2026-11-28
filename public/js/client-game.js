// Lado cliente de una partida: interpolación de otros jugadores, predicción del propio,
// eventos (explosiones, muertes…), partículas, HUD y mensajes graciosos.
import {
  W, H, DT, TICK_MS, F_LAVA, F_BUSH, F_GRAVE, FLAME_TIME, ITEM_INFO, CURSE_INFO, ENEMY_INFO, EMOTES, TEAMS, MODIFIERS, PAINT_COLORS,
} from '/shared/constants.js';
import { mapById } from '/shared/maps.js';
import { movePlayer } from '/shared/movement.js';
import { audio } from './audio.js';
import { renderAvatar } from './draw.js';
import { BOOM_STYLES } from './render.js';
import { emo, splitIcon, ico } from './icons.js';
import { t } from './i18n.js';
import { prefs } from './prefs.js';

const INTERP = 2.3; // ticks de retraso para interpolar a los demás
const $ = (id) => document.getElementById(id);
const pick = (a) => a[(Math.random() * a.length) | 0];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KILL_MSGS = [
  '{k} mandó a {v} a la luna 🚀', '{k} hizo tostadas con {v} 🍞', '{v} no vio venir la bomba de {k}',
  '{k} le regaló a {v} un viaje sin vuelta', '{v} fue desintegrado con cariño por {k}', '{k} → 💥 → {v}',
  '{k} convirtió a {v} en palomitas 🍿',
];
const SELF_MSGS = [
  '{v} se voló a sí mismo. Clásico.', '{v} quería ver la explosión de cerca', '{v} confundió su bomba con un balón ⚽',
  '{v} ha descubierto que las bombas explotan', '{v} se autoeliminó con estilo 💅',
];
const HOW_MSGS = {
  chispa: '{v} tocó una Chispa. Brrzzt ⚡', tragon: '{v} fue devorado por un Tragón', espectro: '{v} murió del susto 👻',
  topo: '{v} pisó la cabeza de un Topo', petardero: '{v} cayó en la trampa del Petardero', jefe: 'El Rey Petardo aplastó a {v} 👑',
  lava: '{v} se metió en un jacuzzi de lava 🌋', sky: '{v} recibió un regalo del cielo 🎁💥', ghostbomb: 'Una bomba huérfana pilló a {v}', potato: '{v} se quedó con la patata caliente 🥔💥', decoy: '{v} abrazó a un señuelo… y explotó 🎭',
  bomb: '{v} explotó misteriosamente',
};
const PICK_TEXT = {
  bomb: '+1 💣', fire: '+1 🔥', speed: '¡Turbo!', kick: '¡Patada!', pierce: '¡Perforante!', shield: '¡Escudo!',
  remote: '¡Detonador!', banana: '¡Plátanos!', mega: '¡MEGABOMBA!', skull: '¡Maldición!', glove: '¡Guante!', decoy: '¡Señuelo!', magnet: '¡Imán!',
};

export class ClientGame {
  constructor({ net, myId, renderer, input, onLeave }) {
    this.net = net;
    this.myId = myId;
    this.r = renderer;
    this.input = input;
    this.onLeave = onLeave;
    this.seq = 0;
    this.running = true;
    this.particles = [];
    this.blasts = [];
    this.feed = [];
    this.hudCache = {};
    this.last = performance.now();
    this.acc = 0;
    this.t = 0;
    this.input.onEmote = (k) => this.sendEmote(k);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ---------- Ronda ----------
  loadRound(msg) {
    this.hideRoundCard?.();
    this.mapDef = mapById(msg.mapId);
    this.W = msg.w || W;
    this.H = msg.h || H;
    this.difficulty = msg.difficulty;
    this.mode = msg.mode;
    this.round = msg.round;
    this.target = msg.target;
    this.mod = msg.mod || null;
    this.teams = msg.teams || 0;
    this.teamWins = msg.teamWins || [];
    this.tiltUntil = 0;
    this.tiltDir = 0;
    this.waves = msg.waves;
    this.wave = msg.wave;
    this.grid = msg.grid.split('').map(Number);
    this.rgrid = this.grid.slice();
    this.floor = msg.floor;
    this.portals = {};
    for (const k in msg.portals) this.portals[+k] = msg.portals[k];
    this.paint = msg.paint ? Int8Array.from(msg.paint) : null;
    this.paintOwners = msg.paintOwners || [];
    this.paintScores = [];
    this.scorch = new Map();
    this.graveIndex = {};
    let gi = 0;
    for (let i = 0; i < (msg.w || W) * (msg.h || H); i++) if (msg.floor[i] === F_GRAVE) this.graveIndex[i] = gi++;
    this.ventIndex = {};
    let vi = 0;
    for (let i = 0; i < this.W * this.H; i++) if (this.floor[i] === F_LAVA) this.ventIndex[i] = vi++;
    this.info = new Map();
    msg.players.forEach((p, k) => this.info.set(p.id, { ...p, seed: k * 1.7 }));
    this.spectator = !this.info.has(this.myId);
    this.items = (msg.items || []).map(([id, x, y, type]) => ({ id, x, y, type }));
    this.itemQ = [];
    this.snaps = [];
    this.evQ = [];
    this.pending = [];
    this.me = null;
    this.meSrv = null;
    this.corr = { x: 0, y: 0 };
    this.bombsLatest = [];
    this.ghostBombs = [];
    this.burning = new Map();
    this.bushShake = new Map();
    this.blasts = [];
    this.phase = 'countdown';
    this.clockK = null;
    this.renderK = 0;
    this.roundStartAt = performance.now();
    this.countShown = 0;
    this.prevAlive = new Map();
    this.world = {
      w: this.W,
      h: this.H,
      solid: (x, y) => this.grid[y * this.W + x] !== 0,
      bombAt: (x, y) => this.bombsLatest.find((b) => Math.floor(b[1]) === x && Math.floor(b[2]) === y) || null,
      floor: (x, y) => this.floor[y * this.W + x],
      portal: (x, y) => {
        const j = this.portals[y * this.W + x];
        return j === undefined ? null : { x: j % this.W, y: (j / this.W) | 0 };
      },
    };
    this.r.setMap(this.mapDef.theme, this.rgrid, this.floor, this.portals, this.W, this.H);
    $('spectate-tag').classList.toggle('hidden', !this.spectator);
    this.buildPlayerChips();
    this.hudCache = {};
    const mapLabel = `${this.mapDef.emoji} ${this.mapDef.name}`;
    const title = this.mode === 'coop' ? t('Cazamonstruos · {map}', { map: mapLabel })
      : this.mode === 'paint' ? t('Pintabombas · Ronda {n} · {map}', { n: this.round, map: mapLabel })
      : t('Ronda {n} · {map}', { n: this.round, map: mapLabel });
    const mod = this.mod && MODIFIERS[this.mod];
    this.banner(title, mod ? t('🎰 Ruleta: {icon} {name}. {desc}', { icon: mod.icon, name: mod.name, desc: mod.desc }) : this.mapDef.desc, mod ? 2200 : 1400);
    audio.startMusic(Math.max(0, ['patio', 'glaciar', 'fabrica', 'volcan', 'jardin', 'barco'].indexOf(this.mapDef.id)));
    if (msg.spectator) this.toastFeed(t('👀 Partida en curso: miras hasta la siguiente.'));
  }

  buildPlayerChips() {
    const box = $('hud-players');
    box.innerHTML = '';
    const list = [...this.info.values()];
    if (this.teams) list.sort((a, b) => a.team - b.team);
    for (const p of list) {
      const el = document.createElement('div');
      el.className = 'chip' + (p.id === this.myId ? ' me' : '');
      if (this.teams) el.classList.add('team');
      el.id = 'chip-' + p.id;
      if (this.teams) el.style.setProperty('--tc', TEAMS[p.team]?.color || '#fff');
      el.innerHTML = `<span class="chip-avw"><canvas class="chip-av"></canvas>${ico('skull', 'chip-dead')}</span><div class="chip-txt"><b>${esc(p.name)}</b><span class="chip-sub"></span></div>`;
      box.appendChild(el);
      requestAnimationFrame(() => renderAvatar(el.querySelector('canvas'), p.look, { scale: 1.05 }));
    }
  }

  // ---------- Red ----------
  onSnapshot(s) {
    const now = performance.now();
    if (this.clockK === null || Math.abs(s.k - this.clockK) > 8) this.clockK = s.k;
    else this.clockK += (s.k - this.clockK) * 0.08;
    this.lastK = s.k;
    this.phase = s.ph;
    this.sudden = !!s.sd;
    this.timeLeft = s.tl;
    if (s.w) this.wave = s.w;

    const snap = { k: s.k, players: new Map(), bombs: new Map(), enemies: new Map(), shadows: s.sh, vents: s.v };
    for (const r of s.p) {
      snap.players.set(r[0], {
        id: r[0], x: r[1], y: r[2], dir: r[3], flags: r[4], ack: r[5], bombs: r[6], fire: r[7], speedLvl: r[8],
        special: r[9], charges: r[10], curse: r[11] || null, curseT: r[12], slip: r[13], lastDir: r[14], emote: r[15], boo: r[16], stuck: r[17] || 0, respawn: r[18] || 0,
      });
    }
    for (const b of s.b) snap.bombs.set(b[0], { id: b[0], x: b[1], y: b[2], owner: b[3], frac: b[4], remote: !!(b[5] & 1), mega: !!(b[5] & 2), fly: !!(b[5] & 4), skin: b[6], h: b[7] || 0 });
    snap.graves = s.gv || [];
    snap.decoys = new Map((s.dc || []).map((d) => [d[0], { id: d[0], x: d[1], y: d[2], dir: d[3], owner: d[4] }]));
    if (s.ps) this.paintScores = s.ps;
    for (const e of s.e) snap.enemies.set(e[0], { id: e[0], type: e[1], x: e[2], y: e[3], dir: e[4], state: e[5], hp: e[6], inv: e[7], eaten: e[8], maxHp: e[9] });
    this.snaps.push(snap);
    if (this.snaps.length > 40) this.snaps.shift();
    this.bombsLatest = s.b;
    if (s.it) this.itemQ.push({ k: s.k, items: s.it.map(([id, x, y, type]) => ({ id, x, y, type })) });
    for (const e of s.ev) {
      if (e.type === 'tile') this.grid[e.i] = e.v;
      this.evQ.push({ k: s.k, e });
    }
    // Quitar bombas fantasma (optimistas) confirmadas por el servidor
    this.ghostBombs = this.ghostBombs.filter((g) => now - g.at < 400 && !s.b.some((b) => Math.floor(b[1]) === g.cx && Math.floor(b[2]) === g.cy));

    const sp = snap.players.get(this.myId);
    if (sp) {
      this.meSrv = sp;
      this.pending = this.pending.filter((i) => i.s > sp.ack);
      const P = {
        x: sp.x, y: sp.y, dir: sp.dir, lastDir: sp.lastDir, slip: sp.slip, portalLock: !!(sp.flags & 128),
        speedLvl: sp.speedLvl, curse: sp.curse, alive: !!(sp.flags & 1), ghost: !!(sp.flags & 2), moving: !!(sp.flags & 4),
      };
      if (this.phase === 'play' || this.phase === 'ending') for (const inp of this.pending) movePlayer(this.world, P, inp.d, DT);
      if (this.me && this.me.alive === P.alive && this.me.ghost === P.ghost) {
        const ex = this.me.x - P.x, ey = this.me.y - P.y;
        if (Math.hypot(ex, ey) < 1.5) { this.corr.x += ex; this.corr.y += ey; } else this.corr = { x: 0, y: 0 };
      } else this.corr = { x: 0, y: 0 };
      this.me = P;
    }
  }

  onRoundEnd(msg) {
    if (msg.coop) {
      const win = msg.coop === 'win';
      this.showRoundCard({
        icon: win ? '🏆' : '💀',
        title: win ? t('🏆 ¡VICTORIA!') : t('💀 Derrota'),
        sub: win ? t('Habéis limpiado las {n} oleadas. ¡Equipazo!', { n: msg.waves }) : t('Caísteis en la oleada {w} de {n}. ¡Otra!', { w: msg.wave, n: msg.waves }),
        rows: '', matchOver: true,
      });
      audio.play(win ? 'win' : 'lose');
      if (win) this.confetti(60);
      return;
    }
    for (const [id, n] of Object.entries(msg.wins || {})) { const p = this.info.get(id); if (p) p.wins = n; }
    if (this.teams && msg.teamWins) this.teamWins = msg.teamWins;
    if (msg.paint) this.paintScores = msg.paint;
    this.hudCache = {};
    const w = msg.winner ? this.info.get(msg.winner) : null;
    const hasTeam = msg.winnerTeam !== null && msg.winnerTeam !== undefined;
    const mine = this.teams ? hasTeam && this.info.get(this.myId)?.team === msg.winnerTeam : msg.winner === this.myId;

    // Título
    let icon = '🏆', title;
    if (msg.paint) {
      icon = '🎨';
      title = this.teams ? (hasTeam ? t('🎨 ¡Gana el equipo {name}!', { name: TEAMS[msg.winnerTeam].name }) : t('🎨 ¡Empate de pintura!'))
        : w ? (mine ? t('🎨 ¡Has pintado más que nadie!') : t('🎨 ¡{name} pinta más!', { name: w.name })) : t('🎨 ¡Empate de pintura!');
    } else if (this.teams) {
      title = hasTeam ? t('🚩 ¡Gana el equipo {name}!', { name: TEAMS[msg.winnerTeam].name }) : t('💥 ¡EMPATE!');
      if (!hasTeam) icon = '💥';
    } else {
      title = w ? (mine ? t('🏆 ¡HAS GANADO LA RONDA!') : t('🏆 {name} gana la ronda', { name: w.name })) : t('💥 ¡EMPATE!');
      if (!w) icon = '💥';
    }
    const sub = !w && !hasTeam && !msg.paint ? t('Nadie sobrevivió. Así se hace.') : t('Gana la partida quien llegue a {n} rondas', { n: this.target });

    // Clasificación
    const stars = (n, fresh) => {
      let h = '';
      for (let i = 0; i < Math.max(this.target, n); i++) h += ico(i < n ? 'star' : 'star_empty', i === n - 1 && fresh ? 'rc-star new' : 'rc-star');
      return `<span class="rc-stars">${h}</span>`;
    };
    const total = (msg.paint || []).reduce((a, b) => a + b, 0) || 1;
    const bar = (k, col) => {
      const pct = Math.round(((msg.paint[k] || 0) / total) * 100);
      return `<span class="rc-paint"><i style="width:${pct}%;background:${col}"></i><b>${pct}%</b></span>`;
    };
    let rows = '';
    if (this.teams) {
      const order = this.teamWins.map((n, k) => k).filter((k) => [...this.info.values()].some((p) => p.team === k))
        .sort((x, y) => (msg.paint ? (msg.paint[y] || 0) - (msg.paint[x] || 0) : this.teamWins[y] - this.teamWins[x]));
      rows = order.map((k, i) => {
        const members = [...this.info.values()].filter((p) => p.team === k);
        return `<div class="rc-row team${k === msg.winnerTeam ? ' win' : ''}" style="--tc:${TEAMS[k].color}">
          <span class="rc-pos">${i + 1}</span>
          <span class="rc-team">${t('Equipo {name}', { name: TEAMS[k].name })}</span>
          <span class="rc-avs">${members.map((p) => `<canvas class="rc-av sm" data-id="${p.id}"></canvas>`).join('')}</span>
          ${msg.paint ? bar(k, TEAMS[k].color) : ''}${stars(this.teamWins[k], k === msg.winnerTeam)}
        </div>`;
      }).join('');
    } else {
      const list = [...this.info.values()].sort((a, b) => (msg.paint
        ? (msg.paint[this.paintOwners.indexOf(b.id)] || 0) - (msg.paint[this.paintOwners.indexOf(a.id)] || 0)
        : (b.wins || 0) - (a.wins || 0)));
      rows = list.map((p, i) => {
        const k = this.paintOwners.indexOf(p.id);
        return `<div class="rc-row${p.id === msg.winner ? ' win' : ''}${p.id === this.myId ? ' me' : ''}">
          <span class="rc-pos">${i + 1}</span>
          <canvas class="rc-av" data-id="${p.id}"></canvas>
          <span class="rc-name">${esc(p.name)}</span>
          ${msg.paint ? bar(k, this.paintColor()[k]) : ''}${stars(p.wins || 0, p.id === msg.winner)}
        </div>`;
      }).join('');
    }
    this.showRoundCard({ icon, title, sub, rows, matchOver: msg.matchOver });
    audio.play(mine ? 'win' : w || hasTeam ? 'ui' : 'lose');
    if (mine) this.confetti(70);
  }

  // Tarjeta de fin de ronda (sustituye al texto suelto sobre el mapa)
  showRoundCard({ title, sub, rows, matchOver }) {
    const el = $('round-card');
    clearInterval(this.cardTimer);
    $('banner').className = 'banner';
    let left = 4;
    const foot = () => (matchOver ? t('¡Fin de la partida!') : t('Siguiente ronda en {n}…', { n: left }));
    el.innerHTML = `<div class="rc-box">
      <div class="rc-title">${esc(title)}</div>
      <div class="rc-sub">${esc(sub)}</div>
      ${rows ? `<div class="rc-list">${rows}</div>` : ''}
      <div class="rc-foot">${foot()}</div>
    </div>`;
    el.innerHTML = emo(el.innerHTML);
    el.classList.add('show');
    for (const c of el.querySelectorAll('.rc-av')) {
      const p = this.info.get(c.dataset.id);
      if (p) renderAvatar(c, p.look, { scale: 1.05 });
    }
    this.cardTimer = setInterval(() => {
      left--;
      const f = el.querySelector('.rc-foot');
      if (f) f.textContent = foot();
      if (left <= 0) clearInterval(this.cardTimer);
    }, 1000);
  }

  hideRoundCard() {
    clearInterval(this.cardTimer);
    $('round-card')?.classList.remove('show');
  }

  // Color de cada dueño de pintura: el de su equipo, o uno por jugador
  paintColor() {
    if (!this.paint) return null;
    return this.teams ? TEAMS.map((t) => t.color) : this.paintOwners.map((_, k) => PAINT_COLORS[k % PAINT_COLORS.length]);
  }

  sendEmote(k) {
    if (this.spectator) return;
    this.net.send({ t: 'emote', e: k });
  }

  // ---------- Bucle ----------
  loop(now) {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const dtMs = Math.min(100, now - this.last);
    this.last = now;
    const dt = dtMs / 1000;
    this.t += dt;
    if (!this.mapDef) return;
    this.acc += dtMs;
    let n = 0;
    while (this.acc >= TICK_MS && n < 5) { this.acc -= TICK_MS; this.clientTick(); n++; }
    if (this.acc > TICK_MS * 5) this.acc = 0;
    if (this.clockK !== null) this.clockK += dtMs / TICK_MS;
    this.corr.x *= 0.82; this.corr.y *= 0.82;
    this.countdown();
    this.frame(dt);
  }

  countdown() {
    if (this.phase !== 'countdown') return;
    const el = (performance.now() - this.roundStartAt) / 1000;
    const n = el < 1.4 ? 0 : el < 2.0 ? 3 : el < 2.6 ? 2 : 1;
    if (n && n !== this.countShown) {
      this.countShown = n;
      this.banner(String(n), '', 550, 'count');
      audio.play('beep');
    }
  }

  clientTick() {
    const inp = this.input.consume();
    if (!this.me || this.spectator) return;
    if (this.phase !== 'play' && this.phase !== 'ending') return;
    const msg = { t: 'in', s: ++this.seq, d: inp.d, b: inp.b ? 1 : 0, e: inp.e ? 1 : 0 };
    this.net.send(msg);
    movePlayer(this.world, this.me, inp.d, DT);
    this.pending.push({ s: msg.s, d: inp.d });
    if (this.pending.length > 120) this.pending.shift();
    if (inp.b && this.me.alive && this.meSrv && this.meSrv.curse !== 'nobomb') {
      const cx = Math.floor(this.me.x), cy = Math.floor(this.me.y);
      const mine = this.bombsLatest.filter((b) => b[3] === this.myId).length;
      if (!this.world.bombAt(cx, cy) && mine < this.meSrv.bombs) {
        this.ghostBombs.push({ cx, cy, x: cx + 0.5, y: cy + 0.5, at: performance.now(), skin: this.info.get(this.myId)?.look.bomb });
      }
    }
  }

  frame(dt) {
    const rt = (this.clockK ?? 0) - INTERP;
    this.renderK = rt;
    // eventos y objetos que tocan ya
    while (this.evQ.length && this.evQ[0].k <= rt) this.handleEvent(this.evQ.shift().e);
    while (this.itemQ.length && this.itemQ[0].k <= rt) this.items = this.itemQ.shift().items;
    if (this.evQ.length > 300) { while (this.evQ.length) this.handleEvent(this.evQ.shift().e); }

    // interpolar
    let a = null, b = null;
    for (let i = this.snaps.length - 1; i >= 0; i--) {
      if (this.snaps[i].k <= rt) { a = this.snaps[i]; b = this.snaps[i + 1] || a; break; }
    }
    if (!a) a = b = this.snaps[0];
    if (!a) return this.r.draw(this.emptyView());
    const al = b.k > a.k ? Math.min(1, Math.max(0, (rt - a.k) / (b.k - a.k))) : 0;
    const lerp = (p, q) => {
      if (!q) return p;
      const jump = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1.5;
      return jump ? q : { ...q, x: p.x + (q.x - p.x) * al, y: p.y + (q.y - p.y) * al };
    };

    const players = [];
    for (const [id, pa] of a.players) {
      const inf = this.info.get(id);
      if (!inf) continue;
      const pb = b.players.get(id);
      let p = lerp(pa, pb);
      const isMe = id === this.myId;
      const latest = isMe ? this.meSrv : p;
      const flags = latest?.flags ?? p.flags;
      let x = p.x, y = p.y, dir = p.dir, moving = !!(p.flags & 4);
      if (isMe && this.me) { x = this.me.x + this.corr.x; y = this.me.y + this.corr.y; dir = this.me.dir; moving = this.me.moving; }
      const alive = !!(flags & 1), ghost = !!(flags & 2);
      const cell = Math.floor(y) * this.W + Math.floor(x);
      const inBush = alive && this.floor[cell] === F_BUSH;
      if (inBush && moving) this.bushShake.set(cell, 1);
      const curse = (isMe ? this.meSrv?.curse : p.curse) || null;
      players.push({
        id, x, y, dir, moving, me: isMe, name: inf.name, look: inf.look, seed: inf.seed,
        alive, ghost, shield: !!(flags & 8), inv: !!(flags & 16), curse, curseIcon: curse ? CURSE_INFO[curse]?.icon : '',
        slip: (isMe ? this.meSrv?.slip : p.slip) || 0, emote: p.emote, boo: p.boo, hidden: inBush && !isMe && !this.spectator,
        inBush, label: alive || ghost,
        teamColor: this.teams ? TEAMS[inf.team]?.color : null,
        stuck: (isMe ? this.meSrv?.stuck : p.stuck) || 0,
        curseT: (isMe ? this.meSrv?.curseT : p.curseT) || 0,
        lit: this.me ? Math.hypot(x - this.me.x, y - this.me.y) < 2.6 : false,
      });
      if (!isMe) {
        const prev = this.prevAlive.get(id);
        if (prev !== undefined && prev !== alive && alive) this.hudCache = {};
        this.prevAlive.set(id, alive);
      }
    }
    for (const [i, v] of this.bushShake) { const nv = v - dt * 3; if (nv <= 0) this.bushShake.delete(i); else this.bushShake.set(i, nv); }

    const decoys = [];
    for (const [id, da] of a.decoys || []) {
      const d = lerp(da, b.decoys?.get(id));
      const owner = this.info.get(d.owner);
      decoys.push({ ...d, look: owner?.look, mine: d.owner === this.myId });
    }
    for (const [i, t0] of this.scorch) if (this.t - t0 > 9) this.scorch.delete(i);
    const bombs = [];
    for (const [id, ba] of a.bombs) bombs.push(lerp(ba, b.bombs.get(id)));
    const enemies = [];
    for (const [id, ea] of a.enemies) enemies.push(lerp(ea, b.enemies.get(id)));

    // partículas
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.g || 0) * dt;
      if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; }
      if (p.rot !== undefined) p.rot += p.vr * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.blasts = this.blasts.filter((bl) => this.t - bl.t0 < FLAME_TIME);
    const burning = new Map();
    for (const [i, t0] of this.burning) burning.set(i, Math.min(1, (this.t - t0) / 0.4));

    const meP = players.find((p) => p.me);
    const sinceStart = (performance.now() - this.roundStartAt) / 1000;
    this.r.draw({
      t: this.t, players, bombs, enemies, items: this.items, shadows: (a.shadows || []).map(([x, y, t]) => ({ x, y, t })),
      ventWarn: a.vents, ventIndex: this.ventIndex, blasts: this.blasts, particles: this.particles, burning,
      ghostBombs: this.ghostBombs, bushShake: this.bushShake, sudden: this.sudden,
      decoys, scorch: this.scorch, graveState: a.graves, graveIndex: this.graveIndex,
      paint: this.paint, paintColors: this.paintColor(),
      meArrow: meP && sinceStart < 4.5 && meP.alive ? { x: meP.x, y: meP.y } : null,
      meCell: prefs.myTile && this.me && this.me.alive && !this.spectator ? { x: Math.floor(this.me.x), y: Math.floor(this.me.y) } : null,
      dark: this.mod === 'apagon' && this.phase !== 'roundOver',
      tiltTarget: this.tiltUntil > this.t ? this.tiltDir * 0.045 : 0,
    });
    this.updateHud(a, enemies.length);
  }

  emptyView() {
    return { t: this.t, players: [], bombs: [], enemies: [], items: [], shadows: [], blasts: [], particles: [], burning: new Map(), ghostBombs: [], bushShake: new Map() };
  }

  // ---------- Eventos ----------
  nearVol(x, y) {
    const p = this.me || { x: this.W / 2, y: this.H / 2 };
    const d = Math.hypot(p.x - x - 0.5, p.y - y - 0.5);
    return Math.max(0.25, 1 - d / 14);
  }

  handleEvent(e) {
    const name = (id) => this.info.get(id)?.name || '¿?';
    const pos = (id) => {
      if (id === this.myId && this.me) return { x: this.me.x, y: this.me.y };
      const s = this.snaps[this.snaps.length - 1]?.players.get(id);
      return s ? { x: s.x, y: s.y } : { x: this.W / 2, y: this.H / 2 };
    };
    switch (e.type) {
      case 'boom': {
        const cy = e.y, cx = e.x;
        let minX = cx, maxX = cx, minY = cy, maxY = cy;
        for (const i of e.c) {
          const x = i % this.W, y = (i / this.W) | 0;
          if (y === cy) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
          if (x === cx) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
        }
        // estilo de explosión elegido por el dueño de la bomba
        const boomStyle = (e.s === 'normal' || e.s === 'mega') && e.o ? this.info.get(e.o)?.look?.boom || 'clasica' : null;
        const cols = boomStyle ? BOOM_STYLES[boomStyle] : null;
        const cells = e.c.map((i) => [i % this.W, (i / this.W) | 0]);
        this.blasts.push({ x: cx, y: cy, minX, maxX, minY, maxY, t0: this.t, style: e.s, cols, rainbow: boomStyle === 'arcoiris', cells });
        for (const i of e.c) this.scorch.set(i, this.t);
        // Pintabombas
        if (this.paint && e.p >= 0) for (const i of e.c) if (this.rgrid[i] !== 1) this.paint[i] = e.p;
        // chispas a lo largo de los brazos
        const sparkCols = cols || ['#ffd43b', '#ff922b', '#fff3bf'];
        for (const [x, y] of cells) {
          for (let k = 0; k < (boomStyle === 'confeti' ? 3 : 1); k++) {
            const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
            this.spawn(boomStyle === 'confeti'
              ? { type: 'confetti', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, g: 8, life: 0.9, size: 6, color: pick(['#ff5c8a', '#ffd43b', '#4dabf7', '#51cf66', '#cc5de8']), rot: Math.random() * 6, vr: 12 }
              : { type: 'spark', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, g: 4, life: 0.5 + Math.random() * 0.3, size: 3, color: pick(sparkCols), drag: 2 });
          }
        }
        const v = this.nearVol(cx, cy);
        audio.play(e.s === 'mega' ? 'mega' : 'boom', { vol: v });
        this.r.shake = Math.min(18, this.r.shake + (e.s === 'mega' ? 16 : 7) * v);
        if (v > 0.55) this.input.rumble(0.6 * v, 0.5 * v, e.s === 'mega' ? 350 : 140);
        for (let k = 0; k < 10; k++) this.spawn({ type: 'smoke', x: cx + 0.5 + (Math.random() - 0.5), y: cy + 0.5 + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 1.2, vy: -0.6 - Math.random(), life: 0.9, size: 8 + Math.random() * 8, color: 'rgba(60,60,70,.35)' });
        for (let k = 0; k < 14; k++) {
          const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 5;
          this.spawn({ type: 'spark', x: cx + 0.5, y: cy + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.3, size: 3 + Math.random() * 3, color: pick(['#ffd43b', '#ff922b', '#fff3bf']), drag: 3 });
        }
        break;
      }
      case 'crate': {
        this.burning.set(e.i, this.t);
        const x = e.i % this.W, y = (e.i / this.W) | 0;
        const col = this.r.theme.crateCol;
        for (let k = 0; k < 8; k++) this.spawn({ type: 'spark', x: x + 0.5, y: y + 0.5, vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 3, g: 12, life: 0.6, size: 4 + Math.random() * 4, color: pick(col) });
        audio.play('crate', { vol: this.nearVol(x, y) });
        break;
      }
      case 'tile':
        this.rgrid[e.i] = e.v;
        this.burning.delete(e.i);
        this.r.map.grid = this.rgrid;
        break;
      case 'place':
        audio.play('place', { vol: this.nearVol(e.x, e.y) * (e.auto ? 0.6 : 1) });
        if (e.mega) this.text(e.x + 0.5, e.y + 0.2, '☢️ MEGA', '#ff6b6b', 16);
        break;
      case 'pick': {
        const it = ITEM_INFO[e.it];
        audio.play(e.it === 'skull' ? 'skull' : 'pick', { vol: e.id === this.myId ? 1 : 0.4 });
        this.text(e.x + 0.5, e.y + 0.2, PICK_TEXT[e.it] ? t(PICK_TEXT[e.it]) : it?.name || '', e.it === 'skull' ? '#e599f7' : '#ffe066', e.id === this.myId ? 15 : 12);
        if (e.id === this.myId) this.input.rumble(0, e.it === 'skull' ? 0.7 : 0.25, e.it === 'skull' ? 250 : 70);
        if (e.id === this.myId && it && e.it !== 'skull') this.toastFeed(`${it.icon} <b>${it.name}</b>: ${it.desc}`, 'tip');
        break;
      }
      case 'curse': {
        const c = CURSE_INFO[e.c];
        const p = pos(e.id);
        this.text(p.x, p.y - 0.5, `${c.icon} ${c.name}`, '#e599f7', 13);
        if (e.id === this.myId) this.toastFeed(t('💀 Estás maldito: <b>{name}</b>. ¡Toca a alguien para pasársela!', { name: c.name }), 'bad');
        break;
      }
      case 'pass':
        if (e.c === 'potato') {
          const p = pos(e.to);
          this.text(p.x, p.y - 0.6, t('¡La llevas!'), '#ffa94d', 15);
          audio.play('kick', { vol: 0.7 });
          if (e.to === this.myId) this.input.rumble(0.5, 0.5, 200);
          this.addFeed(t('🥔 {a} le pasó la patata a {b}', { a: esc(name(e.from)), b: esc(name(e.to)) }), e.to === this.myId ? 'bad' : '');
        } else this.addFeed(t('🦠 {a} le pegó la maldición a {b}', { a: esc(name(e.from)), b: esc(name(e.to)) }));
        break;
      case 'die': {
        const isMe = e.id === this.myId;
        audio.play('die', { vol: isMe ? 1 : 0.6 });
        const col = this.info.get(e.id)?.look.color || '#fff';
        for (let k = 0; k < 18; k++) {
          const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
          this.spawn({ type: 'confetti', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, g: 9, life: 1.1, size: 7, color: pick([col, '#fff', '#ffd43b']), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20 });
        }
        this.spawn({ type: 'icon', icon: 'sparkle', x: e.x, y: e.y - 0.3, vx: 0, vy: -1.4, life: 1.2, size: 26 });
        let msg;
        const v = `<b>${esc(name(e.id))}</b>`, k = `<b>${esc(name(e.k))}</b>`;
        if (e.how === 'kill') msg = t(pick(KILL_MSGS)).replace('{k}', k).replace('{v}', v);
        else if (e.how === 'self') msg = t(pick(SELF_MSGS)).replace('{v}', v);
        else msg = t(HOW_MSGS[e.how] || HOW_MSGS.bomb).replace('{v}', v);
        this.addFeed(msg, isMe ? 'bad' : e.k === this.myId ? 'good' : '');
        if (isMe) {
          this.input.rumble(1, 0.8, 450);
          this.banner(t('👻 ¡Te han frito!'), t('Ahora eres un fantasma: toca a los vivos para darles un susto'), 2600, 'small');
        }
        this.hudCache = {};
        break;
      }
      case 'shield': {
        audio.play('shield');
        const p = pos(e.id);
        this.text(p.x, p.y - 0.5, t('¡Escudo roto!'), '#63e6be', 13);
        break;
      }
      case 'kick': audio.play('kick', { vol: this.nearVol(e.x, e.y) }); break;
      case 'slip': {
        audio.play('slip', { vol: e.id === this.myId ? 1 : 0.5 });
        const p = pos(e.id);
        this.text(p.x, p.y - 0.5, t(pick(['¡Uaaah!', '¡Plátano!', '¡Ups!', '¡Socorrooo!'])), '#ffe066', 14);
        break;
      }
      case 'peel': audio.play('click'); break;
      case 'tp': case 'btp': {
        const p = e.type === 'tp' ? pos(e.id) : { x: e.x + 0.5, y: e.y + 0.5 };
        audio.play('tp', { vol: e.id === this.myId ? 1 : 0.4 });
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          this.spawn({ type: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 0.4, size: 4, color: '#e599f7', drag: 4 });
        }
        break;
      }
      case 'boo': {
        audio.play('boo', { vol: e.to === this.myId || e.from === this.myId ? 1 : 0.5 });
        const p = pos(e.to);
        this.text(p.x, p.y - 0.6, t('¡BUUU! 👻'), '#fff', 16);
        if (e.to === this.myId) this.input.rumble(0.3, 0.9, 300);
        if (e.to === this.myId) this.toastFeed(t('👻 {name} te ha dado un susto de muerte', { name: esc(name(e.from)) }), 'bad');
        break;
      }
      case 'emote': audio.play('emote', { vol: 0.5 }); break;
      case 'gulp':
        audio.play('gulp', { vol: this.nearVol(e.x, e.y) });
        this.text(e.x, e.y - 0.5, t(e.n >= 3 ? '¡Hip!… 🤢' : '¡ÑAM!'), '#d0bfff', 14);
        break;
      case 'burp':
        audio.play('burp');
        this.text(e.x, e.y - 0.5, t('¡BUUURP!'), '#a9e34b', 18);
        break;
      case 'ehit': audio.play('ehit', { vol: 0.5 }); break;
      case 'ekill':
        audio.play('ekill', { vol: this.nearVol(e.x, e.y) });
        this.text(e.x, e.y - 0.4, e.t === 'jefe' ? t('👑 ¡JEFE DERROTADO!') : t('+1 {name}', { name: ENEMY_INFO[e.t]?.name || '' }), '#8ce99a', e.t === 'jefe' ? 18 : 12);
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * 6.28;
          this.spawn({ type: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 0.5, size: 5, color: pick(['#8ce99a', '#fff', '#ffe066']), drag: 3 });
        }
        if (e.t === 'jefe') { this.confetti(50); this.r.shake = 14; }
        break;
      case 'dirt':
        for (let k = 0; k < 8; k++) this.spawn({ type: 'spark', x: e.x, y: e.y + 0.2, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 2, g: 10, life: 0.6, size: 4, color: '#8b5a2b' });
        break;
      case 'vwarn': audio.play('warn', { vol: this.nearVol(e.x, e.y) * 0.7 }); break;
      case 'thud': this.r.shake = Math.min(10, this.r.shake + 3); audio.play('place', { vol: 0.5 }); break;
      case 'click': audio.play('click'); break;
      case 'burnItem':
        this.spawn({ type: 'smoke', x: e.x + 0.5, y: e.y + 0.5, vx: 0, vy: -1, life: 0.6, size: 10, color: 'rgba(40,40,40,.4)' });
        break;
      case 'sudden':
        audio.play('sudden');
        this.banner(t('⚠️ ¡MUERTE SÚBITA!'), t('Llueven regalos explosivos del cielo 🎁'), 2400, 'danger');
        break;
      case 'go':
        audio.play('go');
        this.banner(t('¡BOMBAZO!'), '', 800, 'count');
        break;
      case 'wave':
        this.wave = e.n;
        if (e.n > 1 || e.boss) this.banner(t(e.boss ? '👑 Oleada final {n}/{of}' : 'Oleada {n}/{of}', { n: e.n, of: e.of }), t(e.boss ? '¡Cuidado con el Rey Petardo!' : '¡Que vienen más!'), 2000);
        this.hudCache = {};
        break;
      case 'cleared':
        audio.play('win');
        this.banner(t('✅ ¡Oleada {n} superada!', { n: e.n }), t('Los fantasmas resucitan. Preparaos…'), 2600, 'small');
        break;
      case 'revive': {
        const p = pos(e.id);
        this.text(p.x, p.y - 0.5, t('¡De vuelta!'), '#8ce99a', 14);
        this.hudCache = {};
        break;
      }
      case 'left':
        this.addFeed(t('🚪 {name} se ha ido', { name: esc(e.name) }));
        break;
      case 'scare': {
        audio.play('tp', { vol: e.id === this.myId || e.by === this.myId ? 1 : 0.5 });
        this.text(e.x, e.y - 0.5, t('👻 ¡Espantado!'), '#ffe066', 14);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          this.spawn({ type: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 0.45, size: 4, color: '#fff', drag: 4 });
        }
        if (e.id === this.myId) this.toastFeed(t('👻 ¡Te han espantado! Vuelves a una esquina'), 'bad');
        else if (e.by === this.myId) this.toastFeed(t('🛡️ Tu escudo espantó a {name}', { name: esc(name(e.id)) }), 'good');
        break;
      }
      case 'throw':
        audio.play('kick', { vol: this.nearVol(e.x, e.y) });
        break;
      case 'land':
        audio.play('place', { vol: this.nearVol(e.x, e.y) });
        this.r.shake = Math.min(8, this.r.shake + 2);
        break;
      case 'potato': {
        const p = pos(e.id);
        this.text(p.x, p.y - 0.6, t('🥔 ¡PATATAZO!'), '#ff922b', 18);
        break;
      }
      case 'tiltWarn':
        audio.play('warn');
        this.banner(t(e.dir === 2 ? '🌊 ¡Ola por estribor!' : '🌊 ¡Ola por babor!'), t('Las bombas van a rodar hacia ese lado'), 1600, 'small');
        break;
      case 'tilt':
        this.tiltDir = e.dir === 2 ? 1 : -1;
        this.tiltUntil = this.t + 1.6;
        this.r.shake = Math.min(12, this.r.shake + 5);
        audio.play('slip', { vol: 0.6 });
        break;
      case 'decoy':
        audio.play('place', { vol: e.id === this.myId ? 1 : 0.5 });
        if (e.id === this.myId) this.text(e.x + 0.5, e.y, t('🎭 ¡Señuelo!'), '#e599f7', 13);
        break;
      case 'decoyBoom':
        this.text(e.x, e.y - 0.5, t('¡Era un señuelo!'), '#e599f7', 15);
        break;
      case 'magnet': {
        audio.play('tp', { vol: e.id === this.myId ? 1 : 0.5 });
        const p = pos(e.id);
        for (const [x, y] of e.items || []) {
          for (let k = 0; k < 6; k++) this.spawn({ type: 'spark', x: x + 0.5, y: y + 0.5, vx: (p.x - x - 0.5) * 2.2, vy: (p.y - y - 0.5) * 2.2, life: 0.45, size: 4, color: '#ff8787' });
        }
        this.text(p.x, p.y - 0.6, `🧲 ${e.items?.length ? '+' + e.items.length : t('¡Fuera bombas!')}`, '#ff8787', 14);
        break;
      }
      case 'gwarn':
        audio.play('warn', { vol: this.nearVol(e.x, e.y) * 0.6 });
        break;
      case 'hand':
        audio.play('gulp', { vol: this.nearVol(e.x, e.y) * 0.6 });
        for (let k = 0; k < 6; k++) this.spawn({ type: 'spark', x: e.x + 0.5, y: e.y + 0.6, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 2, g: 9, life: 0.5, size: 4, color: '#6b4b31' });
        break;
      case 'grab': {
        const p = pos(e.id);
        this.text(p.x, p.y - 0.6, t('¡Te pillé! 🧟'), '#8ce99a', 14);
        if (e.id === this.myId) { this.input.rumble(0.6, 0.6, 400); this.toastFeed(t('🧟 ¡Una mano de zombi te tiene agarrado!'), 'bad'); }
        break;
      }
      case 'reinforce':
        this.addFeed(t('👾 ¡Han llegado refuerzos monstruosos!'), 'bad');
        break;
    }
  }

  spawn(p) {
    // Partículas reducidas: se queda solo una de cada tres (los textos siempre)
    if ((prefs.particles === 'reduced' || prefs.reduceMotion) && p.type !== 'text' && Math.random() < 0.66) return;
    p.max = p.life;
    if (this.particles.length < 600) this.particles.push(p);
  }
  text(x, y, str, color, size = 13) {
    const { icon, text } = splitIcon(str);
    this.spawn({ type: 'text', x, y, vx: 0, vy: -0.9, life: 1.2, size, text, icon, color });
  }

  confetti(n) {
    for (let k = 0; k < n; k++) {
      this.spawn({
        type: 'confetti', x: Math.random() * this.W, y: -0.5 - Math.random() * 2, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, g: 2,
        life: 3 + Math.random() * 1.5, size: 8, color: pick(['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#cc5de8', '#fff']), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
      });
    }
  }

  // ---------- HUD ----------
  banner(title, sub = '', ms = 1500, kind = '') {
    const el = $('banner');
    el.className = 'banner show ' + kind;
    el.innerHTML = emo(`<div class="b-title">${esc(title)}</div>${sub ? `<div class="b-sub">${esc(sub)}</div>` : ''}`);
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => { el.className = 'banner'; }, ms);
  }

  addFeed(html, kind = '') {
    const box = $('feed');
    const el = document.createElement('div');
    el.className = 'feed-item ' + kind;
    el.innerHTML = emo(html);
    box.prepend(el);
    while (box.children.length > 5) box.lastChild.remove();
    setTimeout(() => el.classList.add('out'), 5200);
    setTimeout(() => el.remove(), 5800);
  }

  toastFeed(html, kind = 'tip') { this.addFeed(html, kind); }

  setHtml(id, html) {
    if (this.hudCache[id] === html) return;
    this.hudCache[id] = html;
    $(id).innerHTML = emo(html);
  }

  updateHud(snap, enemyCount) {
    // tiempo / oleada
    const mod = this.mod && MODIFIERS[this.mod];
    const modTag = mod ? `<small class="mod-tag" title="${mod.desc}">${mod.icon} ${mod.name}</small>` : '';
    if (this.mode === 'coop') {
      this.setHtml('hud-timer', `<span>${t('Oleada {n}/{of}', { n: this.wave, of: this.waves })}</span><small>👾 ${enemyCount}</small>${modTag}`);
    } else if (this.sudden) {
      this.setHtml('hud-timer', `<span class="danger">${t('⚠️ MUERTE SÚBITA')}</span>${modTag}`);
    } else {
      const tl = Math.max(0, this.timeLeft ?? 0);
      this.setHtml('hud-timer', `<span class="${tl <= 15 ? 'danger' : ''}">${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}</span>${modTag}`);
    }
    // jugadores
    for (const p of this.info.values()) {
      const sp = snap.players.get(p.id);
      const el = document.getElementById('chip-' + p.id);
      if (!el) continue;
      const alive = sp ? !!(sp.flags & 1) : false;
      const key = `chip-${p.id}`;
      const wins = this.teams ? this.teamWins[p.team] || 0 : p.wins || 0;
      let starsHtml = '';
      for (let i = 0; i < Math.max(this.target || 0, wins); i++) starsHtml += ico(i < wins ? 'star' : 'star_empty', 'cs');
      let sub = this.mode === 'coop' ? t(alive ? 'vivo' : sp ? '👻 fantasma' : 'se fue') : starsHtml;
      if (this.paint) {
        // Pintabombas: porcentaje pintado (del jugador o de su equipo)
        const total = this.paintScores.reduce((a, b) => a + b, 0) || 1;
        const k = this.teams ? p.team : this.paintOwners.indexOf(p.id);
        const pct = Math.round(((this.paintScores[k] || 0) / total) * 100);
        const col = this.paintColor()?.[k] || '#fff';
        sub = `<i class="paint-dot" style="background:${col}"></i><b class="cpct">${pct}%</b>${sub}`;
      }
      const state = `${alive}|${sub}`;
      if (this.hudCache[key] !== state) {
        this.hudCache[key] = state;
        el.classList.toggle('dead', !alive && !this.paint);
        el.querySelector('.chip-sub').innerHTML = emo(sub);
      }
    }
    // estadísticas propias
    const m = this.meSrv;
    if (this.spectator || !m) { this.setHtml('hud-stats', `<span class="stat wide">${t('👀 Espectador — entras en la siguiente partida')}</span>`); return; }
    if (this.paint && !(m.flags & 1)) {
      this.setHtml('hud-stats', `<span class="stat wide">${t('🎨 Vuelves a pintar en <b>{n}s</b>…', { n: m.respawn || 1 })}</span>`);
      return;
    }
    if (m.flags & 2) {
      const ready = m.boo <= 0;
      this.setHtml('hud-stats', `<span class="stat wide">${t('👻 Fantasma · {state} · cuidado: las explosiones y los escudos te espantan', { state: ready ? t('<b>¡Susto listo!</b> toca a un vivo') : t('susto en {n}s', { n: m.boo }) })}</span>`);
      return;
    }
    const sp = m.special ? ITEM_INFO[m.special] : null;
    let html = `<span class="stat" title="${t('Bombas')}">💣<b>${m.bombs}</b></span><span class="stat" title="${t('Alcance')}">🔥<b>${m.fire}</b></span><span class="stat" title="${t('Velocidad')}">👟<b>${m.speedLvl}</b></span>`;
    if (m.flags & 32) html += `<span class="stat" title="${t('Patada')}">🦵</span>`;
    if (m.flags & 64) html += `<span class="stat" title="${t('Fuego perforante')}">☄️</span>`;
    if (m.flags & 8) html += `<span class="stat" title="${t('Escudo')}">🛡️</span>`;
    if (sp) html += `<span class="stat special" title="${sp.desc}">${sp.icon}${m.special === 'banana' ? `<b>×${m.charges}</b>` : ''}<small>E</small></span>`;
    if (m.curse) html += `<span class="stat cursed" title="${CURSE_INFO[m.curse].name}">${CURSE_INFO[m.curse].icon}<b>${m.curseT}s</b></span>`;
    this.setHtml('hud-stats', html);
  }

  destroy() {
    this.hideRoundCard();
    this.running = false;
    this.input.onEmote = null;
    audio.stopMusic();
  }
}

export { EMOTES };
