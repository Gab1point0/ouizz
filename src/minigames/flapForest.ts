// « Flap Emile » : la forêt. Fond en couches (brume, troncs, rayons de lumière), arbres en bas, lianes en haut.
// Tout est dessiné une seule fois dans des images au lancement, puis recopié à chaque image du jeu (fluide sur téléphone) :
// jamais de dégradé calculé pendant la partie, les halos plein écran prenaient à eux seuls 80 % du temps de dessin.
import { sprite, type FlapSprites, type Sprite } from './flapArt';

type C = CanvasRenderingContext2D;
type R = () => number;
export type VineStyle = 'rideau' | 'torsade' | 'fleurs' | 'feuilles';
export type ForestStyle = 'matin' | 'soir' | 'nuit';

// ---------------------------------------------------------------- cycles : le décor évolue pendant la partie, puis recommence
export const VINE_CYCLE: VineStyle[] = ['rideau', 'torsade', 'fleurs', 'feuilles'];
export const FOREST_CYCLE: ForestStyle[] = ['matin', 'soir', 'nuit'];
export const VINE_EVERY = 8; // arbres avant de changer de lianes
export const FOREST_MS = 20000; // durée d'un moment de la journée, fondu compris
export const FADE_MS = 5000;
/** Style de lianes du n-ième obstacle (à partir de 0). */
export const vineAt = (n: number) => Math.floor(n / VINE_EVERY) % VINE_CYCLE.length;
/** Moment de la journée après `t` ms de jeu : de `a` vers `b`, `k` = avancée du fondu (0 à 1). */
export function forestAt(t: number) {
  const n = Math.floor(t / FOREST_MS), x = Math.max(0, Math.min(1, ((t % FOREST_MS) - (FOREST_MS - FADE_MS)) / FADE_MS));
  return { a: n % FOREST_CYCLE.length, b: (n + 1) % FOREST_CYCLE.length, k: x * x * (3 - 2 * x) };
}

const rng = (seed: number): R => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- briques de dessin
/** Feuille pointue, sans contour (à remplir). */
function leaf(c: C, x: number, y: number, len: number, a: number, fat = 0.34) {
  const dx = Math.cos(a) * len, dy = Math.sin(a) * len, mx = x + dx * 0.45, my = y + dy * 0.45;
  c.beginPath(); c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * fat, my + dx * fat, x + dx, y + dy);
  c.quadraticCurveTo(mx + dy * fat, my - dx * fat, x, y); c.fill();
}
interface Lobe { x: number; y: number; r: number; z?: number }
/** Masse de feuillage : des centaines de petites feuilles, sombres dessous, claires du côté de la lumière. */
function foliage(c: C, r: R, lobes: Lobe[], out: string, cols: string[], len: number, dens = 0.3) {
  c.fillStyle = out;
  for (const l of lobes) {
    c.beginPath(); c.arc(l.x, l.y, l.r + 1, 0, 7); c.fill();
    for (let a = 0; a < TAU; a += (len * 0.55) / l.r) leaf(c, l.x + Math.cos(a) * l.r * 0.85, l.y + Math.sin(a) * l.r * 0.85, len * 1.25, a + Math.sin(a * 9) * 0.4, 0.5);
  }
  for (const l of lobes) {
    const z = l.z ?? 0;
    c.fillStyle = cols[0]; c.beginPath(); c.arc(l.x, l.y, l.r, 0, 7); c.fill();
    for (let a = 0; a < TAU; a += (len * 0.55) / l.r) { c.fillStyle = cols[Math.sin(a) < -0.2 ? 2 : Math.sin(a) < 0.4 ? 1 : 0]; leaf(c, l.x + Math.cos(a) * l.r * 0.85, l.y + Math.sin(a) * l.r * 0.85, len, a + Math.sin(a * 9) * 0.4, 0.42); }
    const pts = Array.from({ length: Math.round(l.r * l.r * dens) }, () => { const a = r() * TAU, d = Math.sqrt(r()) * l.r * 0.95, x = Math.cos(a) * d, y = Math.sin(a) * d; return { x, y, s: 0.44 - (0.42 * y) / l.r - (0.2 * x) / l.r + (r() - 0.5) * 0.3 + z }; }).sort((p, q) => p.s - q.s);
    for (const p of pts) { c.fillStyle = cols[Math.floor(clamp(p.s, 0, 0.999) * cols.length)]; leaf(c, l.x + p.x, l.y + p.y, len * (0.7 + r() * 0.5), Math.atan2(p.y + l.r * 0.5, p.x) + (r() - 0.5) * 1.1, 0.4); }
  }
}
interface Bark { out: string; dark: string; mid: string; light: string; moss?: string[] }
const BROWN: Bark = { out: '#2b1a10', dark: '#4f301c', mid: '#7d5230', light: '#b98a54', moss: ['#3f7a2c', '#63a53a', '#94cc55'] };
/** Tronc vertical entre deux bords, écorce en relief, éclairé par la gauche. */
function trunk(c: C, r: R, xl: (y: number) => number, xr: (y: number) => number, y0: number, y1: number, b: Bark, ridges = 7) {
  const path = () => { c.beginPath(); for (let y = y0; y <= y1; y += 5) c.lineTo(xl(y), y); for (let y = y1; y >= y0; y -= 5) c.lineTo(xr(y), y); c.closePath(); };
  const L = xl((y0 + y1) / 2), D = xr((y0 + y1) / 2);
  const g = c.createLinearGradient(L, 0, D, 0); g.addColorStop(0, b.mid); g.addColorStop(0.28, b.light); g.addColorStop(0.6, b.mid); g.addColorStop(1, b.dark);
  path(); c.fillStyle = g; c.fill();
  c.save(); path(); c.clip();
  for (let k = 1; k < ridges; k++) {
    const f = k / ridges + (r() - 0.5) * 0.08, ph = r() * 9, X = (y: number) => xl(y) + (xr(y) - xl(y)) * f + Math.sin(y / 19 + ph) * 1.8;
    for (let y = y0 - r() * 20; y < y1;) {
      const h = 22 + r() * 46;
      for (const [o, col, w, al] of [[0, b.out, 1.7, 0.62], [-1.5, '#ffe2ae', 1, 0.4]] as const) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let q = y; q <= y + h; q += 5) c.lineTo(X(q) + o, q); c.stroke(); }
      y += h + 5 + r() * 9;
    }
  }
  c.globalAlpha = 1;
  if (b.moss) for (let i = 0; i < (y1 - y0) * 0.5; i++) { const y = y0 + r() * (y1 - y0); if (Math.sin(y / 27) < 0.1) continue; c.fillStyle = b.moss[Math.floor(r() * 3)]; c.beginPath(); c.arc(xl(y) + r() * r() * 12, y, 1.2 + r() * 1.8, 0, 7); c.fill(); }
  c.restore();
  c.strokeStyle = b.out; c.lineWidth = 2.2;
  c.beginPath(); for (let y = y0; y <= y1; y += 5) c.lineTo(xl(y), y); c.stroke();
  c.beginPath(); for (let y = y0; y <= y1; y += 5) c.lineTo(xr(y), y); c.stroke();
}
/** Racine qui descend du tronc et s'étale au sol. */
function root(c: C, x0: number, y0: number, x1: number, y1: number, w: number, b: Bark) {
  const L: [number, number][] = [], D: [number, number][] = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, x = x0 + (x1 - x0) * t * t * t, y = y0 + (y1 - y0) * (1 - (1 - t) ** 1.5), h = (0.12 + t * 0.88) * w * 0.5; L.push([x - h, y]); D.push([x + h, y]); }
  c.beginPath(); for (const p of L) c.lineTo(...p); for (const p of D.reverse()) c.lineTo(...p); c.closePath();
  const g = c.createLinearGradient(x1 - w / 2, 0, x1 + w / 2, 0); g.addColorStop(0, b.light); g.addColorStop(0.5, b.mid); g.addColorStop(1, b.dark);
  c.fillStyle = g; c.fill(); c.strokeStyle = b.out; c.lineWidth = 1.7; c.beginPath(); for (const p of L) c.lineTo(...p); c.stroke(); c.beginPath(); for (const p of D) c.lineTo(...p); c.stroke();
}
function fern(c: C, x: number, y: number, len: number, a: number, col: string, bend = 0.5) {
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 1.2;
  const s = Math.sign(Math.cos(a)) || 1; let px = x, py = y, q = a;
  c.beginPath(); c.moveTo(x, y);
  const pts: [number, number, number, number][] = [];
  for (let i = 1; i <= 11; i++) { px += (Math.cos(q) * len) / 11; py += (Math.sin(q) * len) / 11; q += (s * bend * 2) / 11; c.lineTo(px, py); pts.push([px, py, q, i / 11]); }
  c.stroke();
  for (const [X, Y, Q, t] of pts) { const l = len * 0.3 * Math.sin(Math.PI * (0.18 + t * 0.8)); leaf(c, X, Y, l, Q + 1, 0.26); leaf(c, X, Y, l, Q - 1, 0.26); }
}
function mushroom(c: C, x: number, y: number, k: number, cap: string, out: string, glow = false) {
  if (glow) { const g = c.createRadialGradient(x, y - 8 * k, 1, x, y - 8 * k, 20 * k); g.addColorStop(0, 'rgba(120,255,235,.55)'); g.addColorStop(1, 'rgba(120,255,235,0)'); c.fillStyle = g; c.fillRect(x - 20 * k, y - 28 * k, 40 * k, 40 * k); }
  c.lineWidth = 1.4; c.strokeStyle = out;
  c.beginPath(); c.moveTo(x - 2 * k, y - 8 * k); c.lineTo(x - 2.8 * k, y); c.lineTo(x + 2.8 * k, y); c.lineTo(x + 2 * k, y - 8 * k); c.closePath(); c.fillStyle = '#f6ead0'; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - 8 * k, y - 7 * k); c.bezierCurveTo(x - 8 * k, y - 18 * k, x + 8 * k, y - 18 * k, x + 8 * k, y - 7 * k); c.quadraticCurveTo(x, y - 4.5 * k, x - 8 * k, y - 7 * k); c.fillStyle = cap; c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.9)'; for (const [a, b, r] of [[-3.6, -10, 1.5], [1.4, -12.4, 1.7], [4.8, -9, 1.1]]) { c.beginPath(); c.arc(x + a * k, y + b * k, r * k, 0, 7); c.fill(); }
}

// ---------------------------------------------------------------- arbres (le haut de l'image = le bas de l'ouverture)
const TW = 150, TH = 380, PAD = 34; // PAD : place au-dessus de l'ouverture
const GREEN = ['#10401f', '#1b5e2b', '#2b7f36', '#46a042', '#74c04e', '#b0dd68'];
const cx = TW / 2;

function geant(c: C, seed: number) {
  const r = rng(seed), o = PAD;
  trunk(c, r, (y) => cx - 19 + Math.sin(y / 37 + seed) * 1.6, (y) => cx + 19 + Math.sin(y / 31 + seed * 2) * 1.6, o + 40, TH, BROWN, 6);
  // grosses branches qui portent la couronne
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 6, o + 92); c.quadraticCurveTo(cx + s * 22, o + 74, cx + s * 40, o + 44); c.lineTo(cx + s * 30, o + 40); c.quadraticCurveTo(cx + s * 12, o + 62, cx - s * 4, o + 70); c.closePath(); c.fillStyle = s < 0 ? BROWN.mid : BROWN.dark; c.fill(); c.strokeStyle = BROWN.out; c.lineWidth = 2; c.stroke(); }
  foliage(c, r, [{ x: cx - 38, y: o + 38, r: 20, z: -0.16 }, { x: cx + 38, y: o + 38, r: 20, z: -0.2 }, { x: cx, y: o + 26, r: 24, z: -0.06 }, { x: cx - 20, y: o + 24, r: 21 }, { x: cx + 22, y: o + 25, r: 20, z: -0.02 }, { x: cx - 27, y: o + 46, r: 15, z: 0.04 }, { x: cx + 27, y: o + 48, r: 15 }, { x: cx, y: o + 43, r: 19, z: 0.06 }], '#0a2a15', GREEN, 7.5, 0.34);
}
/** Racines qui s'étalent au sol. */
function roots(c: C) { for (const [f, h, d] of [[-0.95, 14, -22], [0.95, 14, 22], [-0.55, 0, -13], [0.6, 4, 14], [0.05, 10, 2]]) root(c, 75 + f * 17, h, 75 + f * 19 + d * 1.35, 74, 20, BROWN); }

// ---------------------------------------------------------------- lianes (le bas de l'image = le haut de l'ouverture)
const VW = 120, VH = 330, VB = 300; // VB : ligne du haut de l'ouverture dans l'image
const vx = VW / 2;

function rideau(c: C, seed: number) {
  const r = rng(seed + 40);
  const one = (x: number, end: number, cols: string[], size: number) => {
    const ph = r() * 9, X = (y: number) => x + Math.sin(y / 26 + ph) * 2.6;
    const line = (w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let y = -4; y <= end; y += 6) c.lineTo(X(y), y); c.stroke(); };
    line(4.6, '#0c2f18'); line(2.4, cols[1]);
    const L: [number, number, number, number][] = [];
    for (let y = r() * 8, i = 0; y < end; y += 7 + r() * 3, i++) L.push([X(y), y, i % 2 ? 0.75 + r() * 0.5 : Math.PI - 0.75 - r() * 0.5, size * (0.75 + r() * 0.45)]);
    L.push([X(end), end - 3, 1.57, size * 1.2]);
    for (const [a, y, q, l] of L) { c.fillStyle = '#0c2f18'; leaf(c, a, y, l + 2.4, q, 0.64); c.fillStyle = cols[Math.floor(r() * cols.length)]; leaf(c, a, y, l, q, 0.52); c.strokeStyle = 'rgba(235,255,190,.45)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(a, y); c.lineTo(a + Math.cos(q) * l * 0.75, y + Math.sin(q) * l * 0.75); c.stroke(); }
  };
  for (let i = 0; i < 7; i++) one(vx - 27 + i * 9, VB - 20 + r() * 12, ['#14502a', '#1b6130', '#216f35'], 10);
  for (const [x, e] of [[-29, 14], [-18, 3], [-6, 9], [5, -2], [17, 7], [29, 18]]) one(vx + x, VB - e - r() * 5, ['#3b9a3c', '#5cb845', '#86d152', '#4aa83f'], 11.5);
}
function torsade(c: C, seed: number) {
  const r = rng(seed + 60), W: [string, string, string, string] = ['#2c1b0e', '#6d4a26', '#a87a42', '#e0b877'];
  const rope = (X: (y: number) => number, w: number, end: number, curl: number) => {
    const pts: [number, number][] = []; for (let y = -6; y <= end; y += 3) pts.push([X(y), y]);
    const [ex, ey] = pts[pts.length - 1]; for (let i = 1; i <= 26; i++) { const a = (i / 26) * 5.2, q = 6.5 * (1 - i / 40); pts.push([ex + curl * (6.5 - Math.cos(a) * q), ey + Math.sin(a) * q]); }
    const n = pts.length, wd = (i: number) => w * (i > n - 27 ? 1 - ((i - n + 27) / 27) * 0.55 : 1);
    for (let i = 1; i < n; i++) { c.strokeStyle = W[0]; c.lineWidth = wd(i) + 4; c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); }
    for (let i = 1; i < n; i++) { c.strokeStyle = W[1]; c.lineWidth = wd(i); c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); }
    for (let i = 2; i < n - 1; i += 3) { const [x, y] = pts[i], a = Math.atan2(pts[i + 1][1] - pts[i - 1][1], pts[i + 1][0] - pts[i - 1][0]), h = wd(i) / 2; c.save(); c.translate(x, y); c.rotate(a - 0.75); c.fillStyle = W[2]; c.beginPath(); c.ellipse(0, 0, h * 0.62, h * 1.18, 0, 0, 7); c.fill(); c.strokeStyle = W[0]; c.lineWidth = 1.1; c.beginPath(); c.ellipse(0, 0, h * 0.66, h * 1.2, 0, -1.3, 1.3); c.stroke(); c.fillStyle = W[3]; c.beginPath(); c.ellipse(-h * 0.1, h * 0.4, h * 0.2, h * 0.5, 0, 0, 7); c.fill(); c.restore(); }
  };
  const ph = seed * 1.3;
  rope((y) => vx + Math.sin(y / 40 + ph) * 17, 11, VB - 34, 1);
  rope((y) => vx - Math.sin(y / 40 + ph) * 19, 13, VB - 11, -1);
  rope((y) => vx + 4 + Math.sin(y / 40 + ph + 2) * 22, 8, VB - 22, 1);
  // touffes de mousse et de feuilles accrochées
  for (let y = 18; y < VB - 40; y += 52) { const x = vx + Math.sin(y / 21 + seed) * 17; foliage(c, r, [{ x: x - 7, y, r: 8, z: -0.05 }, { x: x + 7, y: y + 3, r: 7 }], '#0a2a15', GREEN, 7.5, 0.5); }
  for (const [y, a] of [[-24, 0.5], [-32, 2.5], [-62, 0.4], [-74, 2.7]]) { const q = VB + y, x = vx - Math.sin(q / 40 + ph) * 19; c.fillStyle = '#0c2f18'; leaf(c, x, q, 19, a, 0.6); c.fillStyle = '#6cc248'; leaf(c, x, q, 16.5, a, 0.5); }
}
function fleurs(c: C, seed: number) {
  const r = rng(seed + 80);
  foliage(c, r, Array.from({ length: 13 }, (_, i) => ({ x: vx + (i % 2 ? 13 : -13) + (r() - 0.5) * 8, y: -10 + i * 17.5, r: 19, z: -0.12 + r() * 0.1 })), '#0a2a15', GREEN, 9, 0.2);
  const P = [['#4b2a94', '#7446c9', '#a47bea', '#d9c0ff'], ['#8a2470', '#cb429a', '#f07cbd', '#ffc9e4']][seed % 2];
  const grappe = (x: number, y0: number, y1: number, w: number) => {
    const pts = Array.from({ length: Math.round((y1 - y0) * w * 0.17) }, () => { const t = r(), h = w * Math.sin(Math.PI * (0.22 + t * 0.74)) + 1; const u = r() * 2 - 1; return { x: x + u * h, y: y0 + (y1 - y0) * t, t, u, q: 3.3 - t * 1.4 }; }).sort((a, b) => a.t - b.t);
    c.fillStyle = '#26104a'; for (const p of pts) { c.beginPath(); c.arc(p.x, p.y, p.q + 1.9, 0, 7); c.fill(); }
    for (const p of pts) { const s = clamp(0.42 + p.t * 0.25 - p.u * 0.28 + (r() - 0.5) * 0.5, 0, 0.99); c.fillStyle = P[Math.floor(s * 4)]; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(p.x + k * p.q * 0.45, p.y, p.q * 0.72, p.q * 0.95, k * 0.5, 0, 7); c.fill(); } if (s > 0.62) { c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(p.x, p.y + 0.6, 0.9, 0, 7); c.fill(); } }
  };
  for (let y = 22; y < VB - 120; y += 58) grappe(vx + (Math.round(y / 58) % 2 ? 17 : -17), y, y + 56, 8);
  for (const [x, a, b] of [[-26, 84, 18], [25, 90, 22], [-9, 86, 5], [11, 78, 0]]) grappe(vx + x, VB - a, VB - b, 11);
}
function feuilles(c: C, seed: number) {
  const r = rng(seed + 100);
  const big = (x: number, y: number, h: number, a: number, cols: string[]) => {
    const w = h * 0.44, E = (t: number): [number, number] => [w * Math.sin(Math.PI * Math.pow(t, 0.62)) ** 0.8, h * t - h * 0.13 * Math.sin(Math.PI * Math.min(1, t * 3.2))];
    const shape = () => { c.beginPath(); c.moveTo(0, h * 0.06); for (const s of [1, -1]) { const T = s > 0 ? Array.from({ length: 41 }, (_, i) => i / 40) : Array.from({ length: 41 }, (_, i) => 1 - i / 40); for (const t of T) { const n = [0.34, 0.48, 0.62, 0.76].some((q) => Math.abs(t - q) < 0.013), [ex, ey] = E(t); if (n) c.lineTo(s * ex * 0.38, ey - h * 0.09); else c.lineTo(s * ex, ey); } } c.closePath(); };
    c.save(); c.translate(x, y); c.rotate(a);
    shape(); c.strokeStyle = '#08261a'; c.lineWidth = 4.2; c.stroke();
    const g = c.createLinearGradient(-w, 0, w, h * 0.5); g.addColorStop(0, cols[2]); g.addColorStop(0.5, cols[1]); g.addColorStop(1, cols[0]); c.fillStyle = g; c.fill();
    c.save(); shape(); c.clip(); c.fillStyle = 'rgba(0,30,15,.2)'; c.fillRect(0, -h, w * 2, h * 3); c.restore();
    c.strokeStyle = cols[3]; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, h * 0.94); c.stroke(); c.lineWidth = 1.1;
    for (const t of [0.12, 0.27, 0.41, 0.55, 0.69]) for (const s of [-1, 1]) { const [ex, ey] = E(t + 0.14); c.beginPath(); c.moveTo(0, h * t); c.quadraticCurveTo(s * ex * 0.4, h * t + 1, s * ex * 0.84, ey - 2); c.stroke(); }
    c.restore();
  };
  c.strokeStyle = '#1c3a1a'; c.lineWidth = 9; c.beginPath(); c.moveTo(vx, -4); c.lineTo(vx, VB - 50); c.stroke(); c.strokeStyle = '#4f8f3a'; c.lineWidth = 5; c.stroke();
  const A = ['#0f5a3a', '#1c7c48', '#33a058', '#a5e08a'], B = ['#1d7a3e', '#3da24a', '#7bcb58', '#e0f7a8'];
  for (let y = -26, i = 0; y < VB - 62; y += 25, i++) { const s = i % 2 ? 1 : -1; big(vx + s * 7, y, 56 + r() * 6, -s * (0.55 + r() * 0.15), i % 3 ? A : B); }
  big(vx - 7, VB - 62, 56, 0.42, A); big(vx + 9, VB - 64, 56, -0.4, B); big(vx, VB - 57, 57, 0.02, B);
}
const VINES: Record<VineStyle, (c: C, seed: number) => void> = { rideau, torsade, fleurs, feuilles };

// ---------------------------------------------------------------- fond de forêt
interface Mood { sky: [string, string, string]; glow: string; far: string[]; mid: string[]; near: string[]; ray: string; canopy: string[]; soil: [string, string]; grass: string[]; out: string; tint: string; dust: string; night?: boolean }
const MOODS: Record<ForestStyle, Mood> = {
  matin: { sky: ['#a9dcae', '#f4fcd2', '#b5dfa9'], glow: '255,255,225', far: ['#bfe0b0', '#aed6a6'], mid: ['#8dc397', '#7bb68a'], near: ['#5b9f7a', '#4c8f6d'], ray: '255,255,215', canopy: ['#0d3b22', '#16532c', '#1f6b35', '#2f8540'], soil: ['#6b4a2a', '#3f2a18'], grass: ['#1f6b32', '#34923c', '#62bb45', '#9adb5c'], out: '#0b2c17', tint: '', dust: '255,255,220' },
  soir: { sky: ['#f0a765', '#ffe9ad', '#f3bd7c'], glow: '255,244,200', far: ['#f3c98d', '#ecb97b'], mid: ['#d3946a', '#c48361'], near: ['#96605c', '#84525a'], ray: '255,236,170', canopy: ['#3a1f2c', '#5a2f30', '#7d4332', '#a86036'], soil: ['#6b3f2a', '#3a2020'], grass: ['#5a5a24', '#87802c', '#bba63a', '#e8cf5c'], out: '#2f1820', tint: 'rgba(255,150,60,.13)', dust: '255,226,140' },
  nuit: { sky: ['#0e2447', '#3f8c9c', '#1c4a68'], glow: '170,240,235', far: ['#357890', '#2c6a84'], mid: ['#225571', '#1c4964'], near: ['#163b57', '#11304a'], ray: '190,245,255', canopy: ['#061426', '#0b2238', '#103049', '#17425a'], soil: ['#26324a', '#121a2e'], grass: ['#0f3d4a', '#17606a', '#249080', '#5fd6a0'], out: '#050f1f', tint: 'rgba(30,60,130,.3)', dust: '214,255,130', night: true },
};
const T = 540; // largeur d'une bande, qui se répète sans raccord
const band = (h: number, dpr: number, draw: (c: C) => void) => sprite(T, h, dpr, (c) => { for (const k of [-1, 0, 1]) { c.save(); c.translate(k * T, 0); draw(c); c.restore(); } });

function makeForest(style: ForestStyle, dpr: number, W: number, H: number, ground: number) {
  const m = MOODS[style];
  const woods = (seed: number, n: number, w: number, cols: string[], canopyH: number, bush: number, detail: boolean) => (c: C) => {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.2 + r() * 0.6) / n) * T, q = w * (0.7 + r() * 0.6), lean = (r() - 0.5) * 26, fl = q * 0.75;
      c.fillStyle = cols[i % 2];
      c.beginPath(); c.moveTo(x + lean - q * 0.36, -5); c.lineTo(x - q * 0.46, ground - q * 1.7); c.quadraticCurveTo(x - q * 0.5, ground - q * 0.5, x - q * 0.5 - fl, ground + 6); c.lineTo(x + q * 0.5 + fl, ground + 6); c.quadraticCurveTo(x + q * 0.5, ground - q * 0.5, x + q * 0.46, ground - q * 1.7); c.lineTo(x + lean + q * 0.36, -5); c.closePath(); c.fill();
      for (let k = 0; k < 2; k++) { const s = r() < 0.5 ? -1 : 1, y = 90 + r() * 150, l = q * (1.3 + r() * 1.6); c.strokeStyle = cols[i % 2]; c.lineWidth = q * 0.2; c.beginPath(); c.moveTo(x + lean * (1 - y / ground), y); c.quadraticCurveTo(x + s * l * 0.5, y - 8, x + s * l, y - 34 - r() * 20); c.stroke(); for (let j = 0; j < 7; j++) { const X = x + s * l + (r() - 0.5) * q * 1.7, Y = y - 42 + (r() - 0.5) * q * 0.8, z = 5 + q * 0.2; c.beginPath(); c.arc(X, Y, z, 0, 7); c.fill(); for (let a = 0; a < TAU; a += 0.42) leaf(c, X + Math.cos(a) * z * 0.7, Y + Math.sin(a) * z * 0.7, 6 + q * 0.16, a + (r() - 0.5) * 0.7, 0.4); } }
      if (detail) { // reflet du tronc et liane qui pend
        c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = q * 0.13; c.beginPath(); c.moveTo(x + lean - q * 0.2, -5); c.lineTo(x - q * 0.28, ground - q); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.07)'; for (const o of [0.02, 0.24]) { c.lineWidth = q * 0.06; c.beginPath(); c.moveTo(x + lean + q * o, -5); c.lineTo(x + q * o * 1.2, ground - q * 0.6); c.stroke(); }
        c.strokeStyle = cols[1]; c.lineWidth = 2.2; const e = x + 50 + r() * 50, b = 90 + r() * 110; c.beginPath(); c.moveTo(x + lean, 10); c.quadraticCurveTo((x + e) / 2, b, e, 0); c.stroke();
      }
    }
    // voûte de feuilles et buissons, même teinte
    for (let i = 0; i < 46; i++) { const x = r() * T; c.fillStyle = cols[i % 2]; const y = canopyH * r() * r(); for (let k = 0; k < 7; k++) leaf(c, x, y, w * 0.55 + 9, 0.3 + k * 0.42 + r() * 0.2, 0.36); c.beginPath(); c.arc(x, y - 4, w * 0.4 + 7, 0, 7); c.fill(); }
    c.fillStyle = cols[0]; c.fillRect(0, -2, T, canopyH * 0.3);
    for (let i = 0; i < 34; i++) { const x = r() * T, y = ground + 4 - r() * bush * 0.35; c.fillStyle = cols[i % 2]; if (i % 3) for (let k = 0; k < 7; k++) leaf(c, x, y, bush * (0.55 + r() * 0.4), -Math.PI * (0.08 + k * 0.14), 0.2); else { c.beginPath(); c.arc(x, y, bush * 0.42, 0, 7); c.fill(); } }
    c.fillRect(0, ground - bush * 0.25, T, 60);
  };
  const canopy = (c: C) => { // feuillage du haut, au premier plan : les lianes en sortent
    const r = rng(77); c.fillStyle = m.canopy[0]; c.fillRect(0, 0, T, 9);
    for (let l = 0; l < 4; l++) for (let i = 0; i < 74; i++) { const x = r() * T, y = 13 - l * 4 + Math.sin((x / T) * TAU * 4) * 4; c.fillStyle = m.canopy[l]; leaf(c, x, y - 6, 15 - l * 1.5 + r() * 5, 0.5 + r() * 2.1, 0.36); }
  };
  const floor = (c: C) => { // sol : mousse, herbes, fougères, champignons, fleurs. y=40 -> niveau du sol
    const r = rng(33), y0 = 40, g = c.createLinearGradient(0, y0, 0, y0 + H - ground); g.addColorStop(0, m.soil[0]); g.addColorStop(1, m.soil[1]);
    for (let i = 0; i < 9; i++) { const x = (i + r() * 0.7) * (T / 9); for (let k = 0; k < 6; k++) fern(c, x, y0 + 4, 22 + r() * 12, -Math.PI * (0.12 + k * 0.15), m.grass[k % 2 ? 1 : 0], 0.6); }
    c.fillStyle = g; c.fillRect(0, y0 + 1, T, H);
    for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? 'rgba(255,225,180,.16)' : 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(r() * T, y0 + 15 + r() * 22, 3 + r() * 6, 1.6 + r() * 2, 0, 0, 7); c.fill(); }
    c.fillStyle = m.out; c.beginPath(); c.moveTo(0, y0 - 3); for (let x = 0; x < T; x += 15) c.quadraticCurveTo(x + 7.5, y0 + 15 + ((x * 7) % 5), x + 15, y0 + 9); c.lineTo(T, y0 - 3); c.closePath(); c.fill();
    c.fillStyle = m.grass[1]; c.fillRect(0, y0 - 3, T, 11);
    for (let l = 0; l < 4; l++) for (let i = 0; i < 150; i++) { const x = r() * T; c.fillStyle = m.grass[l]; leaf(c, x, y0 + 7 - l, 14 - l * 2 + r() * 5, -Math.PI / 2 + (r() - 0.5) * 1.1, 0.16); }
    for (let i = 0; i < 7; i++) { const x = (i + 0.2 + r() * 0.6) * (T / 7); if (i % 2) { mushroom(c, x, y0 + 5, 1.15, m.night ? '#4fe0d0' : '#e2453c', m.out, m.night); mushroom(c, x + 11, y0 + 6, 0.75, m.night ? '#8f9bff' : '#ef7a3c', m.out, m.night); } else for (let k = 0; k < 3; k++) { const X = x + k * 9, Y = y0 - 7 - r() * 6; c.strokeStyle = m.grass[1]; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X, y0 + 4); c.lineTo(X, Y); c.stroke(); c.fillStyle = m.night ? '#c8b6ff' : ['#ffffff', '#ffd6ec', '#ffe57a'][i % 3]; for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(X + Math.cos(p * 1.257) * 2.6, Y + Math.sin(p * 1.257) * 2.6, 2.1, 0, 7); c.fill(); } c.fillStyle = '#f5a623'; c.beginPath(); c.arc(X, Y, 1.6, 0, 7); c.fill(); } }
  };
  // lumières fixes : ciel, halo derrière les arbres, halo de devant + rayons (deux images qui scintillent en décalé), brume du sol, poussière
  const glow = (c: C, a: number, q: number) => { const g = c.createRadialGradient(W * 0.62, 170, 5, W * 0.62, 170, q); g.addColorStop(0, `rgba(${m.glow},${a})`); g.addColorStop(1, `rgba(${m.glow},0)`); c.fillStyle = g; c.fillRect(0, 0, W, ground); };
  const beams = (c: C, odd: number) => { for (let i = odd; i < 5; i += 2) { const x = 40 + i * 92, w = 16 + (i % 3) * 13, g = c.createLinearGradient(0, 0, 0, ground); g.addColorStop(0, `rgba(${m.ray},${m.night ? 0.12 : 0.27})`); g.addColorStop(1, `rgba(${m.ray},0)`); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w * 2 - 120, ground); c.lineTo(x - 140, ground); c.closePath(); c.fill(); } };
  const light = {
    sky: sprite(W, H, dpr, (c) => { const g = c.createLinearGradient(0, 0, 0, ground); m.sky.forEach((col, i) => g.addColorStop(i / 2, col)); c.fillStyle = g; c.fillRect(0, 0, W, H); }),
    back: sprite(W, ground, dpr, (c) => glow(c, 0.75, 210)),
    front: sprite(W, ground, dpr, (c) => { glow(c, 0.35, 240); beams(c, 0); }),
    rays: sprite(W, ground, dpr, (c) => beams(c, 1)),
    fog: sprite(W, 130, dpr, (c) => { const g = c.createLinearGradient(0, 0, 0, 130); g.addColorStop(0, `rgba(${m.glow},0)`); g.addColorStop(1, `rgba(${m.glow},${m.night ? 0.16 : 0.34})`); c.fillStyle = g; c.fillRect(0, 0, W, 130); }),
    mote: sprite(14, 14, dpr, (c) => { const q = m.night ? 2 : 1.3; for (const [k, a] of [[3, 0.25], [1, 1]]) { c.fillStyle = `rgba(${m.dust},${a})`; c.beginPath(); c.arc(7, 7, q * k, 0, 7); c.fill(); } }),
  };
  return { m, light, far: band(H, dpr, woods(5, 13, 13, m.far, 70, 34, false)), mid: band(H, dpr, woods(9, 6, 22, m.mid, 54, 40, false)), near: band(H, dpr, woods(14, 3, 34, m.near, 40, 40, true)), canopy: band(46, dpr, canopy), floor: band(H - ground + 40, dpr, floor) };
}

// ---------------------------------------------------------------- assemblage
export interface Forest { bg: ReturnType<typeof makeForest>; trees: Sprite[]; roots: Sprite; vines: Sprite[][] }
/** Tout le décor d'un moment de la journée (arbres et lianes prennent sa lumière). */
export function makeForestSprites(style: ForestStyle, dpr: number, W: number, H: number, ground: number): Forest {
  const bg = makeForest(style, dpr, W, H, ground);
  const tinted = (w: number, h: number, draw: (c: C) => void) => sprite(w, h, dpr, (c) => { draw(c); if (bg.m.tint) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = bg.m.tint; c.fillRect(0, 0, w, h); } });
  return { bg, trees: [1, 2, 3].map((s) => tinted(TW, TH, (c) => geant(c, s))), roots: tinted(150, 80, roots), vines: VINE_CYCLE.map((v) => [1, 2].map((s) => tinted(VW, VH, (c) => VINES[v](c, s)))) };
}
/** Force le téléphone à préparer les images maintenant (sinon à-coup la première fois qu'elles apparaissent). */
export function warm(c: C, f: Forest) { c.globalAlpha = 0.5; for (const s of [...Object.values(f.bg.light), f.bg.far, f.bg.mid, f.bg.near, f.bg.canopy, f.bg.floor, f.roots, ...f.trees, ...f.vines.flat()]) c.drawImage(s.cv, 0, 0, s.w, s.h); c.globalAlpha = 1; }
/** Décor à dessiner : `a`, plus `b` par-dessus à l'opacité `k` pendant un fondu (mêmes formes, seules les couleurs changent). */
export interface Scene { a: Forest; b: Forest; k: number }
function both(c: C, s: Scene, draw: (f: Forest) => void) { draw(s.a); if (s.k > 0) { c.globalAlpha = s.k; draw(s.b); c.globalAlpha = 1; } }
/** Bande qui défile, posée pile sur les pixels de l'écran : entre deux pixels, la recopie coûte 15 fois plus cher. */
function strip(c: C, s: Sprite, scroll: number, y: number, W: number) { const k = s.cv.width / s.w; for (let x = -Math.round((((scroll % T) + T) % T) * k) / k; x < W; x += T) c.drawImage(s.cv, x, y, s.w, s.h); }

export function drawForest(c: C, s: Scene, scroll: number, W: number, _H: number, ground: number, t: number) {
  const put = (i: Sprite, x: number, y: number) => c.drawImage(i.cv, x, y, i.w, i.h);
  // les lumières se mélangent en dosant leur force, les images en se superposant
  const lights = (draw: (f: Forest['bg'], k: number) => void) => { if (s.k < 1) draw(s.a.bg, 1 - s.k); if (s.k > 0) draw(s.b.bg, s.k); c.globalAlpha = 1; };
  const lit = (a: number, pick: (l: Forest['bg']['light']) => Sprite, y = 0) => lights((f, k) => { c.globalAlpha = a * k; put(pick(f.light), 0, y); });
  both(c, s, (f) => put(f.bg.light.sky, 0, 0));
  both(c, s, (f) => strip(c, f.bg.far, scroll * 0.1, 0, W)); lit(1, (l) => l.back);
  both(c, s, (f) => strip(c, f.bg.mid, scroll * 0.24, 0, W));
  lit(0.86 + 0.14 * Math.sin(t / 1700), (l) => l.front); lit(0.7 + 0.3 * Math.sin(t / 1300 + 2), (l) => l.rays);
  both(c, s, (f) => strip(c, f.bg.near, scroll * 0.45, 0, W)); lit(1, (l) => l.fog, ground - 130);
  // poussière de lumière (lucioles la nuit)
  lights((f, k) => { for (let i = 0; i < 18; i++) { const a = k * (0.35 + 0.45 * Math.sin(t / 420 + i * 2.1)); if (a <= 0) continue; const x = (((i * 71.7 - scroll * (0.3 + (i % 4) * 0.12)) % (W + 20)) + W + 20) % (W + 20) - 10, y = 40 + ((i * 53) % 360) + Math.sin(t / 900 + i) * 9; c.globalAlpha = a; put(f.light.mote, x - 7, y - 7); } });
}
/** `v` : hasard (variante de dessin) ; `vine` : style de lianes (indice de VINE_CYCLE). */
export interface Obstacle { x: number; w: number; gapTop: number; gapBottom: number; v: number; vine: number; monkey: boolean; throwing: boolean }
export function drawObstacle(c: C, s: Scene, sp: FlapSprites, o: Obstacle, ground: number, t: number) {
  const mid = o.x + o.w / 2;
  // lianes : elles se balancent un peu, accrochées en haut
  c.save(); c.translate(mid, 0); c.transform(1, 0, Math.sin(t / 900 + o.v * 2) * 0.012, 1, 0, 0); both(c, s, (f) => c.drawImage(f.vines[o.vine][o.v % 2].cv, -VW / 2, o.gapTop - VB, VW, VH)); c.restore();
  c.save(); c.beginPath(); c.rect(mid - TW, 0, TW * 2, ground + 4); c.clip();
  both(c, s, (f) => { c.drawImage(f.trees[o.v % 3].cv, mid - TW / 2, o.gapBottom - PAD, TW, TH); if (ground - o.gapBottom > 96) c.drawImage(f.roots.cv, mid - 75, ground - 72, 150, 80); });
  c.restore();
  if (o.monkey) { const m = o.throwing ? sp.monkeyThrow : sp.monkey; c.drawImage(m.cv, mid - 4, o.gapBottom - m.h + 14, m.w, m.h); }
}
/** Sol et voûte de feuilles, devant les arbres et les lianes. */
export function drawFront(c: C, s: Scene, scroll: number, W: number, ground: number) { both(c, s, (f) => strip(c, f.bg.floor, scroll, ground - 40, W)); both(c, s, (f) => strip(c, f.bg.canopy, scroll, 0, W)); }
