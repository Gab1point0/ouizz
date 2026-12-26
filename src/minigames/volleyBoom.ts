// « Junior : le roi de la récep » : la mise en scène du smash dans les 3 mètres (demande de Gabin : « faut qu'on ressente que ce soit plus puissant »).
// La salle s'assombrit, le ballon s'enflamme, puis explosion : éclair, onde de choc, boule de feu, éclats de parquet, fumée, sol fissuré, flashs dans le public.
import { GROUND, VIEW, W } from './volleyPhysics';
import { readyAudio, tone, whoosh } from './goastArt';

type C = CanvasRenderingContext2D;
const rnd = (i: number) => { const s = Math.sin(i * 91.17 + 17.3) * 24634.6345; return s - Math.floor(s); };
const clamp = (v: number) => Math.max(0, Math.min(1, v));

export interface Fx { fire: HTMLCanvasElement; smoke: HTMLCanvasElement; flash: HTMLCanvasElement }
/** Halos peints une fois (aucun dégradé calculé pendant la partie). */
export function makeFx(): Fx {
  const ball = (stops: [number, string][]) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!, g = c.createRadialGradient(64, 64, 2, 64, 64, 64); for (const [o, k] of stops) g.addColorStop(o, k); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return cv; };
  return {
    fire: ball([[0, 'rgba(255,255,235,1)'], [0.25, 'rgba(255,226,92,1)'], [0.52, 'rgba(255,128,24,.92)'], [0.78, 'rgba(226,40,20,.5)'], [1, 'rgba(180,20,20,0)']]),
    smoke: ball([[0, 'rgba(92,80,88,.85)'], [0.6, 'rgba(70,62,74,.45)'], [1, 'rgba(60,54,66,0)']]),
    flash: ball([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,250,214,.9)'], [1, 'rgba(255,220,120,0)']]),
  };
}
const puff = (c: C, i: HTMLCanvasElement, x: number, y: number, r: number, a: number) => { if (a <= 0 || r <= 0) return; c.globalAlpha = Math.min(1, a); c.drawImage(i, x - r, y - r, r * 2, r * 2); };

/** Salle assombrie et lignes de vitesse qui filent vers le ballon (k : 0 → 1). */
export function drawTension(c: C, x: number, y: number, k: number, t: number) {
  if (k <= 0) return;
  c.save(); c.fillStyle = `rgba(7,5,26,${0.6 * k})`; c.fillRect(VIEW.x, VIEW.y - 20, VIEW.w, VIEW.h + 40);
  c.fillStyle = `rgba(255,240,200,${0.34 * k})`;
  const s = Math.floor(t / 45);
  for (let i = 0; i < 18; i++) {
    const a = ((i + rnd(i + s * 31)) / 18) * Math.PI * 2, r0 = 62 + rnd(i * 3 + s) * 60, w = 0.008 + rnd(i * 7 + s) * 0.014;
    c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a - w) * 520, y + Math.sin(a - w) * 520); c.lineTo(x + Math.cos(a + w) * 520, y + Math.sin(a + w) * 520); c.fill();
  }
  c.restore();
}
/** Ballon en feu : flammes derrière lui, dans l'axe du smash. `power` : 0 → 1 pendant l'arrêt sur image. */
export function drawComet(c: C, fx: Fx, x: number, y: number, a: number, power: number, len: number, t: number) {
  c.save();
  for (let i = 11; i >= 0; i--) { const q = i / 11, w = Math.sin(t / 28 + i * 1.9) * 5 * q; puff(c, fx.fire, x - Math.cos(a) * len * q - Math.sin(a) * w, y - Math.sin(a) * len * q + Math.cos(a) * w, (25 - q * 17) * power, 0.95 - q * 0.6); }
  c.restore();
}
/** Fissures du sol : restent jusqu'au service suivant (k : 1 → 0). */
export function drawCrater(c: C, x: number, k: number, seed: number) {
  if (k <= 0) return;
  const y = GROUND + 4;
  c.save(); c.globalAlpha = Math.min(1, k); c.fillStyle = 'rgba(24,12,20,.62)'; c.beginPath(); c.ellipse(x, y, 27, 6.5, 0, 0, 7); c.fill();
  c.strokeStyle = '#1b0f18'; c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + rnd(i + seed) * 0.5, l = 26 + rnd(i * 5 + seed) * 26; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 3); c.lineTo(x + Math.cos(a + 0.16) * l * 0.62, y + Math.sin(a + 0.16) * l * 0.2); c.lineTo(x + Math.cos(a - 0.04) * l, y + Math.sin(a - 0.04) * l * 0.27); c.stroke(); }
  c.restore();
}
/** L'explosion ; t = ms depuis l'impact. */
export function drawBoom(c: C, fx: Fx, x: number, t: number, seed: number) {
  if (t < 0 || t > 1200) return;
  const y = GROUND - 4, out = (d: number) => 1 - (1 - clamp(t / d)) ** 3;
  c.save();
  // fumée, puis boule de feu en choux-fleurs
  for (let i = 0; i < 7; i++) { const a = -Math.PI * ((i + 0.5) / 7), d = (34 + rnd(i + seed) * 40) * out(700); puff(c, fx.smoke, x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.8 - t * 0.03, 17 + 24 * out(800), 0.8 * (1 - clamp((t - 250) / 850))); }
  const f = 1 - clamp((t - 130) / 330);
  if (f > 0) { for (let i = 0; i < 7; i++) { const a = -Math.PI * ((i + rnd(i + seed) * 0.8) / 7), d = 46 * out(260) * (0.6 + rnd(i * 3 + seed) * 0.7); puff(c, fx.fire, x + Math.cos(a) * d, y + Math.sin(a) * d, (24 + 17 * out(200)) * (0.45 + f * 0.55), f); } puff(c, fx.fire, x, y - 10, 58 * out(160) * (0.4 + f * 0.6), f); }
  // colonne de lumière
  const col = 1 - clamp(t / 360);
  if (col > 0) { c.globalAlpha = col * 0.75; c.fillStyle = '#fff3b0'; const w = 17 * col + 2; c.beginPath(); c.moveTo(x - w, y + 6); c.lineTo(x - w * 0.45, y - 330 * out(140)); c.lineTo(x + w * 0.45, y - 330 * out(140)); c.lineTo(x + w, y + 6); c.fill(); }
  // ondes de choc : au sol et dans l'air
  for (const [d, r, w] of [[520, 175, 8], [680, 118, 4]]) { const k = clamp(t / d); if (k < 1) { c.globalAlpha = (1 - k) * 0.95; c.strokeStyle = r > 150 ? '#fff' : '#ffd24a'; c.lineWidth = w * (1 - k) + 0.6; c.beginPath(); c.ellipse(x, GROUND + 4, r * out(d), r * 0.2 * out(d), 0, 0, 7); c.stroke(); } }
  { const k = clamp(t / 380); if (k < 1) { c.globalAlpha = (1 - k) * 0.6; c.strokeStyle = '#fff'; c.lineWidth = 6 * (1 - k); c.beginPath(); c.arc(x, y, 145 * out(380), Math.PI, 0); c.stroke(); } }
  // éclats de parquet
  c.globalAlpha = 1 - clamp((t - 700) / 400); c.strokeStyle = '#1d1420'; c.lineWidth = 1.3;
  for (let i = 0; i < 20; i++) {
    const vx = (rnd(i + seed) - 0.5) * 0.62, vy = -0.3 - rnd(i * 3 + seed) * 0.42, X = x + vx * t, Y = Math.min(GROUND + 5 + rnd(i) * 10, y + vy * t + 0.00062 * t * t), s = 3 + rnd(i * 9 + seed) * 5;
    c.save(); c.translate(X, Y); c.rotate(rnd(i * 5) * 6 + t * 0.012 * (rnd(i) - 0.5) * 2); c.fillStyle = ['#2fbf71', '#239458', '#f0c27a', '#c98a45'][i % 4]; c.beginPath(); c.rect(-s, -s * 0.36, s * 2, s * 0.72); c.fill(); c.stroke(); c.restore();
  }
  // étincelles
  c.lineCap = 'round';
  for (let i = 0; i < 24; i++) { const k = clamp(t / (420 + rnd(i) * 300)); if (k >= 1) continue; const a = -Math.PI * rnd(i * 7 + seed), d = (70 + rnd(i * 11) * 130) * (1 - (1 - k) ** 2), l = 13 * (1 - k); c.globalAlpha = 1 - k; c.strokeStyle = i % 3 ? '#ffd24a' : '#fff'; c.lineWidth = 2.2; const X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d + 40 * k * k; c.beginPath(); c.moveTo(X, Y); c.lineTo(X - Math.cos(a) * l, Y - Math.sin(a) * l); c.stroke(); }
  // éclair de l'impact
  puff(c, fx.flash, x, y - 12, 210, 1 - clamp(t / 170));
  c.restore();
}
/** Flashs d'appareils photo dans les tribunes. */
export function drawFlashes(c: C, fx: Fx, t: number, seed: number) {
  if (t < 60 || t > 1200) return;
  c.save();
  for (let i = 0; i < 16; i++) { const k = (t - 60 - rnd(i * 13 + seed) * 900) / 130; if (k > 0 && k < 1) puff(c, fx.flash, 60 + rnd(i * 3 + seed) * (W - 90), GROUND - 215 + rnd(i * 7 + seed) * 150, 19 * Math.sin(k * Math.PI), 1); }
  c.restore();
}

/** Limiteur puis volume : bien plus fort que les autres bruits du jeu, sans saturer. */
const limited = (c: AudioContext) => { const l = c.createDynamicsCompressor(), g = c.createGain(); g.gain.value = 2.1; l.threshold.value = -9; l.ratio.value = 12; l.attack.value = 0.001; l.connect(g).connect(c.destination); setTimeout(() => g.disconnect(), 3500); return l; };
/** Frappe surpuissante : le souffle qui monte, puis le coup. `wait` = arrêt sur image (s). */
export function sndMega(wait: number) { const c = readyAudio(); if (!c) return; const o = limited(c); tone(c, 'triangle', 420, 60, 0.7, 0, 0.14, 0.003, o); whoosh(c, 500, 3800, 0.4, wait, 0, o); tone(c, 'sawtooth', 160, 640, 0.06, 0, wait, wait * 0.8, o); whoosh(c, 3400, 700, 0.6, 0.18, wait, o); }
/** Explosion et public qui hurle. */
export function sndBoom() {
  const c = readyAudio(); if (!c) return;
  const o = limited(c);
  tone(c, 'sine', 150, 34, 1, 0, 0.75, 0.003, o); tone(c, 'triangle', 95, 40, 0.5, 0, 0.4, 0.003, o); whoosh(c, 1400, 130, 1.1, 0.5, 0, o); whoosh(c, 4200, 900, 0.5, 0.18, 0, o); whoosh(c, 420, 90, 0.8, 1.1, 0.08, o);
  whoosh(c, 650, 1150, 0.5, 1.5, 0.12, o); whoosh(c, 1300, 1700, 0.25, 1.3, 0.2, o); // public
  [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(c, 'square', f, f, 0.05, 0.22 + i * 0.075, i === 4 ? 0.5 : 0.13, 0.006, o); tone(c, 'triangle', f, f, 0.16, 0.22 + i * 0.075, i === 4 ? 0.6 : 0.15, 0.006, o); });
}
