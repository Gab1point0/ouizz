// Dessins de « Junior : le roi de la récep » (vue de côté) : gymnase, terrain avec ses zones de points, filet et joueurs articulés.
// Aniki, Junior et le ballon de volley sont dans anikiBody.ts. Les joueurs sont des personnages inventés.
import { BALL_R, GROUND, H, HALF, NET, REACH, THREE, VIEW, W } from './volleyPhysics';
import { volleyball } from './anikiBody';

type C = CanvasRenderingContext2D;
const OUT = '#1d1420';
const rnd = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
export const COL = { '3m': '#2fbf71', fond: '#f4b62c', dehors: '#d64545' } as const;
const BACK = GROUND - 13, FRONT = GROUND + 22;
/** Le terrain est vu très légèrement de haut : les lignes s'écartent vers l'avant. */
const px = (x: number, front: boolean) => W / 2 + (x - W / 2) * (front ? 1.03 : 0.985);
const quad = (c: C, a: number, b: number) => { c.beginPath(); c.moveTo(px(a, false), BACK); c.lineTo(px(b, false), BACK); c.lineTo(px(b, true), FRONT); c.lineTo(px(a, true), FRONT); c.closePath(); };
const LEFT = NET.x - HALF, RIGHT = NET.x + HALF;

/** Décor fixe, dessiné une fois. */
export function makeGym(k: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(VIEW.w * k); cv.height = Math.round(VIEW.h * k);
  const c = cv.getContext('2d')!;
  c.scale(k, k); c.translate(-VIEW.x, -VIEW.y);
  const X0 = VIEW.x, Y0 = VIEW.y;
  const wall = c.createLinearGradient(0, Y0, 0, GROUND); wall.addColorStop(0, '#1d2b53'); wall.addColorStop(0.6, '#31508a'); wall.addColorStop(1, '#4a6fa8');
  c.fillStyle = wall; c.fillRect(X0, Y0, VIEW.w, VIEW.h);
  // charpente et projecteurs
  c.strokeStyle = 'rgba(12,18,40,.55)'; c.lineWidth = 5; c.beginPath(); c.moveTo(X0, Y0 + 6); c.lineTo(W, Y0 + 6); c.moveTo(X0, Y0 + 32); c.lineTo(W, Y0 + 32); c.stroke();
  c.lineWidth = 2.4; c.beginPath(); for (let x = X0 - 10; x < W; x += 28) { c.moveTo(x, Y0 + 32); c.lineTo(x + 14, Y0 + 6); c.lineTo(x + 28, Y0 + 32); } c.stroke();
  for (const x of [-80, 90, 260, 430]) {
    const g = c.createLinearGradient(0, Y0 + 38, 0, GROUND); g.addColorStop(0, 'rgba(255,248,214,.34)'); g.addColorStop(1, 'rgba(255,248,214,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - 14, Y0 + 40); c.lineTo(x + 14, Y0 + 40); c.lineTo(x + 105, GROUND); c.lineTo(x - 105, GROUND); c.fill();
    c.fillStyle = '#fff7d6'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.roundRect(x - 17, Y0 + 32, 34, 9, 4); c.fill(); c.stroke();
  }
  // tribunes et public
  const skins = ['#f3cfa6', '#d9a066', '#8a5a3a', '#f7dcc0', '#b77b4b'], tops = ['#e4572e', '#f4b62c', '#2fbf71', '#6d5bd0', '#e86aa6', '#3aa7d9', '#f2f2f2'];
  for (let r = -2; r < 4; r++) {
    const y = GROUND - 164 + r * 31;
    c.fillStyle = r % 2 ? '#22386a' : '#1c2f5b'; c.fillRect(X0, y + 12, VIEW.w, 33);
    for (let i = -9; i < 25; i++) {
      const n = r * 40 + i + 200; if (rnd(n) < 0.16) continue;
      const x = i * 21.5 + (r % 2 ? 10 : 0) + rnd(n + 9) * 5, yy = y + rnd(n + 3) * 4;
      c.fillStyle = tops[Math.floor(rnd(n + 5) * 7)]; c.beginPath(); c.roundRect(x - 8, yy + 8, 16, 16, 6); c.fill();
      c.fillStyle = skins[Math.floor(rnd(n + 7) * 5)]; c.beginPath(); c.arc(x, yy + 2, 6.2, 0, 7); c.fill();
      c.fillStyle = ['#2a1a12', '#5b3a1c', '#111', '#c08a3a'][Math.floor(rnd(n + 11) * 4)]; c.beginPath(); c.arc(x, yy + 0.5, 6.4, Math.PI, 0); c.fill();
    }
  }
  c.fillStyle = 'rgba(20,30,66,.42)'; c.fillRect(X0, GROUND - 244, VIEW.w, 204); // le public reste en retrait
  // panneau publicitaire
  c.fillStyle = '#101a38'; c.fillRect(X0, GROUND - 44, VIEW.w, 32); c.fillStyle = '#ffd83d'; c.fillRect(X0, GROUND - 44, VIEW.w, 2.5);
  c.font = '900 15px "Arial Black", Arial, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#fff';
  c.fillText('OUIZZ', -44, GROUND - 27.5); c.fillText('JUNIOR', 128, GROUND - 27.5); c.fillStyle = '#ffd83d'; c.fillText('LE ROI DE LA RÉCEP', 378, GROUND - 27.5);
  // sol : dégagement bleu, terrain, zones de points de notre côté
  const fl = c.createLinearGradient(0, BACK, 0, H); fl.addColorStop(0, '#2c6e9e'); fl.addColorStop(1, '#1d4d74'); c.fillStyle = fl; c.fillRect(X0, BACK, VIEW.w, H - BACK);
  c.fillStyle = '#e07b3c'; quad(c, NET.x, RIGHT); c.fill();
  c.fillStyle = '#f0a52f'; quad(c, LEFT, NET.x - THREE); c.fill();
  c.fillStyle = COL['3m']; quad(c, NET.x - THREE, NET.x); c.fill();
  const sh = c.createLinearGradient(0, BACK, 0, FRONT); sh.addColorStop(0, 'rgba(0,0,0,.16)'); sh.addColorStop(0.5, 'rgba(255,255,255,.1)'); sh.addColorStop(1, 'rgba(0,0,0,.05)'); c.fillStyle = sh; quad(c, LEFT, RIGHT); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2.6; quad(c, LEFT, RIGHT); c.stroke();
  for (const x of [NET.x - THREE, NET.x, NET.x + THREE]) { c.beginPath(); c.moveTo(px(x, false), BACK); c.lineTo(px(x, true), FRONT); c.stroke(); }
  // ce que vaut chaque zone
  const tag = (x: number, a: string, b: string, col: string) => { c.font = '900 15px "Arial Black", Arial, sans-serif'; c.fillStyle = col; c.fillText(a, x, FRONT + 10); c.font = '700 9.5px Arial, sans-serif'; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(b, x, FRONT + 20.5); };
  tag(px(NET.x - THREE / 2, true), '+3', '3 mètres', '#8df0b6'); tag(px((LEFT + NET.x - THREE) / 2, true), '+1', 'fond de terrain', '#ffd46b'); tag(-62, '0', 'dehors', '#ffb3b3');
  // chariot de ballons, au fond de notre côté
  c.lineCap = 'round'; c.lineJoin = 'round'; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(-122, GROUND + 3, 34, 4.5, 0, 0, 7); c.fill();
  for (const [x, y] of [[-138, -43], [-121, -45], [-105, -43], [-129, -56], [-112, -57]]) { c.save(); c.translate(x, GROUND + y); c.rotate(x); volleyball(c, 9.5); c.restore(); }
  c.beginPath(); c.moveTo(-150, GROUND - 40); c.lineTo(-94, GROUND - 40); c.lineTo(-100, GROUND - 12); c.lineTo(-144, GROUND - 12); c.closePath(); c.fillStyle = '#e8453c'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2.4; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-143, GROUND - 33); c.lineTo(-101, GROUND - 33); c.stroke();
  for (const x of [-138, -106]) { c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(x, GROUND - 12); c.lineTo(x, GROUND - 5); c.stroke(); c.fillStyle = '#39405a'; c.lineWidth = 2; c.beginPath(); c.arc(x, GROUND - 1, 4.6, 0, 7); c.fill(); c.stroke(); }
  return cv;
}

/** Zone de notre terrain qui s'allume quand le smash y tombe (k : 1 → 0). */
export function flashZone(c: C, zone: keyof typeof COL, k: number) {
  if (k <= 0) return;
  c.save(); c.globalAlpha = k * 0.75; c.fillStyle = zone === 'dehors' ? '#ff5a5a' : '#fff';
  if (zone === '3m') quad(c, NET.x - THREE, NET.x); else if (zone === 'fond') quad(c, LEFT, NET.x - THREE); else quad(c, VIEW.x, LEFT);
  c.fill(); c.restore();
}
/** Où la passe doit arriver : en vert, le smash tombera dans les 3 mètres. */
export function drawTarget(c: C, t: number, alpha: number) {
  if (alpha <= 0) return;
  const x0 = NET.x + 11, x1 = NET.x + 45, y0 = GROUND - REACH - 26, y1 = GROUND - REACH + 14;
  c.save(); c.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(t / 220));
  c.fillStyle = 'rgba(47,191,113,.32)'; c.strokeStyle = '#8df0b6'; c.lineWidth = 2.4; c.setLineDash([6, 4]); c.lineDashOffset = -t / 60;
  c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, 9); c.fill(); c.stroke(); c.setLineDash([]);
  c.font = '900 11px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(10,30,30,.75)'; c.lineWidth = 3.4;
  c.strokeText('PASSE ICI', x0 + 17, y0 - 10); c.fillStyle = '#c9ffde'; c.fillText('PASSE ICI', x0 + 17, y0 - 10); c.restore();
}

/** Filet vu par la tranche. shake : -1..1 quand la balle le touche. */
export function drawNet(c: C, shake: number) {
  const x = NET.x, top = GROUND - NET.h;
  c.save(); c.translate(x, 0); c.lineCap = 'round';
  c.strokeStyle = OUT; c.lineWidth = 7; c.beginPath(); c.moveTo(0, FRONT - 4); c.lineTo(0, top + 8); c.stroke();
  c.strokeStyle = '#c9d3e2'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(0, FRONT - 4); c.lineTo(0, top + 8); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1; // mailles
  for (let i = 0; i <= 8; i++) { const y = top + 6 + i * 6.4, b = Math.sin((i / 8) * Math.PI) * shake * 6; c.beginPath(); c.moveTo(-5 + b, y); c.lineTo(5 + b, y - 3); c.stroke(); }
  for (const s of [-5, 0, 5]) { c.beginPath(); c.moveTo(s, top + 4); c.quadraticCurveTo(s + shake * 12, top + 30, s, top + 58); c.stroke(); }
  c.fillStyle = '#fff'; c.strokeStyle = OUT; c.lineWidth = 1.8; c.beginPath(); c.roundRect(-6.5, top - 1.5, 13, 8, 2); c.fill(); c.stroke();
  for (let i = 0; i < 4; i++) { c.strokeStyle = i % 2 ? '#fff' : '#e23b3b'; c.lineWidth = 2.6; c.lineCap = 'butt'; c.beginPath(); c.moveTo(3, top - 2 - i * 8); c.lineTo(3, top - 10 - i * 8); c.stroke(); } // antenne
  c.restore();
}

// ---------------------------------------------------------------- joueurs articulés
export interface Kit { shirt: string; shirt2: string; short: string; skin: string; skin2: string; hair: string; style: 'court' | 'afro' | 'chignon'; num: string }
export const KITS: Record<'serveur' | 'libero' | 'attaquant', Kit> = {
  serveur: { shirt: '#2f7fe0', shirt2: '#1f59a6', short: '#16264d', skin: '#f2c39a', skin2: '#d99a6c', hair: '#5b3a1c', style: 'court', num: '1' },
  libero: { shirt: '#2f7fe0', shirt2: '#1f59a6', short: '#16264d', skin: '#8d5a3b', skin2: '#6d4129', hair: '#17110f', style: 'afro', num: '7' },
  attaquant: { shirt: '#e8453c', shirt2: '#b12a28', short: '#2a1620', skin: '#e2ad7c', skin2: '#bf8455', hair: '#1b1512', style: 'chignon', num: '9' },
};
/** Pose, regard vers la droite, origine aux pieds : bassin x, hauteur ; inclinaison du buste ; main avant x, h ; main arrière x, h ; pied avant x, h ; pied arrière x, h ; tête. */
export type Pose = readonly number[];
export const POSES = {
  debout: [0, 41, 0.05, 11, 42, -8, 43, 6, 0, -6, 0, 0],
  attente: [-4, 33, 0.42, 24, 40, 19, 37, 11, 0, -12, 0, -0.15],
  vise: [0, 41, -0.06, -15, 84, 14, 103, 9, 0, -10, 0, -0.35],
  arme: [-3, 38, -0.3, -30, 74, 15, 104, 12, 0, -13, 0, -0.45],
  frappe: [5, 42, 0.24, 22, 104, 13, 58, 15, 0, -10, 3, -0.15],
  saut: [0, 41, -0.28, -20, 90, 17, 106, -12, 16, 0, 6, -0.4],
  smash: [0, 41, 0.26, 15, 109, 8, 52, -8, 9, -3, 1, -0.1],
  suite: [0, 41, 0.55, 24, 52, -6, 50, 5, 5, -9, 3, 0.2],
  joie: [0, 43, -0.08, 15, 109, -15, 107, 7, 0, -7, 0, -0.3],
  zut: [0, 38, 0.16, 12, 92, 2, 94, 7, 0, -8, 0, 0.35],
  plonge: [0, 13, 1.38, 58, 9, 50, 5, -36, 9, -40, 5, -0.7],
} as const satisfies Record<string, Pose>;
export const mix = (a: Pose, b: Pose, k: number): Pose => { const q = Math.max(0, Math.min(1, k)); return a.map((v, i) => v + (b[i] - v) * q); };
/** Course : p = phase. */
export const run = (p: number): Pose => { const s = Math.sin(p), k = Math.cos(p); return [0, 39 + Math.abs(k) * 3, 0.3, 14 * -s + 5, 50 + 7 * -s, 14 * s + 5, 50 + 7 * s, 17 * s, Math.max(0, k) * 13, -17 * s, Math.max(0, -k) * 13, -0.1]; };

type P = [number, number];
/** Genou ou coude : articulation à deux segments. */
function joint(a: P, b: P, l: number, bend: number): [P, P] {
  let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; const max = l * 2 - 0.05;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const q = Math.sqrt(Math.max(0, l * l - (d * d) / 4)) * bend;
  return [[a[0] + dx / 2 - (dy / d) * q, a[1] + dy / 2 + (dx / d) * q], [a[0] + dx, a[1] + dy]];
}
function limb(c: C, pts: P[], w: number, col: string, out = true) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, -y) : c.moveTo(x, -y))); if (out) { c.strokeStyle = OUT; c.lineWidth = w + 3.8; c.stroke(); } c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
const lerp = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

export type Mood = 'normal' | 'content' | 'effort' | 'surpris';
/** x, h = position des pieds (h > 0 : en l'air) ; dir 1 = regarde à droite, -1 = à gauche. */
export function drawPlayer(c: C, x: number, h: number, dir: 1 | -1, pose: Pose, kit: Kit, mood: Mood = 'normal') {
  const [hx, hh, lean, ax, ay, bx, by, fx, fy, gx, gy, tilt] = pose;
  c.save();
  c.fillStyle = `rgba(10,10,30,${0.3 / (1 + h / 60)})`; c.beginPath(); c.ellipse(x + hx * dir, GROUND + 1, 21 + (hh < 25 ? 16 : 0), 4.5, 0, 0, 7); c.fill();
  c.translate(x, GROUND - h); c.scale(dir, 1); c.lineCap = 'round'; c.lineJoin = 'round';
  const hip: P = [hx, hh], up: P = [Math.sin(lean), Math.cos(lean)], sh: P = [hx + up[0] * 29, hh + up[1] * 29];
  const arm = (to: P, far: boolean) => { const s: P = [sh[0] + (far ? 3 : -2), sh[1] - 1], [el, ha] = joint(s, to, 18, to[1] > s[1] ? 1 : -1); limb(c, [s, el, ha], 7, far ? kit.skin2 : kit.skin); limb(c, [s, lerp(s, el, 0.5)], 9.5, far ? kit.shirt2 : kit.shirt); c.fillStyle = far ? kit.skin2 : kit.skin; c.beginPath(); c.arc(ha[0], -ha[1], 4.6, 0, 7); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.7; c.stroke(); };
  const leg = (to: P, far: boolean) => {
    const s: P = [hip[0] + (far ? 2 : -2), hip[1]], foot: P = [to[0], to[1] + 4], [kn, an] = joint(s, foot, 20, 1);
    limb(c, [s, kn, an], 8, far ? kit.skin2 : kit.skin); limb(c, [lerp(kn, an, 0.62), an], 8, far ? '#d5d9e2' : '#fff', false);
    limb(c, [lerp(s, kn, 0.86), lerp(kn, an, 0.14)], 9.5, far ? '#c4c9d6' : '#f4f6fb'); limb(c, [s, lerp(s, kn, 0.55)], 12, kit.short);
    const flat = Math.max(-0.9, Math.min(0.9, (an[0] - kn[0]) * -0.02)) * (to[1] > 2 ? 1 : 0);
    c.save(); c.translate(an[0], -an[1]); c.rotate(-flat + (hh < 25 ? 1.2 : 0)); c.fillStyle = far ? '#c9ccd6' : '#fff'; c.beginPath(); c.roundRect(-5.5, -3, 16, 7.4, [4, 6, 2, 2]); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.9; c.stroke(); c.fillStyle = kit.shirt; c.fillRect(-1, -0.6, 7, 2.2); c.restore();
  };
  arm([bx, by], true); leg([gx, gy], true); leg([fx, fy], false);
  limb(c, [[hip[0], hip[1] + 5], [sh[0], sh[1] - 3]], 17, kit.shirt); limb(c, [[hip[0] - 1, hip[1] + 1], [hip[0] + 1, hip[1] + 1]], 13, kit.short, false);
  c.save(); c.translate((hip[0] + sh[0]) / 2, -(hip[1] + sh[1]) / 2 - 1); c.rotate(lean); c.scale(dir, 1); c.font = '900 12px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(kit.num, 0, 0); c.restore();
  // tête
  c.save(); c.translate(sh[0] + up[0] * 5, -(sh[1] + up[1] * 5)); c.rotate(lean * 0.55 + tilt); limb(c, [[0, -2], [1, 5]], 7, kit.skin2);
  c.translate(2, -14); c.strokeStyle = OUT; c.lineWidth = 2;
  if (kit.style === 'afro') { c.fillStyle = kit.hair; c.beginPath(); c.arc(-2.5, -4, 13.6, 0, 7); c.fill(); c.stroke(); }
  if (kit.style === 'chignon') { c.fillStyle = kit.hair; c.beginPath(); c.arc(-8, -12.5, 5.4, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = kit.skin; const face = new Path2D('M-8 -7Q-6 -12 2 -12Q9.6 -11 10 -3.6L13 1Q13.4 3 10.4 3.2L10 7.4Q9.4 11 4.6 11L-2 9.4Q-9 6 -8 -7Z'); c.fill(face); c.stroke(face);
  if (kit.style !== 'afro') { c.fillStyle = kit.hair; const p = new Path2D(kit.style === 'court' ? 'M10.6 -7Q12 -14 4 -15Q-8 -16.4 -11.4 -7Q-12.6 0 -8 5L-5.4 1L-4 -5.4Q2 -9.4 10.6 -7Z' : 'M9.6 -8Q8 -14.4 0 -14.4Q-10 -13.6 -11 -4Q-11 2 -7.6 5L-5.4 0L-4 -5Q2 -10.6 9.6 -8Z'); c.fill(p); c.stroke(p); }
  else { c.fillStyle = kit.hair; c.beginPath(); c.ellipse(-4, -8.6, 9.6, 5.6, -0.25, 0, 7); c.fill(); }
  if (kit.style !== 'court') { c.strokeStyle = kit.shirt; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-10, -4.4); c.quadraticCurveTo(0, -8.6, 9.6, -6.6); c.stroke(); }
  c.fillStyle = kit.skin; c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.ellipse(-3.6, 1.6, 2.5, 3.4, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(6.2, -1.6, 2.5, mood === 'surpris' ? 3.6 : 2.7, 0, 0, 7); c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(7.2, -1.5, 1.4, 0, 7); c.fill();
  c.lineWidth = 1.9; c.beginPath(); if (mood === 'effort') { c.moveTo(3, -6.4); c.lineTo(9.4, -4); } else { const e = mood === 'surpris' ? 2 : 0; c.moveTo(3, -5.6 - e); c.lineTo(9.2, -5.8 - e); } c.stroke();
  c.beginPath(); if (mood === 'content') { c.fillStyle = '#7c1f2d'; c.moveTo(3.6, 5); c.lineTo(9.8, 4.8); c.quadraticCurveTo(8.4, 9.4, 3.6, 5); c.fill(); } else if (mood === 'surpris') { c.fillStyle = '#7c1f2d'; c.ellipse(7.4, 6.8, 2, 2.7, 0, 0, 7); c.fill(); } else if (mood === 'effort') { c.fillStyle = '#fff'; c.roundRect(4, 4.8, 5.6, 3.2, 1); c.fill(); } else { c.moveTo(5, 6.6); c.lineTo(9.6, 6.2); } c.lineWidth = 1.3; c.stroke();
  c.restore();
  arm([ax, ay], false);
  c.restore();
}

/** Traînée du smash. */
export function drawTrail(c: C, x0: number, y0: number, x1: number, y1: number, col: string) {
  const a = Math.atan2(y1 - y0, x1 - x0), l = Math.min(110, Math.hypot(x1 - x0, y1 - y0));
  c.save(); c.translate(x1, y1); c.rotate(a); const g = c.createLinearGradient(-l, 0, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, col);
  c.fillStyle = g; c.beginPath(); c.moveTo(-l, 0); c.lineTo(0, -BALL_R); c.lineTo(0, BALL_R); c.fill(); c.restore();
}
/** Étoile d'impact (k : 0 → 1). */
export function drawImpact(c: C, x: number, y: number, k: number, r: number) {
  if (k < 0 || k >= 1) return;
  c.save(); c.translate(x, y); c.globalAlpha = 1 - k; c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3, q = r * (0.5 + k), w = r * (0.8 + k * 1.5); c.beginPath(); c.moveTo(Math.cos(a) * q, Math.sin(a) * q); c.lineTo(Math.cos(a) * w, Math.sin(a) * w); c.stroke(); }
  c.restore();
}
