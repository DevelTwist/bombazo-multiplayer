// Controlador de la app: pantallas, lobby, personalización, resultados y progreso.
import {
  ITEM_INFO, CURSE_INFO, ENEMY_INFO, EMOTES, MAX_PLAYERS, DIFFICULTY, versusEnemyCount, coopWaveCount, bossHp, TEAMS, MODIFIERS, MODES, validTeamCounts,
} from '/shared/constants.js';
import { MAPS, parseMap } from '/shared/maps.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { Renderer, BOOM_STYLES, THEMES } from './render.js';
import { ClientGame } from './client-game.js';
import { audio } from './audio.js';
import { drawFrijolito, renderAvatar, drawBomb } from './draw.js';
import { emo, ico, hydrateEmoji, iconURL, EMOTE_ICONS } from './icons.js';
import { t, setLang, getLang, detectLang, onLang, LANGS } from './i18n.js';
import { prefs, setPref } from './prefs.js';
import {
  COLORS, HATS, EYES, BOMBS, BODIES, PATTERNS, BOOMS, exportCode, importCode, loadProfile, saveProfile, levelInfo, titleFor, xpFromMatch, awards, unlocksAt,
} from './profile.js';

const $ = (id) => document.getElementById(id);
// Código de sala: 6 letras y números, en mayúsculas
const cleanCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = {
  profile: loadProfile(),
  myId: null,
  room: null,
  game: null,
  screen: 'home',
  results: false,
  pendingJoin: new URLSearchParams(location.search).get('sala'),
  lastRoomCode: null,
  rtt: 0,
};

const input = new Input();
const renderer = new Renderer($('cv'));
audio.sfxOn = app.profile.sound !== false;
audio.musicOn = app.profile.music !== false;

// ---------------- Red ----------------
const net = new Net({
  onStatus(st) {
    statusFn(st);
  },
  onMessage: handle,
});
net.onStatus = statusFn;
function statusFn(st) {
    const el = $('conn-status');
    const txt = {
      connecting: '⏳ Conectando con el servidor… (si estaba dormido puede tardar ~1 min)',
      reconnecting: '🔄 Reconectando…',
      online: '🟢 Conectado',
      offline: '🔴 Sin conexión, reintentando…',
    }[st];
    app.connState = st;
    const load = st === 'online' && app.status ? ` · ${t('{r}/{m} salas en uso', { r: app.status.rooms, m: app.status.maxRooms })}` : '';
    el.innerHTML = emo(t(txt) + load);
    el.className = 'conn ' + st;
    document.body.classList.toggle('offline', st !== 'online');
}

function hello() {
  net.send({ t: 'hello', name: app.profile.name, look: app.profile.look, level: levelInfo(app.profile.xp).lvl });
}

function handle(m) {
  switch (m.t) {
    case 'welcome':
      app.myId = m.id;
      hello();
      if (app.pendingJoin) { net.send({ t: 'join', code: app.pendingJoin }); app.pendingJoin = null; }
      else if (app.lastRoomCode && app.screen !== 'home') net.send({ t: 'join', code: app.lastRoomCode });
      break;
    case 'room':
      app.room = m.room;
      app.lastRoomCode = m.room.code;
      history.replaceState(null, '', `?sala=${m.room.code}`);
      if (app.screen === 'home') showScreen('lobby');
      if (app.screen === 'lobby') renderLobby();
      break;
    case 'roundStart':
      if (!app.game || app.results) startGameView();
      app.game.loadRound(m);
      break;
    case 's':
      app.game?.onSnapshot(m);
      break;
    case 'roundEnd':
      app.game?.onRoundEnd(m);
      break;
    case 'matchEnd':
      setTimeout(() => showResults(m.summary), m.summary.mode === 'coop' ? 2600 : 600);
      break;
    case 'chat':
      addChat(m);
      if (app.screen === 'game' && app.game && !m.system) app.game.addFeed(`💬 <b style="color:${esc(m.color || '#fff')}">${esc(m.from)}</b>: ${esc(m.text)}`);
      break;
    case 'error':
      toast(t(m.msg, m.p), 'bad');
      break;
    case 'closed':
      toast(t(m.msg, m.p), 'bad');
      goHome();
      break;
    case 'kicked':
      toast(t('El anfitrión te ha echado de la sala 😢'), 'bad');
      goHome();
      break;
    case 'left':
      break;
    case 'pong':
      app.rtt = Math.round(performance.now() - m.ts);
      $('ping').textContent = `${app.rtt} ms`;
      break;
  }
}
setInterval(() => { if (app.screen === 'game') net.send({ t: 'ping', ts: performance.now() }); }, 2000);

// ---------------- Pantallas ----------------
function showScreen(name) {
  app.screen = name;
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('active', el.id === 'screen-' + name);
  input.enabled = name === 'game';
  if (name === 'game') requestAnimationFrame(fitStage);
  if (name === 'lobby') renderLobby();
  if (name === 'home') renderHome();
}

function goHome() {
  if (app.game) { app.game.destroy(); app.game = null; }
  app.room = null;
  app.lastRoomCode = null;
  history.replaceState(null, '', location.pathname);
  $('modal-results').classList.add('hidden');
  app.results = false;
  showScreen('home');
}

function startGameView() {
  if (app.game) app.game.destroy();
  $('modal-results').classList.add('hidden');
  app.results = false;
  app.game = new ClientGame({ net, myId: app.myId, renderer, input });
  showScreen('game');
}

function fitStage() {
  const stage = $('stage');
  const r = stage.getBoundingClientRect();
  renderer.resize(r.width, r.height);
}
window.addEventListener('resize', () => { if (app.screen === 'game') fitStage(); });

// ---------------- Inicio ----------------
function renderHome() {
  $('inp-name').value = app.profile.name;
  const li = levelInfo(app.profile.xp);
  $('home-lvl').textContent = li.lvl;
  $('home-title').textContent = titleFor(li.lvl);
  $('home-xp').style.width = li.need ? `${(li.into / li.need) * 100}%` : '100%';
  $('home-xptext').textContent = li.need ? `${li.into} / ${li.need} XP` : t('Nivel máximo');
  const tot = app.profile.totals;
  $('home-totals').innerHTML = emo(t('🎮 {m} partidas · 🏆 {w} victorias · 🎯 {k} eliminaciones · 🤦 {s} autobombazos', { m: tot.matches, w: tot.wins, k: tot.kills, s: tot.suicides }));
}

$('inp-name').addEventListener('change', (e) => {
  app.profile.name = e.target.value.trim().slice(0, 14) || 'Frijolito';
  saveProfile(app.profile);
  hello();
});
$('btn-create').onclick = () => { audio.unlock(); audio.play('ui'); net.send({ t: 'create' }); };
$('btn-join').onclick = () => {
  audio.unlock();
  const code = cleanCode($('inp-code').value);
  if (code.length !== 6) return toast(t('El código de sala tiene 6 letras y números'), 'bad');
  net.send({ t: 'join', code });
};
$('inp-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); });
$('inp-code').addEventListener('input', (e) => { e.target.value = cleanCode(e.target.value); });
$('btn-help').onclick = () => { audio.unlock(); openHelp(0); };
$('btn-custom').onclick = () => { audio.unlock(); openCustom(); };
$('btn-custom-lobby').onclick = () => { audio.unlock(); openCustom(); };
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// ---------------- Lobby ----------------
function renderLobby() {
  const r = app.room;
  if (!r) return;
  const isHost = r.hostId === app.myId;
  $('room-code').textContent = r.code;
  $('pcount').textContent = `${r.players.length}/${MAX_PLAYERS}`;

  const nTeams = r.settings.mode !== 'coop' && ['2', '3', '4'].includes(r.settings.teams) ? +r.settings.teams : 0;
  const slots = $('player-slots');
  slots.innerHTML = '';
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = r.players[i];
    const el = document.createElement('div');
    if (!p) {
      el.className = 'slot empty';
      el.innerHTML = `<div class="slot-empty">${t('Esperando<br>Frijolito…')}</div>`;
    } else {
      el.className = 'slot' + (p.id === app.myId ? ' me' : '') + (p.ready || p.id === r.hostId ? ' ready' : '');
      const team = nTeams ? TEAMS[p.team % nTeams] : null;
      const canMove = nTeams && (isHost || p.id === app.myId);
      if (team) el.style.setProperty('--team', team.color);
      el.innerHTML = `
        <canvas class="slot-av" data-i="${i}"></canvas>
        <div class="slot-name">${p.id === r.hostId ? '👑 ' : ''}${p.bot ? '🤖 ' : ''}${esc(p.name)}</div>
        <div class="slot-lvl">${t('Nv {n}', { n: p.level })} · ${esc(titleFor(p.level))}</div>
        <div class="slot-state">${t(p.id === r.hostId ? 'Anfitrión' : p.ready ? '✅ Listo' : '⏳ Preparándose')}</div>
        ${team ? `<button class="slot-team" data-id="${p.id}" data-team="${p.team}" ${canMove ? '' : 'disabled'} title="${canMove ? t('Cambiar de equipo') : ''}">${t('🚩 Equipo {name}', { name: team.name })}</button>` : ''}
        ${isHost && p.id !== app.myId ? `<button class="slot-kick" data-id="${p.id}" title="${t('Echar')}">✕</button>` : ''}`;
      if (team) el.classList.add('team');
    }
    slots.appendChild(el);
  }
  for (const b of slots.querySelectorAll('.slot-kick')) b.onclick = () => net.send({ t: 'kick', id: b.dataset.id });
  for (const b of slots.querySelectorAll('.slot-team:not(:disabled)')) {
    b.onclick = () => { audio.play('ui'); net.send({ t: 'team', id: b.dataset.id, team: (+b.dataset.team + 1) % nTeams }); };
  }

  renderSettings(isHost);
  const me = r.players.find((p) => p.id === app.myId);
  $('btn-ready').classList.toggle('hidden', isHost);
  $('btn-ready').innerHTML = emo(t(me?.ready ? '🙅 No estoy listo' : '✋ ¡Estoy listo!'));
  $('btn-ready').classList.toggle('on', !!me?.ready);
  $('btn-start').classList.toggle('hidden', !isHost);
  $('btn-addbot').classList.toggle('hidden', !isHost || r.players.length >= MAX_PLAYERS);
  const ready = r.players.filter((p) => p.ready || p.id === r.hostId).length;
  $('btn-start').innerHTML = emo(t('🚀 Empezar ({r}/{n} listos)', { r: ready, n: r.players.length }));
  $('settings-note').textContent = t(isHost ? 'Tú mandas' : 'Solo el anfitrión los cambia');
  $('lobby-ingame').classList.toggle('hidden', !r.inGame);
  hydrateEmoji($('player-slots'));
  hydrateEmoji($('settings'));
}

function seg(label, key, options, current, enabled) {
  return `<div class="set-row"><div class="set-label">${t(label)}</div><div class="seg">${options.map(([v, txt]) =>
    `<button class="seg-btn${String(v) === String(current) ? ' on' : ''}" data-k="${key}" data-v="${v}" ${enabled ? '' : 'disabled'}>${t(String(txt))}</button>`).join('')}</div></div>`;
}

const CLASSIC_ITEMS = ['bomb', 'fire', 'speed', 'kick'];

// Fichas para activar/desactivar objetos o maldiciones una a una.
function toggleGroup(label, key, info, off, enabled, presets, note = '') {
  const ids = Object.keys(info);
  const onCount = ids.filter((k) => !off.includes(k)).length;
  const chips = ids.map((k) => {
    const on = !off.includes(k);
    return `<button class="tog${on ? ' on' : ''}" data-tog="${key}" data-id="${k}" title="${esc(info[k].desc || info[k].name)}" ${enabled ? '' : 'disabled'}>${ico(k)}<span>${esc(info[k].name)}</span></button>`;
  }).join('');
  const pre = presets.map(([p, txt]) => `<button class="tog-preset" data-preset="${key}:${p}" ${enabled ? '' : 'disabled'}>${t(txt)}</button>`).join('');
  return `<div class="set-row"><div class="set-label tog-head"><span>${t(label)} <b>${onCount}/${ids.length}</b></span><span class="tog-presets">${pre}</span></div>
    <div class="togs">${chips}</div>${note ? `<p class="set-hint">${t(note)}</p>` : ''}</div>`;
}

function renderSettings(isHost) {
  const s = app.room.settings;
  const n = app.room.players.length;
  const tab = app.setTab || 'game';
  const scroll = $('settings').scrollTop;

  // --- Pestaña Partida ---
  let game = `<div class="set-row"><div class="set-label">${t('Modo de juego')}</div><div class="mode-cards">${Object.entries(MODES).map(([k, m]) =>
    `<button class="mode-card${s.mode === k ? ' on' : ''}" data-k="mode" data-v="${k}" ${isHost ? '' : 'disabled'}><b>${m.icon} ${m.name}</b><small>${m.desc}</small></button>`).join('')}</div></div>`;
  game += seg('Dificultad', 'difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), s.difficulty, isHost);
  if (s.mode !== 'coop') {
    // Solo los repartos que cuadran con los jugadores de la sala
    const teamOpts = [['off', 'Cada uno a lo suyo'], ...validTeamCounts(n).map((k) => [String(k), n % k
      ? t('🚩 {k} equipos ({a} contra {b})', { k, a: Math.ceil(n / k), b: Math.floor(n / k) })
      : t('🚩 {k} equipos de {s}', { k, s: n / k })])];
    game += seg('Equipos', 'teams', teamOpts, s.teams || 'off', isHost);
    if (validTeamCounts(n).length === 0) game += `<p class="set-hint">${t('🚩 Para jugar en equipos hacen falta al menos 3 jugadores (añade bots).')}</p>`;
    if (s.teams && s.teams !== 'off') game += seg('Fuego amigo', 'friendlyFire', [['off', '🛡️ No: los compañeros no se dañan'], ['on', '💥 Sí: cuidado con tu equipo']], s.friendlyFire || 'off', isHost);
    game += seg('Rondas para ganar', 'rounds', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], s.rounds, isHost);
    game += seg('Monstruos', 'enemies', [['on', '👾 Con monstruos'], ['off', 'Sin monstruos']], s.enemies === 'off' ? 'off' : 'on', isHost);
    const autoTime = n >= 7 ? '3:00' : n >= 5 ? '2:30' : '2:00';
    game += seg('Duración de la ronda', 'roundTime', [['auto', t('⏱️ Auto ({s})', { s: autoTime })], ['90', '1:30'], ['120', '2:00'], ['180', '3:00'], ['240', '4:00']], s.roundTime || 'auto', isHost);
    if (s.mode === 'versus') {
      game += seg('Muerte súbita', 'sudden', [['on', '🎁 Lluvia de regalos'], ['off', 'Desactivada']], s.sudden || 'on', isHost);
      game += `<p class="set-hint">${t(s.sudden === 'off'
        ? '⏰ Al acabarse el tiempo termina la ronda: si queda uno solo en pie gana; si no, empate.'
        : '⏰ Al acabarse el tiempo empieza la muerte súbita: caen regalos explosivos, cada vez más rápido y apuntando a los vivos.')}</p>`;
    }
  } else {
    game += seg('Oleadas', 'waves', [[3, '3'], [5, '5'], [8, '8 (maratón)']], s.waves, isHost);
  }
  game += seg('Ruleta de ronda', 'roulette', [['on', '🎰 Sorpresa en cada ronda'], ['off', 'Sin ruleta']], s.roulette || 'on', isHost);
  const d = DIFFICULTY[s.difficulty] || DIFFICULTY.normal;
  let monsters = '';
  if (s.mode === 'coop') {
    monsters = t('👾 Con {n} {pl}: {a} monstruos en la 1ª oleada, {b} en la última y un jefe con {hp} de vida.', { n, pl: t(n === 1 ? 'jugador' : 'jugadores'), a: coopWaveCount(s.difficulty, n, 1), b: coopWaveCount(s.difficulty, n, +s.waves), hp: bossHp(s.difficulty, n) });
  } else if (s.enemies !== 'off') {
    monsters = t('👾 Con {n} {pl}: {c} monstruos por ronda{r}.', { n, pl: t(n === 1 ? 'jugador' : 'jugadores'), c: versusEnemyCount(s.difficulty, n), r: d.respawn ? t(', con refuerzos cada {s}s', { s: d.respawn }) : '' });
  }
  if (monsters) game += `<p class="set-hint">${monsters}</p>`;

  // --- Pestaña Mapa ---
  let map = `<div class="set-row"><div class="set-label">${t('Mapa')}</div><div class="maps">${[{ id: 'random', emoji: '🎲', name: t('Aleatorio'), desc: t('Un mapa distinto cada ronda') }, ...MAPS].map((m) =>
    `<button class="map-card${s.map === m.id ? ' on' : ''}" data-k="map" data-v="${m.id}" ${isHost ? '' : 'disabled'} title="${esc(m.desc)}"><span class="map-emoji">${m.emoji}</span><span>${esc(m.name)}</span></button>`).join('')}</div></div>`;
  const mapInfo = MAPS.find((m) => m.id === s.map);
  map += `<p class="set-hint">${mapInfo ? `${mapInfo.emoji} <b>${esc(mapInfo.name)}:</b> ${esc(mapInfo.desc)}` : `🎲 ${t('Un mapa distinto cada ronda')}`}</p>`;
  const autoSize = n >= 7 ? 'extra grande' : n >= 5 ? 'grande' : 'normal';
  map += seg('Tamaño del mapa', 'size', [['auto', t('🤖 Auto ({s})', { s: t(autoSize) })], ['normal', 'Normal 17×13'], ['big', 'Grande 21×15'], ['xl', 'Extra grande 25×17']], s.size, isHost);

  // --- Pestaña Objetos ---
  let items = seg('Cantidad de objetos', 'items', [['normal', 'Normal'], ['lots', 'Muchos'], ['chaos', '🌪️ Caos']], s.items, isHost);
  const itemsOff = s.itemsOff || [], cursesOff = s.cursesOff || [];
  items += toggleGroup('Objetos que pueden salir', 'itemsOff', ITEM_INFO, itemsOff, isHost, [['all', 'Todos'], ['classic', 'Clásico'], ['none', 'Ninguno']]);
  const skullOn = !itemsOff.includes('skull');
  const noCurses = cursesOff.length === Object.keys(CURSE_INFO).length;
  items += toggleGroup('Maldiciones (calavera y sustos de fantasma)', 'cursesOff', CURSE_INFO, cursesOff, isHost,
    [['all', 'Todas'], ['none', 'Ninguna']],
    noCurses ? 'Sin maldiciones no saldrán calaveras y los fantasmas solo podrán mirar.'
      : !skullOn ? 'La calavera está desactivada: estas maldiciones solo llegan con los sustos de fantasma.' : '');

  const mode = MODES[s.mode];
  const tabs = [
    ['game', `🎮 ${t('Partida')}`, mode ? `${mode.icon} ${mode.name}` : ''],
    ['map', `🗺️ ${t('Mapa')}`, mapInfo ? `${mapInfo.emoji} ${mapInfo.name}` : `🎲 ${t('Aleatorio')}`],
    ['items', `🎁 ${t('Objetos')}`, `${Object.keys(ITEM_INFO).length - itemsOff.length}/${Object.keys(ITEM_INFO).length}`],
  ];
  let html = `<div class="set-tabs">${tabs.map(([k, label, sub]) => `<button class="set-tab${tab === k ? ' on' : ''}" data-settab="${k}">${label}<small>${esc(sub)}</small></button>`).join('')}</div>`;
  html += { game, map, items }[tab];
  $('settings').innerHTML = html;
  $('settings').scrollTop = scroll;
  for (const b of $('settings').querySelectorAll('[data-settab]')) {
    b.onclick = () => { audio.play('ui'); app.setTab = b.dataset.settab; renderSettings(isHost); $('settings').scrollTop = 0; hydrateEmoji($('settings')); };
  }
  // Activar / desactivar un objeto o una maldición concreta
  for (const b of $('settings').querySelectorAll('[data-tog]')) {
    b.onclick = () => {
      audio.play('ui');
      const key = b.dataset.tog;
      const off = new Set(app.room.settings[key] || []);
      if (off.has(b.dataset.id)) off.delete(b.dataset.id); else off.add(b.dataset.id);
      net.send({ t: 'settings', s: { ...app.room.settings, [key]: [...off] } });
    };
  }
  // Atajos: todos / clásico / ninguno
  for (const b of $('settings').querySelectorAll('[data-preset]')) {
    b.onclick = () => {
      audio.play('ui');
      const [key, preset] = b.dataset.preset.split(':');
      const all = Object.keys(key === 'itemsOff' ? ITEM_INFO : CURSE_INFO);
      const keep = preset === 'all' ? all : preset === 'classic' ? CLASSIC_ITEMS : [];
      net.send({ t: 'settings', s: { ...app.room.settings, [key]: all.filter((k) => !keep.includes(k)) } });
    };
  }
  for (const b of $('settings').querySelectorAll('[data-k]')) {
    b.onclick = () => {
      audio.play('ui');
      net.send({ t: 'settings', s: { ...app.room.settings, [b.dataset.k]: b.dataset.v } });
    };
  }
}

$('btn-leave').onclick = () => { net.send({ t: 'leave' }); goHome(); };
$('btn-addbot').onclick = () => { audio.play('ui'); net.send({ t: 'addBot' }); };
$('btn-ready').onclick = () => {
  audio.play('ui');
  const me = app.room?.players.find((p) => p.id === app.myId);
  net.send({ t: 'ready', v: !me?.ready });
};
$('btn-start').onclick = () => { audio.unlock(); net.send({ t: 'start' }); };
$('btn-copy').onclick = async () => {
  const url = `${location.origin}${location.pathname}?sala=${app.room.code}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'BOMBAZO!', text: t('¡Entra a mi sala de BOMBAZO!'), url });
    else { await navigator.clipboard.writeText(url); toast(t('🔗 Enlace copiado. ¡Pásaselo a tus amigos!')); }
  } catch { prompt(t('Copia este enlace:'), url); }
};

// chat
function addChat(m) {
  const log = $('chat-log');
  const el = document.createElement('div');
  el.className = 'chat-line' + (m.system ? ' sys' : '');
  el.innerHTML = emo(m.system ? t(esc(m.text), Object.fromEntries(Object.entries(m.p || {}).map(([k, v]) => [k, esc(v)]))) : `<b style="color:${esc(m.color || '#fff')}">${esc(m.from)}:</b> ${esc(m.text)}`);
  log.appendChild(el);
  while (log.children.length > 80) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}
$('chat-form').onsubmit = (e) => {
  e.preventDefault();
  const v = $('chat-input').value.trim();
  if (v) net.send({ t: 'chat', text: v });
  $('chat-input').value = '';
};

// ---------------- Juego ----------------
$('hud-emotes').innerHTML = EMOTES.slice(0, 6).map((e, i) => `<button class="emote-btn" data-e="${i}" title="${t('Tecla {n}', { n: i + 1 })}">${ico(EMOTE_ICONS[i])}</button>`).join('');
for (const b of $('hud-emotes').querySelectorAll('button')) b.onclick = () => app.game?.sendEmote(+b.dataset.e);
const syncAudioBtns = () => {
  $('btn-mute').innerHTML = ico(audio.sfxOn ? 'sound' : 'mute');
  $('btn-music').classList.toggle('off', !audio.musicOn);
};
syncAudioBtns();
$('btn-mute').onclick = () => { audio.sfxOn = !audio.sfxOn; app.profile.sound = audio.sfxOn; saveProfile(app.profile); syncAudioBtns(); };
$('btn-music').onclick = () => { audio.musicOn = !audio.musicOn; app.profile.music = audio.musicOn; saveProfile(app.profile); syncAudioBtns(); };
$('btn-quit').onclick = () => {
  if (!confirm(t('¿Salir de la partida y de la sala?'))) return;
  net.send({ t: 'leave' });
  goHome();
};
// Mandos
function padName(gp) {
  const id = gp.id.toLowerCase();
  if (/dualsense|dualshock|playstation|054c/.test(id)) return 'PlayStation';
  if (/xbox|xinput|045e/.test(id)) return 'Xbox';
  // Nintendo (Pro Controller, Joy-Con): fabricante 057e
  if (/nintendo|pro controller|joy-con|057e/.test(id)) return 'Switch';
  return t('genérico');
}

// Qué botón hace qué, según la marca (el juego va por posición: el de abajo es bomba)
function padHint(name) {
  if (name === 'PlayStation') return t('✕ bomba · ○ especial');
  if (name === 'Switch') return t('B bomba · A especial');
  return t('A bomba · B especial');
}
input.onPadChange = (gp, on) => {
  audio.play(on ? 'pick' : 'ui');
  toast(on ? t('🎮 Mando {name} conectado. {hint}', { name: padName(gp), hint: padHint(padName(gp)) }) : t('🎮 Mando desconectado'));
  document.body.classList.toggle('has-pad', input.hasPad());
  if (on) input.rumble(0.4, 0.4, 150);
};
function pollMenuPad() {
  if (app.screen === 'game' && !app.results) return;
  const p = input.pollMenu();
  if (!p.a && !p.start && !p.b) return;
  audio.unlock();
  if (app.results) { if (p.a || p.start) $('btn-results-close').click(); return; }
  for (const id of ['modal-help', 'modal-custom']) {
    if (!$(id).classList.contains('hidden')) { if (p.a || p.b || p.start) $(id).classList.add('hidden'); return; }
  }
  if (app.screen === 'home' && (p.a || p.start)) $('btn-create').click();
  else if (app.screen === 'lobby' && app.room) {
    const isHost = app.room.hostId === app.myId;
    if (p.start && isHost) $('btn-start').click();
    else if (p.a) (isHost ? $('btn-addbot') : $('btn-ready')).click();
  }
}

if (matchMedia('(pointer: coarse)').matches) {
  input.bindTouch($('touch'), $('joy'), $('joy-knob'), $('t-bomb'), $('t-special'));
  document.body.classList.add('touch');
}

// ---------------- Resultados ----------------
function showResults(summary) {
  app.results = true;
  input.enabled = false;
  const me = summary.players.find((p) => p.id === app.myId);
  const prev = levelInfo(app.profile.xp);
  let gained = { total: 0, lines: [] };
  if (me) {
    gained = xpFromMatch(summary, app.myId);
    app.profile.xp += gained.total;
    const t = app.profile.totals;
    t.matches++;
    t.kills += me.stats.kills;
    t.deaths += me.stats.deaths;
    t.enemies += me.stats.enemies;
    t.suicides += me.stats.suicides;
    if (summary.winnerId === app.myId || summary.coop?.result === 'win' || (summary.teams && me.team === summary.winnerTeam)) t.wins++;
    saveProfile(app.profile);
    hello();
  }
  const now = levelInfo(app.profile.xp);

  let title;
  if (summary.mode === 'coop') title = summary.coop.result === 'win' ? t('🏆 ¡Victoria en equipo!') : t('💀 Derrota en la oleada {w}/{n}', { w: summary.coop.wave, n: summary.coop.waves });
  else {
    const w = summary.players.find((p) => p.id === summary.winnerId);
    title = w ? (w.id === app.myId ? t('🏆 ¡ERES EL CAMPEÓN!') : t('🏆 {name} es el campeón', { name: esc(w.name) })) : t('🤝 Nadie gana… ¡revancha!');
    if (summary.teams) {
      const wt = summary.winnerTeam;
      title = wt === null || wt === undefined ? t('🤝 Empate entre equipos… ¡revancha!') : t('🏆 ¡Gana el equipo {name}!', { name: TEAMS[wt].name });
    }
  }
  const ranked = [...summary.players].sort((a, b) => b.stats.wins - a.stats.wins || (summary.mode === 'paint' ? b.stats.paint - a.stats.paint : 0) || b.stats.kills - a.stats.kills || b.stats.enemies - a.stats.enemies || a.stats.deaths - b.stats.deaths);
  const rows = ranked.map((p, i) => `
    <div class="res-row${p.id === app.myId ? ' me' : ''}">
      <span class="res-pos">${['🥇', '🥈', '🥉'][i] || i + 1}</span>
      <canvas class="res-av" data-id="${p.id}"></canvas>
      <span class="res-name">${summary.teams ? `<i class="team-dot" style="background:${TEAMS[p.team]?.color}"></i>` : ''}${p.bot ? '🤖 ' : ''}${esc(p.name)}</span>
      <span class="res-stats">${summary.mode === 'coop' ? `<b>🌊${p.stats.waves}</b>` : `<b>★${p.stats.wins}</b>`}${summary.mode === 'paint' ? ` · 🎨${p.stats.paint}` : ''} · 🎯${p.stats.kills} · 💀${p.stats.deaths} · 👾${p.stats.enemies}</span>
    </div>`).join('');
  const aw = awards(summary).map(([icon, name, who, why]) => `<div class="award"><span class="aw-icon">${icon}</span><div><b>${name}</b><br>${esc(who)} <small>(${why})</small></div></div>`).join('');
  const levelUps = [];
  for (let l = prev.lvl + 1; l <= now.lvl; l++) levelUps.push(...unlocksAt(l).map((u) => `🔓 ${u}`));
  $('results-body').innerHTML = `
    <h2 class="res-title">${title}</h2>
    <div class="res-list">${rows}</div>
    ${aw ? `<h3>${t('Premios de la casa')}</h3><div class="awards">${aw}</div>` : ''}
    ${me ? `<h3>${t('Experiencia')}</h3>
    <div class="xp-lines">${gained.lines.map(([l, v]) => `<div><span>${l}</span><b>+${v}</b></div>`).join('')}<div class="xp-total"><span>${t('Total')}</span><b>+${gained.total} XP</b></div></div>
    <div class="level res-level"><div class="lvl-badge">${now.lvl}</div><div class="lvl-info"><div>${esc(titleFor(now.lvl))}</div><div class="xpbar"><div id="res-xp" style="width:${prev.need ? (prev.into / prev.need) * 100 : 100}%"></div></div><small>${now.need ? `${now.into} / ${now.need} XP` : t('Nivel máximo')}</small></div></div>
    ${now.lvl > prev.lvl ? `<div class="levelup">${t('🎉 ¡Subes a nivel {n}!', { n: now.lvl })}<br>${levelUps.join('<br>')}</div>` : ''}` : ''}
  `;
  hydrateEmoji($('results-body'));
  $('modal-results').classList.remove('hidden');
  for (const c of $('results-body').querySelectorAll('.res-av')) {
    const p = summary.players.find((o) => o.id === c.dataset.id);
    if (p) renderAvatar(c, p.look, { scale: 1.1 });
  }
  setTimeout(() => { const b = $('res-xp'); if (b) b.style.width = now.need ? `${(now.into / now.need) * 100}%` : '100%'; }, 400);
  if (now.lvl > prev.lvl) audio.play('win');
}

$('btn-results-close').onclick = () => {
  $('modal-results').classList.add('hidden');
  app.results = false;
  if (app.game) { app.game.destroy(); app.game = null; }
  if (app.room) showScreen('lobby'); else goHome();
};

// ---------------- Personalización ----------------
let customTab = 'color';
let draft = null;
function openCustom() {
  draft = { ...app.profile.look };
  $('modal-custom').classList.remove('hidden');
  renderCustom();
}
function renderCustom() {
  const lvl = levelInfo(app.profile.xp).lvl;
  for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === customTab);
  const list = { color: COLORS, body: BODIES, pattern: PATTERNS, hat: HATS, eyes: EYES, bomb: BOMBS, boom: BOOMS }[customTab];
  const grid = $('custom-grid');
  grid.innerHTML = list.map((o) => {
    const locked = o.lvl > lvl;
    const on = draft[customTab] === o.id;
    return `<button class="opt${on ? ' on' : ''}${locked ? ' locked' : ''}" data-id="${o.id}" ${locked ? 'disabled' : ''}>
      ${customTab === 'color' ? `<span class="swatch" style="background:${o.id}"></span>` : `<canvas class="opt-cv" data-id="${o.id}"></canvas>`}
      <span class="opt-name">${o.name}</span>${locked ? `<span class="opt-lock">🔒 ${t('Nv {n}', { n: o.lvl })}</span>` : ''}</button>`;
  }).join('');
  hydrateEmoji(grid);
  for (const b of grid.querySelectorAll('.opt:not(.locked)')) {
    b.onclick = () => { draft[customTab] = b.dataset.id; audio.play('ui'); renderCustom(); };
  }
  for (const c of grid.querySelectorAll('.opt-cv')) {
    if (customTab === 'boom') {
      drawBoomPreview(c, c.dataset.id);
    } else if (customTab === 'bomb') {
      const ctx = c.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBomb(ctx, c.clientWidth / 2, c.clientHeight / 2 + 4, c.clientWidth * 0.9, c.dataset.id, { t: 1, frac: 1 });
    } else {
      renderAvatar(c, { ...draft, [customTab]: c.dataset.id }, { scale: 1.1 });
    }
  }
}
for (const b of document.querySelectorAll('.tab')) b.onclick = () => { customTab = b.dataset.tab; renderCustom(); };
// Vista previa de un estilo de explosión: una cruz de fuego con sus colores
function drawBoomPreview(c, id) {
  const ctx = c.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = BOOM_STYLES[id] || BOOM_STYLES.clasica;
  [1, 0.62, 0.3].forEach((k, li) => {
    const th = 22 * k;
    ctx.fillStyle = id === 'arcoiris' ? `hsl(${li * 120} 95% ${50 + li * 18}%)` : cols[li];
    ctx.beginPath();
    ctx.roundRect(4, h / 2 - th / 2, w - 8, th, th / 2);
    ctx.roundRect(w / 2 - th / 2, 4, th, h - 8, th / 2);
    ctx.fill();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, th * 0.8, 0, 7); ctx.fill();
  });
}

$('btn-custom-save').onclick = () => {
  app.profile.look = { ...draft };
  saveProfile(app.profile);
  hello();
  $('modal-custom').classList.add('hidden');
  audio.play('pick');
};
$('btn-custom-cancel').onclick = () => $('modal-custom').classList.add('hidden');

// ---------------- Ayuda: guía por pasos ----------------
let guideStep = 0;
const card = (icon, title, text) => `<div class="g-card"><span class="g-ico">${icon}</span><div><b>${title}</b><p>${text}</p></div></div>`;
const GUIDE = [
  {
    icon: '💣', title: () => t('¡Bienvenido a BOMBAZO!'),
    body: () => `<p class="g-lead">${t('Pon bombas, rompe cajas, coge objetos y sé el último Frijolito en pie. ¡Hasta 8 amigos online!')}</p>
      <div class="g-grid g-3">
        ${card('💣', t('Pon bombas'), t('Explotan en cruz a los 2,6 segundos. ¡Apártate de la cruz!'))}
        ${card('💥', t('Rompe cajas'), t('Al romperlas a veces sueltan objetos que te hacen más fuerte.'))}
        ${card('🏆', t('Gana rondas'), t('El último en pie gana la ronda. Quien llegue antes a las rondas pactadas, gana la partida.'))}
      </div>
      <p class="g-tip">💡 ${t('Truco: al soltar la tecla, tu Frijolito termina el paso y se queda centrado en su casilla, así sabes dónde caerá la bomba.')}</p>`,
  },
  {
    icon: '🎮', title: () => t('Controles'),
    body: () => `<div class="g-grid g-3">
      <div class="g-card col"><span class="g-ico">⌨️</span><b>${t('Teclado')}</b>
        <ul class="g-keys"><li><kbd>WASD</kbd>/<kbd>←↑↓→</kbd> ${t('moverse')}</li><li><kbd>${t('Espacio')}</kbd>/<kbd>J</kbd> ${t('bomba')}</li><li><kbd>E</kbd>/<kbd>K</kbd> ${t('especial')}</li><li><kbd>1</kbd>…<kbd>6</kbd> ${t('emotes')}</li></ul></div>
      <div class="g-card col"><span class="g-ico">🎮</span><b>${t('Mando Xbox / PlayStation / Switch')}</b>
        <ul class="g-keys"><li>${t('Stick o cruceta')} · ${t('moverse')}</li><li><kbd>A</kbd>/<kbd>✕</kbd>/<kbd>B</kbd>(Switch) ${t('bomba')}</li><li><kbd>B</kbd>/<kbd>○</kbd>/<kbd>A</kbd>(Switch) ${t('especial')}</li><li><kbd>LB</kbd><kbd>RB</kbd> ${t('emotes')}</li></ul></div>
      <div class="g-card col"><span class="g-ico">📱</span><b>${t('Móvil')}</b>
        <ul class="g-keys"><li>${t('Joystick a la izquierda')}</li><li>💣 ${t('bomba')} · ⚡ ${t('especial')}</li><li>${t('Gira el móvil en horizontal para ver más')}</li></ul></div>
    </div>`,
  },
  {
    icon: '🎁', title: () => t('Objetos'),
    body: () => `<p class="g-lead">${t('Salen al romper cajas. Los «especiales» se usan con la tecla de especial (E).')}</p>
      <div class="g-grid g-items">${Object.entries(ITEM_INFO).map(([k, i]) => `<div class="g-item"><span class="hi-icon" style="background:${i.color}">${ico(k, 'big')}</span><div><b>${i.name}</b><small>${i.desc}</small></div></div>`).join('')}</div>`,
  },
  {
    icon: '👻', title: () => t('Maldiciones y fantasmas'),
    body: () => `<div class="g-grid g-2">
        ${card('💀', t('La calavera'), t('Te echa una maldición al azar durante unos segundos. Toca a otro jugador para pasársela.'))}
        ${card('👻', t('Si caes, no te aburres'), t('Vuelves como fantasma: si tocas a un vivo le das un susto. Una explosión o un escudo te espantan a una esquina.'))}
      </div>
      <div class="g-grid g-curses">${Object.entries(CURSE_INFO).map(([k, c]) => `<div class="g-curse">${ico(k, 'big')}<div><b>${c.name}</b><small>${c.desc || ''}</small></div></div>`).join('')}</div>`,
  },
  {
    icon: '🎰', title: () => t('Modos y sorpresas'),
    body: () => `<div class="g-grid g-3">${Object.values(MODES).map((m) => card(m.icon, m.name, m.desc)).join('')}</div>
      <div class="g-grid g-2">
        ${card('🚩', t('Equipos'), t('En versus y Pintabombas podéis jugar por equipos: 2, 3 o 4 según cuántos seáis. El anfitrión decide si hay fuego amigo.'))}
        ${card('🎰', t('Ruleta de ronda'), Object.values(MODIFIERS).map((m) => `${m.icon} ${m.name}`).join(' · '))}
      </div>`,
  },
  {
    icon: '🗺️', title: () => t('Mapas'),
    body: () => `<div class="g-grid g-maps">${MAPS.map((m) => `<div class="g-map"><canvas class="g-mini" data-map="${m.id}"></canvas><div><b>${m.emoji} ${m.name}</b><small>${m.desc}</small></div></div>`).join('')}</div>
      <p class="g-tip">💡 ${t('Con 5 o 6 jugadores los mapas son más grandes, y con 7 u 8, extra grandes.')}</p>`,
  },
  {
    icon: '👾', title: () => t('Monstruos'),
    body: () => `<p class="g-lead">${t('Rondan por el mapa y te eliminan si los tocas. Cuantos más jugadores y más dificultad, más salen.')}</p>
      <div class="g-grid g-2">${Object.entries(ENEMY_INFO).map(([k, e]) => `<div class="g-item"><canvas class="hi-cv" data-k="${k}"></canvas><div><b>${e.name}</b><small>${e.desc}</small></div></div>`).join('')}</div>`,
  },
];

function renderGuide() {
  const st = GUIDE[guideStep];
  $('guide-dots').innerHTML = GUIDE.map((g, i) => `<button class="g-dot${i === guideStep ? ' on' : ''}${i < guideStep ? ' done' : ''}" data-step="${i}" title="${g.title()}">${g.icon}</button>`).join('');
  $('guide-body').innerHTML = `<h2 id="guide-title">${st.icon} ${st.title()}</h2>${st.body()}`;
  $('guide-count').textContent = `${guideStep + 1} / ${GUIDE.length}`;
  $('guide-prev').textContent = `← ${t('Anterior')}`;
  $('guide-prev').disabled = guideStep === 0;
  $('guide-next').textContent = guideStep === GUIDE.length - 1 ? t('¡A jugar!') : `${t('Siguiente')} →`;
  hydrateEmoji($('modal-help'));
  for (const b of $('guide-dots').querySelectorAll('[data-step]')) b.onclick = () => { guideStep = +b.dataset.step; audio.play('ui'); renderGuide(); };
  $('guide-body').scrollTop = 0;
  // Dibujos: monstruos y miniaturas de mapas
  import('./draw.js').then(({ drawEnemy }) => {
    for (const c of $('guide-body').querySelectorAll('.hi-cv')) {
      const ctx = c.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      c.width = 52 * dpr; c.height = 52 * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawEnemy(ctx, 26, 29, c.dataset.k === 'jefe' ? 30 : 44, { type: c.dataset.k, dir: 3, state: c.dataset.k === 'topo' ? 'up' : 'walk', hp: 10, maxHp: 10, eaten: 0 }, 1);
    }
  });
  for (const c of $('guide-body').querySelectorAll('.g-mini')) drawMiniMap(c, c.dataset.map);
}

// Miniatura de un mapa con los colores de su tema
function drawMiniMap(c, id) {
  const def = MAPS.find((m) => m.id === id);
  const th = THEMES[def.theme] || THEMES.patio;
  const m = parseMap(def, () => 0.5, 0.6);
  const k = 7, dpr = window.devicePixelRatio || 1;
  c.width = m.w * k * dpr; c.height = m.h * k * dpr;
  c.style.width = `${m.w * k}px`; c.style.height = `${m.h * k}px`;
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const SPECIAL = { 1: th.ice || '#a5dcf7', 2: '#fcc419', 3: '#fcc419', 4: '#fcc419', 5: '#fcc419', 6: '#e599f7', 7: '#ff6a00', 8: '#5c9e28', 9: '#6b4b31' };
  for (let i = 0; i < m.w * m.h; i++) {
    const x = i % m.w, y = (i / m.w) | 0;
    ctx.fillStyle = m.grid[i] === 1 ? th.wall[1] : m.grid[i] === 2 ? th.crateCol[1] : SPECIAL[m.floor[i]] || th.floor[(x + y) & 1];
    ctx.fillRect(x * k, y * k, k, k);
  }
  ctx.fillStyle = '#fff';
  for (const sp of m.spawns.slice(0, 6)) { ctx.beginPath(); ctx.arc(sp.x * k + k / 2, sp.y * k + k / 2, 2.5, 0, 7); ctx.fill(); }
}

function openHelp(step) {
  if (step !== undefined) guideStep = step;
  renderGuide();
  $('modal-help').classList.remove('hidden');
}
const closeHelp = () => $('modal-help').classList.add('hidden');
$('btn-help-x').onclick = closeHelp;
$('guide-prev').onclick = () => { if (guideStep > 0) { guideStep--; audio.play('ui'); renderGuide(); } };
$('guide-next').onclick = () => {
  audio.play('ui');
  if (guideStep < GUIDE.length - 1) { guideStep++; renderGuide(); } else { guideStep = 0; closeHelp(); }
};
window.addEventListener('keydown', (e) => {
  if ($('modal-help').classList.contains('hidden')) return;
  if (e.key === 'ArrowRight') $('guide-next').click();
  else if (e.key === 'ArrowLeft') $('guide-prev').click();
  else if (e.key === 'Escape') closeHelp();
});
for (const m of document.querySelectorAll('.modal')) {
  m.addEventListener('click', (e) => { if (e.target === m && m.id !== 'modal-results') m.classList.add('hidden'); });
}

// ---------------- Toasts ----------------
function toast(msg, kind = '') {
  const el = $('toast');
  el.innerHTML = emo(esc(msg));
  el.className = 'toast show ' + kind;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.className = 'toast'; }, 3200);
}

// ---------------- Animaciones de avatares ----------------
function animate(now) {
  const t = now / 1000;
  pollMenuPad();
  if (app.screen === 'home') {
    const c = $('home-avatar');
    renderAvatar(c, app.profile.look, { t, dir: 3, scale: 0.9 });
  }
  if (!$('modal-custom').classList.contains('hidden')) {
    renderAvatar($('custom-preview'), draft, { t, dir: [3, 2, 3, 4][Math.floor(t / 1.5) % 4], scale: 0.9 });
  }
  if (app.screen === 'lobby' && app.room) {
    for (const c of document.querySelectorAll('.slot-av')) {
      const p = app.room.players[+c.dataset.i];
      if (p) renderAvatar(c, p.look, { t: t + +c.dataset.i, dir: 3, scale: 0.95 });
    }
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// Fondo de bombitas
(function bg() {
  const c = $('bg');
  const ctx = c.getContext('2d');
  const bombs = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random(), s: 18 + Math.random() * 26, v: 0.01 + Math.random() * 0.02, r: Math.random() * 6 }));
  function draw(now) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== innerWidth * dpr) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (app.screen !== 'game') {
      ctx.globalAlpha = 0.13;
      for (const b of bombs) {
        b.y -= b.v / 60;
        if (b.y < -0.1) { b.y = 1.1; b.x = Math.random(); }
        ctx.save();
        ctx.translate(b.x * innerWidth, b.y * innerHeight);
        ctx.rotate(Math.sin(now / 1000 + b.r) * 0.3);
        drawBomb(ctx, 0, 0, b.s * 2, 'clasica', { t: now / 1000 + b.r, frac: 1 });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();

showScreen('home');
if (app.pendingJoin) $('inp-code').value = cleanCode(app.pendingJoin);
void drawFrijolito;

// Iconos propios en lugar de emojis en todo el HTML estático, y favicon del juego
function applyIcons() {
  hydrateEmoji(document.body);
  syncAudioBtns();
  const fav = document.querySelector('link[rel="icon"]');
  if (fav) fav.href = iconURL('bomb', 32);
  renderHome();
}

// ---------------- Ajustes ----------------
function applyPrefs() {
  audio.setVolumes(prefs.master, prefs.sfx, prefs.music);
  input.vibration = prefs.vibration;
  $('ping').classList.toggle('hidden', !prefs.ping);
  document.body.classList.toggle('reduce-motion', !!prefs.reduceMotion);
}

function prefRow(label, control, hint = '') {
  return `<div class="pref-row"><div><b>${t(label)}</b>${hint ? `<small>${t(hint)}</small>` : ''}</div><div>${control}</div></div>`;
}
const prefSwitch = (k) => `<button class="switch${prefs[k] ? ' on' : ''}" data-pref="${k}" role="switch" aria-checked="${!!prefs[k]}"><i></i><span>${t(prefs[k] ? 'Sí' : 'No')}</span></button>`;
const prefSlider = (k) => `<input type="range" min="0" max="100" step="5" value="${prefs[k]}" data-range="${k}"><output>${prefs[k]}</output>`;

function renderPrefs() {
  $('prefs-title').innerHTML = emo(`⚙️ ${t('Ajustes')}`);
  $('btn-prefs-close').textContent = t('Cerrar');
  const langs = Object.entries(LANGS).map(([k, name]) => `<button class="seg-btn${getLang() === k ? ' on' : ''}" data-lang="${k}">${name}</button>`).join('');
  $('prefs-body').innerHTML = `
    <section class="pref-sec"><h3>🌍 ${t('Idioma')}</h3><div class="seg">${langs}</div></section>
    <section class="pref-sec"><h3>🔊 ${t('Sonido')}</h3>
      ${prefRow('Volumen general', prefSlider('master'))}
      ${prefRow('Efectos', prefSlider('sfx'))}
      ${prefRow('Música', prefSlider('music'))}
    </section>
    <section class="pref-sec"><h3>🖥️ ${t('Pantalla')}</h3>
      ${prefRow('Temblor de pantalla', prefSwitch('shake'))}
      ${prefRow('Partículas', `<div class="seg"><button class="seg-btn${prefs.particles === 'full' ? ' on' : ''}" data-part="full">${t('Completas')}</button><button class="seg-btn${prefs.particles === 'reduced' ? ' on' : ''}" data-part="reduced">${t('Reducidas')}</button></div>`)}
      ${prefRow('Reducir movimiento', prefSwitch('reduceMotion'), 'Menos destellos, temblores y partículas')}
      ${prefRow('Nombres sobre los jugadores', prefSwitch('names'))}
      ${prefRow('Mostrar ping', prefSwitch('ping'))}
    </section>
    <section class="pref-sec"><h3>🎮 ${t('Controles')}</h3>
      ${prefRow('Vibración del mando', prefSwitch('vibration'))}
      ${prefRow('Pantalla completa', `<button class="btn small" id="btn-fullscreen">${t(document.fullscreenElement ? 'Salir' : 'Entrar')}</button>`)}
    </section>
    <section class="pref-sec"><h3>💾 ${t('Progreso')}</h3>
      <p class="pref-note">${t('Tu nivel y tus desbloqueos se guardan en este navegador (con copia de seguridad). Para llevarlos a otro navegador, dispositivo o dirección del juego, copia tu código y pégalo allí.')}</p>
      <div class="row-2"><button class="btn small" id="btn-export">📋 ${t('Copiar mi código')}</button><button class="btn small ghost" id="btn-import">📥 ${t('Importar un código')}</button></div>
    </section>
    <p class="muted small-note">${t('Los ajustes se guardan en este navegador.')}</p>`;
  hydrateEmoji($('prefs-body'));
  hydrateEmoji($('prefs-title'));
  const body = $('prefs-body');
  for (const b of body.querySelectorAll('[data-lang]')) b.onclick = () => { audio.play('ui'); setPref('lang', b.dataset.lang); setLang(b.dataset.lang); };
  for (const b of body.querySelectorAll('[data-pref]')) b.onclick = () => { audio.play('ui'); setPref(b.dataset.pref, !prefs[b.dataset.pref]); applyPrefs(); renderPrefs(); };
  for (const b of body.querySelectorAll('[data-part]')) b.onclick = () => { audio.play('ui'); setPref('particles', b.dataset.part); renderPrefs(); };
  for (const r of body.querySelectorAll('[data-range]')) {
    r.oninput = () => { r.nextElementSibling.textContent = r.value; setPref(r.dataset.range, +r.value); applyPrefs(); };
    r.onchange = () => audio.play('pick');
  }
  $('btn-export').onclick = async () => {
    const code = exportCode(app.profile);
    try { await navigator.clipboard.writeText(code); toast(t('📋 Código copiado. Pégalo en «Importar un código» en el otro navegador.')); }
    catch { prompt(t('Copia este código:'), code); }
  };
  $('btn-import').onclick = () => {
    const code = prompt(t('Pega aquí tu código de progreso (empieza por BZ1-):'));
    if (!code) return;
    const data = importCode(code);
    if (!data) return toast(t('Ese código no es válido. Cópialo de nuevo entero.'), 'bad');
    const now = levelInfo(app.profile.xp).lvl, then = levelInfo(data.xp).lvl;
    if (!confirm(t('¿Reemplazar tu progreso actual (nivel {a}) por el del código (nivel {b})?', { a: now, b: then }))) return;
    Object.assign(app.profile, data);
    saveProfile(app.profile);
    hello();
    renderHome();
    toast(t('✅ Progreso importado: nivel {n}', { n: then }));
  };
  const fs = $('btn-fullscreen');
  if (fs) fs.onclick = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* sin permiso */ }
    setTimeout(renderPrefs, 200);
  };
}
function openPrefs() { audio.unlock(); renderPrefs(); $('modal-prefs').classList.remove('hidden'); }
for (const id of ['btn-prefs', 'btn-prefs-lobby', 'btn-prefs-game']) $(id).onclick = openPrefs;
$('btn-prefs-close').onclick = () => $('modal-prefs').classList.add('hidden');

// ---------------- Versión de la build ----------------
let build = null;
async function loadBuild() {
  try { build = await (await fetch('/version', { cache: 'no-store' })).json(); } catch { build = null; }
  renderBuild();
}
function renderBuild() {
  if (!build) return;
  const d = new Date(build.date);
  const date = isNaN(d) ? '' : d.toLocaleString(getLang() === 'es' ? 'es-ES' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  $('build-tag').textContent = `BOMBAZO! v${build.version}${build.commit ? ` · ${build.commit}` : ''}${date ? ` · ${date}` : ''}${build.env === 'local' ? ' · local' : ''}`;
  $('build-tag').title = 'Build';
}

// ---------------- Idioma ----------------
onLang(() => {
  hydrateEmoji(document.body);
  renderHome();
  renderBuild();
  if (app.connState) net.onStatus?.(app.connState);
  if (app.screen === 'lobby') renderLobby();
  if (!$('modal-prefs').classList.contains('hidden')) renderPrefs();
  if (!$('modal-help').classList.contains('hidden')) renderGuide();
  if (!$('modal-custom').classList.contains('hidden')) renderCustom();
  $('hud-emotes').innerHTML = EMOTES.slice(0, 6).map((e, i) => `<button class="emote-btn" data-e="${i}" title="${t('Tecla {n}', { n: i + 1 })}">${ico(EMOTE_ICONS[i])}</button>`).join('');
  for (const b of $('hud-emotes').querySelectorAll('button')) b.onclick = () => app.game?.sendEmote(+b.dataset.e);
  syncAudioBtns();
});

setLang(prefs.lang || detectLang());
applyPrefs();
applyIcons();
loadBuild();
document.fonts?.ready.then(applyIcons);

// Salas en uso (se ve en la portada junto al estado de conexión)
async function loadStatus() {
  if (app.screen !== 'home') return;
  try { app.status = await (await fetch('/status', { cache: 'no-store' })).json(); } catch { app.status = null; }
  if (app.connState) statusFn(app.connState);
}
loadStatus();
setInterval(loadStatus, 15000);
