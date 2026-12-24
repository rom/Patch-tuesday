// Animated, procedural backgrounds: one scene per environment (and per
// theme). Static parts are drawn once into a layer when the size or the
// scene changes; only the moving parts are drawn every frame.

import { rng } from './rng.js';
import { t as tr, lang } from './i18n.js';

export function rgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(a, b, t) {
  const x = rgb(a);
  const y = rgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const HEX = '0123456789ABCDEF';
const LOG = [
  'Installing KB5040442 (1 of 12)...', 'Configuring Windows Updates 37%', 'apt-get upgrade -y', 'Reading package lists... Done',
  'Unpacking openssl (3.0.13-0ubuntu3.4)', 'Setting up libc6:amd64', 'yum update kernel', 'Verifying signatures: OK',
  'Restarting services: sshd nginx postgresql', 'systemctl daemon-reload', 'CVE scan: 3 critical, 7 high', 'Applying hotfix to node-04',
  'Draining pod web-7f9c...', 'Rolling update 4/12 replicas', 'Snapshot vol-0a1b2c created', 'Rebooting in 60 seconds',
  'fsck /dev/sda1: clean', 'Loading initial ramdisk...', 'Starting Patch Tuesday agent', 'Change request CHG0042 approved',
  'Rollback plan: hope', 'Firmware 2.4.1 -> 2.4.7', 'Restoring service state', 'Health check passed',
];

export class Background {
  constructor() {
    this.scene = 'plain';
    this.pal = { bg0: '#05070f', bg1: '#101830', glow: '#4fc3ff', accent: '#7cf2c4', grid: '#22335a' };
    this.dark = true;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.layer = document.createElement('canvas');
    this.dirty = true;
    this.items = [];
  }

  set(scene, pal, dark) {
    if (scene === this.scene && pal === this.pal && dark === this.dark) return;
    this.scene = scene;
    this.pal = pal;
    this.dark = dark;
    this.dirty = true;
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.dirty = true;
  }

  build() {
    this.lang = lang();
    const { w, h, dpr, pal } = this;
    const L = this.layer;
    L.width = Math.max(1, Math.round(w * dpr));
    L.height = Math.max(1, Math.round(h * dpr));
    const c = L.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pal.bg0);
    g.addColorStop(0.6, pal.bg1);
    g.addColorStop(1, pal.bg0);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const rg = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.7);
    rg.addColorStop(0, rgba(pal.glow, this.dark ? 0.14 : 0.18));
    rg.addColorStop(1, rgba(pal.glow, 0));
    c.fillStyle = rg;
    c.fillRect(0, 0, w, h);
    const r = rng(1234);
    this.items = [];
    const S = Math.max(w, h);
    switch (this.scene) {
      case 'office': {
        for (let i = 0; i < 26; i++) {
          this.items.push({ x: r() * w, y: r() * h, s: 20 + r() * 90, v: 4 + r() * 12, a: 0.04 + r() * 0.08, c: r() < 0.5 ? pal.glow : pal.accent, win: r() < 0.35, ph: r() * 6 });
        }
        break;
      }
      case 'circuit': {
        const step = Math.max(26, S / 48);
        c.lineWidth = Math.max(1.2, step * 0.08);
        c.lineCap = 'round';
        for (let i = 0; i < 70; i++) {
          let x = Math.round((r() * w) / step) * step;
          let y = Math.round((r() * h) / step) * step;
          const pts = [[x, y]];
          let dir = r.int(0, 3);
          for (let k = 0; k < 6 + r.int(0, 8); k++) {
            const len = step * r.int(1, 4);
            if (r() < 0.4) dir = (dir + (r() < 0.5 ? 1 : 3)) % 4;
            x += [len, 0, -len, 0][dir];
            y += [0, len, 0, -len][dir];
            pts.push([x, y]);
          }
          c.strokeStyle = rgba(pal.grid, 0.7);
          c.beginPath();
          pts.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py)));
          c.stroke();
          c.fillStyle = rgba(pal.grid, 0.9);
          for (const [px, py] of [pts[0], pts[pts.length - 1]]) {
            c.beginPath();
            c.arc(px, py, step * 0.16, 0, Math.PI * 2);
            c.fill();
          }
          let len = 0;
          for (let j = 1; j < pts.length; j++) len += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
          this.items.push({ pts, len, p: r(), v: 40 + r() * 90, c: r() < 0.5 ? pal.glow : pal.accent });
        }
        break;
      }
      case 'racks': {
        // three rows of racks, back to front
        for (let row = 0; row < 3; row++) {
          const scale = [0.45, 0.7, 1][row];
          const rh = h * 0.62 * scale;
          const rw = rh * 0.32;
          const top = h * 0.5 - rh * 0.45 + row * h * 0.06;
          const dim = [0.35, 0.55, 0.8][row];
          for (let x = -rw * r(); x < w + rw; x += rw * 1.08) {
            const cg = c.createLinearGradient(x, 0, x + rw, 0);
            cg.addColorStop(0, `rgba(10,14,24,${dim})`);
            cg.addColorStop(0.5, `rgba(26,32,48,${dim})`);
            cg.addColorStop(1, `rgba(8,10,18,${dim})`);
            c.fillStyle = cg;
            c.fillRect(x, top, rw, rh);
            c.strokeStyle = rgba(pal.grid, 0.35 * dim);
            c.lineWidth = 1;
            c.strokeRect(x + 0.5, top + 0.5, rw - 1, rh - 1);
            const units = 14;
            for (let u = 1; u < units; u++) {
              const yy = top + (rh * u) / units;
              c.fillStyle = `rgba(0,0,0,${0.35 * dim})`;
              c.fillRect(x + rw * 0.06, yy - 1, rw * 0.88, 2);
              if (r() < 0.8) {
                for (let k = 0; k < 3; k++) {
                  this.items.push({ x: x + rw * (0.12 + k * 0.08), y: yy - (rh / units) * 0.5, s: Math.max(1.2, 2.2 * scale), ph: r() * 10, f: 0.5 + r() * 4,
                    c: r() < 0.7 ? '#3fff7a' : r() < 0.6 ? pal.glow : '#ffb02e', a: dim });
                }
              }
            }
          }
          // floor reflection haze between rows
          const fg = c.createLinearGradient(0, top + rh * 0.7, 0, top + rh * 1.1);
          fg.addColorStop(0, rgba(pal.bg1, 0));
          fg.addColorStop(1, rgba(pal.bg0, 0.9));
          c.fillStyle = fg;
          c.fillRect(0, top + rh * 0.7, w, rh * 0.4);
        }
        break;
      }
      case 'network': {
        const n = Math.round(30 + (w * h) / 40000);
        const nodes = [];
        for (let i = 0; i < n; i++) nodes.push({ x: r() * w, y: r() * h, s: 1.5 + r() * 3, ph: r() * 6 });
        const links = [];
        for (const a of nodes) {
          const near = nodes.filter((b) => b !== a).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, 3);
          for (const b of near) links.push([a, b]);
        }
        c.lineWidth = 1;
        for (const [a, b] of links) {
          c.strokeStyle = rgba(pal.grid, 0.55);
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
        this.items = { nodes, links, packets: [] };
        for (let i = 0; i < 40; i++) this.items.packets.push({ l: r.int(0, links.length - 1), p: r(), v: 0.15 + r() * 0.5, c: r() < 0.5 ? pal.glow : pal.accent });
        break;
      }
      case 'hexrain': {
        const fs = Math.max(12, Math.min(22, w / 60));
        for (let x = 0; x < w; x += fs * 1.1) this.items.push({ x, y: r() * h, v: fs * (3 + r() * 6), fs, len: 8 + r.int(0, 16), seed: r.int(0, 1e6) });
        break;
      }
      case 'cloud': {
        for (let i = 0; i < 18; i++) {
          this.items.push({ x: r() * w, y: h * (0.1 + r() * 0.8), s: 80 + r() * 220, v: 4 + r() * 14, a: 0.05 + r() * 0.07, layer: r() });
        }
        for (let i = 0; i < 30; i++) this.items.push({ stream: true, x: r() * w, y: r() * h, v: 30 + r() * 80, l: 20 + r() * 60, c: r() < 0.5 ? pal.glow : pal.accent });
        break;
      }
      case 'grid': {
        // synthwave sun
        const cx = w / 2;
        const cy = h * 0.52;
        const R = Math.min(w, h) * 0.22;
        const sg = c.createLinearGradient(0, cy - R, 0, cy + R);
        sg.addColorStop(0, '#ffe14d');
        sg.addColorStop(0.5, '#ff6a3d');
        sg.addColorStop(1, '#ff3fd0');
        c.save();
        c.beginPath();
        c.arc(cx, cy, R, Math.PI, 0);
        c.clip();
        c.fillStyle = sg;
        c.fillRect(cx - R, cy - R, R * 2, R);
        c.fillStyle = pal.bg1;
        for (let i = 0; i < 7; i++) {
          const yy = cy - R * 0.08 - i * R * 0.12;
          c.fillRect(cx - R, yy, R * 2, R * 0.02 + (6 - i) * R * 0.008);
        }
        c.restore();
        for (let i = 0; i < 120; i++) {
          c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.6})`;
          c.fillRect(r() * w, r() * h * 0.5, 1.2, 1.2);
        }
        break;
      }
      case 'terminal': {
        const fs = Math.max(11, Math.min(18, h / 50));
        this.items = { fs, lines: [], t: 0, r };
        for (let i = 0; i < Math.ceil(h / (fs * 1.4)) + 2; i++) this.items.lines.push(r.pick(LOG));
        break;
      }
      case 'bsod': {
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.font = `${Math.round(Math.min(w, h) * 0.3)}px Inter, system-ui, sans-serif`;
        c.textBaseline = 'top';
        c.fillText(':(', w * 0.06, h * 0.05);
        c.font = `${Math.round(Math.min(w, h) * 0.03)}px Inter, system-ui, sans-serif`;
        c.fillText(tr('Your server ran into a problem and needs to restart.'), w * 0.06, h * 0.45);
        c.fillText(tr('We\'re just collecting some error info, and then we\'ll restart for you.'), w * 0.06, h * 0.5);
        this.items = { pct: 0 };
        break;
      }
      default:
        break;
    }
    this.dirty = false;
  }

  draw(ctx, t, dt, q = 2, still = false) {
    if (this.dirty || this.lang !== lang()) this.build();
    const { w, h, pal } = this;
    ctx.drawImage(this.layer, 0, 0, w, h);
    if (still) t = 10;
    const it = this.items;
    switch (this.scene) {
      case 'office':
        for (const o of it) {
          const y = (((o.y - t * o.v) % (h + 200)) + h + 200) % (h + 200) - 100;
          const x = o.x + Math.sin(t * 0.2 + o.ph) * 20;
          if (o.win) {
            ctx.fillStyle = rgba(o.c, o.a * 0.7);
            ctx.fillRect(x, y, o.s * 1.5, o.s);
            ctx.fillStyle = rgba(o.c, o.a * 1.4);
            ctx.fillRect(x, y, o.s * 1.5, o.s * 0.14);
          } else {
            const g = ctx.createRadialGradient(x, y, 0, x, y, o.s);
            g.addColorStop(0, rgba(o.c, o.a * 1.6));
            g.addColorStop(1, rgba(o.c, 0));
            ctx.fillStyle = g;
            ctx.fillRect(x - o.s, y - o.s, o.s * 2, o.s * 2);
          }
        }
        break;
      case 'circuit':
        ctx.globalCompositeOperation = 'lighter';
        for (const p of it) {
          const d = ((p.p * p.len + t * p.v) % p.len);
          let acc = 0;
          for (let j = 1; j < p.pts.length; j++) {
            const [ax, ay] = p.pts[j - 1];
            const [bx, by] = p.pts[j];
            const l = Math.hypot(bx - ax, by - ay);
            if (acc + l >= d) {
              const k = (d - acc) / l;
              const x = ax + (bx - ax) * k;
              const y = ay + (by - ay) * k;
              const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
              g.addColorStop(0, rgba(p.c, 0.9));
              g.addColorStop(1, rgba(p.c, 0));
              ctx.fillStyle = g;
              ctx.fillRect(x - 9, y - 9, 18, 18);
              break;
            }
            acc += l;
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      case 'racks':
        for (const l of it) {
          const on = Math.sin(t * l.f + l.ph) > -0.2 || still;
          if (!on) continue;
          ctx.fillStyle = l.c;
          ctx.globalAlpha = l.a;
          ctx.fillRect(l.x, l.y, l.s, l.s);
        }
        ctx.globalAlpha = 1;
        break;
      case 'network': {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of it.packets) {
          if (!still) p.p += p.v * dt;
          if (p.p > 1) {
            p.p = 0;
            p.l = Math.floor(Math.random() * it.links.length);
          }
          const [a, b] = it.links[p.l];
          const x = a.x + (b.x - a.x) * p.p;
          const y = a.y + (b.y - a.y) * p.p;
          ctx.fillStyle = rgba(p.c, 0.9);
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
        for (const n of it.nodes) {
          ctx.fillStyle = rgba(pal.glow, 0.35 + 0.25 * Math.sin(t * 1.5 + n.ph));
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'hexrain': {
        const step = q >= 2 ? 1 : 2;
        for (let i = 0; i < it.length; i += step) {
          const col = it[i];
          if (!still) col.y += col.v * dt;
          if (col.y - col.len * col.fs > h) col.y = -Math.random() * h * 0.5;
          ctx.font = `${col.fs}px ui-monospace, monospace`;
          for (let k = 0; k < col.len; k++) {
            const y = col.y - k * col.fs;
            if (y < -col.fs || y > h + col.fs) continue;
            const ch = HEX[(col.seed + k * 7 + Math.floor(t * 6 + k)) & 15];
            ctx.fillStyle = k === 0 ? rgba(pal.accent, 0.55) : rgba(pal.glow, 0.32 * (1 - k / col.len));
            ctx.fillText(ch, col.x, y);
          }
        }
        break;
      }
      case 'cloud':
        for (const o of it) {
          if (o.stream) {
            const y = (((o.y - t * o.v) % (h + 100)) + h + 100) % (h + 100) - 50;
            const g = ctx.createLinearGradient(0, y, 0, y + o.l);
            g.addColorStop(0, rgba(o.c, 0.5));
            g.addColorStop(1, rgba(o.c, 0));
            ctx.fillStyle = g;
            ctx.fillRect(o.x, y, 1.5, o.l);
            continue;
          }
          const x = (((o.x + t * o.v) % (w + o.s * 3)) + w + o.s * 3) % (w + o.s * 3) - o.s * 1.5;
          const g = ctx.createRadialGradient(x, o.y, 0, x, o.y, o.s);
          const col = this.dark ? '#b8c8ff' : '#ffffff';
          g.addColorStop(0, rgba(col, o.a * (this.dark ? 1 : 3)));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.fillRect(x - o.s, o.y - o.s * 0.6, o.s * 2, o.s * 1.2);
        }
        break;
      case 'grid': {
        const hy = h * 0.52;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, hy, w, h - hy);
        ctx.clip();
        const fg = ctx.createLinearGradient(0, hy, 0, h);
        fg.addColorStop(0, rgba(pal.bg0, 1));
        fg.addColorStop(1, rgba(pal.bg1, 1));
        ctx.fillStyle = fg;
        ctx.fillRect(0, hy, w, h - hy);
        ctx.strokeStyle = rgba(pal.grid, 0.65);
        ctx.lineWidth = 1.2;
        const cx = w / 2;
        for (let i = -24; i <= 24; i++) {
          ctx.beginPath();
          ctx.moveTo(cx + i * 6, hy);
          ctx.lineTo(cx + i * w * 0.12, h);
          ctx.stroke();
        }
        const ph = (t * 0.6) % 1;
        for (let i = 0; i < 18; i++) {
          const z = (i + ph) / 18;
          const y = hy + (h - hy) * z * z;
          ctx.globalAlpha = z;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        break;
      }
      case 'terminal': {
        const { fs, lines } = it;
        if (!still) it.t += dt;
        const lh = fs * 1.4;
        while (it.t > 0.35) {
          it.t -= 0.35;
          lines.shift();
          lines.push(it.r.pick(LOG));
        }
        ctx.font = `${fs}px ui-monospace, monospace`;
        const off = (it.t / 0.35) * lh;
        for (let i = 0; i < lines.length; i++) {
          ctx.fillStyle = rgba(pal.glow, 0.16 + (i / lines.length) * 0.16);
          ctx.fillText(lines[i], w * 0.04, i * lh - off + lh);
        }
        break;
      }
      case 'bsod': {
        if (!still) it.pct = Math.min(100, it.pct + dt * 3);
        if (it.pct >= 100) it.pct = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.font = `${Math.round(Math.min(w, h) * 0.03)}px Inter, system-ui, sans-serif`;
        ctx.fillText(tr('{n}% complete', { n: Math.floor(it.pct) }), w * 0.06, h * 0.58);
        break;
      }
      default:
        break;
    }
  }
}
