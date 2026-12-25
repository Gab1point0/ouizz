// « NBA Aniki Junior Challenge » : Aniki allongé sur le dos (tête à gauche, visage vers le ciel, il dort), vu de côté, tête posée sur un ballon.
// Consignes de Gabin : traits asiatiques, très longs cheveux en queue de cheval masculine, visage masculin sans barbe, peau jaune clair façon Simpson, l'air jeune (pas de rides), torse nu, en jean,
// et « Junior », son gros ventre avec un smiley dessiné au feutre (jamais de nombril : il gênait le sourire).
import { BELLY, GROUND } from './anikiPhysics';

type C = CanvasRenderingContext2D;
type P3 = [number, number, number]; // x, hauteur au-dessus du sol, épaisseur

const OUT = '#2b1712';
interface Tone { out: string; dark: string; mid: string; light: string }
const SKIN: Tone = { out: OUT, dark: '#efbf4a', mid: '#ffe272', light: '#fff5bd' }; // jaune clair façon Simpson (demande de Gabin)
const JEAN: Tone = { out: '#14203d', dark: '#284a86', mid: '#4274bf', light: '#79a8e6' };
const JEAN2: Tone = { out: '#14203d', dark: '#1d3767', mid: '#2f5694', light: '#4b78b8' };
const HAIR: Tone = { out: '#0b0710', dark: '#120d18', mid: '#241c2e', light: '#4d4a63' };
const Y = (h: number) => GROUND - h;

// ---------------------------------------------------------------- briques
/** Courbe lisse passant par les points. */
function smooth(pts: P3[], n = 14): P3[] {
  const out: P3[] = [], at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as P3); }
  out.push(pts[pts.length - 1]); return out;
}
const union = (s: P3[], grow = 0, k = 1, dy = 0) => { const p = new Path2D(); for (const [x, h, w] of s) { const r = Math.max(0.2, (w / 2) * k + grow), y = Y(h) + dy * w; p.moveTo(x + r, y); p.arc(x, y, r, 0, 7); } return p; };
/** Membre arrondi qui s'affine, ombré dessous. `open` : pas de contour au départ (il se fond dans le corps). */
function tube(c: C, pts: P3[], m: Tone, open = false, lw = 2.2): P3[] {
  const s = smooth(pts), body = union(s);
  c.fillStyle = m.out; c.fill(union(open ? s.slice(9) : s, lw));
  c.save(); c.clip(body); c.fillStyle = m.dark; c.fill(body); c.fillStyle = m.mid; c.fill(union(s, 0, 1, -0.2)); c.globalAlpha = 0.6; c.fillStyle = m.light; c.fill(union(s, 0, 0.3, -0.24)); c.restore();
  return s;
}
function shape(c: C, d: string | Path2D, fill: string | CanvasGradient, lw = 2, out = OUT) { const p = typeof d === 'string' ? new Path2D(d) : d; c.fillStyle = fill; c.fill(p); if (lw) { c.strokeStyle = out; c.lineWidth = lw; c.stroke(p); } return p; }
function line(c: C, d: string, col: string, lw: number) { c.strokeStyle = col; c.lineWidth = lw; c.stroke(new Path2D(d)); }
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, lw = 0, out = OUT) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = out; c.lineWidth = lw; c.stroke(); } }
/** Dessine dans un repère local : `rot` = 0 debout ; -90° = couché, le devant vers le ciel. */
function place(c: C, x: number, h: number, rot: number, k: number, draw: () => void) { c.save(); c.translate(x, Y(h)); c.rotate(rot); c.scale(k, k); draw(); c.restore(); }

/** Longue mèche de cheveux avec ses reflets. */
function hair(c: C, pts: P3[]) {
  const s = tube(c, pts, HAIR, false, 1.8);
  c.lineWidth = 1.1;
  for (const o of [-0.27, -0.05, 0.2]) { c.strokeStyle = o < -0.2 ? 'rgba(165,165,200,.55)' : 'rgba(150,150,185,.25)'; c.beginPath(); s.forEach(([x, h, w], i) => { const [a, b] = s[Math.min(s.length - 1, i + 8)], [p, q] = s[Math.max(0, i - 8)], l = Math.hypot(a - p, b - q) || 1; const X = x + ((b - q) / l) * o * w, H = h - ((a - p) / l) * o * w * -1; if (i > 3 && i < s.length - 3) c.lineTo(X, Y(H)); }); c.stroke(); }
}
function elastic(c: C, x: number, h: number, rot: number, r = 6) { place(c, x, h, rot, 1, () => { oval(c, 0, 0, 3.2, r, '#4b5160', 0, 1.6); line(c, `M-0.8 ${-r * 0.6}L-0.8 ${r * 0.2}`, 'rgba(255,255,255,.6)', 1.2); }); }
/** Main (paume vers le bas du repère, doigts vers la droite). */
function hand(c: C, x: number, h: number, rot: number, m = SKIN, k = 1) {
  place(c, x, h, rot, k, () => {
    shape(c, 'M-5 -4.6Q0 -6.4 5 -5.4L12.4 -4.2Q14.6 -3.4 13.4 -1.8Q15.6 -0.8 14 1Q15 2.6 12.6 3.2Q12.6 5.2 9.6 5L2 5.4Q-4 5.6 -5 4.4Z', m.mid, 1.9);
    line(c, 'M7.4 -2.2L13 -1.8M7.4 0.8L13.6 1M7 3.2L12 3.2', m.out, 1.1);
    shape(c, 'M-1 -4.4Q1 -9 5 -9.6Q7.6 -9 6 -6.4Q4 -4.6 3 -2.4', m.mid, 1.7); c.fillStyle = m.mid; c.fillRect(-6.5, -4, 5, 8);
  });
}
/** Basket montante. */
function shoe(c: C, x: number, h: number, rot: number, col: string, dark: string, k = 1) {
  place(c, x, h, rot, k, () => {
    const p = shape(c, 'M-8 -17Q-1 -19.6 7 -17Q7 -10 13 -7.6Q22 -6 22.6 -0.6L22.6 1L-9.4 1Q-10 -4 -8.4 -9Z', col, 2.1);
    c.save(); c.clip(p); c.fillStyle = dark; c.fill(new Path2D('M-10 -9Q-2 -5 -2 3L-12 3Z')); oval(c, 20, -0.4, 8, 5.4, '#fff'); c.strokeStyle = OUT; c.lineWidth = 1.2; c.beginPath(); c.ellipse(20, -0.4, 8, 5.4, 0, 0, 7); c.stroke(); c.restore();
    oval(c, -1.4, -11, 3.4, 3.4, '#fff', 0, 1.2); line(c, 'M4.4 -12.6L9 -11.4M6 -9.4L11 -8.4', '#fff', 1.7);
    shape(c, 'M-10 0.6L23 0.6Q25 3 22.6 5L-8.6 5Q-11 3.6 -10 0.6Z', '#fff', 1.9); line(c, 'M-8 3.6L22 3.6', col, 1.1);
  });
}
/** Jambe de jean : coutures, plis et ourlet. */
function leg(c: C, pts: P3[], m: Tone) {
  const s = tube(c, pts, m), n = s.length, K = Math.round((n - 1) / 2), [kx, kh, kw] = s[K];
  c.save(); c.clip(union(s)); c.setLineDash([2.6, 2.2]); c.strokeStyle = 'rgba(255,205,110,.85)'; c.lineWidth = 1; c.beginPath(); s.forEach(([x, h, w]) => c.lineTo(x, Y(h) + w * 0.2)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = m.out; c.globalAlpha = 0.55; c.lineWidth = 1.3; for (const o of [-4, 0, 4]) { c.beginPath(); c.moveTo(kx + o, Y(kh) + kw * 0.5); c.quadraticCurveTo(kx + o - 3, Y(kh) + kw * 0.2, kx + o + 2, Y(kh) + kw * 0.02); c.stroke(); }
  c.globalAlpha = 1;
  c.restore();
  const [x, h, w] = s[n - 1], [a, b] = s[n - 4]; // ourlet retroussé
  place(c, x, h, Math.atan2(Y(h) - Y(b), x - a), 1, () => { c.beginPath(); c.roundRect(-2, -w / 2 - 1.4, 6, w + 2.8, 2.4); c.fillStyle = '#a9c6ee'; c.fill(); c.strokeStyle = m.out; c.lineWidth = 1.8; c.stroke(); });
}

// ---------------------------------------------------------------- tête (dessinée debout, de profil, regard à droite)
/** Visage d'homme : arcade marquée, nez droit, mâchoire carrée, sans barbe. Une fois couché, le nez pointe vers le ciel. */
function head(c: C, hit: number) {
  const g = c.createLinearGradient(17, 0, -14, 0); g.addColorStop(0, '#fff0a0'); g.addColorStop(0.45, SKIN.mid); g.addColorStop(1, SKIN.dark);
  const o = hit * 1.2, face = `M-6 19C-14 14 -18 4 -17 -6C-15 -18 -4 -22 5 -19.8C11 -18.4 13.6 -14 14.2 -9.4Q15.6 -7.4 15.2 -5Q14.7 -3.4 15.2 -2.2L20 3.8Q21.6 6.8 17 7.4L16.8 9.8L14.6 10.6L${15.6 - o * 0.4} ${13.6 + o}L${14.8 - o * 0.4} ${15.4 + o}Q${17.6 - o * 0.4} ${17 + o} ${17 - o * 0.4} ${20.4 + o}Q${16 - o * 0.4} ${23.6 + o} ${11.6 - o * 0.4} ${23.4 + o}L4 22Q0 21 -2 19Z`;
  const p = shape(c, face, g, 2.3);
  c.save(); c.clip(p);
  line(c, 'M-2.6 10Q-1.6 17 5 20.6', 'rgba(150,92,0,.3)', 1.5);                                                                     // angle de la mâchoire
  c.restore();
  shape(c, `M15.4 10.6Q9.8 10.4 9.4 12.4Q10 ${14.8 + o} 15 ${14 + o}Z`, '#6d1f2c', 1.3);                                               // bouche ouverte : il ronfle
  // cheveux tirés en arrière, golfes marqués, patte
  const h = shape(c, 'M10.4 -18C11.6 -15.4 9 -14.6 6 -14.4L3 -10.4C0 -9 -1 -6 -0.8 -2.4L0.6 4.6L-2.6 5.4L-5.4 1.4Q-7.4 9 -10 14C-19 6 -20.6 -8 -14 -16C-8 -23.8 4 -23.6 10.4 -18Z', '#17131c', 2, HAIR.out);
  c.save(); c.clip(h); for (const [d, a] of [['M8 -18.4Q-6 -17 -13 -8', 0.6], ['M5 -15.4Q-5 -13 -12 -3', 0.35], ['M1 -21.6Q-10 -18 -16 -8', 0.3], ['M0 -10Q-7 -7 -12 2', 0.3]] as const) line(c, d, `rgba(165,165,200,${a})`, 1.2); c.restore();
  oval(c, -3.4, 3.6, 4, 6, SKIN.mid, -0.12, 1.9); line(c, 'M-4.8 0.6Q-1 0.8 -2 4.6Q-3 6.8 -4.4 5.8', SKIN.dark, 1.5);
  const up = hit * 1.6;
  line(c, `M6.2 ${-5 - up}L10.4 ${-6.8 - up}L14.8 ${-5.6 - up}`, '#17131c', 3);                                                      // sourcil épais
  line(c, 'M7 -0.6Q10 0.9 13.4 -0.7', OUT, 2.3); // œil fermé, bridé
  oval(c, 17.2, 5.7, 1.2, 0.9, 'rgba(95,45,15,.8)');
}

// ---------------------------------------------------------------- Junior
/** Smiley dessiné au feutre sur le ventre. Au rebond, il fait « oh ! ». */
function smiley(c: C, b: number, sq: number) {
  c.save(); c.translate(BELLY.x, BELLY.y); c.scale((b / BELLY.r) * (1 + sq * 0.08), (b / BELLY.r) * (1 - sq * 0.16));
  const ink = '#17131c';
  if (sq > 0.35) { line(c, 'M-19 -31L-11 -27L-19 -23M19 -31L11 -27L19 -23', ink, 3.2); oval(c, 0, -14, 5, 6, ink); oval(c, 0, -11.4, 3, 2.4, '#e4586a'); c.restore(); return; }
  for (const s of [-1, 1]) { oval(c, s * 13, -26, 3.7, 5.8, ink, s * 0.08); oval(c, s * 13 + 1.2, -28.4, 1.2, 1.7, 'rgba(255,255,255,.75)'); }
  const mouth = 'M-19 -17.4Q0 -13.6 19 -17.4Q15 -2 0 -2Q-15 -2 -19 -17.4Z';
  shape(c, mouth, ink, 2.4, ink); shape(c, 'M0 -5Q0 5 6 5Q11.6 4.6 11 -6Z', '#ef6b7c', 2, ink); line(c, 'M5.8 -3.6L6 1.4', '#b83a50', 1.3);
  oval(c, -24, -19.6, 4.2, 2.6, 'rgba(255,90,90,.38)', 0.3); oval(c, 24, -19.6, 4.2, 2.6, 'rgba(255,90,90,.38)', -0.3);
  c.restore();
}
/** Buste et ventre d'un seul tenant : poitrine, creux, gros dôme qui déborde sur la ceinture. */
function torso(c: C, b: number, sq: number, chest: number) {
  const { x, y } = BELLY, rx = b * (1 + sq * 0.08), ry = b * (1 - sq * 0.16), a0 = 0.36, a1 = 0.16;
  const vx = x - rx * Math.cos(a0), vy = y - ry * Math.sin(a0), ex = x + rx * Math.cos(a1), ey = y - ry * Math.sin(a1);
  const p = new Path2D();
  p.moveTo(98, Y(26)); p.bezierCurveTo(100, Y(39), 110, Y(39), 121, Y(chest)); p.quadraticCurveTo(vx - 3, Y(chest - 1), vx, vy);
  p.ellipse(x, y, rx, ry, 0, Math.PI + a0, Math.PI * 2 - a1); p.bezierCurveTo(ex + 1, ey + 8, ex - 6, Y(4), ex - 16, Y(3)); p.lineTo(158, Y(0)); p.bezierCurveTo(134, Y(0), 116, Y(9), 98, Y(26)); p.closePath();
  const g = c.createRadialGradient(x - b * 0.35, y - b * 0.72, 3, x, y - b * 0.2, b * 1.55); g.addColorStop(0, '#fff8c4'); g.addColorStop(0.4, '#ffe980'); g.addColorStop(0.75, SKIN.mid); g.addColorStop(1, SKIN.dark);
  c.fillStyle = g; c.fill(p);
  c.save(); c.clip(p);
  c.fillStyle = 'rgba(205,130,0,.36)'; c.fill(new Path2D(`M96 ${Y(31)}Q122 ${Y(11)} 150 ${Y(9)}L${x + 4} ${Y(8)}Q${ex - 8} ${Y(12)} ${ex + 6} ${ey - 6}L${ex + 6} ${Y(-4)}L96 ${Y(-4)}Z`)); // ombre dessous
  line(c, `M${vx - 1} ${vy - 1}Q${vx + 1} ${vy + 9} ${vx + 7} ${vy + 14}`, 'rgba(150,92,0,.6)', 2); // pli entre poitrine et ventre
  line(c, `M112 ${Y(chest - 8)}Q120 ${Y(chest - 14)} ${Math.min(vx - 2, 128)} ${Y(chest - 7)}`, 'rgba(150,92,0,.55)', 1.9);
  oval(c, 121.5, Y(chest - 4), 2.4, 1.5, '#c97a1e', -0.1);
  oval(c, x - rx * 0.5, y - ry * 0.7, b * 0.2, b * 0.09, 'rgba(255,255,255,.6)', -0.65); oval(c, x - rx * 0.24, y - ry * 0.87, b * 0.07, b * 0.04, 'rgba(255,255,255,.55)', -0.3);
  c.restore();
  c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke(p);
}
/** Bassin en jean et ceinture, en partie cachés par le ventre. */
function hips(c: C) {
  tube(c, [[203, 13, 25], [222, 14, 28]], JEAN);
  shape(c, `M200 ${Y(27)}L210 ${Y(28)}Q213 ${Y(14)} 209 ${Y(0)}L199 ${Y(0)}Z`, '#7a4522', 1.9); c.beginPath(); c.roundRect(201.4, Y(19), 9.6, 10, 2); c.fillStyle = '#ffd257'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.7; c.stroke();
}

/** « Z z z » : il dort profondément. */
export function drawZzz(c: C, t: number, x: number, h: number) {
  c.lineJoin = 'round';
  for (let i = 0; i < 3; i++) { const k = (t / 1700 + i / 3) % 1; c.save(); c.globalAlpha = Math.sin(k * Math.PI); c.translate(x + k * 26 + Math.sin(k * 6 + i) * 4, Y(h + k * 66)); c.rotate(-0.2 + Math.sin(k * 4) * 0.15); c.font = `900 ${10 + k * 14}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#3a2f6b'; c.lineWidth = 4; c.strokeText('Z', 0, 0); c.fillStyle = '#fff'; c.fillText('Z', 0, 0); c.restore(); }
}
/** Ballon de volley jaune, bleu et blanc, centré sur 0, 0. */
export function volleyball(c: C, r: number) {
  c.save(); c.scale(r / 10, r / 10); c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fillStyle = '#ffd83d'; c.fill(); c.save(); c.clip();
  for (let i = 0; i < 3; i++) { c.rotate((Math.PI * 2) / 3); c.fillStyle = i ? '#2f6fd0' : '#fff'; c.fill(new Path2D('M0 0Q5 -6 1 -12L12 -12L12 -1Q6 -3 0 0Z')); c.strokeStyle = OUT; c.lineWidth = 1.1; c.stroke(new Path2D('M0 0Q5 -6 1 -12M0 0Q7 -4 13 -2M2.4 -2.4Q8 -7 6 -13')); }
  c.beginPath(); c.ellipse(-4, -5, 3.2, 2, -0.7, 0, 7); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); c.restore();
  c.beginPath(); c.arc(0, 0, 10, 0, 7); c.strokeStyle = OUT; c.lineWidth = 1.7; c.stroke(); c.restore();
}

const UP = -Math.PI / 2; // couché, visage vers le ciel
// ---------------------------------------------------------------- la pose : tête sur un ballon, chevilles croisées
/** Ce qui passe derrière le ventre : cheveux, ballon, jambes. */
function behind(c: C, volley: boolean) {
  c.fillStyle = 'rgba(40,10,20,.3)'; c.beginPath(); c.ellipse(186, GROUND + 3, 142, 6.5, 0, 0, 7); c.fill();
  hair(c, [[76, 34, 9], [64, 34, 11], [55, 22, 12], [44, 9, 11], [24, 5, 8], [4, 4, 2]]); hair(c, [[60, 26, 6], [50, 12, 7], [34, 8, 6], [18, 10, 1.5]]);
  if (volley) place(c, 86, 12, 0.5, 1, () => volleyball(c, 12.4)); else place(c, 86, 12, 0.5, 1, () => { oval(c, 0, 0, 12.4, 12.4, '#ef7d26', 0, 2.1); oval(c, -3, -5, 5, 3.4, 'rgba(255,220,160,.45)', 0.4); line(c, 'M-12 0L12 0M0 -12L0 12M-8.6 -8.6Q-2 0 -8.6 8.6M8.6 -8.6Q2 0 8.6 8.6', OUT, 1.5); });
  leg(c, [[212, 14, 27], [250, 11, 22], [282, 9, 16]], JEAN2); shoe(c, 299, 9, UP + 0.1, '#b3202c', '#7f121e', 0.95);
  hips(c); leg(c, [[212, 15, 28], [248, 19, 23], [276, 24, 16]], JEAN); shoe(c, 292, 27, UP + 0.34, '#e8323c', '#a81a26', 0.95);
}
/** Ce qui passe devant : cou, tête, bras. */
function before(c: C, squash: number, br: number) {
  tube(c, [[103, 29, 21], [116, 24, 24]], SKIN, true, 0); // cou épais
  place(c, 92, 36, UP + 0.36, 1.02, () => { head(c, squash); line(c, 'M15.4 13.2Q17.4 14.6 16.6 17.4', 'rgba(185,230,255,.95)', 1.5); }); elastic(c, 67, 35, 0.1, 6);
  tube(c, [[121, 21, 21], [133, 8, 17], [146, 6.5, 12]], SKIN, true); line(c, `M124 ${Y(12)}Q130 ${Y(17)} 132 ${Y(23)}`, 'rgba(150,92,0,.5)', 1.6); // épaule et biceps
  hand(c, 153, 7 + br * 0.4, -0.08, SKIN, 0.92);
}
/** Aniki dort : seul son ventre bouge. Le reste peut être dessiné une fois et recopié (le dessin complet coûte 4 ms par image). k = finesse. */
export interface AnikiCache { back: HTMLCanvasElement; front: HTMLCanvasElement }
const CX = -6, CY = GROUND - 66, CW = 340, CH = 78;
export function cacheAniki(k: number, volley: boolean): AnikiCache {
  const make = (draw: (c: C) => void) => { const cv = document.createElement('canvas'); cv.width = Math.ceil(CW * k); cv.height = Math.ceil(CH * k); const c = cv.getContext('2d')!; c.scale(cv.width / CW, cv.height / CH); c.translate(-CX, -CY); c.lineJoin = 'round'; c.lineCap = 'round'; draw(c); return cv; };
  return { back: make((c) => behind(c, volley)), front: make((c) => before(c, 0, 0)) };
}
/** squash 0..1 = le ventre s'écrase au rebond ; belly = rayon actuel du ventre (respiration). volley = ballon de volley en oreiller, et les « Z » se dessinent à part (Aniki y est retourné). */
export function drawAniki(c: C, squash: number, t: number, belly = BELLY.r, volley = false, cache?: AnikiCache) {
  const br = Math.max(-1, Math.min(1, (belly - BELLY.r) / 9));
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  if (cache) c.drawImage(cache.back, CX, CY, CW, CH); else behind(c, volley);
  torso(c, belly, squash, 34 + br); smiley(c, belly, squash);
  if (cache && squash < 0.02) c.drawImage(cache.front, CX, CY, CW, CH); else before(c, squash, br);
  if (!volley) drawZzz(c, t, 112, 66);
  c.restore();
}
