// The renderer: background, the server rack around the board, patches,
// vulnerabilities and every effect (row clears, reboots, exploits,
// zero-days, fireworks). Everything is drawn on one canvas in CSS pixels
// scaled by the device pixel ratio; the board itself is drawn into its own
// layer first so that it can be squeezed (reboot) and glitched (exploit).

import { t as tr, locale } from './i18n.js';
import { SEVERITIES } from './levels.js';
import { COLS, ROWS, HIDDEN, TOTAL } from './game.js';
import { SHAPES, boxSize } from './pieces.js';
import { drawItem, drawLegacy } from './items.js';
import { Background, rgb, rgba, mix } from './bg.js';

const TAU = Math.PI * 2;
const QUALITY = { low: 1, medium: 2, high: 3 };

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const ease = (t) => 1 - Math.pow(1 - t, 3);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = document.createElement('canvas');
    this.lctx = this.layer.getContext('2d');
    this.bg = new Background();
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.L = { bx: 0, by: 0, c: 20 };
    this.sprites = new Map();
    this.look = null;
    this.style = 'glossy';
    this.q = 2;
    this.quality = 'auto';
    this.fps = 60;
    this.opts = { ghost: true, grid: true, particles: true, shake: true, labels: true, still: false, crt: false, warnings: true };
    this.reset();
  }

  reset() {
    this.particles = [];
    this.floaters = [];
    this.flashes = [];
    this.lockFlash = [];
    this.trails = [];
    this.offs = new Float32Array(TOTAL);
    this.shakeMag = 0;
    this.glitch = 0;
    this.rebootT = -1;
    this.redFlash = 0;
    this.whiteFlash = 0;
    this.sweep = -1;
    this.over = 0;
    this.overReason = '';
    this.links = [];
  }

  setQuality(q) {
    this.quality = q;
    if (q === 'auto') {
      const small = Math.min(screen.width, screen.height) < 500;
      this.q = small ? 2 : 3;
      this.autoQ = true;
    } else {
      this.q = QUALITY[q] || 2;
      this.autoQ = false;
    }
  }

  setLook(look, style) {
    if (this.look === look && this.style === style) return;
    this.look = look;
    this.style = style;
    this.sprites.clear();
    this.bg.set(look.scene, look.pal, look.dark);
  }

  resize(w, h) {
    this.dpr = Math.min(window.devicePixelRatio || 1, this.q >= 3 ? 3 : 2);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.bg.resize(w, h, this.dpr);
  }

  setLayout(L) {
    const changed = !this.L || L.c !== this.L.c;
    this.L = L;
    this.layer.width = Math.round(COLS * L.c * this.dpr);
    this.layer.height = Math.round(ROWS * L.c * this.dpr);
    if (changed) this.sprites.clear();
  }

  // ------------------------------------------------------------ sprites

  colorOf(cell) {
    const lk = this.look;
    if (cell.k === 'patch') return lk.pieces[cell.t];
    if (cell.k === 'vuln') return lk.sev[cell.sev];
    return '#59606e';
  }

  sprite(key, size, draw) {
    const k = key + '@' + size;
    let s = this.sprites.get(k);
    if (!s) {
      s = document.createElement('canvas');
      const px = Math.max(2, Math.round(size * this.dpr));
      s.width = s.height = px;
      const c = s.getContext('2d');
      draw(c, px);
      this.sprites.set(k, s);
    }
    return s;
  }

  blockSprite(color, size, style = this.style) {
    if (style === 'hardware') style = 'glossy';
    return this.sprite(`b:${color}:${style}`, size, (c, s) => {
      const lo = mix(color, '#000000', 0.45);
      const hi = mix(color, '#ffffff', 0.45);
      const r = s * 0.12;
      switch (style) {
        case 'flat': {
          rr(c, s * 0.04, s * 0.04, s * 0.92, s * 0.92, r);
          c.fillStyle = color;
          c.fill();
          rr(c, s * 0.18, s * 0.18, s * 0.64, s * 0.64, r * 0.6);
          c.fillStyle = rgba('#ffffff', 0.16);
          c.fill();
          break;
        }
        case 'neon': {
          rr(c, s * 0.1, s * 0.1, s * 0.8, s * 0.8, r);
          c.fillStyle = rgba(color, 0.18);
          c.fill();
          c.shadowColor = color;
          c.shadowBlur = s * 0.18;
          c.lineWidth = Math.max(1.5, s * 0.07);
          c.strokeStyle = color;
          c.stroke();
          c.shadowBlur = 0;
          c.lineWidth = Math.max(1, s * 0.025);
          c.strokeStyle = rgba('#ffffff', 0.7);
          c.stroke();
          break;
        }
        case 'pixel': {
          const p = Math.max(1, Math.round(s / 8));
          c.fillStyle = color;
          c.fillRect(0, 0, s, s);
          c.fillStyle = hi;
          c.fillRect(0, 0, s, p);
          c.fillRect(0, 0, p, s);
          c.fillStyle = lo;
          c.fillRect(0, s - p, s, p);
          c.fillRect(s - p, 0, p, s);
          c.fillStyle = rgba('#ffffff', 0.5);
          c.fillRect(p * 2, p * 2, p * 2, p);
          c.fillRect(p * 2, p * 2, p, p * 2);
          c.fillStyle = rgba('#000000', 0.5);
          c.fillRect(0, 0, s, 1);
          c.fillRect(0, 0, 1, s);
          break;
        }
        default: {
          // glossy
          const g = c.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, hi);
          g.addColorStop(0.45, color);
          g.addColorStop(1, lo);
          rr(c, s * 0.03, s * 0.03, s * 0.94, s * 0.94, r);
          c.fillStyle = g;
          c.fill();
          // bevel
          c.lineWidth = Math.max(1, s * 0.06);
          c.strokeStyle = rgba('#ffffff', 0.28);
          rr(c, s * 0.08, s * 0.08, s * 0.84, s * 0.84, r * 0.8);
          c.stroke();
          // inner face
          const ig = c.createLinearGradient(0, s * 0.2, 0, s * 0.8);
          ig.addColorStop(0, rgba(mix(color, '#ffffff', 0.2), 0.9));
          ig.addColorStop(1, rgba(mix(color, '#000000', 0.15), 0.9));
          rr(c, s * 0.2, s * 0.2, s * 0.6, s * 0.6, r * 0.6);
          c.fillStyle = ig;
          c.fill();
          // specular
          c.fillStyle = rgba('#ffffff', 0.35);
          c.beginPath();
          c.ellipse(s * 0.34, s * 0.24, s * 0.2, s * 0.08, -0.3, 0, TAU);
          c.fill();
          rr(c, s * 0.03, s * 0.03, s * 0.94, s * 0.94, r);
          c.lineWidth = Math.max(1, s * 0.025);
          c.strokeStyle = rgba('#000000', 0.55);
          c.stroke();
        }
      }
    });
  }

  rebootSprite(size) {
    return this.sprite('reboot', size, (c, s) => {
      const cx = s / 2;
      const cy = s / 2;
      const R = s * 0.25;
      c.lineCap = 'round';
      for (const [col, lw] of [['rgba(0,0,0,0.65)', s * 0.16], ['#ffffff', s * 0.085]]) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.beginPath();
        c.arc(cx, cy, R, -Math.PI * 0.35, Math.PI * 1.25);
        c.stroke();
        c.fillStyle = col;
        const ax = cx + R * Math.cos(-Math.PI * 0.35);
        const ay = cy + R * Math.sin(-Math.PI * 0.35);
        const k = lw === s * 0.16 ? 1.35 : 1;
        c.beginPath();
        c.moveTo(ax + s * 0.13 * k, ay - s * 0.02 * k);
        c.lineTo(ax - s * 0.05 * k, ay - s * 0.11 * k);
        c.lineTo(ax - s * 0.02 * k, ay + s * 0.1 * k);
        c.closePath();
        c.fill();
      }
    });
  }

  vulnSprite(sev, size) {
    const color = this.look.sev[sev];
    return this.sprite(`v:${color}:${this.opts.labels}`, size, (c, s) => {
      const r = s * 0.14;
      const g = c.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.7);
      g.addColorStop(0, mix(color, '#000000', 0.55));
      g.addColorStop(1, '#0b0610');
      rr(c, s * 0.04, s * 0.04, s * 0.92, s * 0.92, r);
      c.fillStyle = g;
      c.fill();
      c.lineWidth = Math.max(1.5, s * 0.07);
      c.strokeStyle = color;
      c.shadowColor = color;
      c.shadowBlur = s * 0.15;
      c.stroke();
      c.shadowBlur = 0;
      // the bug
      const cx = s / 2;
      const cy = s * 0.52;
      c.strokeStyle = color;
      c.lineWidth = Math.max(1, s * 0.045);
      c.lineCap = 'round';
      for (const k of [-1, 1]) {
        for (const [ly, dy] of [[-0.06, -0.1], [0.04, 0], [0.13, 0.1]]) {
          c.beginPath();
          c.moveTo(cx + k * s * 0.1, cy + ly * s);
          c.lineTo(cx + k * s * 0.25, cy + (ly + dy) * s);
          c.stroke();
        }
        c.beginPath();
        c.moveTo(cx + k * s * 0.04, cy - s * 0.17);
        c.lineTo(cx + k * s * 0.12, cy - s * 0.28);
        c.stroke();
      }
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(cx, cy + s * 0.04, s * 0.12, s * 0.16, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(cx, cy - s * 0.15, s * 0.07, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.lineWidth = Math.max(1, s * 0.03);
      c.beginPath();
      c.moveTo(cx, cy - s * 0.1);
      c.lineTo(cx, cy + s * 0.19);
      c.stroke();
      if (this.opts.labels && s >= 20) {
        c.fillStyle = '#ffffff';
        c.font = `800 ${Math.round(s * 0.22)}px Orbitron, Inter, sans-serif`;
        c.textAlign = 'right';
        c.textBaseline = 'bottom';
        c.fillText(tr(SEVERITIES[sev].name)[0], s * 0.9, s * 0.95);
      }
    });
  }

  legacySprite(size) {
    if (this.style === 'hardware') return this.sprite('legacy-hw', size, (c, s) => drawLegacy(c, s));
    return this.sprite('legacy', size, (c, s) => {
      const g = c.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#6a707c');
      g.addColorStop(1, '#3a3f4a');
      c.fillStyle = g;
      c.fillRect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
      c.save();
      c.beginPath();
      c.rect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
      c.clip();
      c.strokeStyle = 'rgba(0,0,0,0.25)';
      c.lineWidth = s * 0.08;
      for (let i = -s; i < s * 2; i += s * 0.28) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + s, s);
        c.stroke();
      }
      c.restore();
      c.fillStyle = '#9aa0ad';
      for (const [x, y] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) {
        c.beginPath();
        c.arc(s * x, s * y, s * 0.05, 0, TAU);
        c.fill();
      }
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.lineWidth = 1;
      c.strokeRect(s * 0.03 + 0.5, s * 0.03 + 0.5, s * 0.94 - 1, s * 0.94 - 1);
    });
  }

  glowSprite(color, size) {
    return this.sprite(`g:${color}`, size * 2, (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s / 2);
      g.addColorStop(0, rgba(color, 0.55));
      g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    });
  }

  // itemSprite is a device drawn into the piece's n×n box, turned to
  // rotation rot (the O piece is never turned).
  itemSprite(type, v, rot, size) {
    const n = boxSize(type);
    if (type === 'O') rot = 0;
    const color = this.look.pieces[type];
    return this.sprite(`i:${type}:${v}:${rot}:${color}`, size * n, (c, px) => {
      c.translate(px / 2, px / 2);
      c.rotate((rot * Math.PI) / 2);
      c.translate(-px / 2, -px / 2);
      drawItem(c, type, v, px / n, color, SHAPES[type][0]);
    });
  }

  hardware() {
    return this.style === 'hardware';
  }

  // drawPiece draws a whole falling piece (or a preview) with its box at
  // (x, y).
  drawPiece(c, piece, rot, x, y, size, t, alpha = 1) {
    const cells = SHAPES[piece.type][rot];
    if (this.hardware()) {
      const n = boxSize(piece.type);
      if (alpha < 1) c.globalAlpha = alpha;
      c.drawImage(this.itemSprite(piece.type, piece.v || 0, rot, size), x, y, size * n, size * n);
      if (piece.reboot) for (const [cx, cy] of cells) this.drawRebootMark(c, x + cx * size, y + cy * size, size, t);
      if (alpha < 1) c.globalAlpha = 1;
      return;
    }
    for (const [cx, cy] of cells) this.drawCell(c, { k: 'patch', t: piece.type, reboot: piece.reboot }, x + cx * size, y + cy * size, size, t, alpha);
  }

  // ------------------------------------------------------------ cell drawing

  drawCell(c, cell, x, y, size, t, alpha = 1) {
    if (alpha <= 0) return;
    if (alpha < 1) c.globalAlpha = alpha;
    if (cell.k === 'patch') {
      if (this.hardware() && cell.bx !== undefined) {
        const spr = this.itemSprite(cell.t, cell.v || 0, cell.rot || 0, size);
        const ps = spr.width / boxSize(cell.t);
        c.drawImage(spr, cell.bx * ps, cell.by * ps, ps, ps, x, y, size, size);
      } else c.drawImage(this.blockSprite(this.look.pieces[cell.t], size), x, y, size, size);
      if (cell.reboot) this.drawRebootMark(c, x, y, size, t);
    } else if (cell.k === 'vuln') {
      this.drawVuln(c, cell, x, y, size, t);
    } else {
      c.drawImage(this.legacySprite(size), x, y, size, size);
    }
    if (alpha < 1) c.globalAlpha = 1;
  }

  drawRebootMark(c, x, y, size, t) {
    // hazard shimmer and the restart arrow
    const a = c.globalAlpha;
    const hw = this.hardware();
    c.globalAlpha = a * (hw ? 0.14 + 0.12 * Math.sin(t * 6 + x * 0.05) : 0.25 + 0.2 * Math.sin(t * 6 + x * 0.05));
    c.fillStyle = hw ? '#9ed0ff' : '#ffffff';
    c.fillRect(x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88);
    c.globalAlpha = a;
    c.save();
    c.translate(x + size / 2, y + size / 2);
    c.rotate(t * 2.2);
    const k = hw ? 0.72 : 1;
    c.drawImage(this.rebootSprite(size), (-size / 2) * k, (-size / 2) * k, size * k, size * k);
    c.restore();
  }

  drawVuln(c, cell, x, y, size, t) {
    const color = this.look.sev[cell.sev];
    const frac = Math.max(0, cell.life / cell.max);
    const urgent = frac < 0.3;
    const pulse = urgent ? 0.5 + 0.5 * Math.sin(t * (8 + (1 - frac) * 14)) : 0;
    if (this.q >= 2 || urgent) {
      const gs = size * (1.25 + pulse * 0.35);
      c.globalCompositeOperation = 'lighter';
      c.drawImage(this.glowSprite(color, size), x + size / 2 - gs, y + size / 2 - gs, gs * 2, gs * 2);
      c.globalCompositeOperation = 'source-over';
    }
    const wob = cell.sev === 3 ? Math.sin(t * 9 + x) * size * 0.02 : 0;
    c.drawImage(this.vulnSprite(cell.sev, size), x + wob, y, size, size);
    // exploit timer ring
    c.lineWidth = Math.max(1.5, size * 0.07);
    c.strokeStyle = urgent ? `rgba(255,255,255,${0.6 + pulse * 0.4})` : rgba(color, 0.95);
    c.beginPath();
    c.arc(x + size / 2, y + size / 2, size * 0.47, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
    c.stroke();
    if (cell.exploited) {
      c.fillStyle = `rgba(255,30,60,${0.25 + 0.2 * Math.sin(t * 20 + y)})`;
      c.fillRect(x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88);
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = Math.max(1, size * 0.04);
      c.beginPath();
      c.moveTo(x + size * 0.15, y + size * 0.2);
      c.lineTo(x + size * 0.38, y + size * 0.45);
      c.lineTo(x + size * 0.3, y + size * 0.6);
      c.lineTo(x + size * 0.5, y + size * 0.85);
      c.moveTo(x + size * 0.85, y + size * 0.15);
      c.lineTo(x + size * 0.62, y + size * 0.4);
      c.stroke();
    }
  }

  // ------------------------------------------------------------ events

  cellCenter(x, y) {
    const { bx, by, c } = this.L;
    return [bx + (x + 0.5) * c, by + (y - HIDDEN + 0.5) * c];
  }

  burst(x, y, color, n, speed = 260, size = 4, kind = 'spark', life = 0.8) {
    if (!this.opts.particles) return;
    n = Math.round(n * [0, 0.35, 0.7, 1][this.q]);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, life: life * (0.6 + Math.random() * 0.6), max: life,
        color, size: size * (0.5 + Math.random()), kind, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12,
      });
    }
    if (this.particles.length > 1500) this.particles.splice(0, this.particles.length - 1500);
  }

  float(x, y, text, color, size = 1, life = 1.4) {
    this.floaters.push({ x, y, text, color, size, life, max: life });
    if (this.floaters.length > 30) this.floaters.shift();
  }

  shake(m) {
    if (this.opts.shake && !this.opts.still) this.shakeMag = Math.max(this.shakeMag, m);
  }

  event(e) {
    const c = this.L.c;
    switch (e.type) {
      case 'lock':
        for (const [x, y] of e.cells) this.lockFlash.push({ x, y, life: 0.18 });
        for (const [x, y] of e.cells) {
          const [px, py] = this.cellCenter(x, y);
          this.burst(px, py + c * 0.45, rgba(this.look.pieces[e.piece.type], 0.8), 2, 60, 2.5, 'dust', 0.45);
        }
        break;
      case 'harddrop': {
        const xs = new Set(e.cells.map(([x]) => x));
        for (const x of xs) {
          const ys = e.cells.filter(([cx]) => cx === x).map(([, y]) => y);
          this.trails.push({ x, y0: Math.max(HIDDEN, Math.min(...ys) - e.dist), y1: Math.max(...ys), life: 0.25, color: this.look.pieces[e.piece.type] });
        }
        this.shake(Math.min(6, 1.5 + e.dist * 0.25));
        break;
      }
      case 'clear': {
        for (const y of e.rows) this.flashes.push({ y, life: 0.35, reboot: e.rebootRows.includes(y) });
        e.rows.forEach((y, i) => {
          const row = e.cleared[i];
          for (let x = 0; x < COLS; x++) {
            const cell = row[x];
            if (!cell) continue;
            const [px, py] = this.cellCenter(x, y);
            this.burst(px, py, this.colorOf(cell), cell.k === 'vuln' ? 10 : 5, 320, c * 0.16, 'shard', 0.9);
          }
        });
        // rows above slide down into place
        const old = this.offs.slice();
        for (let ny = 0; ny < TOTAL; ny++) {
          const oy = e.shift[ny];
          this.offs[ny] = oy < 0 ? 0 : ny - oy + old[oy];
        }
        for (const v of e.vulns) {
          const [px, py] = this.cellCenter(v.x, v.y);
          this.burst(px, py, '#5dffa8', 14, 220, c * 0.12, 'spark', 1);
          this.ring(px, py, this.look.sev[v.sev]);
          this.float(px, py - c * 0.3, `+${v.points.toLocaleString(locale())}`, '#7dffb0', 1.1);
          this.float(px, py + c * 0.3, tr('{id} PATCHED', { id: v.id }), this.look.sev[v.sev], 0.55, 1.8);
        }
        const n = e.full.length;
        const midY = e.rows.reduce((a, b) => a + b, 0) / e.rows.length;
        const [mx, my] = this.cellCenter(COLS / 2 - 0.5, midY);
        if (n >= 2) this.float(mx, my - c, ['', '', tr('DOUBLE'), tr('TRIPLE'), tr('QUAD DEPLOY!')][n], n === 4 ? '#ffe14d' : '#ffffff', n === 4 ? 1.7 : 1.3, 1.6);
        if (e.combo > 0) this.float(mx, my + c * 0.6, tr('COMBO ×{n}', { n: e.combo + 1 }), '#ff9df2', 1, 1.3);
        if (n === 4) {
          this.whiteFlash = 0.35;
          this.shake(7);
        }
        break;
      }
      case 'reboot': {
        this.rebootT = 0;
        const [mx, my] = this.cellCenter(COLS / 2 - 0.5, HIDDEN + ROWS / 2);
        this.float(mx, my + c * 2.5, tr('UPTIME −{n}%', { n: e.cost.toFixed(2) }), e.belowSla ? '#ff5f6b' : '#ffd25f', 0.9, 2.2);
        break;
      }
      case 'vulnland': {
        const [px, py] = this.cellCenter(e.x, e.y);
        this.burst(px, py + c * 0.4, this.look.sev[e.sev], 8, 160, c * 0.08, 'spark', 0.5);
        if (e.sev >= 3) this.shake(3);
        break;
      }
      case 'exploit': {
        const [px, py] = this.cellCenter(e.x, Math.max(HIDDEN, e.y));
        this.glitch = 0.45;
        this.redFlash = 0.4;
        this.shake(8);
        this.burst(px, py, '#ff2f5f', 26, 380, c * 0.12, 'spark', 0.9);
        this.float(px, py - c * 0.4, e.overflow ? tr('BREACH!') : tr('EXPLOITED!'), '#ff4f6b', 1.1, 1.6);
        if (e.spread) {
          const [sx, sy] = this.cellCenter(e.spread.x, e.spread.y);
          this.links.push({ x0: px, y0: py, x1: sx, y1: sy, life: 0.8 });
        }
        break;
      }
      case 'zeroday': {
        const old = this.offs.slice();
        for (let y = 0; y < TOTAL; y++) this.offs[y] = (y + 1 < TOTAL ? old[y + 1] : 0) - 1;
        this.redFlash = 0.3;
        this.shake(6);
        for (let x = 0; x < COLS; x++) {
          const [px, py] = this.cellCenter(x, TOTAL - 1);
          this.burst(px, py + c * 0.5, '#ff6b5f', 3, 140, 3, 'spark', 0.6);
        }
        break;
      }
      case 'windowmissed':
        this.redFlash = 0.6;
        this.shake(5);
        break;
      case 'levelclear':
        this.sweep = 0;
        this.fireworks(6);
        break;
      case 'victory':
        this.fireworks(16);
        break;
      case 'gameover':
        this.over = 0.001;
        this.overReason = e.reason;
        this.shake(10);
        this.glitch = e.reason === 'crash' ? 0.8 : 0.3;
        break;
      default:
        break;
    }
  }

  ring(x, y, color) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.6, max: 0.6, color, size: this.L.c * 1.6, kind: 'ring', rot: 0, vr: 0 });
  }

  fireworks(n) {
    const { bx, by, c } = this.L;
    const cols = ['#ffe14d', '#5dffa8', '#3ff6ff', '#ff6bd5', '#ff9f2e', '#ffffff'];
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const x = bx + Math.random() * COLS * c;
        const y = by + Math.random() * ROWS * c * 0.6;
        const col = cols[Math.floor(Math.random() * cols.length)];
        this.burst(x, y, col, 40, 340, c * 0.12, 'spark', 1.3);
        this.burst(x, y, '#ffffff', 10, 120, c * 0.1, 'confetti', 1.6);
      }, i * 180);
    }
  }

  // ------------------------------------------------------------ frame

  frame(game, dt, t, extra = {}) {
    const ctx = this.ctx;
    const { dpr } = this;
    if (this.autoQ) {
      this.fps = this.fps * 0.97 + (dt > 0 ? Math.min(120, 1 / dt) : 60) * 0.03;
      if (this.fps < 40 && this.q > 1 && t > 3) {
        this.q--;
        this.fps = 55;
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bg.draw(ctx, t, dt, this.q, this.opts.still);

    const still = this.opts.still;
    // decay effects
    this.shakeMag = Math.max(0, this.shakeMag - dt * 30);
    this.glitch = Math.max(0, this.glitch - dt);
    this.redFlash = Math.max(0, this.redFlash - dt);
    this.whiteFlash = Math.max(0, this.whiteFlash - dt);
    for (let i = 0; i < TOTAL; i++) {
      const o = this.offs[i];
      if (!o) continue;
      const step = Math.max(Math.abs(o) * 14, 4) * dt;
      this.offs[i] = Math.abs(o) <= step ? 0 : o - Math.sign(o) * step;
    }
    if (still) this.offs.fill(0);

    let sx = 0;
    let sy = 0;
    if (this.shakeMag > 0) {
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
    }
    ctx.save();
    ctx.translate(sx, sy);
    if (game) {
      this.drawChassis(ctx, game, t);
      this.drawBoardLayer(game, dt, t, extra);
      this.compositeBoard(ctx, game, dt, t);
    }
    this.drawParticles(ctx, dt);
    this.drawFloaters(ctx, dt);
    ctx.restore();

    if (this.redFlash > 0) {
      ctx.fillStyle = `rgba(255,20,50,${this.redFlash * 0.35})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.whiteFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.whiteFlash * 0.4})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (game && game.state === 'play' && game.patience < 25 && !still) {
      const a = (0.25 - game.patience / 100) * (0.6 + 0.4 * Math.sin(t * 5));
      const g = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      g.addColorStop(0, 'rgba(255,0,40,0)');
      g.addColorStop(1, `rgba(255,0,40,${a * 1.6})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.opts.crt || (this.look && this.look.crt)) this.drawCrt(ctx, t);
  }

  drawCrt(ctx, t) {
    if (!this.scan || this.scan.h !== this.h) {
      const s = document.createElement('canvas');
      s.width = 4;
      s.height = 4;
      const c = s.getContext('2d');
      c.fillStyle = 'rgba(0,0,0,0.22)';
      c.fillRect(0, 0, 4, 2);
      this.scan = { pat: ctx.createPattern(s, 'repeat'), h: this.h };
    }
    ctx.fillStyle = this.scan.pat;
    ctx.fillRect(0, 0, this.w, this.h);
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.4, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.fillStyle = `rgba(255,255,255,${0.015 + 0.01 * Math.sin(t * 60)})`;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  drawChassis(ctx, game, t) {
    const { bx, by, c } = this.L;
    const W = COLS * c;
    const H = ROWS * c;
    const pal = this.look.pal;
    const m = c * 0.42;
    // drop shadow and glow
    ctx.save();
    ctx.shadowColor = rgba(pal.glow, 0.45);
    ctx.shadowBlur = c * 1.2;
    rr(ctx, bx - m, by - m * 1.6, W + m * 2, H + m * 2.6, c * 0.3);
    const g = ctx.createLinearGradient(bx - m, 0, bx + W + m, 0);
    g.addColorStop(0, '#2a2f3c');
    g.addColorStop(0.08, '#4a5262');
    g.addColorStop(0.5, '#262b36');
    g.addColorStop(0.92, '#4a5262');
    g.addColorStop(1, '#1e222b');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, bx - m + 0.5, by - m * 1.6 + 0.5, W + m * 2 - 1, H + m * 2.6 - 1, c * 0.3);
    ctx.stroke();
    // status LEDs along the top
    const leds = 10;
    const p = game.patience;
    for (let i = 0; i < leds; i++) {
      const x = bx + (W * (i + 0.5)) / leds;
      const y = by - m * 0.8;
      let col = p > 50 ? '#3fff7a' : p > 25 ? '#ffc23f' : '#ff3f4f';
      const on = (Math.sin(t * (2 + i * 0.7) + i * 1.3) > -0.3) || i % 3 === 0;
      if (game.freeze > 0) col = '#3fa9ff';
      ctx.fillStyle = on ? col : '#1a1d24';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.5, c * 0.07), 0, TAU);
      ctx.fill();
      if (on && this.q >= 2) {
        ctx.fillStyle = rgba(col, 0.25);
        ctx.beginPath();
        ctx.arc(x, y, c * 0.18, 0, TAU);
        ctx.fill();
      }
    }
    // vents at the bottom
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(bx + (W * (i + 0.2)) / 12, by + H + m * 0.3, (W / 12) * 0.6, m * 0.35);
    }
  }

  // draws the board (background, stack, pieces) into the layer
  drawBoardLayer(game, dt, t, extra) {
    const c = this.L.c;
    const lc = this.lctx;
    const dpr = this.dpr;
    const W = COLS * c;
    const H = ROWS * c;
    const pal = this.look.pal;
    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    lc.clearRect(0, 0, W, H);
    // glass
    const g = lc.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, this.look.dark ? 'rgba(4,8,18,0.86)' : 'rgba(250,252,255,0.82)');
    g.addColorStop(1, this.look.dark ? 'rgba(8,14,30,0.9)' : 'rgba(232,240,252,0.88)');
    lc.fillStyle = g;
    lc.fillRect(0, 0, W, H);
    if (this.opts.grid) {
      lc.strokeStyle = rgba(pal.grid, this.look.dark ? 0.35 : 0.5);
      lc.lineWidth = 1;
      lc.beginPath();
      for (let x = 1; x < COLS; x++) {
        lc.moveTo(Math.round(x * c) + 0.5, 0);
        lc.lineTo(Math.round(x * c) + 0.5, H);
      }
      for (let y = 1; y < ROWS; y++) {
        lc.moveTo(0, Math.round(y * c) + 0.5);
        lc.lineTo(W, Math.round(y * c) + 0.5);
      }
      lc.stroke();
    }
    const Y = (y) => (y - HIDDEN) * c;

    // danger glow when the stack is high
    let top = TOTAL;
    for (let y = 0; y < TOTAL && top === TOTAL; y++) if (game.board[y].some((v) => v)) top = y;
    const danger = Math.max(0, (HIDDEN + 7 - top) / 7);
    if (danger > 0) {
      const dg = lc.createLinearGradient(0, 0, 0, H * 0.45);
      dg.addColorStop(0, `rgba(255,30,60,${danger * (0.35 + 0.15 * Math.sin(t * 6))})`);
      dg.addColorStop(1, 'rgba(255,30,60,0)');
      lc.fillStyle = dg;
      lc.fillRect(0, 0, W, H * 0.45);
    }

    // incoming vulnerability warnings
    if (this.opts.warnings) {
      for (const a of game.incoming) {
        const col = this.look.sev[a.sev];
        const k = 1 - a.t / a.max;
        const cg = lc.createLinearGradient(0, 0, 0, H);
        cg.addColorStop(0, rgba(col, 0.35 + 0.25 * k));
        cg.addColorStop(1, rgba(col, 0.02));
        lc.fillStyle = cg;
        lc.fillRect(a.col * c, 0, c, H);
        lc.fillStyle = rgba(col, 0.6 + 0.4 * Math.sin(t * 18));
        lc.beginPath();
        lc.moveTo(a.col * c + c * 0.5, c * 0.9);
        lc.lineTo(a.col * c + c * 0.12, c * 0.2);
        lc.lineTo(a.col * c + c * 0.88, c * 0.2);
        lc.closePath();
        lc.fill();
        lc.fillStyle = '#000';
        lc.font = `900 ${Math.round(c * 0.42)}px Orbitron, Inter, sans-serif`;
        lc.textAlign = 'center';
        lc.textBaseline = 'middle';
        lc.fillText('!', a.col * c + c * 0.5, c * 0.47);
      }
      if (game.zeroDayWarn > 0) {
        const a = 0.35 + 0.3 * Math.sin(t * 16);
        const zg = lc.createLinearGradient(0, H, 0, H - c * 3);
        zg.addColorStop(0, `rgba(255,40,40,${a})`);
        zg.addColorStop(1, 'rgba(255,40,40,0)');
        lc.fillStyle = zg;
        lc.fillRect(0, H - c * 3, W, c * 3);
      }
    }

    // the stack
    const sweepRow = this.sweep >= 0 ? this.sweep * (ROWS + 4) : -1;
    for (let y = HIDDEN - 1; y < TOTAL; y++) {
      const off = this.offs[y] * c;
      for (let x = 0; x < COLS; x++) {
        const cell = game.board[y][x];
        if (!cell) continue;
        let alpha = 1;
        if (sweepRow >= 0 && y - HIDDEN < sweepRow) alpha = 0;
        if (this.over > 0) alpha = 1 - Math.min(0.65, this.over * 0.6);
        this.drawCell(lc, cell, x * c, Y(y) - off, c, t, alpha);
      }
    }
    if (this.over > 0 && this.over < 2) this.over += dt;

    // lock flash
    for (let i = this.lockFlash.length - 1; i >= 0; i--) {
      const f = this.lockFlash[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.lockFlash.splice(i, 1);
        continue;
      }
      lc.fillStyle = `rgba(255,255,255,${(f.life / 0.18) * 0.55})`;
      lc.fillRect(f.x * c, Y(f.y), c, c);
    }

    // hard drop trails
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.trails.splice(i, 1);
        continue;
      }
      const tg = lc.createLinearGradient(0, Y(tr.y0), 0, Y(tr.y1));
      tg.addColorStop(0, rgba(tr.color, 0));
      tg.addColorStop(1, rgba(tr.color, (tr.life / 0.25) * 0.5));
      lc.fillStyle = tg;
      lc.fillRect(tr.x * c + c * 0.1, Y(tr.y0), c * 0.8, Y(tr.y1) - Y(tr.y0));
    }

    // dropping vulnerabilities
    for (const f of game.falling) {
      const y = Y(f.y);
      const col = this.look.sev[f.sev];
      const tg = lc.createLinearGradient(0, y - c * 3, 0, y);
      tg.addColorStop(0, rgba(col, 0));
      tg.addColorStop(1, rgba(col, 0.45));
      lc.fillStyle = tg;
      lc.fillRect(f.col * c + c * 0.15, y - c * 3, c * 0.7, c * 3);
      this.drawVuln(lc, { sev: f.sev, life: 1, max: 1 }, f.col * c, y, c, t);
    }

    // ghost and active patch
    const p = game.cur;
    if (p && game.state === 'play') {
      const color = this.look.pieces[p.type];
      if (this.opts.ghost) {
        const gy = game.ghostY();
        if (gy !== p.y) {
          for (const [cx, cy] of SHAPES[p.type][p.rot]) {
            const x = (p.x + cx) * c;
            const y = Y(gy + cy);
            lc.fillStyle = rgba(color, this.look.dark ? 0.13 : 0.2);
            lc.fillRect(x + 1, y + 1, c - 2, c - 2);
            lc.strokeStyle = rgba(color, 0.75);
            lc.lineWidth = Math.max(1, c * 0.05);
            lc.setLineDash([c * 0.18, c * 0.12]);
            lc.strokeRect(x + c * 0.08, y + c * 0.08, c * 0.84, c * 0.84);
            lc.setLineDash([]);
          }
        }
      }
      // smooth fall between rows
      const sub = still(this) ? 0 : Math.min(0.85, game.gravAcc) * (game.grounded() ? 0 : 1);
      const lockK = game.grounded() ? Math.min(1, game.lockTimer / game.diff.lock) : 0;
      if (this.q >= 2) {
        lc.globalCompositeOperation = 'lighter';
        for (const [cx, cy] of SHAPES[p.type][p.rot]) {
          const x = (p.x + cx) * c;
          const y = Y(p.y + cy + sub);
          lc.drawImage(this.glowSprite(color, c), x - c * 0.5, y - c * 0.5, c * 2, c * 2);
        }
        lc.globalCompositeOperation = 'source-over';
      }
      this.drawPiece(lc, p, p.rot, p.x * c, Y(p.y + sub), c, t);
      for (const [cx, cy] of SHAPES[p.type][p.rot]) {
        const x = (p.x + cx) * c;
        const y = Y(p.y + cy + sub);
        if (lockK > 0) {
          lc.fillStyle = `rgba(255,255,255,${lockK * 0.25})`;
          lc.fillRect(x, y, c, c);
        }
      }
    }

    // row flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.flashes.splice(i, 1);
        continue;
      }
      const k = f.life / 0.35;
      const y = Y(f.y) + (c * (1 - k)) / 2;
      const fg = lc.createLinearGradient(0, 0, W, 0);
      const col = f.reboot ? '#9ed0ff' : '#ffffff';
      fg.addColorStop(0, rgba(col, 0));
      fg.addColorStop(0.5, rgba(col, k));
      fg.addColorStop(1, rgba(col, 0));
      lc.fillStyle = fg;
      lc.fillRect(0, y, W, c * k);
    }

    // exploit spread links
    for (let i = this.links.length - 1; i >= 0; i--) {
      const l = this.links[i];
      l.life -= dt;
      if (l.life <= 0) this.links.splice(i, 1);
    }

    if (extra.paused) {
      lc.fillStyle = this.look.dark ? `rgba(0,0,0,${extra.dim ? 0.68 : 0.55})` : 'rgba(255,255,255,0.65)';
      lc.fillRect(0, 0, W, H);
    }
  }

  compositeBoard(ctx, game, dt, t) {
    const { bx, by, c } = this.L;
    const W = COLS * c;
    const H = ROWS * c;
    let sy = 1;
    let bright = 0;
    let rebootText = false;
    if (this.rebootT >= 0) {
      this.rebootT += dt;
      const r = this.rebootT;
      if (r < 0.22) {
        sy = Math.max(0.015, 1 - ease(r / 0.22));
        bright = r / 0.22;
      } else if (r < 0.8) {
        sy = 0;
        rebootText = true;
      } else if (r < 1.15) {
        const k = (r - 0.8) / 0.35;
        sy = Math.min(1, ease(k) * 1.04);
        bright = 1 - k;
      } else {
        this.rebootT = -1;
      }
    }
    if (this.sweep >= 0 && game.state !== 'clear') this.sweep = -1;
    if (this.sweep >= 0) this.sweep = Math.min(1.2, this.sweep + dt * 0.9);
    if (sy > 0) {
      const h = H * sy;
      const y = by + (H - h) / 2;
      if (this.glitch > 0 && this.q >= 2 && !this.opts.still) {
        // horizontal slices with RGB offsets
        const n = 8;
        for (let i = 0; i < n; i++) {
          const sh = this.layer.height / n;
          const off = (Math.random() - 0.5) * c * this.glitch * 1.4;
          ctx.drawImage(this.layer, 0, i * sh, this.layer.width, sh, bx + off, y + (i * h) / n, W, h / n);
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 * this.glitch;
        ctx.drawImage(this.layer, bx + c * 0.15, y, W, h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.drawImage(this.layer, bx, y, W, h);
      }
      if (bright > 0) {
        ctx.fillStyle = `rgba(220,240,255,${bright * 0.85})`;
        ctx.fillRect(bx, y, W, Math.max(2, h));
      }
    }
    if (sy < 1) {
      ctx.fillStyle = '#020306';
      ctx.fillRect(bx, by, W, (H - H * sy) / 2);
      ctx.fillRect(bx, by + H - (H - H * sy) / 2, W, (H - H * sy) / 2);
      if (sy === 0) ctx.fillRect(bx, by, W, H);
    }
    if (rebootText) {
      const r = this.rebootT;
      ctx.fillStyle = '#9ed0ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(c * 0.62)}px Orbitron, Inter, sans-serif`;
      ctx.fillText(tr('REBOOTING'), bx + W / 2, by + H / 2 - c);
      // spinner
      ctx.strokeStyle = '#9ed0ff';
      ctx.lineWidth = Math.max(2, c * 0.1);
      ctx.beginPath();
      ctx.arc(bx + W / 2, by + H / 2 + c * 0.6, c * 0.5, r * 9, r * 9 + Math.PI * 1.3);
      ctx.stroke();
      ctx.font = `${Math.round(c * 0.3)}px ui-monospace, monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(158,208,255,0.7)';
      const lines = [tr('BIOS POST ........ OK'), tr('Loading kernel .... OK'), tr('Mounting /var ..... OK'), tr('Starting services . OK')];
      const n = Math.floor(((r - 0.22) / 0.58) * lines.length) + 1;
      lines.slice(0, n).forEach((l, i) => ctx.fillText(l, bx + c * 0.6, by + H / 2 + c * (2 + i * 0.5)));
    }
    // spread tendrils
    for (const l of this.links) {
      ctx.strokeStyle = `rgba(255,60,120,${l.life})`;
      ctx.lineWidth = Math.max(2, c * 0.12);
      ctx.beginPath();
      ctx.moveTo(l.x0, l.y0);
      const mx = (l.x0 + l.x1) / 2 + (Math.random() - 0.5) * c * 0.4;
      const my = (l.y0 + l.y1) / 2 + (Math.random() - 0.5) * c * 0.4;
      ctx.quadraticCurveTo(mx, my, l.x1, l.y1);
      ctx.stroke();
    }
    if (this.over > 0 && this.overReason === 'crash') {
      ctx.fillStyle = `rgba(10,40,160,${Math.min(0.75, this.over * 0.8)})`;
      ctx.fillRect(bx, by, W, H);
    }
  }

  drawParticles(ctx, dt) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps.splice(i, 1);
        continue;
      }
      const k = p.life / p.max;
      if (p.kind === 'ring') {
        ctx.strokeStyle = rgba(p.color, k);
        ctx.lineWidth = 3 * k + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - k) + 4, 0, TAU);
        ctx.stroke();
        continue;
      }
      p.vy += (p.kind === 'confetti' ? 120 : p.kind === 'dust' ? -20 : 520) * dt;
      p.vx *= 1 - (p.kind === 'confetti' ? 2 : 0.6) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.fillStyle = p.color;
      if (p.kind === 'shard' || p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx, dt) {
    const c = this.L.c;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      const k = f.life / f.max;
      const pop = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      f.y -= c * 0.9 * dt;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = `800 ${Math.round(c * 0.5 * f.size * pop)}px Orbitron, Inter, sans-serif`;
      ctx.lineWidth = Math.max(2, c * 0.1);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      // keep the text on the board (and on screen)
      const half = ctx.measureText(f.text).width / 2 + 4;
      const lo = Math.max(half, this.L.bx - c * 0.4 + half);
      const hi = Math.min(this.w - half, this.L.bx + COLS * c + c * 0.4 - half);
      if (lo <= hi) f.x = Math.max(lo, Math.min(hi, f.x));
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ previews

  // drawMini draws a patch centred into a small canvas (hold, queue).
  drawMini(canvas, piece, t, dim = false) {
    const ctx = canvas.getContext('2d');
    const dpr = this.dpr;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!piece || !this.look) return;
    const cells = SHAPES[piece.type][0];
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const minx = Math.min(...xs);
    const maxx = Math.max(...xs);
    const miny = Math.min(...ys);
    const maxy = Math.max(...ys);
    const c = Math.floor(Math.min(w / 4.6, h / 2.8));
    const ox = (w - (maxx - minx + 1) * c) / 2 - minx * c;
    const oy = (h - (maxy - miny + 1) * c) / 2 - miny * c;
    ctx.globalAlpha = dim ? 0.4 : 1;
    this.drawPiece(ctx, piece, 0, ox, oy, c, t, dim ? 0.4 : 1);
    ctx.globalAlpha = 1;
  }
}

function still(r) {
  return r.opts.still;
}

export { rgb, rgba, mix };
