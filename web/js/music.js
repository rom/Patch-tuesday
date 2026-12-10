// Background music: a small step sequencer. Every level has its own song,
// composed from the level's key, mode, tempo, chord progression, drum
// groove and lead sound plus a melody generated from the level's seed, so
// each month sounds different but the same every time it is played. The
// title screen has a calmer tune. Intensity follows the game:
//   0 menu (pads and arpeggio), 1 playing, 2 pressure (window closing or
//   the CISO about to snap: faster hats, lead melody, a higher bass).

import { rng } from './rng.js';

const MODES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
};

const PROGRESSIONS = [
  [0, 5, 3, 4], [0, 3, 6, 4], [0, 6, 5, 6], [0, 2, 5, 4], [0, 5, 6, 4], [5, 3, 0, 4], [0, 3, 4, 3], [0, 6, 3, 4],
];

const DRUMS = [
  { kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0] },
  { kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1] },
  { kick: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0] },
  { kick: [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0], snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0] },
];

const BASSES = [
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1],
  [1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0],
];

export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const TITLE_SONG = { root: 57, mode: 'dorian', tempo: 96, lead: 'triangle', drums: 0, prog: 4 };

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.song = null;
    this.timer = null;
    this.intensity = 1;
    this.target = 1;
  }

  // compose builds a song from music settings m and a seed.
  compose(seed, m) {
    const r = rng(seed);
    const mode = MODES[m.mode] || MODES.minor;
    const prog = PROGRESSIONS[(m.prog ?? r.int(0, 7)) % PROGRESSIONS.length];
    const motif = [];
    let deg = r.int(0, 4);
    for (let i = 0; i < 32; i++) {
      if (r() < (i % 4 === 0 ? 0.85 : i % 2 === 0 ? 0.5 : 0.25)) {
        deg += r.pick([-2, -1, -1, 0, 1, 1, 2, 3, -3]);
        deg = Math.max(-2, Math.min(9, deg));
        motif.push({ deg, len: r.pick([1, 2, 2, 3, 4]) });
      } else motif.push(null);
    }
    const counter = motif.map((x) => (x && r() < 0.5 ? { deg: x.deg - 2, len: x.len } : null));
    return {
      root: m.root,
      mode,
      prog,
      tempo: m.tempo,
      motif,
      counter,
      lead: m.lead || 'square',
      drums: DRUMS[(m.drums ?? 0) % DRUMS.length],
      bass: BASSES[r.int(0, BASSES.length - 1)],
      arp: r.pick([[0, 1, 2, 1], [0, 2, 1, 2], [0, 1, 2, 3], [2, 1, 0, 1], [0, 2, 3, 2]]),
      swing: r() < 0.3 ? 0.06 : 0,
      hatOpen: r() < 0.5,
    };
  }

  play(song, intensity = 1) {
    this.stop();
    this.song = song;
    this.intensity = this.target = intensity;
    const a = this.audio;
    if (!a.ctx) return;
    this.step = 0;
    this.next = a.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), 25);
  }

  setIntensity(i) {
    this.target = i;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const a = this.audio;
    const c = a.ctx;
    if (!c || !this.song || c.state !== 'running') return;
    const song = this.song;
    const tempo = song.tempo * (this.intensity === 2 ? 1.06 : 1);
    const dt = 60 / tempo / 4;
    // never schedule a backlog after the tab slept
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16) % 8;
      if (s === 0) this.intensity = this.target;
      const t = this.next + (s % 2 ? song.swing * dt * 2 : 0);
      this.voices(t, s, bar, dt);
      this.next += dt;
      this.step++;
    }
  }

  note(deg, oct = 0) {
    const m = this.song.mode;
    const o = Math.floor(deg / 7);
    const d = ((deg % 7) + 7) % 7;
    return this.song.root + m[d] + 12 * (o + oct);
  }

  voices(t, s, bar, dt) {
    const a = this.audio;
    const out = a.music;
    const song = this.song;
    const I = this.intensity;
    const chord = song.prog[Math.floor(bar / 2) % 4];
    if (I >= 1) {
      if (song.drums.kick[s] || (I === 2 && s % 4 === 0)) this.kick(t, out);
      if (song.drums.snare[s]) this.snare(t, out, 0.2);
      if (I === 2 || s % 2 === 0) this.hat(t, out, s % 4 === 2 ? 0.07 : 0.035, song.hatOpen && s % 8 === 6 ? 0.12 : 0.035);
      if (song.bass[s]) {
        const n = this.note(chord, -2) + (s % 8 === 6 && I === 2 ? 12 : 0);
        this.bass(t, out, midi(n), dt * 1.6);
      }
    } else if (s === 0 && bar % 2 === 0) {
      this.kick(t, out, 0.35);
    }
    if (s === 0 && bar % 2 === 0) {
      this.pad(t, out, [0, 2, 4].map((k) => midi(this.note(chord + k, 0))), dt * 32, I === 0 ? 0.05 : 0.032);
    }
    if (I === 0 ? s % 4 === 0 : I === 2 || s % 2 === 0) {
      const k = song.arp[((s / (I === 2 ? 1 : 2)) | 0) % 4];
      a.tone({ type: 'triangle', f0: midi(this.note(chord + k * 2, 1)), dur: dt * 0.9, vol: I === 0 ? 0.045 : 0.03, out, echo: 0.25 });
    }
    // melody: second half of the loop while playing, always under pressure
    if (I >= 1 && (bar >= 4 || I === 2)) {
      const i = ((bar % 2) * 16 + s) % 32;
      const m = song.motif[i];
      if (m) {
        const n = this.note(m.deg + (bar >= 6 && m.deg < 5 ? 2 : 0), 1);
        a.tone({ type: song.lead, f0: midi(n), dur: dt * m.len * 0.95, vol: 0.04, attack: 0.01, out, echo: 0.35 });
      }
      const cm = song.counter[i];
      if (cm && I === 2) a.tone({ type: 'triangle', f0: midi(this.note(cm.deg, 0)), dur: dt * cm.len, vol: 0.03, out });
    }
  }

  kick(t, out, v = 0.65) {
    const c = this.audio.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.3);
  }

  snare(t, out, v) {
    const a = this.audio;
    const c = a.ctx;
    const s = c.createBufferSource();
    s.buffer = a.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + 0.2);
  }

  hat(t, out, v, len) {
    const a = this.audio;
    const c = a.ctx;
    const s = c.createBufferSource();
    s.buffer = a.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7500;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + len + 0.02);
  }

  bass(t, out, f, len) {
    const c = this.audio.ctx;
    const o = c.createOscillator();
    const fl = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.value = f;
    fl.type = 'lowpass';
    fl.Q.value = 6;
    fl.frequency.setValueAtTime(1400, t);
    fl.frequency.exponentialRampToValueAtTime(220, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(fl).connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  pad(t, out, notes, len, v) {
    const c = this.audio.ctx;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 1100;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + len * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    fl.connect(g).connect(out);
    for (const f of notes) {
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(fl);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
}
