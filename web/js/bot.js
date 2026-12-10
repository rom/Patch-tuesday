// A simple patch-placing bot: it plays the attract mode behind the title
// screen and is used by the tests to play whole runs. It tries every
// rotation and column of the current patch (and the held one), scores the
// resulting board and goes for the best.

import { SHAPES } from './pieces.js';
import { COLS, TOTAL, HIDDEN } from './game.js';

const W = { height: -0.51, lines: 0.76, holes: -0.36, bump: -0.18, vuln: 0.9, reboot: -0.6, top: -2 };

function evaluate(board, rowsCleared, vulnsCleared, isReboot, rebootRows) {
  const heights = new Array(COLS).fill(0);
  let holes = 0;
  for (let x = 0; x < COLS; x++) {
    let seen = false;
    for (let y = 0; y < board.length; y++) {
      if (board[y][x]) {
        if (!seen) heights[x] = board.length - y;
        seen = true;
      } else if (seen) holes++;
    }
  }
  let agg = 0;
  let bump = 0;
  let max = 0;
  for (let x = 0; x < COLS; x++) {
    agg += heights[x];
    max = Math.max(max, heights[x]);
    if (x) bump += Math.abs(heights[x] - heights[x - 1]);
  }
  let s = W.height * agg + W.lines * rowsCleared + W.holes * holes + W.bump * bump + W.vuln * vulnsCleared;
  if (isReboot) s += W.reboot * Math.max(0, 2 - vulnsCleared) * (1 + rebootRows * 0.2);
  if (max > TOTAL - HIDDEN - 4) s += W.top * (max - (TOTAL - HIDDEN - 4));
  return s;
}

function fits(board, cells) {
  for (const [x, y] of cells) {
    if (x < 0 || x >= COLS || y >= TOTAL) return false;
    if (y >= 0 && board[y][x]) return false;
  }
  return true;
}

// simulate drops piece (type, rot) in column x and returns the score.
function simulate(board, type, rot, x, reboot) {
  const shape = SHAPES[type][rot];
  const at = (y) => shape.map(([cx, cy]) => [x + cx, y + cy]);
  let y = -2;
  if (!fits(board, at(y))) return null;
  while (fits(board, at(y + 1))) y++;
  const cells = at(y);
  const b = board.map((r) => r.slice());
  for (const [cx, cy] of cells) if (cy >= 0) b[cy][cx] = { k: 'patch' };
  const rows = new Set();
  if (reboot) for (const [, cy] of cells) if (cy >= 0) rows.add(cy);
  for (let ry = 0; ry < TOTAL; ry++) if (b[ry].every((c) => c)) rows.add(ry);
  let vulns = 0;
  for (const ry of rows) {
    for (const c of board[ry]) if (c && c.k === 'vuln') vulns += 1 + c.sev * 0.5 + (c.life < 8 ? 1 : 0);
  }
  const nb = [];
  for (let i = 0; i < rows.size; i++) nb.push(new Array(COLS).fill(null));
  for (let ry = 0; ry < TOTAL; ry++) if (!rows.has(ry)) nb.push(b[ry]);
  const fullCount = [...rows].filter((ry) => b[ry].every((c) => c)).length;
  return { y, score: evaluate(nb, fullCount, vulns, reboot, rows.size) };
}

export function plan(game) {
  const p = game.cur;
  if (!p) return null;
  let best = null;
  const tryPiece = (type, reboot, useHold) => {
    for (let rot = 0; rot < 4; rot++) {
      for (let x = -2; x < COLS; x++) {
        const r = simulate(game.board, type, rot, x, reboot);
        if (r && (!best || r.score > best.score)) best = { rot, x, score: r.score, hold: useHold };
      }
    }
  };
  tryPiece(p.type, p.reboot, false);
  if (!game.holdUsed) {
    const h = game.hold || game.queue[0];
    if (h) {
      const before = best;
      tryPiece(h.type, h.reboot, true);
      if (best !== before && best.score < before.score + 0.5) best = before;
    }
  }
  return best;
}

// Bot drives a game in real time, one step every `delay` seconds, using
// the same controls as a player.
export class Bot {
  constructor(delay = 0.07) {
    this.delay = delay;
    this.t = 0;
    this.target = null;
    this.piece = null;
  }

  update(game, dt) {
    if (!game.canAct()) {
      this.target = null;
      return;
    }
    if (game.cur !== this.piece) {
      this.piece = game.cur;
      this.target = plan(game);
      this.t = this.delay * 2;
    }
    this.t -= dt;
    if (this.t > 0 || !this.target) return;
    this.t = this.delay;
    const tg = this.target;
    const p = game.cur;
    if (tg.hold) {
      tg.hold = false;
      game.doHold();
      this.piece = game.cur;
      this.target = plan(game);
      if (this.target) this.target.hold = false;
      return;
    }
    if (p.rot !== tg.rot) {
      if (!game.rotate(1)) game.hardDrop();
      return;
    }
    if (p.x !== tg.x) {
      if (!game.move(Math.sign(tg.x - p.x))) game.hardDrop();
      return;
    }
    game.hardDrop();
  }
}

// playInstant places the current patch where the bot wants it at once
// (tests and fast simulations). It returns false when nothing was placed.
export function playInstant(game) {
  if (!game.canAct()) return false;
  let tg = plan(game);
  if (!tg) return game.hardDrop();
  if (tg.hold) {
    game.doHold();
    if (!game.canAct()) return false;
    tg = plan(game);
    if (!tg) return game.hardDrop();
  }
  const p = game.cur;
  if (game.fits(p, tg.x, p.y, tg.rot)) {
    p.x = tg.x;
    p.rot = tg.rot;
  }
  return game.hardDrop();
}
