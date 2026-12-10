// The seven patches (tetrominoes), their rotations and the SRS wall kicks.
// Coordinates: x to the right, y downwards, inside an n×n box.

const BASE = {
  I: { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  J: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  O: { n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  S: { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  T: { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  Z: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
};

export const TYPES = Object.keys(BASE);

// Patch "product" names, shown in the preview and the hold box.
export const PATCH_NAMES = {
  I: 'Cumulative update',
  J: 'Kernel hotfix',
  L: 'Library bump',
  O: 'Config baseline',
  S: 'Browser patch',
  T: 'Driver update',
  Z: 'Firmware flash',
};

function rotateCW(cells, n) {
  return cells.map(([x, y]) => [n - 1 - y, x]);
}

// SHAPES[type][rot] = list of [x, y].
export const SHAPES = {};
for (const t of TYPES) {
  const rots = [BASE[t].cells];
  for (let i = 1; i < 4; i++) rots.push(rotateCW(rots[i - 1], BASE[t].n));
  SHAPES[t] = rots;
}

export function boxSize(t) {
  return BASE[t].n;
}

export function spawnX(t, cols = 10) {
  return Math.floor((cols - BASE[t].n) / 2);
}

// SRS kick tables, written as in the guideline (y up) and converted.
const JLSTZ = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export function kicks(t, from, to) {
  if (t === 'O') return [[0, 0]];
  const tab = t === 'I' ? I : JLSTZ;
  return tab[`${from}${to}`].map(([x, y]) => [x, -y]);
}

// A 7-bag randomiser: every patch once per bag, in random order.
export class Bag {
  constructor(r) {
    this.r = r;
    this.items = [];
  }

  next() {
    if (!this.items.length) this.items = this.r.shuffle([...TYPES]);
    return this.items.pop();
  }
}
