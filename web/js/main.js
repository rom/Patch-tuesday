// Patch Tuesday: start-up, layout, screens, the game loop and the glue
// between the simulation (game.js), the renderer, audio and the DOM.

import { Game, COLS, ROWS, HIDDEN } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Music, TITLE_SONG } from './music.js';
import { Bot } from './bot.js';
import { api } from './api.js';
import { inArcade, framed, exitToArcade } from './arcade.js';
import { DIFFICULTIES, difficulty } from './difficulty.js';
import { LEVEL_COUNT, level as levelInfo, SEVERITIES } from './levels.js';
import { THEMES, BLOCK_STYLES, theme, look } from './themes.js';
import { drawCiso, quote, mood } from './ciso.js';
import * as S from './settings.js';
import { t, pickLang, setLang, liveText, locale, onLang } from './i18n.js';
import { mountFlags, showFlags } from './flags.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const app = $('#app');
const canvas = $('#view');

let cfg = {
  title: 'Patch Tuesday', version: 'dev', difficulties: DIFFICULTIES.map((d) => d.id), defaultDifficulty: 'normal', defaultTheme: 'auto',
  unlockAll: false, music: true, sounds: true, quality: 'auto', attractMode: true, levels: LEVEL_COUNT, perTable: 10,
  windowScale: 1, patienceScale: 1, rebootChance: 1,
};
let settings;
let progress;
let renderer;
let input;
const audio = new Audio();
const music = new Music(audio);
const bot = new Bot(0.09);
// ?autoplay lets the bot play the real game (demos, screenshots, tests)
const autoplay = new URLSearchParams(location.search).has('autoplay');
const playerBot = new Bot(0.05);

let mode = 'title'; // title | play | paused | over
let game = null;
let demo = null;
let token = null;
let stack = [];
let lastT = 0;
let clock = 0;
let hiScore = 0;
let pending = [];
let musicKey = '';
let layoutInfo = { tall: false, c: 24 };
let curLook = null;
let hudCache = {};
let bubbleT = 0;
let bubblePrio = 0;
let talkT = 0;
let lastQuoteAt = -10;
let feedT = 0;
let lastTick = -1;

// ------------------------------------------------------------------ boot

async function boot() {
  setLang(pickLang(S.load().lang)); // before the page is filled in
  if (inArcade) app.classList.add('in-arcade');
  try {
    const c = await api.config();
    if (c) cfg = { ...cfg, ...c };
  } catch { /* offline or static hosting: defaults */ }
  document.title = cfg.title;
  $('#version').textContent = cfg.version ? 'v' + cfg.version : '';
  settings = S.load(cfg);
  progress = S.loadProgress();
  mountFlags((code) => {
    settings.lang = code;
    S.save(settings);
  });
  renderer = new Renderer(canvas);
  renderer.setQuality(settings.quality);
  input = new Input(settings);
  input.bindButtons($('#touch'));
  input.bindGestures($('#gesture'), () => layoutInfo.c, (dx) => game && mode === 'play' && game.move(dx), () => mode === 'play' && gesturesOn());
  applySettings();
  onResize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
  // panels grow when their content changes (fonts loading, chips, quotes):
  // restack the HUD when a panel's height changes
  if (window.ResizeObserver) {
    const heights = new Map();
    let queued = false;
    const ro = new ResizeObserver((entries) => {
      let changed = false;
      for (const e of entries) {
        const h = Math.round(e.target.offsetHeight);
        if (heights.get(e.target) !== h) {
          heights.set(e.target, h);
          changed = true;
        }
      }
      if (changed && !queued) {
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          layout();
        });
      }
    });
    document.querySelectorAll('#hud .panel').forEach((p) => ro.observe(p));
  }
  setupMenus();
  setupInput();
  onLang(refreshTexts);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (mode === 'play') pause();
      audio.suspend();
    } else audio.resume();
  });
  const unlock = () => {
    audio.unlock();
    applyAudio();
    if (!music.timer) playMusicFor();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  showScreen('title');
  updateTitle();
  newDemo();
  app.classList.remove('booting');
  if (framed) try { window.focus(); } catch { /* ignore */ }
  lastT = performance.now();
  requestAnimationFrame(loop);
}

// refreshTexts writes the generated text of the open screen and the HUD again.
function refreshTexts() {
  const root = $('#' + (stack[stack.length - 1] || 'title'));
  const at = focusables(root).indexOf(document.activeElement);
  applySettings();
  layout();
  updateTitle();
  if (root.id === 'levels') buildLevelGrid();
  if (root.id === 'scores') showScores(scoreDiff);
  if (root.id === 'help') buildHelp();
  if (root.id === 'settings') {
    input.capture = null;
    buildSettings();
  }
  if (overList) fillScores($('#over-body'), overList.scores, overList.rank - 1, false);
  if (at >= 0) focusables(root)[at]?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ layout

function touchWanted() {
  const coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  return settings.touch === 'auto' ? coarse : settings.touch !== 'off';
}

function buttonsOn() {
  return touchWanted() && settings.touch !== 'gestures';
}

function gesturesOn() {
  return touchWanted() && (settings.touch === 'gestures' || settings.touch === 'both' || settings.touch === 'auto');
}

function onResize() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  renderer.resize(W, H);
  layout();
}

function place(el, x, y, w) {
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
  el.style.width = Math.round(w) + 'px';
}

// layout sizes the board to the screen and arranges the HUD panels around
// it: side columns on landscape screens, a strip on top and a narrow
// column on the right on portrait ones.
function layout() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const hud = $('#hud');
  const touch = buttonsOn() && (mode === 'play' || mode === 'paused');
  const tall = W / H < 0.82;
  const flags = mode !== 'play';
  showFlags(flags);
  app.classList.toggle('flags-on', flags);
  const flagsH = flags ? 44 : 0; // the flags are above the portrait HUD
  const panels = {
    hold: $('#p-hold'), score: $('#p-score'), goal: $('#p-goal'), feed: $('#p-feed'),
    next: $('#p-next'), window: $('#p-window'), uptime: $('#p-uptime'), ciso: $('#p-ciso'),
  };
  for (const p of Object.values(panels)) p.classList.remove('hidden');
  hud.classList.toggle('tall', tall);
  // touch buttons: seven in one row on portrait screens
  const tb = Math.round(tall ? Math.max(38, Math.min(72, (W - 24 - 6 * 8 - 24) / 7)) : Math.max(46, Math.min(72, Math.min(W, H) * 0.14)));
  document.documentElement.style.setProperty('--tb', tb + 'px');
  let c;
  let bx;
  let by;
  if (!tall) {
    const side = 6.4;
    const gap = 0.75;
    c = Math.floor(Math.min((H - 20) / (ROWS + 2.4), (W - 20) / (COLS + 2 * (side + gap) + 1.2)));
    c = Math.max(8, c);
    bx = Math.round((W - COLS * c) / 2);
    by = Math.round((H - ROWS * c) / 2 + c * 0.35);
    document.documentElement.style.setProperty('--c', c + 'px');
    const colW = side * c;
    const lx = bx - c * 0.42 - gap * c - colW;
    const rx = bx + COLS * c + c * 0.42 + gap * c;
    const top = by - c * 0.67;
    const bottom = by + ROWS * c + c * 0.6;
    const stackCol = (list, x) => {
      let y = top;
      for (const p of list) {
        place(p, x, y, colW);
        const h = p.offsetHeight;
        if (y + h > bottom) p.classList.add('hidden');
        else y += h + c * 0.3;
      }
    };
    stackCol([panels.score, panels.hold, panels.goal, panels.ciso], lx);
    stackCol([panels.next, panels.window, panels.uptime, panels.feed], rx);
  } else {
    const bottomBar = touch ? tb + 22 : 10;
    const side = 3.1;
    c = Math.floor(Math.min((W - 14) / (COLS + side + 1.1), (H - bottomBar - 12 - flagsH) / (ROWS + 4.6)));
    c = Math.max(8, c);
    document.documentElement.style.setProperty('--c', c + 'px');
    const total = (COLS + side + 0.9) * c;
    bx = Math.round((W - total) / 2 + c * 0.45);
    const stripH = 3.2 * c;
    by = Math.round(Math.max(flagsH + stripH + c * 1.1, (H - bottomBar - ROWS * c) / 2 + stripH * 0.5));
    if (by + ROWS * c + c * 0.6 > H - bottomBar) by = Math.round(H - bottomBar - ROWS * c - c * 0.6);
    const left = bx - c * 0.42;
    const width = total - c * 0.05;
    const sy = by - c * 0.67 - stripH - c * 0.2;
    const g = c * 0.2;
    const ws = [2.6, 4.4, 3.3, 2.7];
    const sum = ws.reduce((a, b) => a + b, 0);
    let x = left;
    [panels.hold, panels.score, panels.window, panels.goal].forEach((p, i) => {
      const w = ((width - g * 3) * ws[i]) / sum;
      place(p, x, sy, w);
      p.style.height = stripH + 'px';
      x += w + g;
    });
    const rx = bx + COLS * c + c * 0.42 + c * 0.2;
    const rw = left + width - rx;
    let y = by - c * 0.67;
    for (const p of [panels.next, panels.uptime, panels.ciso]) {
      place(p, rx, y, rw);
      p.style.height = '';
      y += p.offsetHeight + c * 0.25;
    }
    panels.feed.classList.add('hidden');
    const hb = $('#hud-buttons');
    hb.style.left = Math.round(rx) + 'px';
    hb.style.top = Math.round(y) + 'px';
    hb.style.right = 'auto';
  }
  if (!tall) {
    const hb = $('#hud-buttons');
    hb.style.left = '';
    hb.style.top = '';
    hb.style.right = '';
  }
  $('#p-window h4').textContent = tall ? t('Window') : t('Maintenance window');
  if (!tall) for (const p of Object.values(panels)) p.style.height = '';
  layoutInfo = { tall, c, bx, by };
  renderer.setLayout({ bx, by, c });
  const ge = $('#gesture');
  ge.style.left = bx + 'px';
  ge.style.top = by + 'px';
  ge.style.width = COLS * c + 'px';
  ge.style.height = ROWS * c + 'px';
  ge.classList.toggle('hidden', !(mode === 'play' && gesturesOn()));
  $('#touch').classList.toggle('hidden', !touch || mode !== 'play');
  buildNextList();
  hudCache = {};
}

// ------------------------------------------------------------------ settings

function currentLevel() {
  const g = game || demo;
  return g ? g.lv : levelInfo(1);
}

function applyLook() {
  const lk = look(settings.theme, currentLevel());
  if (!curLook || curLook.id !== lk.id || curLook.pal !== lk.pal || curLook.scene !== lk.scene) curLook = lk;
  renderer.setLook(curLook, settings.blockStyle);
  const r = document.documentElement;
  r.style.setProperty('--a', curLook.pal.glow);
  r.style.setProperty('--b', curLook.pal.accent);
  r.style.setProperty('--bg', curLook.pal.bg0);
  curLook.sev.forEach((c, i) => r.style.setProperty('--s' + i, c));
  r.classList.toggle('light', !curLook.dark);
  const meta = $('meta[name=theme-color]');
  if (meta) meta.content = curLook.pal.bg0;
}

function applySettings() {
  const o = renderer.opts;
  o.ghost = settings.ghost;
  o.grid = settings.grid;
  o.particles = settings.particles && !settings.reduceMotion;
  o.shake = settings.shake && !settings.reduceMotion;
  o.labels = settings.labels;
  o.warnings = settings.warnings;
  o.crt = settings.crt;
  o.still = settings.reduceMotion;
  renderer.sprites.clear();
  if (renderer.quality !== settings.quality) {
    renderer.setQuality(settings.quality);
    onResize();
  }
  document.documentElement.classList.toggle('still', settings.reduceMotion);
  document.documentElement.style.setProperty('--hud', String(settings.hudScale));
  applyLook();
  applyAudio();
  $('#btn-music').classList.toggle('off', !settings.music);
}

function applyAudio() {
  audio.sfxOn = settings.sounds;
  audio.musicOn = settings.music;
  audio.sfxVol = settings.sfxVolume;
  audio.musicVol = settings.musicVolume * (mode === 'paused' ? 0.3 : 1);
  audio.apply();
}

function saveSettings() {
  S.save(settings);
  applySettings();
  if (renderer) layout();
}

// ------------------------------------------------------------------ music

function playMusicFor() {
  if (!audio.ctx) return;
  let key;
  let song;
  let intensity = 0;
  if (game && (mode === 'play' || mode === 'paused')) {
    key = 'L' + game.levelN;
    if (key !== musicKey) song = music.compose(game.lv.seed, game.lv.music);
    intensity = game.window < 20 || game.patience < 30 ? 2 : 1;
  } else {
    key = 'title';
    if (key !== musicKey) song = music.compose(777, TITLE_SONG);
  }
  if (song) {
    music.play(song, intensity);
    musicKey = key;
  } else music.setIntensity(intensity);
}

// ------------------------------------------------------------------ screens

function showScreen(id) {
  for (const s of $$('.screen')) s.classList.add('hidden');
  const el = $('#' + id);
  el.classList.remove('hidden');
  stack = stack.filter((x) => x !== id);
  stack.push(id);
  if (id === 'title') stack = ['title'];
  requestAnimationFrame(() => {
    const f = focusables(el)[0];
    if (f && !(id === 'over' && !$('#name-form').classList.contains('hidden'))) f.focus({ preventScroll: true });
  });
}

function back() {
  audio.play('back');
  const cur = stack.pop();
  if (cur === 'pause') {
    resume();
    return;
  }
  const prev = stack[stack.length - 1] || (mode === 'paused' ? 'pause' : 'title');
  showScreen(prev);
  if (prev === 'title') updateTitle();
}

function hideScreens() {
  for (const s of $$('.screen')) s.classList.add('hidden');
  stack = [];
}

function focusables(root) {
  return $$('button:not([disabled]), [data-nav], select, input, .lvl:not(.locked)', root)
    .filter((e) => e.offsetParent !== null && !e.closest('.hidden'));
}

function updateTitle() {
  $('#title-diff').textContent = t(difficulty(settings.difficulty).name);
  const k = settings.keys;
  const L = S.keyLabel;
  $('#title-hint').textContent = buttonsOn()
    ? t('Swipe to move · tap to rotate · flick down to drop')
    : t('{move} move · {rotate} rotate · {drop} drop · {hold} hold · {pause} pause', {
      move: `${L(k.left[0])} ${L(k.right[0])}`, rotate: L(k.rotateCW[0]), drop: L(k.hardDrop[0]), hold: L(k.hold[0]), pause: L(k.pause[0]),
    });
}

function cycleDifficulty(dir) {
  const i = DIFFICULTIES.findIndex((d) => d.id === settings.difficulty);
  settings.difficulty = DIFFICULTIES[(i + dir + DIFFICULTIES.length) % DIFFICULTIES.length].id;
  S.save(settings);
  updateTitle();
  audio.play('uimove');
  toast(t(difficulty(settings.difficulty).blurb));
}

let toastT = 0;
function toast(msg, ms = 2400) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), ms);
}

function maxUnlocked() {
  if (cfg.unlockAll) return LEVEL_COUNT;
  return Math.max(1, Math.min(LEVEL_COUNT, progress[settings.difficulty] || 1));
}

function buildLevelGrid() {
  const g = $('#level-grid');
  g.innerHTML = '';
  const max = maxUnlocked();
  $('#levels-sub').textContent = `${t(difficulty(settings.difficulty).name)} · ${t('{n} of {total} months unlocked', { n: max, total: LEVEL_COUNT })}`;
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const lv = levelInfo(n);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lvl' + (n > max ? ' locked' : '');
    b.style.setProperty('--wc', lv.pal.bg1);
    b.innerHTML = '<span class="n"></span><span class="nm"></span><span class="env"></span><span class="meta"></span>';
    b.querySelector('.n').textContent = t('MONTH {n}', { n });
    b.querySelector('.nm').textContent = t(lv.month);
    b.querySelector('.env').textContent = t(lv.env);
    b.querySelector('.meta').textContent = t('Patch {n} · SLA {sla}%', { n: lv.target, sla: lv.sla }) + (lv.zeroDay ? ' · ' + t('zero-days') : '');
    if (n > max) b.disabled = true;
    b.addEventListener('click', () => {
      if (n > max) return;
      audio.play('select');
      startGame(n);
    });
    g.appendChild(b);
  }
}

let scoreDiff = 'normal'; // the table shown
let overList = null; // the table on the game over screen
async function showScores(d = settings.difficulty) {
  scoreDiff = d;
  const tabs = $('#score-tabs');
  tabs.innerHTML = '';
  for (const x of DIFFICULTIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (x.id === d ? ' active' : '');
    b.textContent = t(x.name);
    b.addEventListener('click', () => {
      audio.play('uimove');
      showScores(x.id);
    });
    tabs.appendChild(b);
  }
  const body = $('#score-body');
  body.innerHTML = `<tr><td colspan="7" class="empty">${t('Loading…')}</td></tr>`;
  try {
    const r = await api.scores(d);
    fillScores(body, r.scores || [], -1, true);
  } catch {
    body.innerHTML = `<tr><td colspan="7" class="empty">${t('The score server cannot be reached.')}</td></tr>`;
  }
}

function fmtUptime(u) {
  return u ? (u / 100).toFixed(2) + '%' : '—';
}

function fillScores(body, list, highlight, full) {
  body.innerHTML = '';
  if (!list.length) {
    body.innerHTML = `<tr><td colspan="7" class="empty">${t('No scores yet. Be the first admin on the board!')}</td></tr>`;
    return;
  }
  list.forEach((e, i) => {
    const tr = document.createElement('tr');
    if (i === highlight) tr.className = 'me';
    const month = t(levelInfo(e.level).month).slice(0, 3) + (e.completed ? ' ✓' : '');
    const cells = full
      ? [i + 1, e.name, e.score.toLocaleString(locale()), month, e.patched || 0, fmtUptime(e.uptime), new Date(e.date).toLocaleDateString(locale())]
      : [i + 1, e.name, e.score.toLocaleString(locale()), month];
    const cls = full ? ['', '', 'r', 'r', 'r hide-s', 'r hide-s', 'r hide-m'] : ['', '', 'r', 'r'];
    cells.forEach((v, k) => {
      const td = document.createElement('td');
      td.textContent = String(v);
      if (cls[k]) td.className = cls[k];
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

function buildSettings() {
  const grid = $('#bindings');
  grid.innerHTML = '';
  for (const a of S.ACTIONS) {
    const name = document.createElement('span');
    name.textContent = t(a.name);
    grid.appendChild(name);
    for (let slot = 0; slot < 2; slot++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bind';
      b.textContent = S.keyLabel(settings.keys[a.id][slot]);
      b.addEventListener('click', () => {
        b.classList.add('wait');
        b.textContent = t('press…');
        input.capture = (code) => {
          b.classList.remove('wait');
          if (code === 'Escape' && a.id !== 'pause') {
            b.textContent = S.keyLabel(settings.keys[a.id][slot]);
            return;
          }
          const keys = settings.keys[a.id].slice();
          if (code === 'Backspace' || code === 'Delete') keys.splice(slot, 1);
          else {
            // a key does one thing only
            for (const other of Object.keys(settings.keys)) settings.keys[other] = settings.keys[other].filter((k) => k !== code);
            keys[slot] = code;
          }
          settings.keys[a.id] = keys.filter(Boolean).slice(0, 2);
          saveSettings();
          buildSettings();
          updateTitle();
        };
      });
      grid.appendChild(b);
    }
  }
  const pr = $('#presets');
  pr.innerHTML = '';
  for (const [id, p] of Object.entries(S.PRESETS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.textContent = t(p.name);
    b.addEventListener('click', () => {
      settings.keys = JSON.parse(JSON.stringify(p.keys));
      saveSettings();
      buildSettings();
      updateTitle();
      toast(t('Keys: {name}', { name: t(p.name) }));
    });
    pr.appendChild(b);
    void id;
  }
  const th = $('#set-theme');
  th.innerHTML = '';
  for (const x of THEMES) th.add(new Option(t(x.name), x.id));
  const st = $('#set-style');
  st.innerHTML = '';
  for (const s of BLOCK_STYLES) st.add(new Option(t(s.name), s.id));
  const sd = $('#set-diff');
  sd.innerHTML = '';
  for (const d of DIFFICULTIES) sd.add(new Option(t(d.name), d.id));
  for (const el of $$('[data-set]')) {
    const k = el.dataset.set;
    if (el.type === 'checkbox') el.checked = !!settings[k];
    else el.value = String(settings[k]);
  }
  updateOutputs();
}

function updateOutputs() {
  for (const o of $$('[data-out]')) {
    const k = o.dataset.out;
    o.textContent = k === 'hudScale' ? Math.round(settings[k] * 100) + '%' : k === 'arr' && settings.arr === 0 ? t('instant') : settings[k] + ' ms';
  }
}

function buildHelp() {
  const ul = $('#help-keys');
  ul.innerHTML = '';
  for (const a of S.ACTIONS) {
    const k = settings.keys[a.id].map(S.keyLabel).join(' / ') || '—';
    const kb = document.createElement('kbd');
    kb.textContent = k;
    const li = document.createElement('li');
    li.textContent = t(a.name);
    ul.append(kb, li);
  }
}

function setupMenus() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    audio.unlock();
    if (act !== 'difficulty') audio.play('select');
    switch (act) {
      case 'play': startGame(1); break;
      case 'levels': buildLevelGrid(); showScreen('levels'); break;
      case 'difficulty': {
        const arrow = e.target.closest('.arrow');
        cycleDifficulty(arrow ? Number(arrow.dataset.dir) : 1);
        break;
      }
      case 'scores': showScores(); showScreen('scores'); break;
      case 'settings': buildSettings(); showScreen('settings'); break;
      case 'help': buildHelp(); showScreen('help'); break;
      case 'arcade': leaveToArcade(); break;
      case 'back': back(); break;
      case 'resume': resume(); break;
      case 'restart': restartLevel(); break;
      case 'quit': quitToTitle(); break;
      case 'again': startGame(game ? game.startLevel : 1); break;
      case 'reset-keys': settings.keys = JSON.parse(JSON.stringify(S.DEFAULT_KEYS)); saveSettings(); buildSettings(); updateTitle(); break;
      case 'reset-progress': progress = {}; S.saveProgress(progress); toast(t('Unlocked months reset')); break;
      default: break;
    }
  });
  for (const el of $$('[data-set]')) {
    el.addEventListener(el.type === 'range' || el.type === 'text' ? 'input' : 'change', () => {
      const k = el.dataset.set;
      if (el.type === 'checkbox') settings[k] = el.checked;
      else if (el.type === 'range') settings[k] = Number(el.value);
      else if (k === 'name') settings[k] = el.value.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 16);
      else settings[k] = el.value;
      updateOutputs();
      saveSettings();
      if (k === 'difficulty') updateTitle();
    });
  }
  $$('#set-tabs .tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('#set-tabs .tab').forEach((x) => x.classList.toggle('active', x === tab));
    $$('.set-page').forEach((p) => p.classList.toggle('hidden', p.dataset.page !== tab.dataset.tab));
    audio.play('uimove');
  }));
  $('#btn-pause').addEventListener('click', () => (mode === 'play' ? pause() : mode === 'paused' ? resume() : null));
  $('#btn-music').addEventListener('click', toggleMusic);
  $('#name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitScore($('#name-input').value);
  });
}

function toggleMusic() {
  settings.music = !settings.music;
  saveSettings();
  toast(settings.music ? t('Music on') : t('Music off'), 1000);
}

function setupInput() {
  input.on('action', (a) => {
    if (input.capture) return;
    if (a === 'pause') {
      if (mode === 'play') pause();
      else if (mode === 'paused' && stack[stack.length - 1] === 'pause') resume();
      return;
    }
    if (a === 'music') {
      if (document.activeElement?.tagName !== 'INPUT') toggleMusic();
      return;
    }
    if (mode !== 'play' || !game) return;
    switch (a) {
      case 'rotateCW': game.rotate(1); break;
      case 'rotateCCW': game.rotate(-1); break;
      case 'hardDrop': game.hardDrop(); break;
      case 'hold': game.doHold(); break;
      default: break;
    }
  });
  input.on('key', (e) => {
    if (input.capture) return;
    if (e.code === 'KeyF' && !framed && document.activeElement?.tagName !== 'INPUT') toggleFullscreen();
    if (mode === 'play') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' && document.activeElement.type === 'text') return;
    const nav = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'back', Backspace: 'back' }[e.code];
    if (nav) {
      if (nav === 'back' && input.bound('pause', e.code) && mode === 'paused') return;
      e.preventDefault();
      menuNav(nav);
    }
  });
  input.on('nav', (d) => {
    if (mode === 'play') return;
    if (d === 'ok') {
      const a = document.activeElement;
      if (a && a !== document.body) a.click();
      return;
    }
    if (d === 'prevtab' || d === 'nexttab') {
      const top = stack[stack.length - 1];
      const tabs = $$('.tab', $('#' + top));
      if (!tabs.length) return;
      const i = tabs.findIndex((x) => x.classList.contains('active'));
      tabs[(i + (d === 'nexttab' ? 1 : -1) + tabs.length) % tabs.length].click();
      return;
    }
    menuNav(d);
  });
}

function menuNav(d) {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (d === 'back') {
    if (top === 'title' || top === 'over') return;
    back();
    return;
  }
  const el = $('#' + top);
  const list = focusables(el);
  if (!list.length) return;
  const a = document.activeElement;
  let i = list.indexOf(a);
  if ((d === 'left' || d === 'right') && a) {
    const dir = d === 'left' ? -1 : 1;
    if (a.dataset.act === 'difficulty') {
      cycleDifficulty(dir);
      return;
    }
    if (a.tagName === 'SELECT') {
      a.selectedIndex = (a.selectedIndex + dir + a.options.length) % a.options.length;
      a.dispatchEvent(new Event('change'));
      audio.play('uimove');
      return;
    }
    if (a.type === 'range') {
      a.value = String(Number(a.value) + dir * Number(a.step || 0.1));
      a.dispatchEvent(new Event('input'));
      return;
    }
    if (a.classList.contains('tab')) {
      const sibs = focusables(a.parentElement);
      const n = sibs[(sibs.indexOf(a) + dir + sibs.length) % sibs.length];
      n.focus();
      n.click();
      return;
    }
    if (a.classList.contains('lvl') || a.classList.contains('bind')) i += dir;
    else return;
  } else if (d === 'up' || d === 'down') {
    if (a && a.classList.contains('lvl')) {
      const all = $$('.lvl', a.parentElement);
      const cols = Math.max(1, Math.round(a.parentElement.clientWidth / (a.offsetWidth + 6)));
      const k = all.indexOf(a) + (d === 'up' ? -cols : cols);
      if (k >= 0 && k < all.length) {
        if (!all[k].disabled) {
          all[k].focus();
          audio.play('uimove');
        }
        return;
      }
    }
    i += d === 'up' ? -1 : 1;
  }
  i = (i + list.length) % list.length;
  list[i].focus({ preventScroll: false });
  audio.play('uimove');
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function leaveToArcade() {
  if (game && (mode === 'play' || mode === 'paused')) endGame(true, true);
  music.stop();
  exitToArcade();
}

// ------------------------------------------------------------------ game flow

function gameOpts(n, extra = {}) {
  return {
    level: n,
    diff: difficulty(settings.difficulty),
    cfg: { windowScale: cfg.windowScale, patienceScale: cfg.patienceScale, rebootChance: cfg.rebootChance },
    year: new Date().getFullYear(),
    ...extra,
  };
}

function newDemo() {
  if (!cfg.attractMode) {
    demo = null;
    applyLook();
    return;
  }
  const n = 1 + Math.floor(Math.random() * LEVEL_COUNT);
  demo = new Game({ level: n, diff: difficulty('super-easy'), year: new Date().getFullYear(), cfg: { patienceScale: 0.3 } });
  demo.drainEvents();
  renderer.reset();
  applyLook();
}

async function startGame(n) {
  audio.unlock();
  clearPending();
  game = new Game(gameOpts(n));
  demo = null;
  renderer.reset();
  mode = 'play';
  input.playing = true;
  input.reset();
  hideScreens();
  $('#hud').classList.remove('hidden');
  $('#banner').classList.add('hidden');
  layout();
  musicKey = '';
  applyLook();
  applyAudio();
  playMusicFor();
  hiScore = 0;
  token = null;
  lastQuoteAt = -10;
  handleEvents(game.drainEvents());
  const d = game.diff.id;
  try {
    const r = await api.round(d, n);
    token = r.token;
  } catch { token = null; }
  api.scores(d).then((r) => {
    const l = r.scores || [];
    hiScore = l.length ? l[0].score : 0;
  }).catch(() => {});
}

function pause() {
  if (mode !== 'play') return;
  mode = 'paused';
  input.playing = false;
  input.reset();
  showScreen('pause');
  applyAudio();
  layout();
}

function resume() {
  if (mode !== 'paused') return;
  hideScreens();
  mode = 'play';
  input.playing = true;
  input.reset();
  applyAudio();
  layout();
  lastT = performance.now();
}

function restartLevel() {
  if (!game) return;
  const n = game.levelN;
  endGame(false, true);
  clearPending();
  game = new Game(gameOpts(n));
  renderer.reset();
  hideScreens();
  mode = 'play';
  input.playing = true;
  input.reset();
  musicKey = '';
  layout();
  applyLook();
  applyAudio();
  playMusicFor();
  handleEvents(game.drainEvents());
  api.round(game.diff.id, n).then((r) => { token = r.token; }).catch(() => { token = null; });
}

function quitToTitle() {
  if (game && (mode === 'play' || mode === 'paused')) endGame(false, true);
  clearPending();
  game = null;
  mode = 'title';
  input.playing = false;
  $('#hud').classList.add('hidden');
  $('#banner').classList.add('hidden');
  layout();
  applyAudio();
  newDemo();
  musicKey = '';
  playMusicFor();
  showScreen('title');
  updateTitle();
}

function clearPending() {
  for (const id of pending) clearTimeout(id);
  pending = [];
}

function later(ms, f) {
  pending.push(setTimeout(f, ms));
}

// endGame finishes a run. silent: the player quit; the score is still
// reported so it is not lost, except inside the arcade launcher when the
// player stays in the game: the launcher reads every submitted score as
// "round over" and returns to its lobby.
function endGame(leaving, silent = false) {
  if (!game || game.ended) return;
  game.ended = true;
  const res = game.result();
  res.difficulty = game.diff.id;
  if (silent) {
    if (res.score > 0 && token && (leaving || !framed)) api.submit({ name: settings.name || 'Admin', ...res, token }).catch(() => {});
    return;
  }
  mode = 'over';
  input.playing = false;
  layout();
  const won = game.state === 'won';
  const fired = game.reason === 'fired';
  liveText($('#over-title'), () => (won ? t('A year without a breach!') : fired ? t('You\'re fired!') : t('System down!')));
  liveText($('#over-why'), () => (won ? t('Every Patch Tuesday of the year is done. Happy holidays.')
    : fired ? t('The CISO ran out of patience.') : t('The rack overflowed and production went down.')));
  const st = $('#over-stats');
  st.innerHTML = '';
  const up = res.uptime / 100;
  const diffName = game.diff.name;
  for (const [k, v] of [
    [() => t('Score'), () => res.score.toLocaleString(locale())],
    [() => t('Month'), () => t(levelInfo(res.level).month)],
    [() => t('Patched'), () => res.patched],
    [() => t('Rows'), () => res.lines],
    [() => t('Reboots'), () => res.reboots],
    [() => t('Uptime'), () => up.toFixed(2) + '%'],
    [() => t('Difficulty'), () => t(diffName)],
  ]) {
    const d = document.createElement('div');
    d.className = 'stat';
    d.innerHTML = '<div class="k"></div><div class="v"></div>';
    liveText(d.firstChild, k);
    liveText(d.lastChild, v);
    st.appendChild(d);
  }
  liveText($('#over-msg'), null);
  overList = null;
  $('#over-table').classList.add('hidden');
  $('#name-form').classList.add('hidden');
  game.final = res;
  showScreen('over');
  if (res.score <= 0 || !token) {
    if (!token && res.score > 0) liveText($('#over-msg'), () => t('The score server could not be reached; this score is not recorded.'));
    return;
  }
  api.scores(res.difficulty).then((r) => {
    const l = r.scores || [];
    const q = l.length < cfg.perTable || res.score > l[l.length - 1].score;
    if (q) {
      $('#name-form').classList.remove('hidden');
      const inp = $('#name-input');
      inp.value = settings.name || '';
      setTimeout(() => { inp.focus(); inp.select(); }, 50);
    } else {
      liveText($('#over-msg'), () => t('Not quite a Top 10 score this time.'));
      submitScore(settings.name || 'Admin', true);
    }
  }).catch(() => submitScore(settings.name || 'Admin', true));
}

async function submitScore(name, quiet = false) {
  if (!game || !game.final || game.submitted) return;
  const clean = name.trim().replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 16) || 'Admin';
  game.submitted = true;
  if (!quiet) {
    settings.name = clean;
    S.save(settings);
  }
  try {
    const r = await api.submit({ name: clean, ...game.final, token });
    if (!quiet) {
      $('#name-form').classList.add('hidden');
      const diff = difficulty(game.final.difficulty).name;
      liveText($('#over-msg'), () => (r.accepted ? t('Rank {n} on {difficulty}!', { n: r.rank, difficulty: t(diff) }) : t('Not quite a Top 10 score this time.')));
      overList = { scores: r.scores || [], rank: r.rank };
      fillScores($('#over-body'), overList.scores, r.rank - 1, false);
      $('#over-table').classList.remove('hidden');
      const f = focusables($('#over'))[0];
      if (f) f.focus();
    }
  } catch (e) {
    if (!quiet) {
      liveText($('#over-msg'), () => t('The score could not be saved: {error}', { error: t(e.message) }));
      $('#name-form').classList.add('hidden');
    }
  }
}

// ------------------------------------------------------------------ events

function say(kind, prio = 1) {
  if (!settings.quotes || !game) return;
  if (clock - lastQuoteAt < 3 && prio <= bubblePrio && bubbleT > 0) return;
  if (clock - lastQuoteAt < 1.2 && prio < 3) return;
  const b = $('#h-bubble');
  b.textContent = t(quote(kind));
  b.classList.remove('hidden');
  b.classList.toggle('angry', ['exploit', 'rebootBad', 'missed', 'furious', 'angry', 'fired', 'crash', 'critical', 'zeroday'].includes(kind));
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  bubbleT = 2.8;
  bubblePrio = prio;
  talkT = 1.2;
  lastQuoteAt = clock;
}

function banner(kicker, title, sub, rows = [], tip = '', ms = 2400) {
  $('#banner-kicker').textContent = kicker;
  $('#banner-title').textContent = title;
  $('#banner-sub').textContent = sub;
  const r = $('#banner-rows');
  r.innerHTML = '';
  for (const [k, v] of rows) {
    const s = document.createElement('span');
    s.textContent = k;
    const b = document.createElement('b');
    b.textContent = v;
    r.append(s, b);
  }
  $('#banner-tip').textContent = tip;
  const el = $('#banner');
  el.classList.remove('hidden');
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  later(ms, () => el.classList.add('hidden'));
}

const pan = (x) => (x - (COLS - 1) / 2) / (COLS / 2);

function handleEvents(evs, isDemo = false) {
  for (const e of evs) {
    renderer.event(e);
    if (isDemo) {
      if (e.type === 'level') applyLook();
      continue;
    }
    switch (e.type) {
      case 'level': {
        applyLook();
        musicKey = '';
        playMusicFor();
        hudCache = {};
        buildNextList();
        game.freeze = 2.2;
        const lv = e.lv;
        banner(`${t('Month {n} of {total}', { n: e.n, total: LEVEL_COUNT })} · ${t(game.diff.name)}`, t(lv.month).toUpperCase(), t(lv.env), [
          [t('Patch'), t('{n} vulnerabilities', { n: lv.target })], [t('Window'), fmtTime(game.windowMax)], [t('SLA'), lv.sla.toFixed(2) + '%'],
        ], t(lv.tip), 2600);
        say('start', 1);
        lastTick = -1;
        break;
      }
      case 'move': audio.play('move', game.cur ? pan(game.cur.x + 1) : 0); break;
      case 'rotate': audio.play('rotate', game.cur ? pan(game.cur.x + 1) : 0); break;
      case 'hold': audio.play('hold'); break;
      case 'harddrop':
        audio.play('harddrop', pan(e.cells[0][0]));
        input.rumble(0.35, 70);
        break;
      case 'lock': audio.play('lock', pan(e.cells[0][0])); break;
      case 'clear': {
        const n = e.full.length;
        if (n === 4) {
          audio.play('quad');
          say('quad', 2);
        } else if (n) audio.play('clear', 0, n);
        if (e.combo > 0) audio.play('combo', 0, e.combo);
        if (e.vulns.length) {
          audio.play('patched', pan(e.vulns[0].x));
          $('#h-patched').classList.remove('pop');
          void $('#h-patched').offsetWidth;
          $('#h-patched').classList.add('pop');
          if (e.vulns.some((v) => v.sev >= 2) || Math.random() < 0.3) say('patched', 1);
        }
        $('#h-score').classList.remove('bump');
        void $('#h-score').offsetWidth;
        $('#h-score').classList.add('bump');
        if (n >= 2) input.rumble(0.5, 140);
        break;
      }
      case 'reboot':
        audio.play('reboot');
        say(e.belowSla ? 'rebootBad' : 'reboot', e.belowSla ? 3 : 2);
        break;
      case 'vulnwarn':
        audio.play('warn', pan(e.col), e.sev);
        if (e.sev === 3) say('critical', 1);
        break;
      case 'vulnland': audio.play('land', pan(e.x), e.sev); break;
      case 'exploit':
        audio.play('exploit', pan(e.x));
        say('exploit', 3);
        input.rumble(0.9, 300);
        break;
      case 'zerodaywarn':
        audio.play('zeroday');
        say('zeroday', 3);
        toast(t('⚠ Zero-day! A legacy row is coming up from below'), 2200);
        break;
      case 'zeroday': audio.play('push'); input.rumble(0.8, 250); break;
      case 'windowlow': audio.play('windowlow'); say('window', 2); break;
      case 'windowmissed':
        audio.play('missed');
        say('missed', 3);
        toast(t('Window missed! Emergency change: {time} to finish', { time: fmtTime(game.window) }), 3000);
        break;
      case 'patience':
        audio.play('patience');
        say(e.mark <= 10 ? 'furious' : 'angry', 3);
        break;
      case 'levelclear': {
        audio.play('levelclear');
        say('levelclear', 3);
        const next = Math.min(LEVEL_COUNT, e.n + 1);
        if ((progress[game.diff.id] || 1) < next) {
          progress[game.diff.id] = next;
          S.saveProgress(progress);
        }
        const st = e.stats;
        const sums = { patched: st.patched, rows: st.lines, n: st.reboots };
        banner(e.last ? t('Final month complete') : t('Month {n} complete', { n: e.n }), t('{month} PATCHED', { month: t(e.lv.month).toUpperCase() }),
          st.reboots === 1 ? t('{patched} vulnerabilities fixed · {rows} rows · {n} reboot', sums) : t('{patched} vulnerabilities fixed · {rows} rows · {n} reboots', sums), [
          [t('Window bonus'), '+' + e.windowBonus.toLocaleString(locale())],
          [`SLA ${e.uptime.toFixed(2)}% / ${e.sla}%`, e.slaBonus ? '+' + e.slaBonus.toLocaleString(locale()) : t('missed')],
          [t('CISO mood bonus'), '+' + e.patienceBonus.toLocaleString(locale())],
        ], e.last ? '' : t('Next: {month} · {env}', { month: t(levelInfo(e.n + 1).month), env: t(levelInfo(e.n + 1).env) }), 3800);
        later(4000, () => {
          if (game && game.state === 'clear') game.nextLevel();
        });
        break;
      }
      case 'victory':
        audio.play('victory');
        say('victory', 3);
        later(2600, () => endGame(false));
        break;
      case 'gameover':
        audio.play('gameover');
        say(e.reason === 'fired' ? 'fired' : 'crash', 4);
        input.rumble(1, 500);
        later(1900, () => endGame(false));
        break;
      default:
        break;
    }
  }
}

// ------------------------------------------------------------------ HUD

function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function setText(id, v) {
  if (hudCache[id] === v) return;
  hudCache[id] = v;
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}

function setStyle(id, prop, v) {
  const k = id + prop;
  if (hudCache[k] === v) return;
  hudCache[k] = v;
  document.getElementById(id).style[prop] = v;
}

function setClass(id, cls, on) {
  const k = id + '.' + cls;
  if (hudCache[k] === on) return;
  hudCache[k] = on;
  document.getElementById(id).classList.toggle(cls, on);
}

function buildNextList() {
  const g = game;
  const n = g ? (layoutInfo.tall ? Math.min(3, g.diff.previews) : g.diff.previews) : 3;
  const list = $('#next-list');
  if (list.children.length === n) return;
  list.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas');
    list.appendChild(c);
  }
  hudCache = {};
}

function updateHud(dt) {
  const g = game;
  if (!g) return;
  setText('h-month', t(g.lv.month));
  setText('h-env', t(g.lv.env));
  setText('h-score', g.score.toLocaleString(locale()));
  setText('h-hi', Math.max(hiScore, g.score).toLocaleString(locale()));
  setText('h-lines', String(g.lines));
  setText('h-patched', String(g.patched));
  setText('h-target', String(g.target));
  setStyle('h-goalbar', 'width', Math.min(100, (100 * g.patched) / g.target).toFixed(1) + '%');
  const counts = g.vulnCounts().bySev;
  const sevKey = counts.join(',');
  if (hudCache.sevs !== sevKey) {
    hudCache.sevs = sevKey;
    const el = $('#h-sevs');
    el.innerHTML = '';
    counts.forEach((n, i) => {
      const b = document.createElement('i');
      b.className = 's' + i + (n ? '' : ' zero');
      b.textContent = t(SEVERITIES[i].name)[0] + n;
      b.title = t('{severity}: {n} open', { severity: t(SEVERITIES[i].name), n });
      el.appendChild(b);
    });
  }
  setText('h-window', fmtTime(g.window));
  setStyle('h-windowbar', 'width', Math.max(0, (100 * g.window) / g.windowMax).toFixed(1) + '%');
  setClass('h-window', 'low', g.window <= 10 && g.state === 'play');
  setClass('h-window', 'emergency', g.emergencies > 0);
  setText('h-uptime', g.uptime.toFixed(2) + '%');
  setText('h-sla', `SLA ${g.sla}%`);
  setClass('h-uptime', 'bad', g.uptime < g.sla);
  setClass('h-uptime', 'ok', g.uptime >= g.sla);
  // the uptime bar shows the last 2 percent (98-100)
  const upk = (u) => Math.max(0, Math.min(100, ((u - 98) / 2) * 100));
  setStyle('h-upbar', 'width', upk(g.uptime).toFixed(1) + '%');
  setStyle('h-slamark', 'left', upk(g.sla).toFixed(1) + '%');
  setStyle('h-patience', 'width', g.patience.toFixed(1) + '%');
  setStyle('h-patience', '--w', String(Math.max(1, (10000 / Math.max(1, g.patience)).toFixed(0))));
  const m = mood(g.patience);
  setText('h-mood', `${t(m.name)} · ${Math.round(g.patience)}%`);
  setClass('h-mood', 'angry', g.patience < 25);

  // window ticks during the last ten seconds
  if (g.state === 'play' && g.window <= 10 && g.freeze <= 0) {
    const s = Math.ceil(g.window);
    if (s !== lastTick) {
      lastTick = s;
      audio.play('tick');
    }
  }

  // previews
  renderer.drawMini($('#c-hold'), g.hold, clock, g.holdUsed);
  const cs = $$('#next-list canvas');
  cs.forEach((c, i) => renderer.drawMini(c, g.queue[i], clock));
  drawCiso($('#c-ciso'), g.patience, clock, talkT > 0 ? Math.abs(Math.sin(clock * 18)) : 0, renderer.dpr);
  if (bubbleT > 0) {
    bubbleT -= dt;
    if (bubbleT <= 0) $('#h-bubble').classList.add('hidden');
  }
  talkT = Math.max(0, talkT - dt);

  // threat feed (a few times a second)
  feedT -= dt;
  if (feedT <= 0 && !$('#p-feed').classList.contains('hidden')) {
    feedT = 0.25;
    const list = g.vulnList().slice(0, 5);
    const ol = $('#h-feed');
    ol.innerHTML = '';
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = t('All clear.');
      ol.appendChild(li);
    }
    for (const v of list) {
      const li = document.createElement('li');
      if (v.exploited) li.className = 'x';
      li.style.color = curLook.sev[v.sev];
      li.innerHTML = '<i class="sev"></i><span class="id"></span><span class="t"><b></b></span>';
      li.querySelector('.sev').className = 'sev s' + v.sev;
      li.querySelector('.sev').textContent = t(SEVERITIES[v.sev].name)[0];
      li.querySelector('.id').textContent = v.id;
      li.querySelector('.t b').style.width = Math.max(0, (100 * v.life) / v.max).toFixed(0) + '%';
      ol.appendChild(li);
    }
  }
}

// ------------------------------------------------------------------ loop

function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  clock += dt;
  if (game && mode === 'play') {
    if (autoplay) playerBot.update(game, dt);
    input.update(dt, (dx) => game.move(dx));
    game.setSoftDrop(input.softDrop());
    game.update(dt);
    handleEvents(game.drainEvents());
    if (clock % 1 < dt) playMusicFor();
  } else if (!game && demo) {
    bot.update(demo, dt);
    demo.update(dt);
    handleEvents(demo.drainEvents(), true);
    if (demo.state === 'clear') demo.nextLevel();
    if (demo.state === 'over' || demo.state === 'won' || demo.levelTime > 150) newDemo();
  }
  if (game) updateHud(dt);
  renderer.frame(game || demo, dt, clock, { paused: (mode !== 'play' && !!game) || (!game && !!demo), dim: !game && !!demo });
  requestAnimationFrame(loop);
}

boot();
