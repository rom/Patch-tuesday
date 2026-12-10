// Patch Tuesday: the simulation. It knows nothing about the DOM, the
// canvas or audio, so that it runs the same in the browser, in the attract
// mode bot and in the Node tests. Things that happen are reported in
// game.events (drained by the caller every frame).
//
// The board has COLS columns and ROWS visible rows plus HIDDEN rows above
// them where patches spawn. Row 0 is the top. A cell is null or one of
//   { k: 'patch', t: 'T', reboot: false, v, rot, bx, by }
//     (v: which device the piece is drawn as; rot, bx, by: the cell's
//     place in the piece, so the device can be drawn cut into cells)
//   { k: 'vuln', sev: 0..3, id: 'CVE-2026-1234', life, max, exploited }
//   { k: 'legacy' }                                  (zero-day rows)

import { rng } from './rng.js';
import { SHAPES, Bag, kicks, spawnX } from './pieces.js';
import { level as levelDef, LEVEL_COUNT, SEVERITIES } from './levels.js';
import { difficulty as diffDef } from './difficulty.js';

export const COLS = 10;
export const ROWS = 20;
export const HIDDEN = 2;
export const TOTAL = ROWS + HIDDEN;

const LINE_POINTS = [0, 100, 300, 500, 800];
const REBOOT_ROW_POINTS = 40;
const LOCK_RESETS = 15;
const VULN_FALL = 26; // rows per second
const REBOOT_FREEZE = 1.15;
const BASE_REBOOT_COST = 0.12; // percent of uptime per reboot
const EMERGENCY_WINDOW = 40;

export class Game {
  // opts: level, diff (id or object), seed, score, patience, cfg
  // ({windowScale, patienceScale, rebootChance}), year
  constructor(opts = {}) {
    this.diff = typeof opts.diff === 'string' || !opts.diff ? diffDef(opts.diff) : opts.diff;
    this.cfg = { windowScale: 1, patienceScale: 1, rebootChance: 1, ...(opts.cfg || {}) };
    this.year = opts.year || 2026;
    this.seed = (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    this.r = rng(this.seed);
    this.bag = new Bag(this.r);
    this.events = [];
    this.score = opts.score || 0;
    this.patience = opts.patience ?? 100;
    this.lines = 0;
    this.patchedTotal = 0;
    this.reboots = 0;
    this.exploits = 0;
    this.uptimes = [];
    this.time = 0;
    this.startLevel = opts.level || 1;
    this.state = 'play'; // play | clear | over | won
    this.reason = '';
    this.nextId = 1000 + this.r.int(0, 8000);
    this.startLevelN(this.startLevel);
  }

  // ---------------------------------------------------------------- levels

  startLevelN(n) {
    this.levelN = n;
    this.lv = levelDef(n);
    this.board = [];
    for (let y = 0; y < TOTAL; y++) this.board.push(new Array(COLS).fill(null));
    this.windowMax = Math.round(this.lv.window * this.diff.window * this.cfg.windowScale);
    this.window = this.windowMax;
    this.emergencies = 0;
    this.target = this.lv.target;
    this.patched = 0;
    this.uptime = 100;
    this.sla = this.lv.sla;
    this.levelTime = 0;
    this.combo = -1;
    this.incoming = []; // announced vulnerabilities: { col, sev, id, t }
    this.falling = []; // dropping vulnerabilities: { col, y, sev, id }
    this.vulnTimer = 2.5;
    this.zeroDayTimer = this.lv.zeroDay ? this.lv.zeroDay * 0.6 : 0;
    this.zeroDayWarn = 0;
    this.freeze = 0;
    this.hold = null;
    this.holdUsed = false;
    this.queue = [];
    this.lastReboot = true; // no reboot patch as the very first piece
    this.fillQueue();
    this.cur = null;
    this.softDropping = false;
    this.state = 'play';
    this.levelStats = { lines: 0, patched: 0, reboots: 0, exploits: 0, score0: this.score };
    this.spawn();
    this.emit('level', { n, lv: this.lv });
  }

  // nextLevel moves on after a cleared level; it returns false after the
  // last one.
  nextLevel() {
    if (this.state !== 'clear') return false;
    if (this.levelN >= LEVEL_COUNT) {
      this.state = 'won';
      this.emit('victory', {});
      return false;
    }
    this.patience = Math.min(100, this.patience + 25);
    this.startLevelN(this.levelN + 1);
    return true;
  }

  // ---------------------------------------------------------------- helpers

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  add(points) {
    const p = Math.round(points * this.diff.score);
    this.score += p;
    return p;
  }

  calm(v) {
    this.patience = Math.min(100, this.patience + v);
  }

  anger(v) {
    if (this.state !== 'play' && this.state !== 'clear') return;
    this.patience = Math.max(0, this.patience - v);
  }

  cellsOf(p, x = p.x, y = p.y, rot = p.rot) {
    return SHAPES[p.type][rot].map(([cx, cy]) => [x + cx, y + cy]);
  }

  fits(p, x = p.x, y = p.y, rot = p.rot) {
    for (const [cx, cy] of this.cellsOf(p, x, y, rot)) {
      if (cx < 0 || cx >= COLS || cy >= TOTAL) return false;
      if (cy >= 0 && this.board[cy][cx]) return false;
    }
    return true;
  }

  fillQueue() {
    const chance = this.lv.reboot * this.cfg.rebootChance;
    while (this.queue.length < 6) {
      const t = this.bag.next();
      const reboot = !this.lastReboot && this.r() < chance;
      this.lastReboot = reboot;
      this.queue.push({ type: t, reboot, v: this.r.int(0, 1) });
    }
  }

  spawn(from = null) {
    const nx = from || this.queue.shift();
    this.fillQueue();
    const p = { type: nx.type, reboot: nx.reboot, v: nx.v || 0, rot: 0, x: spawnX(nx.type, COLS), y: nx.type === 'I' ? 0 : 0 };
    // drop into view at once when there is room (as in the guideline)
    if (this.fits(p, p.x, p.y + 1)) p.y += 1;
    this.cur = p;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.gravAcc = 0;
    this.lowest = p.y;
    if (!this.fits(p)) {
      this.cur = null;
      this.gameOver('crash');
      return false;
    }
    this.emit('spawn', { piece: p });
    return true;
  }

  grounded() {
    return this.cur && !this.fits(this.cur, this.cur.x, this.cur.y + 1);
  }

  ghostY() {
    const p = this.cur;
    if (!p) return 0;
    let y = p.y;
    while (this.fits(p, p.x, y + 1)) y++;
    return y;
  }

  canAct() {
    return this.state === 'play' && this.cur && this.freeze <= 0;
  }

  touchLock() {
    if (this.grounded() && this.lockResets < LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  }

  // ---------------------------------------------------------------- controls

  move(dx) {
    if (!this.canAct()) return false;
    const p = this.cur;
    if (!this.fits(p, p.x + dx, p.y)) return false;
    p.x += dx;
    this.touchLock();
    this.emit('move', { dx });
    return true;
  }

  rotate(dir) {
    if (!this.canAct()) return false;
    const p = this.cur;
    const to = (p.rot + (dir > 0 ? 1 : 3)) % 4;
    for (const [kx, ky] of kicks(p.type, p.rot, to)) {
      if (this.fits(p, p.x + kx, p.y + ky, to)) {
        p.x += kx;
        p.y += ky;
        p.rot = to;
        this.touchLock();
        this.emit('rotate', { dir });
        return true;
      }
    }
    return false;
  }

  setSoftDrop(on) {
    this.softDropping = !!on;
  }

  hardDrop() {
    if (!this.canAct()) return false;
    const p = this.cur;
    const y0 = p.y;
    const gy = this.ghostY();
    const dist = gy - y0;
    p.y = gy;
    this.add(dist * 2);
    this.emit('harddrop', { dist, cells: this.cellsOf(p), from: y0, piece: { type: p.type } });
    this.lock();
    return true;
  }

  doHold() {
    if (!this.canAct() || this.holdUsed) return false;
    const p = this.cur;
    const keep = { type: p.type, reboot: p.reboot, v: p.v };
    const from = this.hold;
    this.hold = keep;
    this.holdUsed = true;
    this.emit('hold', { piece: keep });
    if (from) this.spawn(from);
    else this.spawn();
    return true;
  }

  // ---------------------------------------------------------------- update

  update(dt) {
    if (this.state === 'over' || this.state === 'won') return;
    dt = Math.min(dt, 0.1);
    if (this.state === 'clear') return;
    this.time += dt;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.levelTime += dt;
    this.updatePatience(dt);
    if (this.state !== 'play') return;
    this.updateWindow(dt);
    if (this.state !== 'play') return;
    this.updateVulns(dt);
    if (this.state !== 'play') return;
    this.updateZeroDay(dt);
    if (this.state !== 'play') return;
    this.updateGravity(dt);
  }

  // counts of vulnerabilities on the board by severity, and exploited ones
  vulnCounts() {
    const c = [0, 0, 0, 0];
    let exploited = 0;
    for (const row of this.board) {
      for (const cell of row) {
        if (cell && cell.k === 'vuln') {
          c[cell.sev]++;
          if (cell.exploited) exploited++;
        }
      }
    }
    return { bySev: c, exploited, total: c[0] + c[1] + c[2] + c[3] };
  }

  // vulnList returns the vulnerabilities on the board, most urgent first.
  vulnList() {
    const out = [];
    for (let y = 0; y < TOTAL; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = this.board[y][x];
        if (c && c.k === 'vuln') out.push({ x, y, ...c });
      }
    }
    out.sort((a, b) => a.life - b.life);
    return out;
  }

  drainRate() {
    const v = this.vulnCounts();
    let k = 1 + 0.18 * v.bySev[3] + 0.06 * v.bySev[2] + 0.1 * v.exploited;
    if (this.uptime < this.sla) k *= 1.5;
    return this.lv.drain * this.diff.patience * this.cfg.patienceScale * k;
  }

  updatePatience(dt) {
    const before = this.patience;
    this.patience = Math.max(0, this.patience - this.drainRate() * dt);
    for (const mark of [50, 25, 10]) {
      if (before > mark && this.patience <= mark) this.emit('patience', { mark });
    }
    if (this.patience <= 0) this.gameOver('fired');
  }

  updateWindow(dt) {
    const before = this.window;
    this.window -= dt;
    if (before > 10 && this.window <= 10) this.emit('windowlow', {});
    if (this.window <= 0) {
      this.emergencies++;
      this.anger(15 + 10 * this.emergencies);
      this.window = Math.round(EMERGENCY_WINDOW * this.diff.window * this.cfg.windowScale);
      this.windowMax = this.window;
      this.emit('windowmissed', { emergencies: this.emergencies });
      if (this.patience <= 0) this.gameOver('fired');
    }
  }

  newCve() {
    this.nextId += this.r.int(1, 97);
    return `CVE-${this.year}-${this.nextId}`;
  }

  // landRow returns the row a vulnerability dropping in column col comes
  // to rest in (-1 when the column is full).
  landRow(col) {
    let y = 0;
    while (y < TOTAL && !this.board[y][col]) y++;
    return y - 1;
  }

  updateVulns(dt) {
    const lv = this.lv;
    // schedule
    this.vulnTimer -= dt;
    if (this.vulnTimer <= 0) {
      const v = this.vulnCounts();
      const crowd = v.total > 10 ? 1.8 : 1;
      this.vulnTimer = (lv.every * (0.65 + 0.7 * this.r()) * crowd) / this.diff.vulns;
      this.announce();
    }
    // announced -> dropping
    for (const a of this.incoming) a.t -= dt;
    while (this.incoming.length && this.incoming[0].t <= 0) {
      const a = this.incoming.shift();
      this.falling.push({ col: a.col, y: -1.5, sev: a.sev, id: a.id });
      this.emit('vulndrop', { col: a.col, sev: a.sev });
    }
    // dropping -> landed
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      const land = this.landRow(f.col);
      let stop = land;
      // rest on top of the active patch when it is in the way
      if (this.cur) {
        for (const [cx, cy] of this.cellsOf(this.cur)) {
          if (cx === f.col && cy - 1 < stop && cy > f.y - 0.01) stop = Math.min(stop, cy - 1);
        }
      }
      f.y = Math.min(f.y + VULN_FALL * dt, stop);
      if (f.y >= land && stop === land) {
        this.falling.splice(i, 1);
        if (land < 0) {
          // nowhere to land: the finding goes straight to production
          this.exploits++;
          this.levelStats.exploits++;
          this.anger(SEVERITIES[f.sev].anger);
          this.emit('exploit', { x: f.col, y: 0, sev: f.sev, id: f.id, overflow: true });
          if (this.patience <= 0) {
            this.gameOver('fired');
            return;
          }
          continue;
        }
        const life = this.vulnLife(f.sev);
        this.board[land][f.col] = { k: 'vuln', sev: f.sev, id: f.id, life, max: life, exploited: false };
        this.emit('vulnland', { x: f.col, y: land, sev: f.sev, id: f.id });
      }
    }
    // exploit timers
    for (let y = 0; y < TOTAL; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = this.board[y][x];
        if (!c || c.k !== 'vuln') continue;
        c.life -= dt;
        if (c.life <= 0) this.exploit(x, y, c);
        if (this.state !== 'play') return;
      }
    }
  }

  vulnLife(sev) {
    return SEVERITIES[sev].life * this.lv.exploit * this.diff.exploit;
  }

  announce() {
    const busy = new Set([...this.incoming.map((a) => a.col), ...this.falling.map((f) => f.col)]);
    const cols = [];
    for (let c = 0; c < COLS; c++) if (!busy.has(c)) cols.push(c);
    if (!cols.length) return;
    // prefer columns that are not already towering
    const w = cols.map((c) => 1 + Math.max(0, this.landRow(c) - HIDDEN) / 4);
    const col = cols[this.r.weighted(w)];
    const sev = this.r.weighted(this.lv.sev);
    const a = { col, sev, id: this.newCve(), t: this.diff.warn, max: this.diff.warn };
    this.incoming.push(a);
    this.incoming.sort((p, q) => p.t - q.t);
    this.emit('vulnwarn', { col, sev, id: a.id });
  }

  exploit(x, y, c) {
    this.exploits++;
    this.levelStats.exploits++;
    c.exploited = true;
    c.life = c.max * 0.8;
    this.anger(SEVERITIES[c.sev].anger * (this.levelN >= 10 ? 1.4 : 1));
    // lateral movement: a neighbouring patch becomes vulnerable too
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [x + dx, y + dy])
      .filter(([nx, ny]) => nx >= 0 && nx < COLS && ny >= 0 && ny < TOTAL && this.board[ny][nx] && this.board[ny][nx].k !== 'vuln');
    let spread = null;
    if (nb.length) {
      const [nx, ny] = this.r.pick(nb);
      const sev = Math.max(0, c.sev - (this.r() < 0.5 ? 1 : 0));
      const life = this.vulnLife(sev);
      this.board[ny][nx] = { k: 'vuln', sev, id: this.newCve(), life, max: life, exploited: false };
      spread = { x: nx, y: ny, sev };
    }
    this.emit('exploit', { x, y, sev: c.sev, id: c.id, spread });
    if (this.patience <= 0) this.gameOver('fired');
  }

  updateZeroDay(dt) {
    if (!this.lv.zeroDay) return;
    if (this.zeroDayWarn > 0) {
      this.zeroDayWarn -= dt;
      if (this.zeroDayWarn <= 0) this.pushZeroDay();
      return;
    }
    this.zeroDayTimer -= dt;
    if (this.zeroDayTimer <= 0) {
      this.zeroDayTimer = this.lv.zeroDay * (0.8 + 0.4 * this.r()) / this.diff.vulns;
      this.zeroDayWarn = 2.5;
      this.emit('zerodaywarn', {});
    }
  }

  pushZeroDay() {
    // the top row falls off: anything in it means the stack overflowed
    if (this.board[0].some((c) => c)) {
      this.gameOver('crash');
      return;
    }
    this.board.shift();
    const gap = this.r.int(0, COLS - 1);
    let vx = this.r.int(0, COLS - 2);
    if (vx >= gap) vx++;
    const row = [];
    for (let x = 0; x < COLS; x++) {
      if (x === gap) row.push(null);
      else if (x === vx) {
        const life = this.vulnLife(3);
        row.push({ k: 'vuln', sev: 3, id: this.newCve(), life, max: life, exploited: false });
      } else row.push({ k: 'legacy' });
    }
    this.board.push(row);
    for (const f of this.falling) f.y -= 1;
    if (this.cur && !this.fits(this.cur)) {
      if (this.fits(this.cur, this.cur.x, this.cur.y - 1)) this.cur.y -= 1;
      else {
        this.gameOver('crash');
        return;
      }
    }
    this.emit('zeroday', { gap, vx });
  }

  updateGravity(dt) {
    const p = this.cur;
    if (!p) return;
    let g = this.lv.gravity * this.diff.gravity;
    if (this.softDropping) g = Math.max(g * 20, 24);
    this.gravAcc += g * dt;
    while (this.gravAcc >= 1) {
      this.gravAcc -= 1;
      if (this.fits(p, p.x, p.y + 1)) {
        p.y++;
        if (this.softDropping) this.add(1);
        if (p.y > this.lowest) {
          this.lowest = p.y;
          this.lockResets = 0;
        }
      } else {
        this.gravAcc = 0;
        break;
      }
    }
    if (this.grounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= this.diff.lock || this.lockResets >= LOCK_RESETS && this.lockTimer >= this.diff.lock * 0.3) this.lock();
    } else this.lockTimer = 0;
  }

  // ---------------------------------------------------------------- locking

  lock() {
    const p = this.cur;
    if (!p) return;
    const cells = this.cellsOf(p);
    const shape = SHAPES[p.type][p.rot];
    let above = true;
    for (let i = 0; i < cells.length; i++) {
      const [x, y] = cells[i];
      if (y >= 0) this.board[y][x] = { k: 'patch', t: p.type, reboot: p.reboot, v: p.v || 0, rot: p.rot, bx: shape[i][0], by: shape[i][1] };
      if (y >= HIDDEN) above = false;
    }
    this.cur = null;
    this.holdUsed = false;
    this.emit('lock', { cells, piece: { type: p.type, reboot: p.reboot, v: p.v } });
    if (above) {
      // locked entirely above the visible board: the system is down
      this.gameOver('crash');
      return;
    }
    let rebootRows = [];
    if (p.reboot) rebootRows = [...new Set(cells.map(([, y]) => y))].filter((y) => y >= 0);
    const full = [];
    for (let y = 0; y < TOTAL; y++) {
      if (!rebootRows.includes(y) && this.board[y].every((c) => c)) full.push(y);
    }
    const rows = [...new Set([...rebootRows, ...full])].sort((a, b) => a - b);
    if (rows.length) this.clearRows(rows, full, rebootRows);
    else this.combo = -1;
    if (this.state !== 'play') return;
    if (this.patched >= this.target) {
      this.levelClear();
      return;
    }
    this.spawn();
  }

  clearRows(rows, full, rebootRows) {
    const lv = this.levelN;
    // what is in the rows
    const vulns = [];
    let legacy = 0;
    for (const y of rows) {
      for (let x = 0; x < COLS; x++) {
        const c = this.board[y][x];
        if (c && c.k === 'vuln') vulns.push({ x, y, sev: c.sev, id: c.id, exploited: c.exploited });
        if (c && c.k === 'legacy') legacy++;
      }
    }
    const cleared = rows.map((y) => this.board[y]);
    // remove rows and work out where the rest moved
    const keep = [];
    for (let y = 0; y < TOTAL; y++) if (!rows.includes(y)) keep.push(y);
    const shift = new Array(TOTAL).fill(0); // new row -> old row
    const nb = [];
    for (let i = 0; i < rows.length; i++) nb.push(new Array(COLS).fill(null));
    for (const y of keep) nb.push(this.board[y]);
    for (let i = 0; i < TOTAL; i++) shift[i] = i < rows.length ? -1 : keep[i - rows.length];
    this.board = nb;
    for (const f of this.falling) {
      // dropping findings keep falling from where they are
      f.y = Math.min(f.y, this.landRow(f.col));
    }

    let points = 0;
    if (full.length) {
      this.combo++;
      points += LINE_POINTS[Math.min(4, full.length)] * lv;
      if (this.combo > 0) points += 50 * this.combo * lv;
      this.lines += full.length;
      this.levelStats.lines += full.length;
      this.calm(full.length === 4 ? 5 : full.length * 0.8);
    } else this.combo = -1;
    if (rebootRows.length) points += REBOOT_ROW_POINTS * rebootRows.length * lv;
    const mult = 1 + Math.max(0, this.combo) * 0.25;
    const patchedNow = [];
    for (const v of vulns) {
      const s = SEVERITIES[v.sev];
      const pts = Math.round(s.points * lv * mult * (v.exploited ? 1.5 : 1));
      points += pts;
      this.calm(s.calm);
      patchedNow.push({ ...v, points: Math.round(pts * this.diff.score) });
    }
    this.patched += vulns.length;
    this.patchedTotal += vulns.length;
    this.levelStats.patched += vulns.length;
    const gained = this.add(points);
    this.emit('clear', {
      rows, full, rebootRows, shift, cleared, vulns: patchedNow, legacy, points: gained, combo: this.combo,
    });
    if (rebootRows.length) this.reboot(rebootRows.length);
  }

  reboot(nrows) {
    this.reboots++;
    this.levelStats.reboots++;
    const cost = BASE_REBOOT_COST * this.diff.reboot * (1 + 0.25 * (nrows - 1));
    const wasOk = this.uptime >= this.sla;
    this.uptime = Math.max(0, this.uptime - cost);
    this.freeze = REBOOT_FREEZE;
    let angry = false;
    if (this.uptime < this.sla) {
      angry = true;
      this.anger(wasOk ? 6 : 10);
    }
    this.emit('reboot', { rows: nrows, cost, uptime: this.uptime, belowSla: this.uptime < this.sla, angry });
    if (this.patience <= 0) this.gameOver('fired');
  }

  // ---------------------------------------------------------------- end of level

  levelClear() {
    this.state = 'clear';
    this.cur = null;
    this.uptimes.push(this.uptime);
    const n = this.levelN;
    const windowBonus = this.add(Math.max(0, Math.floor(this.window)) * 15 * n);
    const slaBonus = this.uptime >= this.sla ? this.add(500 * n) : 0;
    const patienceBonus = this.add(Math.round(this.patience) * 5 * n);
    this.emit('levelclear', {
      n, lv: this.lv, windowBonus, slaBonus, patienceBonus, uptime: this.uptime, sla: this.sla,
      stats: { ...this.levelStats, score: this.score - this.levelStats.score0 }, last: n >= LEVEL_COUNT,
    });
  }

  gameOver(reason) {
    if (this.state === 'over' || this.state === 'won') return;
    this.state = 'over';
    this.reason = reason;
    if (this.uptimes.length < this.levelN - this.startLevel + 1) this.uptimes.push(this.uptime);
    this.emit('gameover', { reason });
  }

  // result is what is sent to the score server.
  result() {
    const ups = this.uptimes.length ? this.uptimes : [this.uptime];
    const avg = ups.reduce((a, b) => a + b, 0) / ups.length;
    return {
      score: this.score,
      level: this.levelN,
      lines: this.lines,
      patched: this.patchedTotal,
      reboots: this.reboots,
      uptime: Math.max(0, Math.min(10000, Math.round(avg * 100))),
      completed: this.state === 'won',
    };
  }
}
