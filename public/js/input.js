// Entrada: teclado (WASD/flechas) y controles táctiles.
const KEYMAP = {
  ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3, ArrowLeft: 4, KeyA: 4,
};
const BOMB_KEYS = new Set(['Space', 'KeyJ', 'Enter', 'NumpadEnter']);
const SPECIAL_KEYS = new Set(['KeyE', 'KeyK', 'ShiftLeft', 'ShiftRight']);
const EMOTE_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7 };

export class Input {
  constructor() {
    this.held = [];
    this.bomb = false;
    this.special = false;
    this.touchDir = 0;
    this.enabled = false;
    this.onEmote = null;
    this.onPadChange = null;
    this.padDir = 0;
    this.padPrev = [];
    window.addEventListener('keydown', (e) => this.down(e));
    window.addEventListener('keyup', (e) => this.up(e));
    window.addEventListener('blur', () => { this.held = []; });
    window.addEventListener('gamepadconnected', (e) => this.onPadChange?.(e.gamepad, true));
    window.addEventListener('gamepaddisconnected', (e) => this.onPadChange?.(e.gamepad, false));
  }

  // ---------- Mandos (Xbox, PlayStation, genéricos con mapeo estándar) ----------
  // Xbox: A bomba · B/X/Y especial · LB/RB/LT/RT emotes · Start menú
  // PlayStation: ✕ bomba · ○/□/△ especial · L1/R1/L2/R2 emotes · Options menú
  readPads() {
    const out = [];
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const pressed = gp.buttons.map((b) => !!b && (b.pressed || b.value > 0.5));
      let d = pressed[12] ? 1 : pressed[13] ? 3 : pressed[14] ? 4 : pressed[15] ? 2 : 0;
      if (!d) {
        const x = gp.axes[0] || 0, y = gp.axes[1] || 0;
        if (Math.hypot(x, y) > 0.45) d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 2 : 4) : y > 0 ? 3 : 1;
      }
      // Mandos sin mapeo estándar: cruceta como "hat" en el eje 9
      if (!d && gp.mapping !== 'standard' && gp.axes.length > 9) {
        const h = gp.axes[9];
        if (h > -1.1 && h < 1.1) d = h < -0.9 ? 1 : h < -0.3 ? 2 : h < 0.3 ? 3 : 4;
      }
      const prev = this.padPrev[gp.index] || [];
      const edge = (i) => pressed[i] && !prev[i];
      this.padPrev[gp.index] = pressed;
      out.push({ gp, d, edge, pressed });
    }
    return out;
  }

  pollPads() {
    let dir = 0;
    for (const { d, edge } of this.readPads()) {
      if (d && !dir) dir = d;
      if (edge(0)) this.bomb = true;
      if (edge(1) || edge(2) || edge(3)) this.special = true;
      for (const [btn, em] of [[4, 0], [5, 2], [6, 1], [7, 4]]) if (edge(btn)) this.onEmote?.(em);
    }
    this.padDir = dir;
  }

  // Botones del mando fuera de la partida (menús): devuelve qué se acaba de pulsar
  pollMenu() {
    const r = { a: false, b: false, start: false };
    for (const { edge } of this.readPads()) {
      if (edge(0)) r.a = true;
      if (edge(1)) r.b = true;
      if (edge(9)) r.start = true;
    }
    return r;
  }

  rumble(strong, weak, ms) {
    if (this.vibration === false) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      const act = gp?.vibrationActuator;
      if (!act?.playEffect) continue;
      act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
    }
  }

  hasPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    return [...pads].some((p) => p && p.connected);
  }

  isTyping(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
  }

  down(e) {
    if (!this.enabled || this.isTyping(e)) return;
    const d = KEYMAP[e.code];
    if (d) {
      e.preventDefault();
      if (!this.held.includes(d)) this.held.push(d);
      return;
    }
    if (BOMB_KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) this.bomb = true; return; }
    if (SPECIAL_KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) this.special = true; return; }
    if (EMOTE_KEYS[e.code] !== undefined && !e.repeat && this.onEmote) this.onEmote(EMOTE_KEYS[e.code]);
  }

  up(e) {
    const d = KEYMAP[e.code];
    if (d) this.held = this.held.filter((x) => x !== d);
  }

  dir() {
    if (this.touchDir) return this.touchDir;
    if (this.held.length) return this.held[this.held.length - 1];
    return this.padDir;
  }

  consume() {
    if (this.enabled) this.pollPads();
    const r = { d: this.dir(), b: this.bomb, e: this.special };
    this.bomb = false;
    this.special = false;
    return r;
  }

  // Joystick virtual + botones
  bindTouch(root, joy, knob, bombBtn, specialBtn) {
    let id = null, ox = 0, oy = 0;
    const R = 46;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      id = t.identifier;
      const r = joy.getBoundingClientRect();
      ox = r.left + r.width / 2; oy = r.top + r.height / 2;
      move(t);
    }, { passive: false });
    const move = (t) => {
      let dx = t.clientX - ox, dy = t.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      setKnob(dx, dy);
      if (len < 12) this.touchDir = 0;
      else this.touchDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : dy > 0 ? 3 : 1;
    };
    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === id) move(t);
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) if (t.identifier === id) { id = null; this.touchDir = 0; setKnob(0, 0); }
    };
    joy.addEventListener('touchend', end);
    joy.addEventListener('touchcancel', end);
    const tap = (btn, fn) => btn.addEventListener('touchstart', (e) => { e.preventDefault(); fn(); btn.classList.add('pressed'); setTimeout(() => btn.classList.remove('pressed'), 120); }, { passive: false });
    tap(bombBtn, () => { this.bomb = true; });
    tap(specialBtn, () => { this.special = true; });
    root.classList.remove('hidden');
  }
}
