// Player settings and progress, kept in localStorage.

import { N_, t } from './i18n.js';

export const ACTIONS = [
  { id: 'left', name: N_('Move left') },
  { id: 'right', name: N_('Move right') },
  { id: 'softDrop', name: N_('Soft drop') },
  { id: 'hardDrop', name: N_('Hard drop') },
  { id: 'rotateCW', name: N_('Rotate clockwise') },
  { id: 'rotateCCW', name: N_('Rotate anticlockwise') },
  { id: 'hold', name: N_('Hold / defer patch') },
  { id: 'pause', name: N_('Pause') },
  { id: 'music', name: N_('Music on/off') },
];

export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  softDrop: ['ArrowDown', 'KeyS'],
  hardDrop: ['Space', 'KeyW'],
  rotateCW: ['ArrowUp', 'KeyX'],
  rotateCCW: ['KeyZ', 'KeyQ'],
  hold: ['KeyC', 'ShiftLeft'],
  pause: ['KeyP', 'Escape'],
  music: ['KeyM'],
};

// Keyboard layouts offered as presets.
export const PRESETS = {
  default: { name: N_('Arrows + WASD'), keys: DEFAULT_KEYS },
  guideline: {
    name: N_('Guideline (Z / X / C)'),
    keys: { left: ['ArrowLeft'], right: ['ArrowRight'], softDrop: ['ArrowDown'], hardDrop: ['Space'], rotateCW: ['KeyX', 'ArrowUp'], rotateCCW: ['KeyZ', 'ControlLeft'], hold: ['KeyC', 'ShiftLeft'], pause: ['Escape', 'F1'], music: ['KeyM'] },
  },
  lefty: {
    name: N_('Left-handed (numpad)'),
    keys: { left: ['Numpad4', 'KeyJ'], right: ['Numpad6', 'KeyL'], softDrop: ['Numpad5', 'KeyK'], hardDrop: ['Numpad8', 'KeyI'], rotateCW: ['Numpad9', 'KeyO'], rotateCCW: ['Numpad7', 'KeyU'], hold: ['Numpad0', 'KeyH'], pause: ['KeyP', 'Escape'], music: ['KeyM'] },
  },
};

const KEY = 'patch-tuesday.settings.v1';

export function defaults(server = {}) {
  return {
    name: '',
    difficulty: server.defaultDifficulty || 'normal',
    theme: server.defaultTheme || 'auto',
    blockStyle: 'hardware',
    styleRev: 2,
    quality: server.quality || 'auto',
    music: server.music !== false,
    sounds: server.sounds !== false,
    musicVolume: 0.55,
    sfxVolume: 0.8,
    ghost: true,
    grid: true,
    particles: true,
    shake: true,
    labels: true,
    warnings: true,
    crt: false,
    reduceMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    quotes: true,
    das: 150,
    arr: 35,
    touch: 'auto',
    hudScale: 1,
    lang: '', // en | sv | '' = as the browser
    keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)),
  };
}

export function load(server) {
  const d = defaults(server);
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') {
      for (const k of Object.keys(d)) if (k !== 'keys' && k in s && typeof s[k] === typeof d[k]) d[k] = s[k];
      if (s.keys && typeof s.keys === 'object') {
        for (const a of Object.keys(DEFAULT_KEYS)) if (Array.isArray(s.keys[a])) d.keys[a] = s.keys[a].filter((x) => typeof x === 'string').slice(0, 2);
      }
      // settings saved before the hardware pieces existed: switch them on once
      if (!(s.styleRev >= 2)) {
        d.blockStyle = 'hardware';
        d.styleRev = 2;
      }
    }
  } catch { /* private mode or corrupt: defaults */ }
  d.das = Math.max(40, Math.min(400, d.das));
  d.arr = Math.max(0, Math.min(200, d.arr));
  return d;
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

const PKEY = 'patch-tuesday.progress.v1';

// progress: the highest month reached, per difficulty
export function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY) || '{}');
    return p && typeof p === 'object' ? p : {};
  } catch { return {}; }
}

export function saveProgress(p) {
  try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch { /* ignore */ }
}

// keyLabel turns a KeyboardEvent.code into something readable.
export function keyLabel(code) {
  if (!code) return '—';
  const m = /^Key([A-Z])$/.exec(code) || /^Digit([0-9])$/.exec(code);
  if (m) return m[1];
  const names = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: t('Space'), Escape: 'Esc', Enter: 'Enter',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Tab: 'Tab', Backspace: 'Bksp' };
  return names[code] || code.replace(/^Numpad/, 'Num ');
}
