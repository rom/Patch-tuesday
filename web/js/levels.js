// The twelve levels: one Patch Tuesday for every month of the year, each
// in a bigger and more fragile part of the company.
//
//   gravity   patch fall speed in rows per second (normal difficulty)
//   window    maintenance window in seconds
//   target    vulnerabilities to patch before the window closes
//   every     average seconds between two vulnerability drops
//   sev       relative weights of low, medium, high and critical findings
//   exploit   scale of the time before a finding is exploited
//   reboot    chance that a patch needs a reboot
//   zeroDay   seconds between zero-day rows pushed in from below (0 = none)
//   drain     CISO patience lost per second
//   sla       uptime the month must stay above, in percent
//   scene     background scene, music: the level's tune

import { N_ } from './i18n.js';

export const SEVERITIES = [
  { id: 'low', name: N_('Low'), life: 60, points: 50, calm: 3, anger: 6 },
  { id: 'medium', name: N_('Medium'), life: 45, points: 120, calm: 5, anger: 10 },
  { id: 'high', name: N_('High'), life: 32, points: 250, calm: 8, anger: 15 },
  { id: 'critical', name: N_('Critical'), life: 22, points: 500, calm: 12, anger: 22 },
];

const L = (o) => o;

export const LEVELS = [
  L({ month: N_('January'), env: N_('Dev Laptops'), gravity: 0.9, window: 120, target: 6, every: 8.5, sev: [6, 3, 1, 0], exploit: 1.3, reboot: 0.045, zeroDay: 0, drain: 0.22, sla: 99.0,
    scene: 'office', pal: { bg0: '#070b1c', bg1: '#13204a', glow: '#4fc3ff', accent: '#7cf2c4', grid: '#2a3d7a' },
    music: { root: 57, mode: 'dorian', tempo: 108, lead: 'square', drums: 0, prog: 0 },
    tip: N_('Fill a row to deploy the patches in it. Every vulnerability in a cleared row is fixed.') }),
  L({ month: N_('February'), env: N_('Test Lab'), gravity: 1.1, window: 120, target: 7, every: 8, sev: [5, 4, 1, 0], exploit: 1.2, reboot: 0.05, zeroDay: 0, drain: 0.25, sla: 99.0,
    scene: 'circuit', pal: { bg0: '#06140f', bg1: '#0d3324', glow: '#5dffa8', accent: '#d4ff5d', grid: '#1d5a40' },
    music: { root: 55, mode: 'minor', tempo: 112, lead: 'triangle', drums: 1, prog: 1 },
    tip: N_('Patches marked ⟳ need a reboot: they clear every row they land in, full or not, but cost uptime.') }),
  L({ month: N_('March'), env: N_('Print Servers'), gravity: 1.35, window: 118, target: 8, every: 7.6, sev: [4, 4, 2, 0.5], exploit: 1.15, reboot: 0.052, zeroDay: 0, drain: 0.28, sla: 99.1,
    scene: 'racks', pal: { bg0: '#120a1c', bg1: '#2c1745', glow: '#c08bff', accent: '#ff9df2', grid: '#4a2c72' },
    music: { root: 60, mode: 'minor', tempo: 116, lead: 'sawtooth', drums: 2, prog: 2 },
    tip: N_('The ring around a vulnerability is its exploit timer. Let it run out and it spreads to its neighbours.') }),
  L({ month: N_('April'), env: N_('Mail Gateway'), gravity: 1.6, window: 115, target: 9, every: 7.2, sev: [3, 4, 3, 1], exploit: 1.1, reboot: 0.055, zeroDay: 0, drain: 0.31, sla: 99.2,
    scene: 'network', pal: { bg0: '#04121a', bg1: '#0a3040', glow: '#3ff0ff', accent: '#ffd25f', grid: '#165266' },
    music: { root: 52, mode: 'phrygian', tempo: 120, lead: 'square', drums: 3, prog: 3 },
    tip: N_('Hold a patch (C) to defer it. Handy for a reboot patch you do not want right now.') }),
  L({ month: N_('May'), env: N_('Intranet Wiki'), gravity: 1.9, window: 115, target: 10, every: 6.8, sev: [3, 4, 3, 1], exploit: 1.05, reboot: 0.058, zeroDay: 0, drain: 0.34, sla: 99.25,
    scene: 'hexrain', pal: { bg0: '#03110a', bg1: '#08281a', glow: '#38ff7a', accent: '#b6ff38', grid: '#0f4a2c' },
    music: { root: 57, mode: 'harmonic', tempo: 122, lead: 'triangle', drums: 0, prog: 4 },
    tip: N_('Clearing rows in a row builds a combo: every patched vulnerability scores more.') }),
  L({ month: N_('June'), env: N_('Web Farm'), gravity: 2.3, window: 112, target: 11, every: 6.4, sev: [2, 4, 3, 1.5], exploit: 1.0, reboot: 0.06, zeroDay: 0, drain: 0.37, sla: 99.3,
    scene: 'cloud', pal: { bg0: '#0b0f24', bg1: '#24306a', glow: '#7fb2ff', accent: '#ffb86b', grid: '#34448a' },
    music: { root: 62, mode: 'dorian', tempo: 126, lead: 'sawtooth', drums: 1, prog: 5 },
    tip: N_('Critical findings make the CISO lose patience faster until they are patched.') }),
  L({ month: N_('July'), env: N_('Domain Controllers'), gravity: 2.7, window: 110, target: 12, every: 6.1, sev: [2, 3, 4, 2], exploit: 0.95, reboot: 0.062, zeroDay: 48, drain: 0.4, sla: 99.4,
    scene: 'racks', pal: { bg0: '#1a0808', bg1: '#401414', glow: '#ff6b5f', accent: '#ffd36b', grid: '#6a2424' },
    music: { root: 53, mode: 'phrygian', tempo: 128, lead: 'square', drums: 2, prog: 6 },
    tip: N_('Zero-day! From now on legacy rows push in from below, each with a critical hole to fix.') }),
  L({ month: N_('August'), env: N_('Database Cluster'), gravity: 3.2, window: 110, target: 13, every: 5.8, sev: [2, 3, 4, 2], exploit: 0.9, reboot: 0.065, zeroDay: 42, drain: 0.43, sla: 99.45,
    scene: 'circuit', pal: { bg0: '#0d0a02', bg1: '#33280a', glow: '#ffc23f', accent: '#ff7a3f', grid: '#5c4a14' },
    music: { root: 58, mode: 'minor', tempo: 130, lead: 'triangle', drums: 3, prog: 7 },
    tip: N_('A reboot below the SLA makes the CISO very unhappy. Watch the uptime meter.') }),
  L({ month: N_('September'), env: N_('Kubernetes Fleet'), gravity: 3.8, window: 108, target: 14, every: 5.5, sev: [1, 3, 4, 3], exploit: 0.88, reboot: 0.068, zeroDay: 38, drain: 0.46, sla: 99.5,
    scene: 'network', pal: { bg0: '#030c1c', bg1: '#0b2c5c', glow: '#3f9bff', accent: '#3fffd5', grid: '#164682' },
    music: { root: 55, mode: 'dorian', tempo: 134, lead: 'sawtooth', drums: 0, prog: 0 },
    tip: N_('Pods everywhere. Keep the stack low and the criticals moving.') }),
  L({ month: N_('October'), env: N_('Payment Gateway'), gravity: 4.5, window: 105, target: 15, every: 5.2, sev: [1, 3, 4, 3], exploit: 0.85, reboot: 0.07, zeroDay: 34, drain: 0.5, sla: 99.55,
    scene: 'hexrain', pal: { bg0: '#10041a', bg1: '#33104d', glow: '#ff4fd8', accent: '#4ff3ff', grid: '#55207a' },
    music: { root: 60, mode: 'harmonic', tempo: 138, lead: 'square', drums: 1, prog: 3 },
    tip: N_('PCI auditors are on site. Every exploit costs double the nerves.') }),
  L({ month: N_('November'), env: N_('SCADA Plant'), gravity: 5.4, window: 105, target: 16, every: 5.0, sev: [1, 2, 4, 4], exploit: 0.8, reboot: 0.072, zeroDay: 30, drain: 0.54, sla: 99.6,
    scene: 'office', pal: { bg0: '#0f0c04', bg1: '#2e2408', glow: '#ffe14f', accent: '#ff5f3f', grid: '#54441a' },
    music: { root: 50, mode: 'phrygian', tempo: 142, lead: 'sawtooth', drums: 2, prog: 6 },
    tip: N_('Nobody has rebooted this PLC since 1998. Do not start now unless you must.') }),
  L({ month: N_('December'), env: N_('The Mainframe'), gravity: 6.5, window: 105, target: 18, every: 4.6, sev: [1, 2, 4, 5], exploit: 0.75, reboot: 0.075, zeroDay: 26, drain: 0.6, sla: 99.7,
    scene: 'cloud', pal: { bg0: '#05060a', bg1: '#1a1c2a', glow: '#e8ecff', accent: '#ff3f6b', grid: '#30344a' },
    music: { root: 57, mode: 'minor', tempo: 146, lead: 'square', drums: 3, prog: 2 },
    tip: N_('The last Patch Tuesday of the year. Get through it and everyone goes home for the holidays.') }),
];

export const LEVEL_COUNT = LEVELS.length;

// level returns the definition of level n (1-based) with its number.
export function level(n) {
  const i = Math.max(1, Math.min(LEVEL_COUNT, n)) - 1;
  return { ...LEVELS[i], n: i + 1, seed: 0x5eed + (i + 1) * 7919 };
}
