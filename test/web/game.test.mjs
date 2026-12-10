// Game logic tests. Run with: node --test test/web/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import { Game, COLS, TOTAL, HIDDEN } from '../../web/js/game.js';
import { LEVELS, LEVEL_COUNT, level } from '../../web/js/levels.js';
import { DIFFICULTIES, difficulty } from '../../web/js/difficulty.js';
import { SHAPES, TYPES, Bag, kicks } from '../../web/js/pieces.js';
import { rng } from '../../web/js/rng.js';
import { playInstant } from '../../web/js/bot.js';
import { Music } from '../../web/js/music.js';

const patch = (t = 'O') => ({ k: 'patch', t, reboot: false });
const vuln = (sev = 2) => ({ k: 'vuln', sev, id: 'CVE-TEST', life: 99, max: 99, exploited: false });

// a game with an empty board, no incoming findings and a chosen piece
function quiet(type = 'I', opts = {}) {
  const g = new Game({ seed: 7, level: 1, ...opts });
  g.incoming = [];
  g.falling = [];
  g.vulnTimer = 1e9;
  for (const row of g.board) row.fill(null);
  g.cur = { type, reboot: false, rot: 0, x: 0, y: 0 };
  g.drainEvents();
  return g;
}

// place the current piece flat at the left edge
function toLeft(g) {
  const minx = Math.min(...SHAPES[g.cur.type][g.cur.rot].map(([x]) => x));
  g.cur.x = -minx;
}

test('there are at least ten levels, all complete', () => {
  assert.ok(LEVEL_COUNT >= 10);
  assert.equal(LEVELS.length, LEVEL_COUNT);
  const months = new Set();
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const lv = level(n);
    assert.equal(lv.n, n);
    for (const k of ['gravity', 'window', 'target', 'every', 'exploit', 'drain', 'sla']) {
      assert.ok(Number.isFinite(lv[k]) && lv[k] > 0, `level ${n} ${k}`);
    }
    assert.equal(lv.sev.length, 4);
    assert.ok(lv.music && lv.scene && lv.tip);
    months.add(lv.month);
  }
  assert.equal(months.size, LEVEL_COUNT);
  // it gets harder
  assert.ok(level(LEVEL_COUNT).gravity > level(1).gravity);
  assert.ok(level(LEVEL_COUNT).target > level(1).target);
});

test('six difficulty tiers in order', () => {
  assert.deepEqual(DIFFICULTIES.map((d) => d.id), ['super-easy', 'easy', 'normal', 'hard', 'super-hard', 'insane']);
  for (let i = 1; i < DIFFICULTIES.length; i++) {
    assert.ok(DIFFICULTIES[i].gravity > DIFFICULTIES[i - 1].gravity);
    assert.ok(DIFFICULTIES[i].patience > DIFFICULTIES[i - 1].patience);
    assert.ok(DIFFICULTIES[i].score > DIFFICULTIES[i - 1].score);
  }
  assert.equal(difficulty('nonsense').id, 'normal');
});

test('pieces have four rotations of four cells and the bag deals all seven', () => {
  assert.equal(TYPES.length, 7);
  for (const t of TYPES) {
    assert.equal(SHAPES[t].length, 4);
    for (const r of SHAPES[t]) assert.equal(r.length, 4);
    assert.ok(kicks(t, 0, 1).length >= 1);
  }
  const bag = new Bag(rng(3));
  for (let i = 0; i < 5; i++) {
    const seen = new Set();
    for (let j = 0; j < 7; j++) seen.add(bag.next());
    assert.equal(seen.size, 7);
  }
});

test('moves and rotation respect the walls', () => {
  const g = quiet('T');
  g.cur.y = 5;
  toLeft(g);
  assert.equal(g.move(-1), false);
  assert.equal(g.move(1), true);
  for (let i = 0; i < 4; i++) assert.equal(g.rotate(1), true);
  assert.equal(g.cur.rot, 0);
  g.cur.x = COLS; // far right: rotation must kick back in
  while (!g.fits(g.cur)) g.cur.x--;
  g.rotate(1);
  assert.ok(g.fits(g.cur));
});

test('a full row is cleared and patches the vulnerabilities in it', () => {
  const g = quiet('I');
  const y = TOTAL - 1;
  for (let x = 4; x < COLS; x++) g.board[y][x] = patch();
  g.board[y][6] = vuln(3);
  g.board[y - 1][8] = patch('S'); // must move down after the clear
  toLeft(g);
  const score0 = g.score;
  g.hardDrop();
  const ev = g.drainEvents();
  const clear = ev.find((e) => e.type === 'clear');
  assert.ok(clear, 'clear event');
  assert.deepEqual(clear.full, [y]);
  assert.equal(clear.vulns.length, 1);
  assert.equal(g.lines, 1);
  assert.equal(g.patched, 1);
  assert.ok(g.score > score0 + 500);
  assert.deepEqual(g.board[y][8], patch('S'));
  assert.ok(g.board[y - 1].every((c) => !c));
  assert.equal(g.uptime, 100);
});

test('a reboot patch clears its rows and costs uptime', () => {
  const g = quiet('I');
  g.cur.reboot = true;
  const y = TOTAL - 1;
  g.board[y][9] = vuln(1); // a row that is far from full
  g.board[y - 1][5] = patch();
  toLeft(g);
  g.hardDrop();
  const ev = g.drainEvents();
  const clear = ev.find((e) => e.type === 'clear');
  assert.ok(clear);
  assert.deepEqual(clear.rebootRows, [y]);
  assert.equal(clear.full.length, 0);
  assert.ok(ev.some((e) => e.type === 'reboot'));
  assert.equal(g.reboots, 1);
  assert.equal(g.patched, 1);
  assert.ok(g.uptime < 100);
  assert.ok(g.freeze > 0, 'the board freezes while the servers reboot');
  assert.deepEqual(g.board[y][5], patch(), 'rows above move down');
  // a harder difficulty costs more uptime
  const h = quiet('I', { diff: 'insane' });
  h.cur.reboot = true;
  toLeft(h);
  h.hardDrop();
  assert.ok(100 - h.uptime > 100 - g.uptime);
});

test('an unpatched vulnerability is exploited, spreads and angers the CISO', () => {
  const g = quiet('O');
  g.cur.y = 2;
  const y = TOTAL - 1;
  g.board[y][3] = patch();
  g.board[y][4] = { ...vuln(3), life: 0.05 };
  const p0 = g.patience;
  g.update(0.1);
  const ev = g.drainEvents();
  const ex = ev.find((e) => e.type === 'exploit');
  assert.ok(ex, 'exploit event');
  assert.ok(ex.spread, 'lateral movement');
  assert.equal(g.board[ex.spread.y][ex.spread.x].k, 'vuln');
  assert.ok(g.patience < p0);
  assert.equal(g.exploits, 1);
});

test('the CISO runs out of patience and you are fired', () => {
  const g = quiet('O');
  g.cur.y = 2;
  g.patience = 0.01;
  for (let i = 0; i < 20 && g.state === 'play'; i++) g.update(0.1);
  assert.equal(g.state, 'over');
  assert.equal(g.reason, 'fired');
});

test('the maintenance window runs out', () => {
  const g = quiet('O');
  g.cur.y = 2;
  g.window = 0.05;
  g.update(0.1);
  assert.ok(g.drainEvents().some((e) => e.type === 'windowmissed'));
});

test('patching the target clears the level and moves on', () => {
  const g = quiet('I');
  g.target = 1;
  const y = TOTAL - 1;
  for (let x = 4; x < COLS; x++) g.board[y][x] = patch();
  g.board[y][5] = vuln(0);
  toLeft(g);
  g.hardDrop();
  assert.equal(g.state, 'clear');
  const lc = g.drainEvents().find((e) => e.type === 'levelclear');
  assert.ok(lc && lc.slaBonus > 0);
  assert.equal(g.nextLevel(), true);
  assert.equal(g.levelN, 2);
  assert.equal(g.state, 'play');
});

test('a stack that locks above the board crashes the system', () => {
  const g = quiet('O');
  for (let y = HIDDEN; y < TOTAL; y++) for (let x = 0; x < COLS; x++) if (x !== 9) g.board[y][x] = patch();
  g.cur.x = 4;
  g.cur.y = 0;
  g.hardDrop();
  assert.equal(g.state, 'over');
  assert.equal(g.reason, 'crash');
});

test('games are reproducible from the seed', () => {
  const run = () => {
    const g = new Game({ seed: 42, level: 3 });
    const types = [];
    for (let i = 0; i < 40 && g.state === 'play'; i++) {
      types.push(g.cur && g.cur.type);
      playInstant(g);
      g.update(1 / 30);
    }
    return types.join('');
  };
  assert.equal(run(), run());
});

test('a bot playing at human pace scores below the server plausibility limit', () => {
  const POINTS_PER_SECOND = 6000; // configs/patch-tuesday.json scores.pointsPerSecond
  for (const diff of ['normal', 'insane']) {
    const g = new Game({ diff, seed: 11, level: 1 });
    let t = 0;
    let next = 0.5;
    while (g.state !== 'over' && g.state !== 'won' && t < 900) {
      g.update(1 / 30);
      t += 1 / 30;
      if (g.state === 'play' && t >= next) {
        playInstant(g);
        next = t + 0.5;
      }
      g.drainEvents();
      if (g.state === 'clear') g.nextLevel();
    }
    assert.ok(g.levelN >= 2, `${diff}: the bot clears at least one level`);
    assert.ok(g.score / t < POINTS_PER_SECOND, `${diff}: ${Math.round(g.score / t)} points per second`);
    const r = g.result();
    assert.ok(r.uptime >= 0 && r.uptime <= 10000);
    assert.equal(r.level, g.levelN);
  }
});

test('every level has its own tune', () => {
  const m = new Music({});
  const songs = new Set();
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const lv = level(n);
    const s = m.compose(lv.seed || n, lv.music);
    assert.ok(s.motif.length > 0 && s.tempo > 0);
    songs.add(JSON.stringify([s.root, s.tempo, s.motif, s.mode]));
  }
  assert.equal(songs.size, LEVEL_COUNT);
});

test('locked cells remember which device and which part of it they are', async () => {
  const { ITEM_NAMES, itemName } = await import('../../web/js/items.js');
  for (const t of TYPES) assert.equal(ITEM_NAMES[t].length, 2);
  const g = quiet('L');
  g.cur.v = 1;
  g.cur.rot = 1;
  g.cur.x = 3;
  assert.equal(itemName(g.cur), 'Graphics card');
  const shape = SHAPES.L[1];
  g.hardDrop();
  const parts = [];
  for (let y = 0; y < TOTAL; y++) for (let x = 0; x < COLS; x++) {
    const c = g.board[y][x];
    if (c) parts.push([c.t, c.v, c.rot, c.bx, c.by].join());
  }
  assert.deepEqual(parts.sort(), shape.map(([bx, by]) => ['L', 1, 1, bx, by].join()).sort());
  // the queue deals both variants
  const h = new Game({ seed: 5 });
  const vs = new Set();
  for (let i = 0; i < 40; i++) {
    vs.add(h.queue[0].v);
    h.queue.shift();
    h.fillQueue();
  }
  assert.deepEqual([...vs].sort(), [0, 1]);
});
