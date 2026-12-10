// Keyboard, gamepad and touch input. Discrete actions (rotate, hard drop,
// hold, pause, music) are emitted as 'action' events; sideways movement is
// turned into repeated moves with DAS (delay before auto-repeat) and ARR
// (auto-repeat rate) in update(); soft drop is a held state.

const ONE_SHOT = ['rotateCW', 'rotateCCW', 'hardDrop', 'hold', 'pause', 'music'];

export class Input {
  constructor(settings) {
    this.settings = settings;
    this.down = new Set();
    this.listeners = {};
    this.capture = null;
    this.playing = false;
    this.pad = { x: 0, soft: false, prev: [], navX: false, navY: false, rep: 0 };
    this.touch = { left: false, right: false, soft: false };
    this.dir = 0;
    this.dirOrder = []; // last pressed wins
    this.dasT = 0;
    this.arrT = 0;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.reset());
  }

  on(ev, f) { (this.listeners[ev] || (this.listeners[ev] = [])).push(f); }

  emit(ev, a, b) { for (const f of this.listeners[ev] || []) f(a, b); }

  bound(action, code) {
    const k = this.settings.keys[action];
    return !!k && k.includes(code);
  }

  actionOf(code) {
    for (const a of Object.keys(this.settings.keys)) if (this.bound(a, code)) return a;
    return null;
  }

  onKey(e, isDown) {
    if (this.capture && isDown) {
      e.preventDefault();
      const f = this.capture;
      this.capture = null;
      f(e.code);
      return;
    }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    const a = this.actionOf(e.code);
    if (isDown) {
      if (!this.down.has(e.code) && !e.repeat) {
        this.down.add(e.code);
        if (a && ONE_SHOT.includes(a)) this.emit('action', a, 'key');
        if (a === 'left' || a === 'right') this.press(a);
        this.emit('key', e);
      }
    } else {
      this.down.delete(e.code);
    }
    if (this.playing && a && a !== 'pause') e.preventDefault();
    if (this.playing && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  }

  held(action) {
    const k = this.settings.keys[action];
    if (!k) return false;
    for (const c of k) if (this.down.has(c)) return true;
    return false;
  }

  press(a) {
    this.dirOrder = this.dirOrder.filter((x) => x !== a);
    this.dirOrder.push(a);
  }

  // softDrop reports whether soft drop is held on any device.
  softDrop() {
    return this.held('softDrop') || this.pad.soft || this.touch.soft;
  }

  // update runs DAS/ARR; it calls move(dx) for every step to take.
  update(dt, move) {
    this.pollPad();
    const L = this.held('left') || this.pad.x < 0 || this.touch.left;
    const R = this.held('right') || this.pad.x > 0 || this.touch.right;
    let want = 0;
    if (L && R) want = this.dirOrder[this.dirOrder.length - 1] === 'left' ? -1 : 1;
    else if (L) want = -1;
    else if (R) want = 1;
    if (want !== this.dir) {
      this.dir = want;
      this.dasT = this.settings.das / 1000;
      this.arrT = 0;
      if (want) move(want);
      return;
    }
    if (!want) return;
    this.dasT -= dt;
    if (this.dasT > 0) return;
    const arr = this.settings.arr / 1000;
    if (arr <= 0) {
      for (let i = 0; i < 10; i++) if (!move(want)) break;
      return;
    }
    this.arrT += dt;
    while (this.arrT >= arr) {
      this.arrT -= arr;
      if (!move(want)) {
        this.arrT = 0;
        break;
      }
    }
  }

  // pollPad reads the first connected gamepad (standard mapping).
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    const pad = this.pad;
    if (!gp) {
      pad.x = 0;
      pad.soft = false;
      return;
    }
    const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    let x = Math.abs(ax) > 0.5 ? Math.sign(ax) : 0;
    if (b(14)) x = -1;
    if (b(15)) x = 1;
    pad.x = this.playing ? x : 0;
    pad.soft = this.playing && (b(13) || ay > 0.6);
    const now = gp.buttons.map((_, i) => b(i));
    const edge = (i) => now[i] && !pad.prev[i];
    if (this.playing) {
      if (edge(0) || edge(5)) this.emit('action', 'rotateCW', 'pad');
      if (edge(1)) this.emit('action', 'rotateCCW', 'pad');
      if (edge(2) || edge(4) || edge(6)) this.emit('action', 'hold', 'pad');
      if (edge(3) || edge(12) || edge(7)) this.emit('action', 'hardDrop', 'pad');
    }
    if (edge(9)) this.emit('action', 'pause', 'pad');
    if (edge(8)) this.emit('action', 'music', 'pad');
    if (!this.playing) {
      // menu navigation with auto-repeat
      const ny = b(12) || ay < -0.6 ? -1 : b(13) || ay > 0.6 ? 1 : 0;
      const nx = b(14) || ax < -0.6 ? -1 : b(15) || ax > 0.6 ? 1 : 0;
      const t = performance.now();
      if ((ny && !pad.navY) || (ny && t > pad.rep)) {
        this.emit('nav', ny < 0 ? 'up' : 'down');
        pad.rep = t + (pad.navY ? 120 : 380);
      }
      if ((nx && !pad.navX) || (nx && t > pad.rep && !ny)) {
        this.emit('nav', nx < 0 ? 'left' : 'right');
        pad.rep = t + (pad.navX ? 120 : 380);
      }
      pad.navY = !!ny;
      pad.navX = !!nx;
      if (edge(0)) this.emit('nav', 'ok');
      if (edge(1)) this.emit('nav', 'back');
      if (edge(4)) this.emit('nav', 'prevtab');
      if (edge(5)) this.emit('nav', 'nexttab');
    }
    pad.prev = now;
  }

  // bindButtons wires the on-screen touch buttons (data-touch="...").
  bindButtons(root) {
    for (const btn of root.querySelectorAll('[data-touch]')) {
      const a = btn.dataset.touch;
      const on = (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('on');
        if (a === 'left' || a === 'right') {
          this.touch[a] = true;
          this.press(a);
        } else if (a === 'softDrop') this.touch.soft = true;
        else this.emit('action', a, 'touch');
        if (navigator.vibrate) navigator.vibrate(8);
      };
      const off = () => {
        btn.classList.remove('on');
        if (a === 'left' || a === 'right') this.touch[a] = false;
        else if (a === 'softDrop') this.touch.soft = false;
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('lostpointercapture', off);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  // bindGestures turns swipes and taps on el into moves: drag sideways to
  // move one column per cell width, drag down to soft drop, flick down to
  // hard drop, flick up to hold, tap to rotate (left third: anticlockwise).
  bindGestures(el, cellSize, move, enabled) {
    let g = null;
    el.addEventListener('pointerdown', (e) => {
      if (!enabled() || e.pointerType === 'mouse') return;
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false, ax: e.clientX, ay: e.clientY };
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      const c = cellSize();
      while (e.clientX - g.ax > c * 0.9) {
        g.ax += c * 0.9;
        move(1);
        g.moved = true;
      }
      while (g.ax - e.clientX > c * 0.9) {
        g.ax -= c * 0.9;
        move(-1);
        g.moved = true;
      }
      const dy = e.clientY - g.y0;
      this.touch.soft = dy > c * 1.5 && Math.abs(e.clientX - g.x0) < c * 1.5;
      if (dy > c * 0.8) g.moved = true;
      g.x = e.clientX;
      g.y = e.clientY;
    });
    const end = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dt = (performance.now() - g.t0) / 1000;
      const dx = e.clientX - g.x0;
      const dy = e.clientY - g.y0;
      const c = cellSize();
      this.touch.soft = false;
      if (dt < 0.3 && dy > c * 2 && Math.abs(dy) > Math.abs(dx) * 1.5) this.emit('action', 'hardDrop', 'touch');
      else if (dt < 0.35 && -dy > c * 2 && Math.abs(dy) > Math.abs(dx) * 1.5) this.emit('action', 'hold', 'touch');
      else if (!g.moved && dt < 0.35 && Math.hypot(dx, dy) < c * 0.6) {
        const r = el.getBoundingClientRect();
        this.emit('action', e.clientX < r.left + r.width / 3 ? 'rotateCCW' : 'rotateCW', 'touch');
      }
      g = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  reset() {
    this.down.clear();
    this.touch.left = this.touch.right = this.touch.soft = false;
    this.dir = 0;
  }

  rumble(strength = 0.5, ms = 120) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      const a = p && p.vibrationActuator;
      if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
    }
  }
}
