// The CISO: a small animated portrait whose mood follows the patience
// meter, and the lines they say.

import { N_ } from './i18n.js';

const TAU = Math.PI * 2;

export const QUOTES = {
  start: [N_('Patch Tuesday. Again.'), N_('Let\'s keep prod up this time.'), N_('The auditors are watching.'), N_('Remember: no surprises.'), N_('I promised the board zero findings.')],
  patched: [N_('Good. Next.'), N_('That\'s what I like to see.'), N_('Ship it.'), N_('Nice catch.'), N_('One less thing on my list.'), N_('Put that in the report.')],
  critical: [N_('Critical? CRITICAL?!'), N_('Why is that red?'), N_('Fix that before it hits the news.'), N_('That one\'s on the CVE feed already.')],
  exploit: [N_('We\'re on the news, aren\'t we.'), N_('Who left that open?!'), N_('Call legal.'), N_('I\'m drafting the breach notice.'), N_('Lateral movement. Wonderful.')],
  reboot: [N_('Who approved this reboot?'), N_('Was there a change ticket?'), N_('Downtime. Great.'), N_('Users are calling the helpdesk.')],
  rebootBad: [N_('We blew the SLA!'), N_('Another reboot? Seriously?'), N_('Sales will hear about this.')],
  quad: [N_('Now THAT is a deployment.'), N_('Four in one go? Promotion material.'), N_('Beautiful change window.')],
  window: [N_('Ten seconds left in the window!'), N_('Wrap it up!'), N_('The window is closing!')],
  missed: [N_('We missed the window.'), N_('Emergency change. Again.'), N_('The CAB will hear about this.')],
  zeroday: [N_('Zero-day incoming!'), N_('It\'s in the wild!'), N_('Drop everything!')],
  angry: [N_('My patience is wearing thin.'), N_('Do I need to escalate this?'), N_('I have a board meeting in an hour.')],
  furious: [N_('One more and you\'re done.'), N_('I\'m updating my LinkedIn.'), N_('This is a resume-generating event.')],
  levelclear: [N_('Window closed. Nicely done.'), N_('Change completed successfully.'), N_('Green across the board.'), N_('Drinks are on me. Not really.')],
  fired: [N_('Clear your desk.'), N_('You\'re fired.'), N_('Security will escort you out.')],
  crash: [N_('Prod is DOWN!'), N_('Everything is on fire.'), N_('Blue screens everywhere!')],
  victory: [N_('A whole year without a breach. Unbelievable.'), N_('You\'ve earned the holidays.')],
};

export function quote(kind, r = Math.random) {
  const l = QUOTES[kind] || QUOTES.start;
  return l[Math.floor(r() * l.length)];
}

export function mood(p) {
  if (p > 70) return { id: 'calm', name: N_('Calm') };
  if (p > 45) return { id: 'wary', name: N_('Concerned') };
  if (p > 25) return { id: 'annoyed', name: N_('Annoyed') };
  if (p > 10) return { id: 'angry', name: N_('Angry') };
  return { id: 'furious', name: N_('Furious') };
}

// drawCiso draws the portrait for a patience of p (0-100) at time t.
// talk (0..1) opens the mouth.
export function drawCiso(canvas, p, t, talk = 0, dpr = 1) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const s = Math.min(w, h);
  const cx = w / 2;
  const anger = Math.max(0, Math.min(1, (70 - p) / 65));
  const shake = anger > 0.85 ? Math.sin(t * 40) * s * 0.008 : 0;
  // backdrop
  const bg = c.createRadialGradient(cx, h * 0.45, s * 0.1, cx, h * 0.45, s * 0.7);
  bg.addColorStop(0, `rgb(${Math.round(30 + 120 * anger)},${Math.round(60 - 30 * anger)},${Math.round(110 - 70 * anger)})`);
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(cx + shake, h * 0.52);
  const u = s / 100;
  // suit
  c.fillStyle = '#1c2230';
  c.beginPath();
  c.moveTo(-40 * u, 50 * u);
  c.quadraticCurveTo(-38 * u, 22 * u, -14 * u, 18 * u);
  c.lineTo(14 * u, 18 * u);
  c.quadraticCurveTo(38 * u, 22 * u, 40 * u, 50 * u);
  c.closePath();
  c.fill();
  // shirt and tie
  c.fillStyle = '#e8eef8';
  c.beginPath();
  c.moveTo(-10 * u, 18 * u);
  c.lineTo(0, 34 * u);
  c.lineTo(10 * u, 18 * u);
  c.closePath();
  c.fill();
  c.fillStyle = anger > 0.6 ? '#c0283c' : '#2f5bd8';
  c.beginPath();
  c.moveTo(-3 * u, 20 * u);
  c.lineTo(3 * u, 20 * u);
  c.lineTo(5 * u, 40 * u);
  c.lineTo(0, 46 * u);
  c.lineTo(-5 * u, 40 * u);
  c.closePath();
  c.fill();
  // neck
  const skin = `rgb(${Math.round(240 - 10 * anger)},${Math.round(196 - 80 * anger)},${Math.round(160 - 70 * anger)})`;
  c.fillStyle = skin;
  c.fillRect(-7 * u, 8 * u, 14 * u, 12 * u);
  // head
  c.beginPath();
  c.ellipse(0, -8 * u, 21 * u, 25 * u, 0, 0, TAU);
  c.fill();
  // ears
  c.beginPath();
  c.ellipse(-21 * u, -6 * u, 4 * u, 6 * u, 0, 0, TAU);
  c.ellipse(21 * u, -6 * u, 4 * u, 6 * u, 0, 0, TAU);
  c.fill();
  // hair (silver, slicked)
  c.fillStyle = '#b8bcc8';
  c.beginPath();
  c.moveTo(-22 * u, -8 * u);
  c.quadraticCurveTo(-24 * u, -36 * u, 0, -35 * u);
  c.quadraticCurveTo(24 * u, -36 * u, 22 * u, -8 * u);
  c.quadraticCurveTo(18 * u, -24 * u, 4 * u, -25 * u);
  c.quadraticCurveTo(-14 * u, -26 * u, -22 * u, -8 * u);
  c.fill();
  // glasses
  c.strokeStyle = '#111';
  c.lineWidth = 1.6 * u;
  c.fillStyle = 'rgba(160,200,255,0.25)';
  for (const k of [-1, 1]) {
    c.beginPath();
    c.roundRect ? c.roundRect(k * 10 * u - 7 * u, -12 * u, 14 * u, 10 * u, 3 * u) : c.rect(k * 10 * u - 7 * u, -12 * u, 14 * u, 10 * u);
    c.fill();
    c.stroke();
  }
  c.beginPath();
  c.moveTo(-3 * u, -8 * u);
  c.lineTo(3 * u, -8 * u);
  c.stroke();
  // eyes (blink now and then)
  const blink = (t % 4.3) < 0.12 ? 0.15 : 1;
  c.fillStyle = '#111';
  for (const k of [-1, 1]) {
    c.beginPath();
    c.ellipse(k * 10 * u, -7 * u, 1.9 * u, 1.9 * u * blink * (1 - anger * 0.3), 0, 0, TAU);
    c.fill();
  }
  // eyebrows: relaxed -> furrowed
  c.lineWidth = 2.4 * u;
  c.lineCap = 'round';
  c.strokeStyle = '#6a6e7a';
  for (const k of [-1, 1]) {
    c.beginPath();
    c.moveTo(k * 4 * u, (-15 + 4 * anger) * u);
    c.lineTo(k * 15 * u, (-16 - 2 * anger) * u);
    c.stroke();
  }
  // mouth: smile -> flat -> frown; opens when talking
  const curve = (1 - anger * 2) * 4 * u;
  const open = talk * (2 + anger * 3) * u;
  c.strokeStyle = '#5a1a1a';
  c.lineWidth = 1.8 * u;
  c.beginPath();
  c.moveTo(-7 * u, 7 * u);
  c.quadraticCurveTo(0, 7 * u + curve, 7 * u, 7 * u);
  if (open > 0.3 * u) {
    c.quadraticCurveTo(0, 7 * u + curve + open * 2, -7 * u, 7 * u);
    c.fillStyle = '#3a0a0a';
    c.fill();
  }
  c.stroke();
  // vein and sweat when annoyed
  if (anger > 0.45) {
    c.strokeStyle = '#c0283c';
    c.lineWidth = 1.4 * u;
    c.beginPath();
    c.moveTo(11 * u, -26 * u);
    c.lineTo(14 * u, -23 * u);
    c.moveTo(16 * u, -27 * u);
    c.lineTo(13 * u, -24 * u);
    c.stroke();
  }
  if (anger > 0.3) {
    const sy = ((t * 0.6) % 1) * 10 * u;
    c.fillStyle = 'rgba(140,200,255,0.85)';
    c.beginPath();
    c.ellipse(-20 * u, (-16 * u) + sy, 1.8 * u, 2.6 * u, 0, 0, TAU);
    c.fill();
  }
  // steam when furious
  if (anger > 0.8) {
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.8 + i / 4) % 1;
      c.fillStyle = `rgba(255,255,255,${0.5 * (1 - k)})`;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.arc(side * (24 + k * 8) * u, (-14 - k * 22) * u, (2 + k * 5) * u, 0, TAU);
        c.fill();
      }
    }
  }
  c.restore();
}
