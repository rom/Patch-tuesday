// Sound effects, synthesised with Web Audio: no sample files to load. The
// audio context is created on the first user gesture (browsers require it).

export class Audio {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.8;
    this.musicVol = 0.6;
    this.sfxOn = true;
    this.musicOn = true;
    this.last = {};
  }

  // unlock creates or resumes the context; call from a user gesture.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const c = this.ctx;
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 4;
      this.comp.connect(c.destination);
      this.master = c.createGain();
      this.master.connect(this.comp);
      this.sfx = c.createGain();
      this.sfx.connect(this.master);
      this.music = c.createGain();
      this.music.connect(this.master);
      // a shared echo for the music and some effects
      this.delay = c.createDelay(1);
      this.delay.delayTime.value = 0.28;
      this.fb = c.createGain();
      this.fb.gain.value = 0.32;
      this.wet = c.createGain();
      this.wet.gain.value = 0.3;
      this.delay.connect(this.fb).connect(this.delay);
      this.delay.connect(this.wet).connect(this.master);
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.sfxOn ? this.sfxVol * 0.9 : 0, t, 0.03);
    this.music.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.55 : 0, t, 0.08);
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

  ok(name, gap = 0.03) {
    if (!this.ctx || !this.sfxOn || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t;
    return true;
  }

  // tone plays an oscillator with a pitch sweep and an envelope.
  tone({ type = 'square', f0, f1 = f0, dur = 0.15, vol = 0.3, attack = 0.005, out = this.sfx, delay = 0, pan = 0, echo = 0 }) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(p);
    }
    node.connect(out);
    if (echo) {
      const e = c.createGain();
      e.gain.value = echo;
      node.connect(e).connect(this.delay);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.3, f0 = 2000, f1 = 200, q = 0.8, type = 'lowpass', delay = 0, pan = 0, out = this.sfx }) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = s.connect(f).connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(p);
    }
    node.connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  // play triggers a named effect; pan in [-1, 1] (board column), k scales
  // some effects (rows cleared, combo).
  play(name, pan = 0, k = 1) {
    if (!this.ok(name, name === 'move' || name === 'rotate' ? 0.02 : 0.03)) return;
    const st = (n) => Math.pow(2, n / 12);
    switch (name) {
      case 'move':
        this.tone({ type: 'square', f0: 520, f1: 480, dur: 0.03, vol: 0.035, pan });
        break;
      case 'rotate':
        this.tone({ type: 'triangle', f0: 700, f1: 1050, dur: 0.06, vol: 0.06, pan });
        break;
      case 'hold':
        this.tone({ type: 'sine', f0: 600, f1: 900, dur: 0.1, vol: 0.08 });
        this.tone({ type: 'sine', f0: 900, f1: 600, dur: 0.1, vol: 0.05, delay: 0.08 });
        break;
      case 'lock':
        this.tone({ type: 'square', f0: 180, f1: 90, dur: 0.07, vol: 0.09, pan });
        this.noise({ dur: 0.05, vol: 0.08, f0: 2500, f1: 800, pan });
        break;
      case 'harddrop':
        this.tone({ type: 'sine', f0: 220, f1: 45, dur: 0.18, vol: 0.35, pan });
        this.noise({ dur: 0.14, vol: 0.2, f0: 4000, f1: 300, pan });
        break;
      case 'clear': {
        const notes = [[0], [0, 7], [0, 4, 7], [0, 4, 7, 11], [0, 4, 7, 12, 16]][Math.min(4, k)];
        notes.forEach((s, i) => this.tone({ type: i % 2 ? 'triangle' : 'square', f0: 523 * st(s), dur: 0.14, vol: 0.07, delay: i * 0.045, echo: 0.3 }));
        this.noise({ dur: 0.35, vol: 0.12, f0: 6000, f1: 1200, type: 'highpass', q: 0.5 });
        break;
      }
      case 'quad':
        [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone({ type: 'square', f0: 392 * st(s), dur: 0.16, vol: 0.075, delay: i * 0.055, echo: 0.4 }));
        this.tone({ type: 'sawtooth', f0: 98, f1: 196, dur: 0.6, vol: 0.12 });
        break;
      case 'combo':
        this.tone({ type: 'square', f0: 660 * st(Math.min(12, k * 2)), dur: 0.09, vol: 0.06, echo: 0.3 });
        break;
      case 'patched':
        // a bright "shield" chime
        [0, 7, 12].forEach((s, i) => this.tone({ type: 'sine', f0: 880 * st(s), dur: 0.35, vol: 0.09, delay: i * 0.06, echo: 0.35, pan }));
        this.tone({ type: 'triangle', f0: 1760, f1: 3520, dur: 0.2, vol: 0.03, delay: 0.12, pan });
        break;
      case 'warn':
        // incoming finding: a short radar ping, higher for worse severities
        this.tone({ type: 'sine', f0: 1200 + k * 220, f1: 900 + k * 220, dur: 0.12, vol: 0.06 + k * 0.015, pan, echo: 0.25 });
        if (k >= 3) this.tone({ type: 'square', f0: 1500, dur: 0.06, vol: 0.05, delay: 0.14, pan });
        break;
      case 'land':
        this.tone({ type: 'square', f0: 300 - k * 40, f1: 120, dur: 0.1, vol: 0.08, pan });
        this.noise({ dur: 0.08, vol: 0.08, f0: 1800, f1: 400, type: 'bandpass', q: 3, pan });
        break;
      case 'exploit':
        for (let i = 0; i < 3; i++) this.tone({ type: 'sawtooth', f0: 220 + i * 40, f1: 110, dur: 0.12, vol: 0.12, delay: i * 0.09, pan });
        this.noise({ dur: 0.4, vol: 0.2, f0: 3000, f1: 200, type: 'bandpass', q: 4, pan });
        break;
      case 'reboot':
        // power down, a click, then the boot chime
        this.tone({ type: 'sawtooth', f0: 900, f1: 40, dur: 0.35, vol: 0.12 });
        this.noise({ dur: 0.3, vol: 0.12, f0: 3000, f1: 80 });
        this.tone({ type: 'square', f0: 2000, dur: 0.02, vol: 0.08, delay: 0.45 });
        [0, 7, 12, 16].forEach((s, i) => this.tone({ type: 'sine', f0: 392 * st(s), dur: 0.5, vol: 0.08, delay: 0.82 + i * 0.07, echo: 0.3 }));
        break;
      case 'tick':
        this.tone({ type: 'square', f0: 1800, dur: 0.025, vol: 0.05 });
        break;
      case 'windowlow':
        this.tone({ type: 'square', f0: 880, dur: 0.1, vol: 0.08 });
        this.tone({ type: 'square', f0: 660, dur: 0.1, vol: 0.08, delay: 0.14 });
        this.tone({ type: 'square', f0: 880, dur: 0.1, vol: 0.08, delay: 0.28 });
        break;
      case 'missed':
        [0, -3, -6, -9].forEach((s, i) => this.tone({ type: 'sawtooth', f0: 330 * st(s), dur: 0.22, vol: 0.09, delay: i * 0.15 }));
        break;
      case 'zeroday':
        for (let i = 0; i < 4; i++) this.tone({ type: 'sawtooth', f0: 440, f1: 880, dur: 0.25, vol: 0.09, delay: i * 0.3 });
        break;
      case 'push':
        this.tone({ type: 'sine', f0: 90, f1: 50, dur: 0.3, vol: 0.4 });
        this.noise({ dur: 0.3, vol: 0.18, f0: 600, f1: 100 });
        break;
      case 'patience':
        this.tone({ type: 'triangle', f0: 300, f1: 200, dur: 0.25, vol: 0.12 });
        this.tone({ type: 'triangle', f0: 280, f1: 180, dur: 0.25, vol: 0.1, delay: 0.25 });
        break;
      case 'levelclear':
        [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => this.tone({ type: i % 2 ? 'triangle' : 'square', f0: 392 * st(s), dur: 0.18, vol: 0.08, delay: i * 0.09, echo: 0.35 }));
        break;
      case 'victory':
        [0, 4, 7, 12, 16, 19, 24, 19, 24, 28, 31, 36].forEach((s, i) => this.tone({ type: i % 2 ? 'triangle' : 'square', f0: 262 * st(s), dur: 0.22, vol: 0.08, delay: i * 0.11, echo: 0.4 }));
        break;
      case 'gameover':
        [7, 5, 3, 0, -5, -12].forEach((s, i) => this.tone({ type: 'triangle', f0: 330 * st(s), dur: 0.35, vol: 0.1, delay: i * 0.22, echo: 0.3 }));
        this.noise({ dur: 1.2, vol: 0.25, f0: 2000, f1: 60, q: 0.6 });
        break;
      case 'uimove':
        this.tone({ type: 'square', f0: 660, dur: 0.035, vol: 0.04 });
        break;
      case 'select':
        this.tone({ type: 'square', f0: 880, f1: 1320, dur: 0.08, vol: 0.06 });
        break;
      case 'back':
        this.tone({ type: 'square', f0: 660, f1: 440, dur: 0.08, vol: 0.05 });
        break;
    }
  }
}
