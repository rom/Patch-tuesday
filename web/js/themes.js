// Colour themes. A theme sets the patch colours, the severity colours, the
// interface accents and (optionally) its own background scene; "auto"
// follows the environment of each level.

import { N_ } from './i18n.js';

export const PIECE_SETS = {
  neon: { I: '#36e2ff', J: '#3f7bff', L: '#ff9f2e', O: '#ffe14d', S: '#46f08a', T: '#c06bff', Z: '#ff4f7b' },
  cool: { I: '#5fe1ff', J: '#5b8cff', L: '#9b8cff', O: '#c9f1ff', S: '#3fd6b5', T: '#7f6bff', Z: '#3fa1d6' },
  phosphor: { I: '#7dff9a', J: '#3fd66a', L: '#b6ff7d', O: '#d8ffcf', S: '#58f07a', T: '#2fbf5a', Z: '#9cff3f' },
  bsod: { I: '#ffffff', J: '#9ed0ff', L: '#ffd86b', O: '#e8f2ff', S: '#7ff0ff', T: '#c4c9ff', Z: '#ff9ec4' },
  synth: { I: '#3ff6ff', J: '#7a5cff', L: '#ff8a3d', O: '#ffd23f', S: '#3fffb0', T: '#ff3fd0', Z: '#ff3f6e' },
  day: { I: '#00a6d6', J: '#2f5bd8', L: '#e8771a', O: '#e0b400', S: '#1fa65a', T: '#8a3fd8', Z: '#d8304f' },
  solar: { I: '#2aa198', J: '#268bd2', L: '#cb4b16', O: '#b58900', S: '#859900', T: '#6c71c4', Z: '#dc322f' },
  // Okabe-Ito: distinguishable with the common colour vision deficiencies
  contrast: { I: '#56b4e9', J: '#0072b2', L: '#e69f00', O: '#f0e442', S: '#009e73', T: '#cc79a7', Z: '#d55e00' },
};

export const SEV_SETS = {
  normal: ['#3fa9ff', '#ffd23f', '#ff8a2f', '#ff2f5f'],
  contrast: ['#56b4e9', '#f0e442', '#e69f00', '#ff2020'],
};

// ui: a = main accent, b = second accent, fg/bg/panel for the menus.
export const THEMES = [
  { id: 'auto', name: N_('Per environment'), pieces: 'neon', sev: 'normal', scene: null, ui: null, dark: true },
  { id: 'datacenter', name: N_('Datacenter'), pieces: 'cool', sev: 'normal', scene: 'racks',
    pal: { bg0: '#03070f', bg1: '#0a1a33', glow: '#4fc3ff', accent: '#3fffd5', grid: '#123a66' }, dark: true },
  { id: 'terminal', name: N_('Green terminal'), pieces: 'phosphor', sev: 'normal', scene: 'terminal',
    pal: { bg0: '#000400', bg1: '#021405', glow: '#38ff6a', accent: '#b6ff38', grid: '#0b3d14' }, dark: true, crt: true },
  { id: 'bluescreen', name: N_('Blue screen'), pieces: 'bsod', sev: 'normal', scene: 'bsod',
    pal: { bg0: '#0a2a8a', bg1: '#1050c8', glow: '#ffffff', accent: '#9ed0ff', grid: '#3a6ad8' }, dark: true },
  { id: 'synthwave', name: N_('Synthwave'), pieces: 'synth', sev: 'normal', scene: 'grid',
    pal: { bg0: '#0c0220', bg1: '#3a0a4a', glow: '#ff3fd0', accent: '#3ff6ff', grid: '#ff3fd0' }, dark: true },
  { id: 'daylight', name: N_('Daylight office'), pieces: 'day', sev: 'normal', scene: 'office',
    pal: { bg0: '#dfe8f5', bg1: '#f7fbff', glow: '#2f6bd8', accent: '#e8771a', grid: '#b8c8e0' }, dark: false },
  { id: 'solarized', name: N_('Solarized'), pieces: 'solar', sev: 'normal', scene: 'circuit',
    pal: { bg0: '#002b36', bg1: '#073642', glow: '#2aa198', accent: '#b58900', grid: '#0f4d5c' }, dark: true },
  { id: 'contrast', name: N_('High contrast'), pieces: 'contrast', sev: 'contrast', scene: 'plain',
    pal: { bg0: '#000000', bg1: '#000000', glow: '#ffffff', accent: '#f0e442', grid: '#555555' }, dark: true },
];

export function theme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

// look returns everything the renderer needs for a level in a theme.
export function look(themeId, lv) {
  const t = theme(themeId);
  const pal = t.pal || lv.pal;
  return {
    id: t.id,
    pal,
    scene: t.scene || lv.scene,
    pieces: PIECE_SETS[t.pieces],
    sev: SEV_SETS[t.sev],
    dark: t.dark,
    crt: !!t.crt,
  };
}

// How the pieces are drawn: as hardware (keyboards, monitors, tapes…) or
// as classic blocks.
export const BLOCK_STYLES = [
  { id: 'hardware', name: N_('Hardware') },
  { id: 'glossy', name: N_('Classic blocks: glossy') },
  { id: 'flat', name: N_('Classic blocks: flat') },
  { id: 'neon', name: N_('Classic blocks: neon outline') },
  { id: 'pixel', name: N_('Classic blocks: retro pixel') },
];
