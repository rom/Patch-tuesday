// The six difficulty tiers. Every value is a multiplier on the normal
// game:
//   gravity   fall speed of the patches
//   vulns     how often vulnerabilities drop in
//   exploit   time before an unpatched vulnerability is exploited (> 1 = more time)
//   patience  how fast the CISO loses patience
//   window    length of the maintenance window
//   reboot    uptime lost per reboot
//   score     points
// plus previews (patches shown in the queue), lock (lock delay in s) and
// warn (seconds a vulnerability is announced before it drops).
import { N_ } from './i18n.js';

export const DIFFICULTIES = [
  { id: 'super-easy', name: N_('Super Easy'), blurb: N_('An intern could do it. Slow drops, a patient CISO, long windows.'),
    gravity: 0.55, vulns: 0.7, exploit: 1.8, patience: 0.4, window: 1.5, reboot: 0.5, score: 0.5, previews: 5, lock: 0.8, warn: 2.0 },
  { id: 'easy', name: N_('Easy'), blurb: N_('A quiet month. Plenty of time to read the release notes.'),
    gravity: 0.75, vulns: 0.85, exploit: 1.35, patience: 0.7, window: 1.25, reboot: 0.75, score: 0.75, previews: 4, lock: 0.65, warn: 1.7 },
  { id: 'normal', name: N_('Normal'), blurb: N_('A regular Patch Tuesday.'),
    gravity: 1, vulns: 1, exploit: 1, patience: 1, window: 1, reboot: 1, score: 1, previews: 3, lock: 0.5, warn: 1.4 },
  { id: 'hard', name: N_('Hard'), blurb: N_('Out-of-band releases and an audit next week.'),
    gravity: 1.3, vulns: 1.15, exploit: 0.8, patience: 1.3, window: 0.9, reboot: 1.25, score: 1.5, previews: 3, lock: 0.45, warn: 1.2 },
  { id: 'super-hard', name: N_('Super Hard'), blurb: N_('Zero-days before breakfast. The board is watching.'),
    gravity: 1.65, vulns: 1.3, exploit: 0.65, patience: 1.65, window: 0.8, reboot: 1.5, score: 2, previews: 2, lock: 0.4, warn: 1.0 },
  { id: 'insane', name: N_('Insane'), blurb: N_('Everything is critical and the CISO has had it.'),
    gravity: 2.1, vulns: 1.5, exploit: 0.5, patience: 2.1, window: 0.7, reboot: 2, score: 3, previews: 1, lock: 0.35, warn: 0.8 },
];

export function difficulty(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[2];
}
