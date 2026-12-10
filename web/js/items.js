// The hardware that falls into the rack. Every piece shape is drawn as a
// device (two variants each) in the piece's colour. drawItem draws one in
// its spawn orientation into an n×n box of cells, in cell units; the
// renderer caches it per rotation and cuts it into cells.

import { mix, rgba } from './bg.js';

export const VARIANTS = 2;

export const ITEM_NAMES = {
  I: ['Keyboard', 'Rack server'],
  O: ['Monitor', 'Laptop'],
  T: ['Desk', 'Printer'],
  S: ['Network cable', 'Mouse'],
  Z: ['Backup tapes', 'Hard disks'],
  L: ['Motherboard', 'Graphics card'],
  J: ['Desktop PC', 'Hard disk'],
};

export function itemName(piece) {
  const n = ITEM_NAMES[piece.type];
  return n ? n[(piece.v || 0) % n.length] : '';
}

// ------------------------------------------------------------ helpers

function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
  return g;
}

function box(c, x, y, w, h, r, fill, stroke, lw = 0.03) {
  rr(c, x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function circle(c, x, y, r, fill, stroke, lw = 0.03) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function pal(color) {
  return {
    base: color,
    hi: mix(color, '#ffffff', 0.4),
    lo: mix(color, '#000000', 0.45),
    dark: mix(color, '#0b0e14', 0.72),
    edge: mix(color, '#000000', 0.65),
  };
}

const METAL = ['#e4e8ee', '#b9c0ca', '#8d95a1'];
const SCREEN = ['#0d1b33', '#16305a'];
const CODE = ['#7cf2c4', '#ffd166', '#4fc3ff', '#ff7eb6', '#c3a6ff'];

// a few lines of "code" on a screen
function codeLines(c, x, y, w, h, seed) {
  const lh = h / 7;
  let s = seed;
  for (let i = 0; i < 6; i++) {
    s = (s * 9301 + 49297) % 233280;
    const indent = (s % 3) * w * 0.08;
    const len = (0.35 + ((s >> 3) % 50) / 100) * (w - indent);
    c.fillStyle = CODE[(s >> 5) % CODE.length];
    c.globalAlpha = 0.85;
    c.fillRect(x + indent, y + lh * (i + 0.6), len, lh * 0.45);
  }
  c.globalAlpha = 1;
}

function glare(c, x, y, w, h) {
  c.save();
  rr(c, x, y, w, h, 0.02);
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.08)';
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w * 0.55, y);
  c.lineTo(x + w * 0.25, y + h);
  c.lineTo(x, y + h);
  c.closePath();
  c.fill();
  c.restore();
}

// a grid of small keys inside a rectangle
function keys(c, x, y, w, h, rows, cols, color, space = true) {
  const g = w * 0.012 + 0.012;
  const kh = (h - g * (rows - 1)) / rows;
  const kw = (w - g * (cols - 1)) / cols;
  for (let r = 0; r < rows; r++) {
    const ky = y + r * (kh + g);
    if (space && r === rows - 1) {
      const n = cols;
      const sp = [1.4, 1.2, 1.2, n - 7.6, 1.2, 1.2, 1.4];
      let kx = x;
      for (const u of sp) {
        const ww = u * kw + (u - 1) * g;
        box(c, kx, ky, ww, kh, kh * 0.25, color);
        kx += ww + g;
      }
      continue;
    }
    const off = (r % 2) * kw * 0.3;
    for (let k = 0; k < cols; k++) {
      const kx = x + k * (kw + g) + off;
      if (kx + kw > x + w + 0.001) break;
      box(c, kx, ky, kw, kh, kh * 0.25, color);
    }
  }
}

// a faint tray under the piece so that the occupied cells stay readable
function backing(c, cells, color) {
  const set = new Set(cells.map(([x, y]) => x + ',' + y));
  const has = (x, y) => set.has(x + ',' + y);
  c.beginPath();
  for (const [x, y] of cells) {
    const l = has(x - 1, y) ? 0 : 0.03;
    const r = has(x + 1, y) ? 0 : 0.03;
    const t = has(x, y - 1) ? 0 : 0.03;
    const b = has(x, y + 1) ? 0 : 0.03;
    c.rect(x + l, y + t, 1 - l - r, 1 - t - b);
  }
  c.fillStyle = rgba(color, 0.17);
  c.fill();
}

// ------------------------------------------------------------ devices

function keyboard(c, p) {
  box(c, 0.05, 1.12, 3.9, 0.76, 0.12, lin(c, 0, 1.12, 0, 1.88, [p.hi, p.base, p.lo]), p.edge);
  keys(c, 0.17, 1.24, 3.4, 0.54, 4, 14, mix('#eef1f6', p.base, 0.12));
  // number block and status LEDs
  keys(c, 3.62, 1.24, 0.24, 0.54, 4, 2, mix('#eef1f6', p.base, 0.12), false);
  circle(c, 3.5, 1.18, 0.018, '#7cf2c4');
  circle(c, 3.57, 1.18, 0.018, '#7cf2c4');
}

function rackServer(c, p) {
  for (const x of [0.04, 3.78]) {
    box(c, x, 1.06, 0.18, 0.88, 0.03, lin(c, x, 0, x + 0.18, 0, METAL), '#5d6470');
    circle(c, x + 0.09, 1.22, 0.04, '#2a2f3a');
    circle(c, x + 0.09, 1.78, 0.04, '#2a2f3a');
  }
  box(c, 0.22, 1.1, 3.56, 0.8, 0.05, lin(c, 0, 1.1, 0, 1.9, [p.hi, p.base, p.lo]), p.edge);
  // drive bays
  for (let i = 0; i < 6; i++) {
    const x = 0.34 + i * 0.36;
    box(c, x, 1.2, 0.3, 0.6, 0.03, '#1b2029', '#0c0f14', 0.02);
    box(c, x + 0.04, 1.26, 0.22, 0.08, 0.02, '#4a5260');
    for (let k = 0; k < 4; k++) c.fillRect(x + 0.05, 1.42 + k * 0.07, 0.2, 0.025);
    circle(c, x + 0.23, 1.73, 0.025, i === 3 ? '#ffb020' : '#46e08a');
  }
  // vent grille
  c.fillStyle = rgba('#000000', 0.45);
  for (let y = 1.24; y < 1.8; y += 0.11) for (let x = 2.6; x < 3.35; x += 0.11) {
    c.beginPath();
    c.arc(x, y, 0.03, 0, Math.PI * 2);
    c.fill();
  }
  circle(c, 3.55, 1.5, 0.09, '#1b2029', '#4fc3ff', 0.03);
  circle(c, 3.55, 1.5, 0.03, '#4fc3ff');
}

function monitor(c, p) {
  box(c, 0.9, 1.42, 0.2, 0.34, 0.02, lin(c, 0.9, 0, 1.1, 0, METAL));
  box(c, 0.45, 1.74, 1.1, 0.18, 0.08, lin(c, 0, 1.74, 0, 1.92, [p.hi, p.lo]), p.edge);
  box(c, 0.05, 0.07, 1.9, 1.38, 0.08, lin(c, 0, 0.07, 0, 1.45, [p.base, p.lo]), p.edge);
  box(c, 0.14, 0.16, 1.72, 1.14, 0.03, lin(c, 0, 0.16, 0, 1.3, SCREEN));
  codeLines(c, 0.24, 0.22, 1.5, 1.0, 7);
  glare(c, 0.14, 0.16, 1.72, 1.14);
  circle(c, 1.8, 1.37, 0.025, '#46e08a');
}

function laptop(c, p) {
  box(c, 0.13, 0.06, 1.74, 1.24, 0.08, lin(c, 0, 0.06, 0, 1.3, [p.base, p.lo]), p.edge);
  box(c, 0.21, 0.13, 1.58, 1.08, 0.03, lin(c, 0.21, 0.13, 1.79, 1.21, ['#1f4f8f', '#5b3d9a', '#c2477d']));
  // a window and the taskbar
  box(c, 0.38, 0.28, 0.95, 0.6, 0.03, rgba('#0d1b33', 0.92));
  box(c, 0.38, 0.28, 0.95, 0.08, 0.02, rgba('#ffffff', 0.35));
  codeLines(c, 0.44, 0.38, 0.82, 0.5, 3);
  c.fillStyle = rgba('#0b0e14', 0.6);
  c.fillRect(0.21, 1.13, 1.58, 0.08);
  glare(c, 0.21, 0.13, 1.58, 1.08);
  c.fillStyle = p.edge;
  c.fillRect(0.2, 1.29, 1.6, 0.05);
  c.beginPath();
  c.moveTo(0.14, 1.33);
  c.lineTo(1.86, 1.33);
  c.lineTo(1.97, 1.92);
  c.lineTo(0.03, 1.92);
  c.closePath();
  c.fillStyle = lin(c, 0, 1.33, 0, 1.92, [p.hi, p.base]);
  c.fill();
  c.lineWidth = 0.03;
  c.strokeStyle = p.edge;
  c.stroke();
  keys(c, 0.28, 1.38, 1.44, 0.28, 3, 12, rgba('#11151c', 0.85), false);
  box(c, 0.76, 1.7, 0.48, 0.16, 0.03, rgba('#000000', 0.2), rgba('#000000', 0.3), 0.015);
}

function desk(c, p) {
  // monitor on the desk
  box(c, 1.46, 0.66, 0.08, 0.26, 0.01, lin(c, 1.46, 0, 1.54, 0, METAL));
  box(c, 1.3, 0.9, 0.4, 0.08, 0.03, '#8d95a1');
  box(c, 1.08, 0.08, 0.84, 0.6, 0.05, '#232833', '#0c0f14');
  box(c, 1.13, 0.13, 0.74, 0.5, 0.02, lin(c, 0, 0.13, 0, 0.63, SCREEN));
  codeLines(c, 1.18, 0.16, 0.64, 0.44, 11);
  // the desk
  const wood = lin(c, 0, 0.98, 0, 1.24, [p.hi, p.base]);
  box(c, 0.04, 0.98, 2.92, 0.24, 0.06, wood, p.edge);
  c.fillStyle = p.lo;
  c.fillRect(0.14, 1.22, 0.14, 0.72);
  c.fillRect(0.28, 1.66, 1.5, 0.06);
  box(c, 1.78, 1.22, 1.1, 0.72, 0.04, lin(c, 0, 1.22, 0, 1.94, [p.base, p.lo]), p.edge);
  for (const y of [1.3, 1.54, 1.76]) {
    c.strokeStyle = p.edge;
    c.lineWidth = 0.02;
    c.strokeRect(1.86, y, 0.94, 0.18);
    box(c, 2.2, y + 0.07, 0.26, 0.04, 0.02, p.hi);
  }
}

function printer(c, p) {
  box(c, 0.05, 1.02, 2.9, 0.9, 0.14, lin(c, 0, 1.02, 0, 1.92, [p.hi, p.base, p.lo]), p.edge);
  c.fillStyle = '#1b2029';
  c.fillRect(1.05, 1.02, 0.9, 0.07);
  // the page coming out
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fillRect(1.22, 0.1, 0.64, 0.98);
  c.fillStyle = '#f6f7fb';
  c.fillRect(1.18, 0.06, 0.64, 1.0);
  c.fillStyle = '#9aa3b2';
  c.fillRect(1.26, 0.14, 0.3, 0.06);
  for (let i = 0; i < 7; i++) c.fillRect(1.26, 0.28 + i * 0.1, 0.48 - (i % 3) * 0.1, 0.035);
  c.fillStyle = '#e64a6b';
  c.fillRect(1.62, 0.12, 0.12, 0.1);
  // panel and tray
  box(c, 0.22, 1.18, 0.56, 0.24, 0.03, '#9be7c4', '#2a2f3a', 0.02);
  c.fillStyle = '#1d5c45';
  c.fillRect(0.28, 1.25, 0.34, 0.035);
  c.fillRect(0.28, 1.32, 0.22, 0.035);
  circle(c, 2.3, 1.3, 0.06, '#46e08a', '#1b2029', 0.02);
  circle(c, 2.5, 1.3, 0.06, '#ffb020', '#1b2029', 0.02);
  circle(c, 2.7, 1.3, 0.06, '#d0d5dd', '#1b2029', 0.02);
  box(c, 0.32, 1.56, 2.36, 0.14, 0.04, '#1b2029');
  box(c, 0.5, 1.6, 2.0, 0.06, 0.02, '#f6f7fb');
}

function rj45(c, x, y, dir) {
  // plug pointing left (dir -1) or right (dir 1) from (x, y)
  const bx = dir < 0 ? x : x - 0.4;
  box(c, dir < 0 ? bx + 0.2 : bx, y - 0.13, 0.2, 0.26, 0.04, '#3a404c');
  box(c, dir < 0 ? bx : bx + 0.18, y - 0.15, 0.22, 0.3, 0.03, 'rgba(215,232,255,0.78)', '#7d8899', 0.02);
  c.fillStyle = '#e0b53a';
  const cx = dir < 0 ? bx + 0.03 : bx + 0.33;
  for (let i = 0; i < 4; i++) c.fillRect(cx, y - 0.11 + i * 0.065, 0.04, 0.035);
}

function cablePath(c, pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) c.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.3);
  c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}

function networkCable(c, p) {
  const pts = [[0.4, 1.5], [1.5, 1.5], [1.5, 0.5], [2.6, 0.5]];
  c.lineCap = 'round';
  cablePath(c, pts);
  c.strokeStyle = p.edge;
  c.lineWidth = 0.36;
  c.stroke();
  cablePath(c, pts);
  c.strokeStyle = lin(c, 0, 0, 3, 2, [p.hi, p.base]);
  c.lineWidth = 0.29;
  c.stroke();
  c.save();
  c.translate(-0.03, -0.03);
  cablePath(c, pts);
  c.strokeStyle = rgba('#ffffff', 0.35);
  c.lineWidth = 0.05;
  c.stroke();
  c.restore();
  // cable tag
  box(c, 1.36, 0.95, 0.28, 0.16, 0.03, '#f6f7fb', '#9aa3b2', 0.015);
  c.fillStyle = '#2a2f3a';
  c.fillRect(1.4, 1.01, 0.2, 0.03);
  rj45(c, 0.04, 1.5, -1);
  rj45(c, 2.96, 0.5, 1);
}

function mouse(c, p) {
  const pts = [[0.8, 1.5], [1.5, 1.5], [1.5, 0.5], [2.45, 0.5]];
  c.lineCap = 'round';
  cablePath(c, pts);
  c.strokeStyle = '#2a2f3a';
  c.lineWidth = 0.11;
  c.stroke();
  cablePath(c, pts);
  c.strokeStyle = rgba('#ffffff', 0.25);
  c.lineWidth = 0.025;
  c.stroke();
  // USB plug
  box(c, 2.4, 0.37, 0.2, 0.26, 0.05, '#2a2f3a');
  box(c, 2.58, 0.4, 0.36, 0.2, 0.02, lin(c, 0, 0.4, 0, 0.6, METAL), '#5d6470', 0.015);
  c.fillStyle = '#2a2f3a';
  c.fillRect(2.7, 0.45, 0.06, 0.04);
  c.fillRect(2.82, 0.45, 0.06, 0.04);
  // the mouse, pointing right
  c.beginPath();
  c.ellipse(0.47, 1.5, 0.42, 0.33, 0, 0, Math.PI * 2);
  c.fillStyle = lin(c, 0, 1.2, 0, 1.8, [p.hi, p.base, p.lo]);
  c.fill();
  c.lineWidth = 0.03;
  c.strokeStyle = p.edge;
  c.stroke();
  c.beginPath();
  c.moveTo(0.58, 1.22);
  c.quadraticCurveTo(0.5, 1.5, 0.58, 1.78);
  c.moveTo(0.58, 1.5);
  c.lineTo(0.86, 1.5);
  c.stroke();
  box(c, 0.66, 1.46, 0.14, 0.08, 0.03, '#2a2f3a');
  c.beginPath();
  c.ellipse(0.34, 1.38, 0.16, 0.07, -0.3, 0, Math.PI * 2);
  c.fillStyle = rgba('#ffffff', 0.25);
  c.fill();
}

function tape(c, x, y, p, n) {
  box(c, x, y, 1.88, 0.82, 0.07, lin(c, 0, y, 0, y + 0.82, [p.hi, p.base, p.lo]), p.edge);
  box(c, x + 0.08, y + 0.08, 1.3, 0.62, 0.04, rgba('#000000', 0.18));
  box(c, x + 0.13, y + 0.13, 1.08, 0.4, 0.03, '#f6f7fb', '#9aa3b2', 0.015);
  // barcode
  c.fillStyle = '#1b2029';
  let bx = x + 0.2;
  for (let i = 0; bx < x + 1.12; i++) {
    const w = ((i * 7 + n * 3) % 3) * 0.012 + 0.012;
    c.fillRect(bx, y + 0.18, w, 0.2);
    bx += w + 0.02;
  }
  c.font = '700 0.09px Inter, sans-serif';
  c.textBaseline = 'alphabetic';
  c.fillText(`LTO-9  ${n}`, x + 0.2, y + 0.49);
  box(c, x + 1.46, y + 0.12, 0.16, 0.12, 0.02, '#ff5a4e');
  c.fillStyle = rgba('#000000', 0.3);
  for (let i = 0; i < 6; i++) c.fillRect(x + 1.5 + i * 0.055, y + 0.4, 0.025, 0.32);
}

function tapes(c, p) {
  tape(c, 0.06, 0.09, p, 'A07');
  tape(c, 1.06, 1.09, p, 'B12');
}

function disk25(c, x, y, p) {
  box(c, x, y, 1.88, 0.82, 0.06, lin(c, x, y, x + 1.88, y + 0.82, METAL), '#5d6470');
  box(c, x + 0.08, y + 0.08, 1.1, 0.66, 0.04, lin(c, 0, y, 0, y + 0.8, [p.base, p.lo]));
  c.fillStyle = '#f6f7fb';
  c.font = '800 0.16px Orbitron, Inter, sans-serif';
  c.textBaseline = 'alphabetic';
  c.fillText('2TB', x + 0.16, y + 0.32);
  c.fillStyle = rgba('#ffffff', 0.6);
  for (let i = 0; i < 3; i++) c.fillRect(x + 0.16, y + 0.42 + i * 0.09, 0.8 - i * 0.18, 0.035);
  circle(c, x + 1.5, y + 0.41, 0.28, null, rgba('#000000', 0.25), 0.03);
  circle(c, x + 1.5, y + 0.41, 0.07, '#9aa3b2', '#5d6470', 0.02);
  for (const [sx, sy] of [[0.06, 0.06], [1.82, 0.06], [0.06, 0.76], [1.82, 0.76]]) circle(c, x + sx, y + sy, 0.025, '#5d6470');
}

function disks(c, p) {
  disk25(c, 0.06, 0.09, p);
  disk25(c, 1.06, 1.09, p);
}

function motherboard(c, p) {
  const pcb = mix(p.base, '#06140f', 0.5);
  c.beginPath();
  c.moveTo(0.05, 1.05);
  c.lineTo(2.05, 1.05);
  c.lineTo(2.05, 0.05);
  c.lineTo(2.95, 0.05);
  c.lineTo(2.95, 1.95);
  c.lineTo(0.05, 1.95);
  c.closePath();
  c.fillStyle = lin(c, 0, 0, 3, 2, [mix(pcb, '#ffffff', 0.12), pcb]);
  c.fill();
  c.lineWidth = 0.03;
  c.strokeStyle = p.edge;
  c.stroke();
  // traces
  c.strokeStyle = rgba('#e0b53a', 0.55);
  c.lineWidth = 0.02;
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const y = 1.12 + i * 0.05;
    c.moveTo(0.2, y);
    c.lineTo(1.9 - i * 0.05, y);
    c.lineTo(2.1, y - 0.2);
    c.lineTo(2.1, 0.9 - i * 0.05);
  }
  c.stroke();
  // CPU with fan
  box(c, 2.16, 0.16, 0.68, 0.68, 0.04, lin(c, 2.16, 0.16, 2.84, 0.84, METAL), '#5d6470');
  circle(c, 2.5, 0.5, 0.28, '#14171d');
  c.fillStyle = '#5d6470';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    c.beginPath();
    c.ellipse(2.5 + Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15, 0.12, 0.05, a + 0.6, 0, Math.PI * 2);
    c.fill();
  }
  circle(c, 2.5, 0.5, 0.07, p.base);
  // RAM sticks
  for (const y of [1.42, 1.6]) {
    box(c, 0.16, y, 1.7, 0.13, 0.02, '#1f6b46', '#0c2a1c', 0.015);
    c.fillStyle = '#1b2029';
    for (let k = 0; k < 7; k++) c.fillRect(0.24 + k * 0.23, y + 0.025, 0.16, 0.08);
  }
  // chipset and capacitors
  box(c, 2.24, 1.2, 0.5, 0.5, 0.03, '#2a2f3a', '#0c0f14', 0.02);
  c.fillStyle = '#4a5260';
  for (let k = 0; k < 5; k++) c.fillRect(2.28, 1.25 + k * 0.09, 0.42, 0.04);
  for (let k = 0; k < 5; k++) circle(c, 0.3 + k * 0.22, 1.85, 0.06, '#c9ced6', '#5d6470', 0.015);
  box(c, 2.2, 1.78, 0.6, 0.1, 0.02, '#1b2029');
  for (const [x, y] of [[0.14, 1.14], [2.86, 0.14], [2.86, 1.86]]) circle(c, x, y, 0.035, '#e0b53a');
}

function fan(c, x, y, r) {
  circle(c, x, y, r, '#14171d', '#2a2f3a', 0.02);
  c.fillStyle = '#4a5260';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.42, r * 0.16, a + 0.7, 0, Math.PI * 2);
    c.fill();
  }
  circle(c, x, y, r * 0.26, '#2a2f3a');
}

function graphicsCard(c, p) {
  // power cable going up
  c.fillStyle = '#e0b53a';
  c.fillRect(2.24, 0.05, 0.06, 0.75);
  c.fillStyle = '#1b2029';
  c.fillRect(2.32, 0.05, 0.06, 0.75);
  c.fillRect(2.4, 0.05, 0.06, 0.75);
  box(c, 2.16, 0.74, 0.38, 0.3, 0.03, '#1b2029');
  // bracket
  box(c, 2.68, 0.05, 0.26, 1.9, 0.03, lin(c, 2.68, 0, 2.94, 0, METAL), '#5d6470', 0.02);
  c.fillStyle = '#5d6470';
  for (let i = 0; i < 6; i++) c.fillRect(2.74, 0.15 + i * 0.12, 0.14, 0.05);
  for (let i = 0; i < 3; i++) box(c, 2.74, 1.12 + i * 0.22, 0.14, 0.14, 0.02, '#1b2029');
  // shroud and fans
  box(c, 0.05, 1.06, 2.6, 0.82, 0.12, lin(c, 0, 1.06, 0, 1.88, [p.hi, p.base, p.lo]), p.edge);
  fan(c, 0.68, 1.47, 0.33);
  fan(c, 1.84, 1.47, 0.33);
  c.fillStyle = '#1f6b46';
  c.fillRect(0.2, 1.88, 2.3, 0.07);
  c.fillStyle = '#e0b53a';
  for (let i = 0; i < 18; i++) c.fillRect(0.5 + i * 0.07, 1.9, 0.04, 0.05);
}

function desktopPC(c, p) {
  box(c, 0.07, 0.05, 0.86, 1.9, 0.07, lin(c, 0.07, 0, 0.93, 0, [p.hi, p.base, p.lo]), p.edge);
  box(c, 0.16, 0.18, 0.68, 0.16, 0.02, '#1b2029');
  c.fillStyle = '#4a5260';
  c.fillRect(0.22, 0.25, 0.4, 0.025);
  circle(c, 0.72, 0.26, 0.025, '#9aa3b2');
  box(c, 0.16, 0.4, 0.68, 0.12, 0.02, rgba('#000000', 0.3));
  circle(c, 0.5, 0.72, 0.09, '#1b2029', '#4fc3ff', 0.03);
  circle(c, 0.5, 0.72, 0.03, '#4fc3ff');
  c.fillStyle = '#1b2029';
  c.fillRect(0.24, 0.9, 0.12, 0.05);
  c.fillRect(0.42, 0.9, 0.12, 0.05);
  circle(c, 0.68, 0.92, 0.03, '#46e08a');
  c.fillStyle = rgba('#000000', 0.35);
  for (let y = 1.1; y < 1.85; y += 0.09) for (let x = 0.2; x < 0.82; x += 0.09) c.fillRect(x, y, 0.045, 0.045);
  // smartphone lying next to it
  box(c, 1.08, 1.26, 1.86, 0.64, 0.12, lin(c, 0, 1.26, 0, 1.9, [p.hi, p.lo]), p.edge);
  box(c, 1.2, 1.32, 1.62, 0.52, 0.07, lin(c, 1.2, 1.32, 2.82, 1.84, ['#1f4f8f', '#5b3d9a']));
  const app = ['#ff7eb6', '#ffd166', '#7cf2c4', '#4fc3ff', '#ff8a4c', '#c3a6ff'];
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) box(c, 1.3 + k * 0.24, 1.4 + r * 0.22, 0.16, 0.16, 0.04, app[(k + r * 2) % app.length]);
  circle(c, 1.14, 1.58, 0.025, '#1b2029');
  glare(c, 1.2, 1.32, 1.62, 0.52);
}

function hardDisk(c, p) {
  // cables plugged into the back
  c.fillStyle = lin(c, 0.26, 0, 0.48, 0, ['#e64a4a', '#a52a2a']);
  c.fillRect(0.27, 0.05, 0.2, 0.86);
  c.fillStyle = '#1b2029';
  c.fillRect(0.6, 0.05, 0.26, 0.86);
  c.fillStyle = '#e0b53a';
  c.fillRect(0.63, 0.05, 0.04, 0.86);
  c.fillStyle = '#e64a4a';
  c.fillRect(0.71, 0.05, 0.04, 0.86);
  box(c, 0.2, 0.82, 0.34, 0.24, 0.03, '#1b2029');
  box(c, 0.56, 0.82, 0.34, 0.24, 0.03, '#1b2029');
  // the 3.5" drive
  box(c, 0.05, 1.06, 2.9, 0.86, 0.06, lin(c, 0.05, 1.06, 2.95, 1.92, METAL), '#5d6470');
  circle(c, 0.58, 1.49, 0.3, null, rgba('#000000', 0.25), 0.03);
  circle(c, 0.58, 1.49, 0.09, '#9aa3b2', '#5d6470', 0.02);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    circle(c, 0.58 + Math.cos(a) * 0.17, 1.49 + Math.sin(a) * 0.17, 0.018, '#5d6470');
  }
  box(c, 1.05, 1.14, 1.78, 0.7, 0.04, lin(c, 0, 1.14, 0, 1.84, [p.base, p.lo]));
  c.fillStyle = '#f6f7fb';
  c.font = '800 0.17px Orbitron, Inter, sans-serif';
  c.textBaseline = 'alphabetic';
  c.fillText('18TB', 1.14, 1.36);
  c.fillStyle = rgba('#ffffff', 0.6);
  for (let i = 0; i < 4; i++) c.fillRect(1.14, 1.45 + i * 0.09, 1.3 - i * 0.22, 0.035);
  for (const [sx, sy] of [[0.12, 1.13], [2.88, 1.13], [0.12, 1.85], [2.88, 1.85]]) circle(c, sx, sy, 0.03, '#5d6470');
}

const DRAW = {
  I: [keyboard, rackServer],
  O: [monitor, laptop],
  T: [desk, printer],
  S: [networkCable, mouse],
  Z: [tapes, disks],
  L: [motherboard, graphicsCard],
  J: [desktopPC, hardDisk],
};

// drawItem draws a device into context c, whose origin is the top left of
// the piece's box, with s pixels per cell. cells are the piece's cells in
// the spawn orientation.
export function drawItem(c, type, v, s, color, cells) {
  const p = pal(color);
  c.save();
  c.scale(s, s);
  backing(c, cells, color);
  const fns = DRAW[type];
  if (fns) fns[(v || 0) % fns.length](c, p);
  c.restore();
}

// drawLegacy draws one cell of a zero-day row: an old beige computer.
export function drawLegacy(c, s) {
  c.save();
  c.scale(s, s);
  box(c, 0.04, 0.06, 0.92, 0.88, 0.06, lin(c, 0, 0.06, 0, 0.94, ['#e2d9bc', '#c4b994', '#9c9270']), '#6f6750');
  box(c, 0.14, 0.2, 0.72, 0.18, 0.02, '#b3a983', '#7e7559', 0.015);
  c.fillStyle = '#2a2a24';
  c.fillRect(0.2, 0.27, 0.6, 0.04);
  box(c, 0.62, 0.48, 0.2, 0.1, 0.02, '#8a8166');
  circle(c, 0.24, 0.53, 0.035, '#46e08a');
  c.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 4; i++) c.fillRect(0.16, 0.68 + i * 0.06, 0.68, 0.025);
  const stripe = ['#e64a4a', '#ff8a4c', '#ffd166', '#46e08a', '#4fc3ff'];
  stripe.forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(0.1 + i * 0.035, 0.1, 0.03, 0.06);
  });
  c.restore();
}
