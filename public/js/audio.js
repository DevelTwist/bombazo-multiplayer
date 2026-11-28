// Efectos de sonido y música sintetizados con WebAudio (sin archivos externos).
class AudioFX {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicTimer = null;
    this.step = 0;
    this.song = 0;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.6 };
  }

  // Volúmenes de 0 a 100 (página de Ajustes)
  setVolumes(master, sfx, music) {
    this.vol = { master: master / 100, sfx: sfx / 100, music: music / 100 };
    if (!this.ctx) return;
    this.master.gain.value = 0.5 * this.vol.master;
    this.sfx.gain.value = 0.9 * this.vol.sfx;
    this.mus.gain.value = 0.22 * this.vol.music;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5 * this.vol.master;
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.9 * this.vol.sfx; this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.gain.value = 0.22 * this.vol.music; this.mus.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  tone(freq, dur, { type = 'square', vol = 0.3, slide = 0, delay = 0, dest } = {}) {
    if (!this.ctx || !this.sfxOn && !dest) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noiseBurst(dur, { vol = 0.5, from = 3000, to = 200, delay = 0, q = 1 } = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  play(name, opt = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'place': this.tone(180, 0.08, { type: 'triangle', vol: 0.35 * v, slide: 0.6 }); break;
      case 'boom':
        this.noiseBurst(0.6, { vol: 0.7 * v, from: 2200, to: 60 });
        this.tone(90, 0.4, { type: 'sine', vol: 0.5 * v, slide: 0.4 });
        break;
      case 'mega':
        this.noiseBurst(1.2, { vol: 0.9 * v, from: 4000, to: 40 });
        this.tone(60, 0.9, { type: 'sawtooth', vol: 0.35 * v, slide: 0.3 });
        break;
      case 'crate': this.noiseBurst(0.15, { vol: 0.25 * v, from: 1500, to: 400, delay: 0.03 }); break;
      case 'pick':
        [660, 880, 1320].forEach((f, i) => this.tone(f, 0.09, { type: 'square', vol: 0.15, delay: i * 0.055 }));
        break;
      case 'skull':
        [400, 340, 260, 180].forEach((f, i) => this.tone(f, 0.16, { type: 'sawtooth', vol: 0.15, delay: i * 0.09 }));
        break;
      case 'die':
        this.tone(700, 0.6, { type: 'square', vol: 0.22, slide: 0.15 });
        this.tone(1400, 0.25, { type: 'triangle', vol: 0.12, delay: 0.5, slide: 1.5 });
        break;
      case 'kick': this.tone(220, 0.14, { type: 'triangle', vol: 0.35, slide: 2.4 }); break;
      case 'slip':
        this.tone(300, 0.25, { type: 'sine', vol: 0.3, slide: 3 });
        this.tone(900, 0.35, { type: 'sine', vol: 0.25, slide: 0.3, delay: 0.25 });
        break;
      case 'boo': this.tone(240, 0.6, { type: 'sine', vol: 0.3, slide: 0.6 }); this.tone(250, 0.6, { type: 'sine', vol: 0.2, slide: 0.55 }); break;
      case 'tp': this.tone(400, 0.2, { type: 'sine', vol: 0.25, slide: 4 }); break;
      case 'gulp': this.tone(160, 0.18, { type: 'square', vol: 0.3, slide: 0.5 }); this.tone(120, 0.12, { type: 'square', vol: 0.25, delay: 0.12, slide: 0.5 }); break;
      case 'burp': this.tone(110, 0.5, { type: 'sawtooth', vol: 0.35, slide: 0.7 }); break;
      case 'shield': this.tone(1200, 0.2, { type: 'triangle', vol: 0.25, slide: 0.5 }); this.noiseBurst(0.2, { vol: 0.2, from: 6000, to: 2000 }); break;
      case 'beep': this.tone(520, 0.15, { type: 'square', vol: 0.22 }); break;
      case 'go': this.tone(1040, 0.35, { type: 'square', vol: 0.25 }); this.tone(780, 0.35, { type: 'square', vol: 0.15 }); break;
      case 'emote': this.tone(900, 0.06, { type: 'triangle', vol: 0.18, slide: 1.5 }); break;
      case 'warn': this.tone(200, 0.3, { type: 'sawtooth', vol: 0.12, slide: 1.4 }); break;
      case 'click': this.tone(1800, 0.04, { type: 'square', vol: 0.2 }); break;
      case 'ehit': this.tone(500, 0.08, { type: 'square', vol: 0.2, slide: 0.5 }); break;
      case 'ekill': [520, 780].forEach((f, i) => this.tone(f, 0.08, { type: 'triangle', vol: 0.2, delay: i * 0.06 })); break;
      case 'win':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.18, { type: 'square', vol: 0.18, delay: i * 0.12 }));
        break;
      case 'lose':
        [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.22, delay: i * 0.2 }));
        break;
      case 'sudden':
        for (let i = 0; i < 4; i++) this.tone(i % 2 ? 600 : 800, 0.18, { type: 'sawtooth', vol: 0.2, delay: i * 0.2 });
        break;
      case 'ui': this.tone(700, 0.05, { type: 'triangle', vol: 0.15 }); break;
    }
  }

  // Música chiptune muy simple (bajo + arpegio) que cambia según el mapa.
  startMusic(song = 0) {
    this.song = song;
    if (!this.ctx || this.musicTimer) return;
    const bpm = 132;
    const stepDur = 60 / bpm / 4;
    let next = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.25) {
        if (this.musicOn) this.musicStep(this.step, next, stepDur);
        this.step = (this.step + 1) % 64;
        next += stepDur;
      }
    }, 60);
  }

  stopMusic() { clearInterval(this.musicTimer); this.musicTimer = null; }

  musicStep(i, t, d) {
    const songs = [
      { root: [0, 0, 5, 7], scale: [0, 4, 7, 12] },
      { root: [0, -3, 5, 3], scale: [0, 3, 7, 10] },
      { root: [0, 5, -2, 3], scale: [0, 4, 7, 11] },
      { root: [0, 1, 0, -2], scale: [0, 3, 6, 10] },
      { root: [0, 3, 5, 8], scale: [0, 5, 7, 12] },
      { root: [0, 5, -2, 0], scale: [0, 3, 7, 12] }, // barco: aire de canción marinera
    ];
    const song = songs[((this.song % songs.length) + songs.length) % songs.length];
    const bar = Math.floor(i / 16);
    const base = 110 * Math.pow(2, song.root[bar] / 12);
    const play = (f, dur, type, vol) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.02);
    };
    if (i % 4 === 0 || i % 16 === 6 || i % 16 === 10) play(base / 2, d * 2.5, 'triangle', 0.5);
    if (i % 2 === 0) play(base * 2 * Math.pow(2, song.scale[(i / 2) % 4] / 12), d * 1.2, 'square', 0.12);
    if (i % 8 === 4) {
      const s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      s.connect(f); f.connect(g); g.connect(this.mus); s.start(t); s.stop(t + 0.06);
    }
  }
}

export const audio = new AudioFX();
