// Idiomas. El español es el texto base que ya está en el código; aquí van las traducciones.
// - t('Frase en español {x}', { x }) traduce frases del código (la clave es la frase española).
// - Los textos del HTML llevan data-i18n="clave" y se traducen con UI[idioma][clave].
// - Los datos del juego (objetos, mapas, modos, cosméticos…) se traducen en su sitio al cambiar de idioma.
import { ITEM_INFO, CURSE_INFO, ENEMY_INFO, MODIFIERS, MODES, DIFFICULTY, TEAMS } from '/shared/constants.js';
import { MAPS } from '/shared/maps.js';
import { COLORS, BODIES, PATTERNS, HATS, EYES, BOMBS, BOOMS, TITLES } from './profile.js';

export const LANGS = { es: 'Español', en: 'English' };
let lang = 'es';
const listeners = new Set();

export const getLang = () => lang;
export const onLang = (fn) => listeners.add(fn);

export function t(s, vars) {
  let out = lang === 'es' ? s : EN[s] ?? s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return out;
}

export function setLang(l) {
  lang = LANGS[l] ? l : 'es';
  document.documentElement.lang = lang;
  localizeData();
  applyDom();
  for (const fn of listeners) fn(lang);
}

export function detectLang() {
  return (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
}

// ---------- HTML ----------
export function applyDom(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) {
    if (el.dataset.src === undefined) el.dataset.src = el.innerHTML;
    el.innerHTML = lang === 'es' ? el.dataset.src : UI_EN[el.dataset.i18n] ?? el.dataset.src;
  }
  for (const [attr, prop] of [['data-i18n-ph', 'placeholder'], ['data-i18n-title', 'title'], ['data-i18n-aria', 'aria-label']]) {
    for (const el of root.querySelectorAll(`[${attr}]`)) {
      const key = el.getAttribute(attr);
      const srcKey = `src_${prop.replace('-', '')}`;
      if (el.dataset[srcKey] === undefined) el.dataset[srcKey] = el.getAttribute(prop) || '';
      el.setAttribute(prop, lang === 'es' ? el.dataset[srcKey] : UI_EN[key] ?? el.dataset[srcKey]);
    }
  }
}

// ---------- Datos del juego ----------
const ORIG = new Map();
function patch(obj, id, fields) {
  if (!obj) return;
  if (!ORIG.has(obj)) ORIG.set(obj, { ...obj });
  const orig = ORIG.get(obj);
  for (const f of Object.keys(fields)) obj[f] = lang === 'es' ? orig[f] : fields[f] ?? orig[f];
}
function localizeData() {
  for (const [k, v] of Object.entries(DATA_EN.items)) patch(ITEM_INFO[k], k, v);
  for (const [k, v] of Object.entries(DATA_EN.curses)) patch(CURSE_INFO[k], k, v);
  for (const [k, v] of Object.entries(DATA_EN.enemies)) patch(ENEMY_INFO[k], k, v);
  for (const [k, v] of Object.entries(DATA_EN.mods)) patch(MODIFIERS[k], k, v);
  for (const [k, v] of Object.entries(DATA_EN.modes)) patch(MODES[k], k, v);
  for (const [k, v] of Object.entries(DATA_EN.difficulty)) patch(DIFFICULTY[k], k, { name: v });
  TEAMS.forEach((tm, i) => patch(tm, i, { name: DATA_EN.teams[i] }));
  for (const m of MAPS) patch(m, m.id, DATA_EN.maps[m.id] || {});
  for (const [list, dict] of [[COLORS, DATA_EN.colors], [BODIES, DATA_EN.bodies], [PATTERNS, DATA_EN.patterns], [HATS, DATA_EN.hats], [EYES, DATA_EN.eyes], [BOMBS, DATA_EN.bombs], [BOOMS, DATA_EN.booms]]) {
    for (const o of list) patch(o, o.id, { name: dict[o.id] });
  }
  if (!ORIG.has(TITLES)) ORIG.set(TITLES, TITLES.map((x) => x[1]));
  TITLES.forEach((tt, i) => { tt[1] = lang === 'es' ? ORIG.get(TITLES)[i] : DATA_EN.titles[i] ?? ORIG.get(TITLES)[i]; });
}

// ---------- Inglés ----------
const UI_EN = {
  'home.tagline': 'The explosive party of the Beans · 1 to 8 players online',
  'home.custom': '🎨 Customize',
  'home.name': 'Your name',
  'home.create': '🎉 Create room',
  'home.or': 'or join a friend’s room',
  'home.codeAria': 'Room code: 6 letters and numbers',
  'home.join': 'Join',
  'home.help': '❓ How to play',
  'home.prefs': '⚙️ Settings',
  'lobby.leave': '← Leave',
  'lobby.room': 'Room',
  'lobby.invite': '🔗 Invite friends',
  'lobby.ingame': '🎮 A match is in progress: you’ll watch until the next one.',
  'lobby.players': 'Players',
  'lobby.myBean': '🎨 My Bean',
  'lobby.addBot': '🤖 Add bot',
  'lobby.settings': 'Match rules',
  'lobby.chat': 'Chat',
  'lobby.chatPh': 'Say something funny…',
  'lobby.send': 'Send',
  'game.spectating': '👀 Watching · you’ll join the next match',
  'game.music': 'Music',
  'game.sound': 'Sound',
  'game.quit': 'Leave',
  'custom.title': '🎨 Your Bean',
  'custom.color': 'Color',
  'custom.body': 'Body',
  'custom.pattern': 'Pattern',
  'custom.hat': 'Hat',
  'custom.eyes': 'Face',
  'custom.bomb': 'Bomb',
  'custom.boom': 'Explosion',
  'custom.note': 'Level up by playing to unlock more stuff.',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'help.title': '❓ How to play',
  'help.controls': 'Controls',
  'help.mechanics': 'Crazy mechanics',
  'help.curses': 'Curses',
  'help.items': 'Items',
  'help.monsters': 'Monsters',
  'help.maps': 'Maps',
  'help.close': 'Let’s play!',
  'help.keys1': '<kbd>WASD</kbd> / <kbd>←↑↓→</kbd> move',
  'help.keys2': '<kbd>Space</kbd> / <kbd>J</kbd> drop a bomb',
  'help.keys3': '<kbd>E</kbd> / <kbd>K</kbd> / <kbd>Shift</kbd> use special',
  'help.keys4': '<kbd>1</kbd>…<kbd>6</kbd> emotes',
  'help.keys5': '📱 On mobile: joystick on the left, buttons on the right',
  'help.keys6': '🎮 <b>Xbox controller:</b> stick/d-pad move · <kbd>A</kbd> bomb · <kbd>B</kbd>/<kbd>X</kbd>/<kbd>Y</kbd> special · <kbd>LB</kbd><kbd>RB</kbd><kbd>LT</kbd><kbd>RT</kbd> emotes',
  'help.keys7': '🎮 <b>PS4/PS5 controller:</b> <kbd>✕</kbd> bomb · <kbd>○</kbd>/<kbd>□</kbd>/<kbd>△</kbd> special · <kbd>L1</kbd><kbd>R1</kbd><kbd>L2</kbd><kbd>R2</kbd> emotes',
  'help.keys8': '🎮 In the room: <kbd>A</kbd>/<kbd>✕</kbd> ready (or add a bot if you’re the host) · <kbd>Start</kbd>/<kbd>Options</kbd> start',
  'help.tips9': '👻 <b>Dying isn’t boring:</b> you come back as a ghost, and touching a living player gives them a scare (reversed controls or slowness). Scared players are immune for a few seconds, and the more ghosts there are, the longer they take to recharge.',
  'help.tips10': '🧨 <b>Scare ghosts away:</b> an explosion or a shield sends them to a corner of the map.',
  'help.tips11': '🥔 <b>Hot potato:</b> explodes after 8 seconds. Touch someone to pass it… and let them have it.',
  'help.tips12': '🧤 <b>Glove:</b> your special throws your bomb 3 tiles over walls and crates.',
  'help.tips13': '🎰 <b>Round roulette:</b> every round brings a surprise: blackout, ice rink, giant bombs, bomb football…',
  'help.tips14': '🚩 <b>Teams:</b> 2 or 3 teams. No friendly fire by default (your own bomb still hurts you); the host can turn it on.',
  'help.tips15': '💀 <b>Contagious curses:</b> touch another player to pass yours on.',
  'help.tips16': '🍌 <b>Banana peels:</b> whoever steps on one slides out of control.',
  'help.tips17': '🦵 <b>Kick:</b> walk into a bomb to send it flying. It goes through portals!',
  'help.tips18': '🎁 <b>Sudden death:</b> after 2 minutes, explosive gifts rain from the sky.',
  'help.tips19': '💥 When you die you drop some of your items around the map.',
  'results.back': 'Back to the room',
  'prefs.title': 'Settings',
};

const EN = {
  // conexión e inicio
  '⏳ Conectando con el servidor… (si estaba dormido puede tardar ~1 min)': '⏳ Connecting to the server… (if it was asleep it can take ~1 min)',
  '🔄 Reconectando…': '🔄 Reconnecting…',
  '🟢 Conectado': '🟢 Connected',
  '🔴 Sin conexión, reintentando…': '🔴 Offline, retrying…',
  'El anfitrión te ha echado de la sala 😢': 'The host kicked you out of the room 😢',
  'Nivel máximo': 'Max level',
  '🎮 {m} partidas · 🏆 {w} victorias · 🎯 {k} eliminaciones · 🤦 {s} autobombazos': '🎮 {m} matches · 🏆 {w} wins · 🎯 {k} knockouts · 🤦 {s} self-blasts',
  'El código de sala tiene 6 letras y números': 'Room codes have 6 letters and numbers',
  // sala
  'Esperando<br>Frijolito…': 'Waiting for<br>a Bean…',
  'Anfitrión': 'Host',
  '✅ Listo': '✅ Ready',
  '⏳ Preparándose': '⏳ Getting ready',
  'Cambiar de equipo': 'Switch team',
  '🚩 Equipo {name}': '🚩 Team {name}',
  'Echar': 'Kick',
  'Nv {n}': 'Lv {n}',
  '🙅 No estoy listo': '🙅 Not ready',
  '✋ ¡Estoy listo!': '✋ I’m ready!',
  '🚀 Empezar ({r}/{n} listos)': '🚀 Start ({r}/{n} ready)',
  'Tú mandas': 'You’re in charge',
  'Solo el anfitrión los cambia': 'Only the host can change these',
  'Modo de juego': 'Game mode',
  'Mapa': 'Map',
  'Aleatorio': 'Random',
  'Un mapa distinto cada ronda': 'A different map every round',
  'Dificultad': 'Difficulty',
  'Equipos': 'Teams',
  'Cada uno a lo suyo': 'Free for all',
  '🚩 2 equipos': '🚩 2 teams',
  '🚩 3 equipos': '🚩 3 teams',
  'Fuego amigo': 'Friendly fire',
  '🛡️ No: los compañeros no se dañan': '🛡️ Off: teammates can’t hurt you',
  '💥 Sí: cuidado con tu equipo': '💥 On: watch out for your team',
  'Rondas para ganar': 'Rounds to win',
  'Monstruos': 'Monsters',
  '👾 Con monstruos': '👾 With monsters',
  'Sin monstruos': 'No monsters',
  'Oleadas': 'Waves',
  '8 (maratón)': '8 (marathon)',
  'Tamaño del mapa': 'Map size',
  '🤖 Auto ({s})': '🤖 Auto ({s})',
  'grande': 'big',
  'normal': 'normal',
  'Normal 17×13': 'Normal 17×13',
  'Grande 21×15': 'Big 21×15',
  'Extra grande 25×17': 'Extra large 25×17',
  'Ruleta de ronda': 'Round roulette',
  '🎰 Sorpresa en cada ronda': '🎰 A surprise every round',
  'Sin ruleta': 'No roulette',
  'Cantidad de objetos': 'Item amount',
  'Normal': 'Normal',
  'Muchos': 'Lots',
  '🌪️ Caos': '🌪️ Chaos',
  'Objetos que pueden salir': 'Items that can drop',
  'Todos': 'All',
  'Clásico': 'Classic',
  'Ninguno': 'None',
  'Maldiciones (calavera y sustos de fantasma)': 'Curses (skull and ghost scares)',
  'Todas': 'All',
  'Ninguna': 'None',
  'Sin maldiciones no saldrán calaveras y los fantasmas solo podrán mirar.': 'With no curses, no skulls will drop and ghosts can only watch.',
  'La calavera está desactivada: estas maldiciones solo llegan con los sustos de fantasma.': 'The skull is off: these curses only come from ghost scares.',
  'jugador': 'player',
  'jugadores': 'players',
  '👾 Con {n} {pl}: {a} monstruos en la 1ª oleada, {b} en la última y un jefe con {hp} de vida.': '👾 With {n} {pl}: {a} monsters in the 1st wave, {b} in the last one and a boss with {hp} HP.',
  '👾 Con {n} {pl}: {c} monstruos por ronda{r}.': '👾 With {n} {pl}: {c} monsters per round{r}.',
  ', con refuerzos cada {s}s': ', with reinforcements every {s}s',
  '¡Entra a mi sala de BOMBAZO!': 'Join my BOMBAZO! room!',
  '🔗 Enlace copiado. ¡Pásaselo a tus amigos!': '🔗 Link copied. Send it to your friends!',
  'Copia este enlace:': 'Copy this link:',
  'Tecla {n}': 'Key {n}',
  '¿Salir de la partida y de la sala?': 'Leave the match and the room?',
  'genérico': 'generic',
  '🎮 Mando {name} conectado. {hint}': '🎮 {name} controller connected. {hint}',
  '✕ bomba · ○ especial': '✕ bomb · ○ special',
  'A bomba · B especial': 'A bomb · B special',
  '🎮 Mando desconectado': '🎮 Controller disconnected',
  // mensajes del servidor
  '{name} ha entrado en la sala': '{name} joined the room',
  '{name} es el nuevo anfitrión': '{name} is the new host',
  '{name} se ha ido': '{name} left',
  '🤖 {name} se une a la fiesta': '🤖 {name} joins the party',
  '🤖 {name} ha sido desconectado': '🤖 {name} was unplugged',
  'No existe ninguna sala con ese código.': 'There’s no room with that code.',
  'La sala está llena (máximo {n}).': 'The room is full ({n} max).',
  'El servidor está lleno ({n} salas en uso). Prueba en un rato o únete a una sala que ya exista.': 'The server is full ({n} rooms in use). Try again in a bit or join an existing room.',
  'Demasiadas conexiones desde tu red. Cierra alguna pestaña del juego.': 'Too many connections from your network. Close some game tabs.',
  'La sala se cerró tras {n} minutos sin actividad.': 'The room was closed after {n} minutes of inactivity.',
  '{r}/{m} salas en uso': '{r}/{m} rooms in use',
  'extra grande': 'extra large',
  'Para jugar contra otros hacen falta al menos 2 jugadores. ¡Añade un bot!': 'You need at least 2 players to play against others. Add a bot!',
  'Con equipos hacen falta jugadores en al menos 2 equipos.': 'With teams you need players in at least 2 teams.',
  // resultados
  '🏆 ¡Victoria en equipo!': '🏆 Team victory!',
  '💀 Derrota en la oleada {w}/{n}': '💀 Defeated on wave {w}/{n}',
  '🏆 ¡ERES EL CAMPEÓN!': '🏆 YOU ARE THE CHAMPION!',
  '🏆 {name} es el campeón': '🏆 {name} is the champion',
  '🤝 Nadie gana… ¡revancha!': '🤝 Nobody wins… rematch!',
  '🤝 Empate entre equipos… ¡revancha!': '🤝 Teams tied… rematch!',
  '🏆 ¡Gana el equipo {name}!': '🏆 Team {name} wins!',
  'Premios de la casa': 'House awards',
  'Experiencia': 'Experience',
  'Total': 'Total',
  '🎉 ¡Subes a nivel {n}!': '🎉 Level up! You’re now level {n}!',
  'Participar': 'Taking part',
  'Rondas ganadas ×{n}': 'Rounds won ×{n}',
  '¡Campeón de la partida!': 'Match champion!',
  '¡Tu equipo ganó la partida!': 'Your team won the match!',
  'Oleadas superadas ×{n}': 'Waves cleared ×{n}',
  '¡Victoria en equipo!': 'Team victory!',
  'Eliminaciones ×{n}': 'Knockouts ×{n}',
  'Monstruos ×{n}': 'Monsters ×{n}',
  'Objetos ×{n}': 'Items ×{n}',
  'Sustos de fantasma ×{n}': 'Ghost scares ×{n}',
  'Pintura ×{n}': 'Paint ×{n}',
  'Francotirador': 'Sharpshooter',
  '{n} eliminaciones': '{n} knockouts',
  'Kamikaze oficial': 'Official kamikaze',
  'se voló {n} vez': 'blew themselves up {n} time',
  'se voló {n} veces': 'blew themselves up {n} times',
  'Compradora compulsiva': 'Shopaholic',
  '{n} objetos': '{n} items',
  'Exterminador': 'Exterminator',
  '{n} monstruos': '{n} monsters',
  'Fantasma pesado': 'Pesky ghost',
  '{n} sustos': '{n} scares',
  'Gatillo fácil': 'Trigger happy',
  '{n} bombas puestas': '{n} bombs dropped',
  'Picasso': 'Picasso',
  '{n} casillas pintadas': '{n} tiles painted',
  'Color': 'Color', 'Cuerpo': 'Body', 'Estampado': 'Pattern', 'Sombrero': 'Hat', 'Cara': 'Face', 'Bomba': 'Bomb', 'Explosión': 'Explosion', 'Título': 'Title',
  // partida
  '{k} mandó a {v} a la luna 🚀': '{k} sent {v} to the moon 🚀',
  '{k} hizo tostadas con {v} 🍞': '{k} made toast out of {v} 🍞',
  '{v} no vio venir la bomba de {k}': '{v} never saw {k}’s bomb coming',
  '{k} le regaló a {v} un viaje sin vuelta': '{k} gave {v} a one-way trip',
  '{v} fue desintegrado con cariño por {k}': '{v} was lovingly vaporized by {k}',
  '{k} convirtió a {v} en palomitas 🍿': '{k} turned {v} into popcorn 🍿',
  '{v} se voló a sí mismo. Clásico.': '{v} blew themselves up. A classic.',
  '{v} quería ver la explosión de cerca': '{v} wanted a closer look at the explosion',
  '{v} confundió su bomba con un balón ⚽': '{v} mistook their bomb for a ball ⚽',
  '{v} ha descubierto que las bombas explotan': '{v} just found out bombs explode',
  '{v} se autoeliminó con estilo 💅': '{v} self-destructed in style 💅',
  '{v} tocó una Chispa. Brrzzt ⚡': '{v} touched a Spark. Bzzzt ⚡',
  '{v} fue devorado por un Tragón': '{v} was eaten by a Gobbler',
  '{v} murió del susto 👻': '{v} died of fright 👻',
  '{v} pisó la cabeza de un Topo': '{v} stepped on a Mole’s head',
  '{v} cayó en la trampa del Petardero': '{v} fell for the Firecracker’s trap',
  'El Rey Petardo aplastó a {v} 👑': 'The Firecracker King squashed {v} 👑',
  '{v} se metió en un jacuzzi de lava 🌋': '{v} took a lava jacuzzi 🌋',
  '{v} recibió un regalo del cielo 🎁💥': '{v} got a gift from the sky 🎁💥',
  'Una bomba huérfana pilló a {v}': 'An orphan bomb got {v}',
  '{v} se quedó con la patata caliente 🥔💥': '{v} was left holding the hot potato 🥔💥',
  '{v} abrazó a un señuelo… y explotó 🎭': '{v} hugged a decoy… and it exploded 🎭',
  '{v} explotó misteriosamente': '{v} mysteriously exploded',
  '+1 💣': '+1 💣', '+1 🔥': '+1 🔥',
  '¡Turbo!': 'Turbo!', '¡Patada!': 'Kick!', '¡Perforante!': 'Piercing!', '¡Escudo!': 'Shield!', '¡Detonador!': 'Detonator!',
  '¡Plátanos!': 'Bananas!', '¡MEGABOMBA!': 'MEGABOMB!', '¡Maldición!': 'Cursed!', '¡Guante!': 'Glove!', '¡Señuelo!': 'Decoy!', '¡Imán!': 'Magnet!',
  'Cazamonstruos · {map}': 'Monster Hunt · {map}',
  'Pintabombas · Ronda {n} · {map}': 'Paint Bombs · Round {n} · {map}',
  'Ronda {n} · {map}': 'Round {n} · {map}',
  '🎰 Ruleta: {icon} {name}. {desc}': '🎰 Roulette: {icon} {name}. {desc}',
  '👀 Partida en curso: miras hasta la siguiente.': '👀 Match in progress: you’re watching until the next one.',
  '🏆 ¡VICTORIA!': '🏆 VICTORY!',
  'Habéis limpiado las {n} oleadas. ¡Equipazo!': 'You cleared all {n} waves. What a team!',
  '💀 Derrota': '💀 Defeat',
  'Caísteis en la oleada {w} de {n}. ¡Otra!': 'You fell on wave {w} of {n}. Again!',
  'Equipo {name}': 'Team {name}',
  '🎨 ¡Gana el equipo {name}!': '🎨 Team {name} wins!',
  '🎨 ¡Has pintado más que nadie!': '🎨 You painted the most!',
  '🎨 ¡{name} pinta más!': '🎨 {name} painted the most!',
  '🎨 ¡Empate de pintura!': '🎨 Paint tie!',
  '💥 ¡EMPATE!': '💥 DRAW!',
  '🚩 ¡Gana el equipo {name}!': '🚩 Team {name} wins!',
  '🏆 ¡HAS GANADO LA RONDA!': '🏆 YOU WON THE ROUND!',
  '🏆 {name} gana la ronda': '🏆 {name} wins the round',
  'Nadie sobrevivió. Así se hace.': 'Nobody survived. Well done.',
  '☢️ MEGA': '☢️ MEGA',
  '💀 Estás maldito: <b>{name}</b>. ¡Toca a alguien para pasársela!': '💀 You’re cursed: <b>{name}</b>. Touch someone to pass it on!',
  '¡La llevas!': 'You’re it!',
  '🥔 {a} le pasó la patata a {b}': '🥔 {a} passed the potato to {b}',
  '🦠 {a} le pegó la maldición a {b}': '🦠 {a} passed their curse to {b}',
  '👻 ¡Te han frito!': '👻 You got fried!',
  'Ahora eres un fantasma: toca a los vivos para darles un susto': 'Now you’re a ghost: touch the living to give them a scare',
  '¡Escudo roto!': 'Shield broken!',
  '¡Uaaah!': 'Whoaaa!', '¡Plátano!': 'Banana!', '¡Ups!': 'Oops!', '¡Socorrooo!': 'Heeelp!',
  '¡BUUU! 👻': 'BOOO! 👻',
  '👻 {name} te ha dado un susto de muerte': '👻 {name} scared you half to death',
  '¡Hip!… 🤢': 'Hic!… 🤢', '¡ÑAM!': 'NOM!', '¡BUUURP!': 'BUUURP!',
  '👑 ¡JEFE DERROTADO!': '👑 BOSS DEFEATED!',
  '+1 {name}': '+1 {name}',
  '⚠️ ¡MUERTE SÚBITA!': '⚠️ SUDDEN DEATH!',
  'Llueven regalos explosivos del cielo 🎁': 'Explosive gifts are raining from the sky 🎁',
  '¡BOMBAZO!': 'KABOOM!',
  '👑 Oleada final {n}/{of}': '👑 Final wave {n}/{of}',
  'Oleada {n}/{of}': 'Wave {n}/{of}',
  '¡Cuidado con el Rey Petardo!': 'Watch out for the Firecracker King!',
  '¡Que vienen más!': 'More are coming!',
  '✅ ¡Oleada {n} superada!': '✅ Wave {n} cleared!',
  'Los fantasmas resucitan. Preparaos…': 'Ghosts come back to life. Get ready…',
  '¡De vuelta!': 'Back!',
  '🚪 {name} se ha ido': '🚪 {name} left',
  '👻 ¡Espantado!': '👻 Scared off!',
  '👻 ¡Te han espantado! Vuelves a una esquina': '👻 You got scared off! Back to a corner',
  '🛡️ Tu escudo espantó a {name}': '🛡️ Your shield scared off {name}',
  '🥔 ¡PATATAZO!': '🥔 POTATO BLAST!',
  '🌊 ¡Ola por estribor!': '🌊 Wave to starboard!',
  '🌊 ¡Ola por babor!': '🌊 Wave to port!',
  'Las bombas van a rodar hacia ese lado': 'Bombs are about to roll that way',
  '🎭 ¡Señuelo!': '🎭 Decoy!',
  '¡Era un señuelo!': 'It was a decoy!',
  '¡Fuera bombas!': 'Bombs away!',
  '¡Te pillé! 🧟': 'Gotcha! 🧟',
  '🧟 ¡Una mano de zombi te tiene agarrado!': '🧟 A zombie hand has grabbed you!',
  '👾 ¡Han llegado refuerzos monstruosos!': '👾 Monster reinforcements have arrived!',
  '⚠️ MUERTE SÚBITA': '⚠️ SUDDEN DEATH',
  'vivo': 'alive', '👻 fantasma': '👻 ghost', 'se fue': 'left',
  '👀 Espectador — entras en la siguiente partida': '👀 Spectator — you’ll join the next match',
  '🎨 Vuelves a pintar en <b>{n}s</b>…': '🎨 Back to painting in <b>{n}s</b>…',
  '👻 Fantasma · {state} · cuidado: las explosiones y los escudos te espantan': '👻 Ghost · {state} · careful: explosions and shields scare you off',
  '<b>¡Susto listo!</b> toca a un vivo': '<b>Scare ready!</b> touch a living player',
  'susto en {n}s': 'scare in {n}s',
  'Bombas': 'Bombs', 'Alcance': 'Range', 'Velocidad': 'Speed', 'Patada': 'Kick', 'Fuego perforante': 'Piercing fire', 'Escudo': 'Shield',
  '¡TÚ!': 'YOU!',
  'FRÁGIL': 'FRAGILE',
  // ajustes
  'Ajustes': 'Settings',
  'Idioma': 'Language',
  'Sonido': 'Sound',
  'Efectos': 'Effects',
  'Música': 'Music',
  'Pantalla': 'Display',
  'Temblor de pantalla': 'Screen shake',
  'Partículas': 'Particles',
  'Completas': 'Full',
  'Reducidas': 'Reduced',
  'Nombres sobre los jugadores': 'Names above players',
  'Marcar mi casilla': 'Highlight my tile',
  'Mostrar ping': 'Show ping',
  'Controles': 'Controls',
  'Vibración del mando': 'Controller vibration',
  'Pantalla completa': 'Fullscreen',
  'Activar': 'On',
  'Desactivar': 'Off',
  'Sí': 'On',
  'No': 'Off',
  'Cerrar': 'Close',
  'Entrar': 'Enter',
  'Salir': 'Exit',
  'Los ajustes se guardan en este navegador.': 'Settings are saved in this browser.',
  'Volumen general': 'Master volume',
  'Reducir movimiento': 'Reduce motion',
  'Menos destellos, temblores y partículas': 'Fewer flashes, shakes and particles',
};

const DATA_EN = {
  items: {
    bomb: { name: 'Extra bomb', desc: '+1 bomb at a time' },
    fire: { name: 'More fire', desc: '+1 blast range' },
    speed: { name: 'Sneakers', desc: 'You run faster' },
    kick: { name: 'Kick', desc: 'Walk into a bomb to send it flying' },
    pierce: { name: 'Piercing fire', desc: 'Your blasts go through crates' },
    shield: { name: 'Shield', desc: 'Survives one hit' },
    remote: { name: 'Detonator', desc: 'Special: blow up your bombs whenever you want' },
    banana: { name: 'Bananas', desc: 'Special: 3 peels. Whoever steps on one slides away' },
    mega: { name: 'Megabomb', desc: 'Special: a giant bomb that goes through everything' },
    glove: { name: 'Glove', desc: 'Special: throw bombs over walls and crates' },
    decoy: { name: 'Decoy', desc: 'Special: a fake Bean that looks like you, walks around and explodes on touch' },
    magnet: { name: 'Magnet', desc: 'Special: pulls nearby items and pushes bombs away' },
    skull: { name: 'Curse', desc: 'Something bad will happen… pass it on by touching someone' },
  },
  curses: {
    reverse: { name: 'Reversed controls', desc: 'Up is down and right is left' },
    slow: { name: 'Snail mode', desc: 'You move super slowly' },
    diarrhea: { name: 'Explosive diarrhea', desc: 'You drop bombs without wanting to' },
    tiny: { name: 'Tiny fire', desc: 'Your bombs only reach 1 tile' },
    hyper: { name: 'Hyperactive', desc: 'Top speed and you can’t stop' },
    nobomb: { name: 'Constipation', desc: 'You can’t drop bombs' },
    potato: { name: 'Hot potato', desc: 'Explodes in 8 s: touch someone to pass it on' },
    butter: { name: 'Butter feet', desc: 'You slide like on ice all over the map' },
  },
  enemies: {
    chispa: { name: 'Spark', desc: 'An electric ball wandering aimlessly. Don’t touch it.' },
    tragon: { name: 'Gobbler', desc: 'Eats your bombs. After the third bite… it burps an explosion.' },
    espectro: { name: 'Specter', desc: 'Goes through crates and slowly chases you.' },
    topo: { name: 'Mole', desc: 'Travels underground and pops up next to you. Only vulnerable outside.' },
    petardero: { name: 'Firecracker', desc: 'Leaves its own bombs around the map.' },
    jefe: { name: 'Firecracker King', desc: 'Final boss: big, stubborn and very explosive.' },
  },
  mods: {
    gigantes: { name: 'Giant bombs', desc: 'Every blast has +2 range' },
    turbo: { name: 'Turbo', desc: 'Everyone starts supersonic' },
    pista: { name: 'Ice rink', desc: 'The whole floor is slippery' },
    lluvia: { name: 'Gift rain', desc: 'Bombs fall from the sky from the start' },
    mecha: { name: 'Short fuse', desc: 'Bombs explode much sooner' },
    futbol: { name: 'Bomb football', desc: 'Everyone starts with kick and 3 bombs' },
    apagon: { name: 'Blackout', desc: 'You only see what’s close to you' },
  },
  modes: {
    versus: { name: 'Free for all', desc: 'The last Bean standing wins the round. After 2 minutes, sudden death begins.' },
    paint: { name: 'Paint Bombs', desc: 'Your blasts paint the floor in your color. If you fall, you respawn. Whoever paints the most in 2 minutes wins.' },
    coop: { name: 'Monster Hunt', desc: 'Everyone together against waves of monsters and a final boss. If you fall, you come back when the wave ends.' },
  },
  difficulty: { facil: '😌 Easy', normal: '🙂 Normal', dificil: '😤 Hard', pesadilla: '😈 Nightmare' },
  teams: ['Red', 'Blue', 'Green'],
  maps: {
    patio: { name: 'Playground', desc: 'The good old one: crates, grass and zero mercy.' },
    glaciar: { name: 'Slippy Glacier', desc: 'Ice lanes: once you start running, you can’t stop.' },
    fabrica: { name: 'Crazy Factory', desc: 'Conveyor belts that drag players… and bombs.' },
    volcan: { name: 'Tickle Volcano', desc: 'Lava cracks spit fire every few seconds.' },
    jardin: { name: 'Quantum Garden', desc: 'Portals and bushes for ambushes. Nothing is what it seems.' },
    barco: { name: 'Pirate Ship', desc: 'Every few seconds the ship tilts and all bombs roll.' },
    cementerio: { name: 'Haunted Graveyard', desc: 'In the fog, graves shake: a zombie hand pops out and grabs you for a moment.' },
  },
  colors: {
    '#ff6b6b': 'Tomato', '#4dabf7': 'Sky', '#51cf66': 'Lettuce', '#fcc419': 'Mustard', '#cc5de8': 'Grape', '#ff922b': 'Tangerine',
    '#20c997': 'Mint', '#f06595': 'Bubblegum', '#94d82d': 'Lime', '#15aabf': 'Turquoise', '#b197fc': 'Lavender', '#ff8787': 'Coral',
    '#ffa94d': 'Peach', '#c0eb75': 'Pistachio', '#e64980': 'Cherry', '#1971c2': 'Ocean', '#868e96': 'Concrete', '#862e9c': 'Eggplant',
    '#3b2f2f': 'Chocolate', '#343a40': 'Charcoal', '#f8f9fa': 'Cloud', '#ff6bcb': 'Neon pink', '#7048e8': 'Galaxy', '#0b7285': 'Abyss', '#e8b923': 'Pure gold',
  },
  bodies: { alubia: 'Bean', bola: 'Ball', pepino: 'Cucumber', cubito: 'Cube', gota: 'Drop', pera: 'Pear', gordo: 'Bun', estrella: 'Little star' },
  patterns: { none: 'Plain', lunares: 'Polka dots', rayas: 'Stripes', manchas: 'Cow', corazones: 'Hearts', estrellas: 'Stars', cuadros: 'Checkers', tigre: 'Tiger' },
  hats: {
    none: 'None', gorra: 'Cap', lazo: 'Bow', brote: 'Sprout', fiesta: 'Party hat', chef: 'Chef', helice: 'Propeller', vaquero: 'Cowboy',
    copa: 'Top hat', corona: 'Crown', vikingo: 'Viking', bruja: 'Witch', pirata: 'Pirate', pollito: 'Chick', diablo: 'Little horns', aureola: 'Halo',
  },
  eyes: { normal: 'Normal', cute: 'Cuddly', angry: 'Angry', sleepy: 'Sleepy', shades: 'Sunglasses', cyclops: 'Cyclops', star: 'Starry', bigote: 'Mustache' },
  bombs: { clasica: 'Classic', sandia: 'Watermelon', calabaza: 'Pumpkin', pato: 'Duckie', regalo: 'Gift', calavera: 'Skull', dorada: 'Golden' },
  booms: { clasica: 'Fire', confeti: 'Confetti', toxica: 'Toxic', hielo: 'Frost', plasma: 'Plasma', arcoiris: 'Rainbow', sombra: 'Shadow', dorada: 'Gold' },
  titles: ['Firecracker rookie', 'Fuse apprentice', 'Crate crusher', 'Pyrotechnician', 'Dynamiter', 'Lord of the fuses', 'Neighborhood terror', 'Explosive legend', 'Supreme KABOOM'],
};
