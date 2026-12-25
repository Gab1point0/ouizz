// Dessins et sons de « Cul sec, Paillou ! » : Paillou (petit, blond bouclé, bide à bière, maillot orange, le reste en blanc),
// son bar, les verres (la bière reste à l'horizontale, calculée par paillouRules.ts) et les rots synthétisés.
import { readyAudio, tone, whoosh } from './goastArt';
import { MAX_TILT, below, surface, type Glass, type P } from './paillouRules';

type C = CanvasRenderingContext2D;
export const W = 360, H = 480;
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const CX = 132, FLOOR = 456, COUNTER = 300;
const LINE = '#4a2413', SKIN = '#f6c39c', SKIN_D = '#e29f74', ORANGE = '#ff7a12', ORANGE_D = '#d95600';
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (k: number) => { const x = clamp(k); return x * x * (3 - 2 * x); };

export function txt(c: C, s: string, x: number, y: number, size: number, col: string, alpha = 1, edge = 'rgba(40,14,4,.9)') {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha = Math.min(1, alpha); c.font = `900 ${size}px "Arial Black", "Segoe UI Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = edge; c.lineWidth = size / 4.2; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); c.restore();
}
const ell = (c: C, x: number, y: number, rx: number, ry: number, fill?: string | CanvasGradient, stroke?: string, lw = 2.5, rot = 0) => {
  c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
};
const poly = (c: C, p: P[]) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

// ---------------------------------------------------------------- le bar (fond fixe)
export function paintBar(c: C) {
  const g = c.createLinearGradient(0, 0, 0, COUNTER);
  g.addColorStop(0, '#2c140c'); g.addColorStop(0.5, '#6a3518'); g.addColorStop(1, '#8a4a22');
  c.fillStyle = g; c.fillRect(0, 0, W, COUNTER + 4);
  c.strokeStyle = 'rgba(30,10,4,.45)'; c.lineWidth = 2;
  for (let x = 0; x <= W; x += 36) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, COUNTER); c.stroke(); }
  // miroir et étagères de bouteilles
  const m = c.createLinearGradient(20, 60, 340, 260); m.addColorStop(0, '#8fb3b0'); m.addColorStop(0.5, '#cfe0d2'); m.addColorStop(1, '#7c9c9c');
  c.fillStyle = '#c98f3c'; c.beginPath(); c.roundRect(14, 56, 332, 214, 10); c.fill();
  c.fillStyle = m; c.globalAlpha = 0.75; c.beginPath(); c.roundRect(21, 63, 318, 200, 6); c.fill(); c.globalAlpha = 1;
  c.fillStyle = 'rgba(255,255,255,.22)'; poly(c, [[60, 63], [104, 63], [40, 263], [21, 263], [21, 200]]); c.fill(); poly(c, [[250, 63], [268, 63], [204, 263], [186, 263]]); c.fill();
  const cols = ['#2f7d4a', '#8a3b1c', '#d9a441', '#3f6fa8', '#b9334a', '#e8e2d0', '#5b3a86', '#1f5a5a'];
  [142, 214].forEach((y, row) => {
    for (let x = 32, i = 0; x < 330; i++) {
      const r = hash(i + row * 40), w = 11 + r * 7, h = 34 + hash(i * 3 + row) * 20, col = cols[Math.floor(hash(i * 7 + row * 5) * cols.length)];
      c.fillStyle = col; c.beginPath(); c.roundRect(x, y - h * 0.66, w, h * 0.66, 3); c.fill();
      c.beginPath(); c.roundRect(x + w * 0.32, y - h, w * 0.36, h * 0.42, 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 2, y - h * 0.6, 2, h * 0.5);
      c.fillStyle = 'rgba(255,248,225,.9)'; c.fillRect(x + 1.5, y - h * 0.42, w - 3, h * 0.22);
      x += w + 5 + hash(i * 11) * 5;
    }
    c.fillStyle = '#a5672c'; c.fillRect(18, y, 324, 7); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(18, y + 7, 324, 4);
  });
  // comptoir
  const f = c.createLinearGradient(0, COUNTER, 0, FLOOR - 26); f.addColorStop(0, '#6b3313'); f.addColorStop(1, '#4a200b');
  c.fillStyle = f; c.fillRect(0, COUNTER, W, FLOOR - 26 - COUNTER);
  for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 3; c.beginPath(); c.roundRect(8 + i * 72, COUNTER + 24, 56, 88, 5); c.stroke(); c.strokeStyle = 'rgba(255,190,120,.18)'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(11 + i * 72, COUNTER + 27, 50, 82, 4); c.stroke(); }
  const t = c.createLinearGradient(0, COUNTER - 12, 0, COUNTER + 8); t.addColorStop(0, '#e2a55c'); t.addColorStop(0.5, '#c07c34'); t.addColorStop(1, '#8a4d1a');
  c.fillStyle = t; c.beginPath(); c.roundRect(-6, COUNTER - 12, W + 12, 20, 6); c.fill();
  c.fillStyle = '#d7a93f'; c.fillRect(0, FLOOR - 46, W, 5);
  // tireuse en laiton
  const b = c.createLinearGradient(300, 0, 330, 0); b.addColorStop(0, '#8a5a12'); b.addColorStop(0.35, '#ffe08a'); b.addColorStop(1, '#a56d18');
  c.fillStyle = b; c.beginPath(); c.roundRect(304, 226, 20, 64, 4); c.fill(); c.beginPath(); c.roundRect(282, 216, 64, 18, 9); c.fill();
  [290, 314, 338].forEach((x, i) => { c.fillStyle = '#b98a2a'; c.fillRect(x - 3, 232, 6, 16); c.fillStyle = ['#ff7a12', '#ffffff', '#1f4fa0'][i]; c.beginPath(); c.roundRect(x - 5, 188, 10, 30, 4); c.fill(); });
  // carrelage en perspective
  c.fillStyle = '#e9dcc3'; c.fillRect(0, FLOOR - 26, W, H - FLOOR + 26);
  c.fillStyle = '#8c3b22';
  for (let r = 0; r < 4; r++) { const y0 = FLOOR - 26 + [0, 8, 20, 36][r], y1 = FLOOR - 26 + [8, 20, 36, 60][r]; for (let i = -9; i < 9; i++) if ((i + r) % 2 === 0) { const s0 = 34 + (y0 - FLOOR + 26) * 0.55, s1 = 34 + (y1 - FLOOR + 26) * 0.55; poly(c, [[180 + i * s0, y0], [180 + (i + 1) * s0, y0], [180 + (i + 1) * s1, y1], [180 + i * s1, y1]]); c.fill(); } }
  const v = c.createRadialGradient(150, 230, 120, 180, 240, 330); v.addColorStop(0, 'rgba(20,4,0,0)'); v.addColorStop(1, 'rgba(20,4,0,.55)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
}
/** Enseigne au néon et lampes ; `jolt` : le bar tremble. */
export function drawNeon(c: C, now: number, jolt: number) {
  const on = jolt > 0.25 && Math.random() < 0.5 ? 0.35 : 0.93 + Math.sin(now / 90) * 0.07;
  c.save(); c.translate(180, 29); c.rotate(Math.sin(now / 60) * 0.03 * jolt);
  c.fillStyle = 'rgba(20,6,2,.8)'; c.beginPath(); c.roundRect(-128, -20, 256, 40, 12); c.fill();
  c.strokeStyle = `rgba(255,190,60,${on})`; c.lineWidth = 3; c.beginPath(); c.roundRect(-123, -15.5, 246, 31, 9); c.stroke();
  c.font = '900 20px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.strokeStyle = `rgba(255,110,20,${on * 0.45})`; c.lineWidth = 7; c.lineJoin = 'round'; c.strokeText('CHEZ PAILLOU', 0, 1);
  c.fillStyle = `rgba(255,236,200,${on})`; c.fillText('CHEZ PAILLOU', 0, 1); c.restore();
}

// ---------------------------------------------------------------- verres
/** Verre dessiné dans son repère : (0,0) = bord côté bouche. `fill` = niveau, `tilt` en degrés. */
export function drawGlass(c: C, g: Glass, fill: number, tilt: number, now: number, small = false) {
  const wood = g.id === 'fut';
  // anse, du côté opposé à la bouche
  if (g.id === 'chope' || g.id === 'masse') { c.strokeStyle = 'rgba(235,248,255,.95)'; c.lineWidth = 9; c.beginPath(); c.moveTo(g.w, g.h * 0.2); c.bezierCurveTo(g.w + 34, g.h * 0.14, g.w + 34, g.h * 0.86, g.w, g.h * 0.78); c.stroke(); c.strokeStyle = 'rgba(120,150,170,.6)'; c.lineWidth = 2; c.stroke(); }
  c.fillStyle = wood ? '#5f3414' : 'rgba(225,243,250,.3)'; poly(c, g.outline); c.fill();
  if (fill > 0.004) {
    const ys = surface(g, tilt, fill), beer = below(g.outline, tilt, ys);
    if (beer.length > 2) {
      const s = Math.sin(tilt * RAD), k = Math.cos(tilt * RAD), at = (y: number): P => [-y * s, y * k]; // point à la hauteur y (monde)
      const [x0, y0] = at(ys), [x1, y1] = at(ys + Math.max(30, g.h * 0.8));
      const gr = c.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, g.beer); gr.addColorStop(1, g.dark);
      c.fillStyle = gr; poly(c, beer); c.fill();
      if (!small) {
        c.save(); poly(c, beer); c.clip();
        for (let i = 0; i < 16; i++) { const t = (now / (900 + hash(i) * 900) + hash(i + 9)) % 1, lx = hash(i + 30) * g.w, ly = g.h * (1 - t); ell(c, lx, ly, 1.2 + hash(i + 5) * 1.5, 1.2 + hash(i + 5) * 1.5, 'rgba(255,255,235,.65)'); }
        c.restore();
      }
      // mousse à la surface, à l'horizontale elle aussi
      const th = (3 + 10 * Math.min(1, fill * 1.4)) * (small ? 1.4 : 1), lower = below(g.outline, tilt, ys + th * 0.55), top = below(g.outline, tilt, ys - th * 0.45);
      c.save(); c.beginPath(); top.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); lower.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
      c.fillStyle = '#fffaf0'; c.fill('evenodd'); c.restore();
    }
  }
  if (wood) {
    c.save(); poly(c, g.outline); c.clip(); c.fillStyle = 'rgba(122,70,30,.2)'; c.fillRect(-10, 0, 130, 140);
    c.strokeStyle = 'rgba(70,34,10,.75)'; c.lineWidth = 2; for (let x = 14; x < 100; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 140); c.stroke(); }
    c.fillStyle = '#6d747c'; for (const y of [14, 42, 86, 114]) { c.fillRect(-10, y, 130, 8); c.fillStyle = '#9aa3ab'; c.fillRect(-10, y, 130, 2.5); c.fillStyle = '#6d747c'; } c.restore();
  } else {
    c.fillStyle = 'rgba(255,255,255,.55)'; const o = g.outline; const [ax, ay] = o[1], [bx, by] = o[2];
    poly(c, [[ax - 6, ay + 8], [ax - 11, ay + 8], [bx - 11, Math.max(by, g.h * 0.62) - 6], [bx - 6, Math.max(by, g.h * 0.62) - 6]]); c.fill();
    if (g.id === 'chope' || g.id === 'masse') { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; for (let x = 14; x < g.w - 8; x += 15) { c.beginPath(); c.roundRect(x, g.h * 0.24, 8, g.h * 0.58, 4); c.stroke(); } }
  }
  c.lineJoin = 'round'; c.strokeStyle = wood ? '#4b260c' : 'rgba(238,250,255,.95)'; c.lineWidth = wood ? 4 : 4; poly(c, g.outline); c.stroke();
  if (!wood) { c.strokeStyle = 'rgba(70,95,115,.7)'; c.lineWidth = 1.4; poly(c, g.outline); c.stroke(); const n = g.outline.length; c.fillStyle = 'rgba(230,246,252,.9)'; const base = g.outline.slice(n - 2).map((p) => p[0]); if (g.id !== 'botte') c.fillRect(Math.min(...g.outline.filter((p) => p[1] === g.h).map((p) => p[0])), g.h - 4, Math.abs(g.outline.filter((p) => p[1] === g.h).reduce((s, p, i) => (i ? s - p[0] : p[0]), 0)), 6); else c.fillRect(base[0] ?? 0, g.h - 2, 100, 5); }
}
/** Verres vides empilés sur le comptoir, de chaque côté. */
const SPOTS: P[] = [[18, 0], [226, 0], [44, 0], [252, 0], [70, 0], [274, 0], [30, 1], [238, 1], [58, 1], [263, 1], [44, 2], [250, 2]];
export function drawEmpties(c: C, list: Glass[], jolt: number, now: number) {
  list.slice(0, SPOTS.length).forEach((g, i) => {
    const [x, lv] = SPOTS[i], k = g.id === 'fut' ? 0.26 : 0.36;
    c.save(); c.translate(x - (g.w * k) / 2 + (jolt > 0 ? Math.sin(now / 25 + i * 2) * 2.5 * jolt : 0), COUNTER - 11 - lv * 30 - g.h * k); c.scale(k, k); c.lineWidth = 3; drawGlass(c, g, 0.03, 0, now, true); c.restore();
  });
}
/** Cadran autour du verre : zone verte = ça coule bien, rouge = ça déborde. */
export function drawDial(c: C, x: number, y: number, g: Glass, need: number, tilt: number, alpha: number) {
  const R = Math.min(160, g.h + 17), a = (d: number) => (90 - clamp(d, 0, MAX_TILT)) * RAD;
  const arc = (d0: number, d1: number, col: string, w: number) => { if (d1 <= d0) return; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, R, a(d1), a(d0)); c.stroke(); };
  c.save(); c.globalAlpha = alpha; c.lineCap = 'round'; arc(6, MAX_TILT - 6, 'rgba(25,8,2,.38)', 14); c.lineCap = 'butt';
  arc(need + g.win, Math.min(MAX_TILT - 6, need + g.win * 2.4), '#e5383b', 9); arc(need + 1.5, need + g.win, '#38e06f', 11);
  const good = tilt > need + 1.5 && tilt <= need + g.win, px = x + Math.cos(a(tilt)) * R, py = y + Math.sin(a(tilt)) * R;
  ell(c, px, py, 9, 9, '#fff', '#2a0f05', 3); ell(c, px, py, 4.5, 4.5, good ? '#1fb653' : tilt > need ? '#e5383b' : '#9aa0a6'); c.restore();
}

// ---------------------------------------------------------------- Paillou
export interface Pose {
  now: number;
  /** 0 = petit bide, 1 = énorme */
  belly: number;
  /** ballottement du ventre */
  jig: number;
  mood: 'idle' | 'drink' | 'over' | 'burp' | 'sick' | 'cheer';
  gas: number;
  /** bière bue, pour les joues rouges (0 à 1) */
  red: number;
  /** maillot trempé (0 à 1) */
  wet: number;
  tilt: number;
  /** avancée du rot / du haut-le-cœur (s) */
  t: number;
  /** main droite (celle du verre), ou rien */
  hand: P | null;
  /** maillot craqué */
  torn: boolean;
}
const headAngle = (p: Pose) => (p.mood === 'burp' ? -0.1 + Math.sin(p.now / 18) * 0.05 : p.mood === 'sick' ? 0.12 : -clamp(p.tilt / 118) * 0.24 + Math.sin(p.now / 900) * 0.02);
const NECK: P = [CX, 226];
const breathe = (p: Pose) => Math.sin(p.now / 520) * 1.5;
/** Position de la bouche (le verre s'y accroche). */
export function mouthAt(p: Pose): P {
  const a = headAngle(p), x = 17, y = -27;
  return [NECK[0] + x * Math.cos(a) - y * Math.sin(a), NECK[1] + breathe(p) + x * Math.sin(a) + y * Math.cos(a)];
}

function limb(c: C, a: P, e: P, b: P, w: number, fill: string) {
  for (const [col, lw] of [[LINE, w + 5], [fill, w]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...e, ...b); c.stroke(); }
}
function arm(c: C, sh: P, el: P, hand: P) {
  limb(c, sh, el, hand, 15, SKIN);
  // manche orange, liseré blanc
  const q = (t: number): P => [(1 - t) ** 2 * sh[0] + 2 * t * (1 - t) * el[0] + t * t * hand[0], (1 - t) ** 2 * sh[1] + 2 * t * (1 - t) * el[1] + t * t * hand[1]];
  const m = q(0.24), e = q(0.44);
  limb(c, sh, m, e, 23, ORANGE); const d = Math.atan2(e[1] - m[1], e[0] - m[0]);
  c.save(); c.translate(e[0], e[1]); c.rotate(d); c.fillStyle = '#fff'; c.fillRect(3, -11.5, 5, 23); c.fillStyle = '#1f4fa0'; c.fillRect(8, -11.5, 2.5, 23); c.restore();
  ell(c, hand[0], hand[1], 11, 10.5, SKIN, LINE, 2.5);
}

const CURLS = Array.from({ length: 34 }, (_, i) => {
  const ring = i < 15 ? 0 : i < 27 ? 1 : 2, n = [15, 12, 7][ring], k = i - [0, 15, 27][ring], a = (ring ? 186 : 160) + (k / (n - 1)) * (ring ? 168 : 220), r = [48, 40, 29][ring];
  return { x: Math.cos(a * RAD) * r * 1.02, y: -5 + Math.sin(a * RAD) * r * (ring === 2 ? 1.05 : 1), r: 10.5 + hash(i) * 3.5, spin: hash(i + 60) * TAU, back: ring === 0, tone: hash(i + 20) };
});
function curl(c: C, q: (typeof CURLS)[number]) {
  ell(c, q.x, q.y, q.r, q.r, ['#ffd968', '#ffe48c', '#f7c84c'][Math.floor(q.tone * 3)], '#b77a1c', 2);
  c.strokeStyle = 'rgba(190,125,25,.85)'; c.lineWidth = 1.7; c.beginPath(); for (let t = 0; t < 9; t++) { const a = q.spin + t * 0.75, r = q.r * (0.72 - t * 0.075); c[t ? 'lineTo' : 'moveTo'](q.x + Math.cos(a) * r, q.y + Math.sin(a) * r); } c.stroke();
  c.strokeStyle = 'rgba(255,252,220,.9)'; c.lineWidth = 1.8; c.beginPath(); c.arc(q.x, q.y, q.r * 0.72, 3.6, 4.7); c.stroke();
}

function drawHead(c: C, p: Pose) {
  const puff = clamp((p.gas - 0.6) / 0.4), burp = p.mood === 'burp', sick = p.mood === 'sick';
  c.save(); c.translate(NECK[0], NECK[1] + breathe(p)); c.rotate(headAngle(p)); c.translate(0, -47);
  CURLS.filter((q) => q.back).forEach((q) => curl(c, q));
  for (const s of [-1, 1]) { ell(c, s * 43, 6, 8.5, 11, SKIN, LINE, 2.5); c.strokeStyle = SKIN_D; c.lineWidth = 2; c.beginPath(); c.arc(s * 43, 6, 4.5, 0, TAU * 0.6); c.stroke(); }
  // visage rond, joues qui gonflent quand les gaz montent
  const cw = 42 + puff * 5 + (burp ? 3 : 0);
  c.beginPath(); c.moveTo(0, -40); c.bezierCurveTo(30, -40, cw, -20, cw, 6); c.bezierCurveTo(cw + puff * 5, 32, 24, 43, 0, 43); c.bezierCurveTo(-24, 43, -cw - puff * 5, 32, -cw, 6); c.bezierCurveTo(-cw, -20, -30, -40, 0, -40); c.closePath();
  const sg = c.createRadialGradient(-12, -10, 6, 0, 4, 56); const green = sick || (!burp && p.gas > 0.88);
  sg.addColorStop(0, green ? '#e4e3a0' : '#ffd9b8'); sg.addColorStop(1, green ? '#b7c774' : SKIN); c.fillStyle = sg; c.fill(); c.strokeStyle = LINE; c.lineWidth = 2.8; c.stroke();
  // joues rouges et nez rosé
  for (const s of [-1, 1]) ell(c, s * 27, 16, 10 + puff * 3, 7.5 + puff * 2, `rgba(238,72,58,${0.22 + p.red * 0.45})`);
  CURLS.filter((q) => !q.back).forEach((q) => curl(c, q));
  // yeux
  const wide = p.mood === 'over', happy = p.mood === 'drink' || p.mood === 'cheer';
  for (const s of [-1, 1]) {
    const ex = s * 15, ey = -4;
    c.strokeStyle = LINE; c.lineCap = 'round'; c.lineWidth = 3.4;
    if (burp) { c.beginPath(); c.moveTo(ex - s * -7, ey - 6); c.lineTo(ex - s * 5, ey); c.lineTo(ex - s * -7, ey + 6); c.stroke(); }
    else if (sick) { c.lineWidth = 2.4; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * 0.8 + p.now / 90, r = i * 0.55; c[i ? 'lineTo' : 'moveTo'](ex + Math.cos(a) * r, ey + Math.sin(a) * r); } c.stroke(); }
    else if (happy) { c.beginPath(); c.arc(ex, ey + 4, 7.5, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
    else {
      const blink = !wide && p.now % 3400 < 130;
      if (blink) { c.beginPath(); c.moveTo(ex - 7, ey); c.lineTo(ex + 7, ey); c.stroke(); } else {
        ell(c, ex, ey, wide ? 10.5 : 8.5, wide ? 12.5 : 9.5, '#fff', LINE, 2.4); const lx = ex + (wide ? 0 : 2.8), ly = ey + (wide ? 0 : 1.5);
        ell(c, lx, ly, wide ? 3.6 : 5.4, wide ? 3.6 : 5.6, '#3f86c9'); ell(c, lx, ly, wide ? 1.8 : 3, wide ? 1.8 : 3.1, '#15202b'); ell(c, lx - 1.6, ly - 1.9, 1.5, 1.5, '#fff');
      }
    }
    c.strokeStyle = '#c48a25'; c.lineWidth = 4.4; const by = ey - (wide ? 21 : burp ? 12 : 16), tilt = wide ? -3 : burp ? 4 : sick ? -4 : -1; c.beginPath(); c.moveTo(ex - s * 7, by + tilt); c.quadraticCurveTo(ex, by - 4, ex + s * 8, by + 1); c.stroke();
  }
  // nez rond
  const ng = c.createRadialGradient(-2, 6, 1, 0, 9, 9); ng.addColorStop(0, '#ffd0b4'); ng.addColorStop(1, p.red > 0.4 ? '#ec8672' : '#eda683'); ell(c, 0, 9, 8, 6.8, ng, LINE, 2.2);
  // bouche
  c.strokeStyle = LINE; c.lineWidth = 2.8;
  if (burp || sick) {
    const o = burp ? 0.75 + 0.25 * Math.sin(p.now / 22) : 0.55, big = burp ? 0.75 + p.gas * 0.5 : 0.8; // p.gas = force du rot
    ell(c, 0, 27, 15 * big, 13 * o * big, '#5c1015', LINE, 3); c.save(); c.beginPath(); c.ellipse(0, 27, 15 * big, 13 * o * big, 0, 0, TAU); c.clip(); ell(c, 0, 27 + 11 * o * big, 11 * big, 8 * o, '#ef6f78'); c.fillStyle = '#fff'; c.fillRect(-9 * big, 27 - 13 * o * big, 18 * big, 4.5); c.restore();
  } else if (p.mood === 'drink' || p.mood === 'over') { ell(c, 15, 21, 6.5, 6.5, '#5c1015', LINE, 2.6); if (p.mood === 'over') { c.fillStyle = 'rgba(255,190,50,.9)'; ell(c, 8, 32, 4, 7, 'rgba(255,190,50,.85)'); } }
  else if (p.mood === 'cheer') { c.fillStyle = '#5c1015'; c.beginPath(); c.moveTo(-17, 18); c.quadraticCurveTo(0, 23, 17, 18); c.quadraticCurveTo(13, 38, 0, 38); c.quadraticCurveTo(-13, 38, -17, 18); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-14, 20); c.quadraticCurveTo(0, 24.5, 14, 20); c.lineTo(12, 25); c.quadraticCurveTo(0, 28, -12, 25); c.closePath(); c.fill(); ell(c, 0, 35, 7, 2.6, '#ef6f78'); }
  else if (puff > 0.3) { c.beginPath(); for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](-9 + i * 2.3, 25 + (i % 2 ? 2.2 : -1.6)); c.stroke(); }
  else { c.beginPath(); c.moveTo(-12, 22); c.quadraticCurveTo(2, 34, 15, 20); c.stroke(); }
  // moustache de mousse après la première gorgée
  if (p.red > 0.02 && !burp && !sick) for (let i = 0; i < 6; i++) ell(c, -10 + i * 4.6, 17.5 + Math.abs(i - 2.5) * 0.9, 3.4, 2.7, 'rgba(255,253,244,.95)');
  // goutte de sueur quand ça va partir
  if (p.gas > 0.75 && !burp && !sick) { const y = -22 + ((p.now / 14) % 26); c.fillStyle = '#9fdcff'; c.beginPath(); c.moveTo(-35, y - 7); c.quadraticCurveTo(-29, y + 4, -35, y + 5); c.quadraticCurveTo(-41, y + 4, -35, y - 7); c.fill(); }
  c.restore();
}

/** Tout sauf le verre et le bras qui le tient (dessinés par-dessus avec `drawHoldingArm`). */
export function drawPaillou(c: C, p: Pose) {
  const b = p.belly, br = breathe(p), j = p.jig, bw = 57 + b * 37 + Math.abs(j) * 2, by = 374 + b * 14 + j * 5, mid = 322 + j * 4;
  ell(c, CX, FLOOR + 1, 66 + b * 16, 9, 'rgba(20,6,2,.4)');
  // jambes courtes, short, chaussettes et baskets : tout en blanc
  for (const s of [-1, 1]) {
    const x = CX + s * 25;
    c.fillStyle = SKIN; c.strokeStyle = LINE; c.lineWidth = 2.6; c.beginPath(); c.roundRect(x - 13, 392, 26, 38, 6); c.fill(); c.stroke();
    c.fillStyle = '#fdfdfb'; c.beginPath(); c.roundRect(x - 13.5, 414, 27, 30, 6); c.fill(); c.stroke(); c.fillStyle = ORANGE; c.fillRect(x - 12, 418, 24, 4);
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x - 14, 440); c.lineTo(x + 13, 440); c.quadraticCurveTo(x + 16 + s * 6, 446, x + 16 + s * 6, 456); c.lineTo(x - 16 + s * 6, 456); c.quadraticCurveTo(x - 17 + s * 4, 446, x - 14, 440); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#cfd6dc'; c.fillRect(x - 15 + s * 6, 452, 30, 4);
  }
  c.fillStyle = '#ffffff'; c.strokeStyle = LINE; c.lineWidth = 2.8; c.beginPath(); c.moveTo(CX - 50, 346); c.lineTo(CX + 50, 346); c.lineTo(CX + 50, 402); c.quadraticCurveTo(CX + 26, 409, CX + 4, 403); c.lineTo(CX, 388); c.lineTo(CX - 4, 403); c.quadraticCurveTo(CX - 26, 409, CX - 50, 402); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(120,135,155,.22)'; c.fillRect(CX - 48, 372, 96, 14); c.fillStyle = ORANGE; c.fillRect(CX - 48, 372, 4, 30); c.fillRect(CX + 44, 372, 4, 30);
  // bras gauche derrière le ventre quand il est au repos
  // tronc : épaules étroites, gros bide
  const torso = new Path2D();
  torso.moveTo(CX - 20, 224 + br); torso.bezierCurveTo(CX - 46, 226 + br, CX - 48, 244, CX - 50, 262); torso.bezierCurveTo(CX - bw - 6, 284, CX - bw - 8, by - 12, CX - bw * 0.5, by); torso.quadraticCurveTo(CX, by + 11, CX + bw * 0.5, by); torso.bezierCurveTo(CX + bw + 8, by - 12, CX + bw + 6, 284, CX + 50, 262); torso.bezierCurveTo(CX + 48, 244, CX + 46, 226 + br, CX + 20, 224 + br); torso.closePath();
  const kg = c.createRadialGradient(CX - 16, mid - 16, 10, CX, mid + 6, bw + 34); kg.addColorStop(0, '#ffdcbc'); kg.addColorStop(0.65, SKIN); kg.addColorStop(1, SKIN_D);
  c.fillStyle = kg; c.fill(torso);
  const rise = Math.max(0, b - 0.18) * 46 + (p.torn ? 16 : 0), hem = by + 6 - rise;
  if (rise > 12) { ell(c, CX + 1, by - 13, 5, 6, '#b9714a', LINE, 1.8); c.strokeStyle = 'rgba(200,130,70,.7)'; c.lineWidth = 1.5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(CX - 3 + i * 2.4, by - 3 + (i % 2) * 2); c.quadraticCurveTo(CX - 5 + i * 3, by, CX - 1 + i * 2, by + 4); c.stroke(); } }
  // maillot orange
  c.save(); c.clip(torso);
  const shirt = new Path2D(); shirt.moveTo(CX - 120, 200); shirt.lineTo(CX + 120, 200); shirt.lineTo(CX + 120, hem - 20); if (p.torn) { shirt.lineTo(CX + bw, hem - 16); for (let i = 0; i < 9; i++) shirt.lineTo(CX + bw - (i + 0.5) * (bw * 2) / 9, hem - 4 + Math.sin((i / 8) * Math.PI) * 9 + (i % 2 ? 8 : -6)); shirt.lineTo(CX - 120, hem - 20); } else shirt.quadraticCurveTo(CX, hem + 17, CX - 120, hem - 20); shirt.closePath();
  const og = c.createRadialGradient(CX - 20, mid - 26, 8, CX, mid, bw + 44); og.addColorStop(0, '#ff9a3c'); og.addColorStop(0.55, ORANGE); og.addColorStop(1, ORANGE_D);
  c.fillStyle = og; c.fill(shirt); c.save(); c.clip(shirt);
  c.strokeStyle = 'rgba(150,55,0,.35)'; c.lineWidth = 2.4; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(CX + s * 44, 262); c.quadraticCurveTo(CX + s * 30, 282, CX + s * (bw * 0.7), 300); c.stroke(); }
  // auréole de bière
  if (p.wet > 0.02) { ell(c, CX + 2, 262, 20 + p.wet * 20, 22 + p.wet * 42, `rgba(130,48,0,${0.2 + p.wet * 0.3})`); }
  // numéro tendu par le ventre, écusson avec une tulipe, petit drapeau
  c.save(); c.translate(CX - 1, mid + 2 - rise * 0.35); c.scale(1 + b * 0.42, 1); c.font = '900 50px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#1b2f63'; c.lineWidth = 6; c.strokeText('10', 0, 0); c.fillStyle = '#fff'; c.fillText('10', 0, 0); c.restore();
  c.restore(); c.strokeStyle = p.torn ? LINE : '#fff'; c.lineWidth = p.torn ? 2.5 : 5; c.stroke(shirt); c.restore();
  c.save(); c.translate(CX - 27, 262 + br); c.fillStyle = '#fff'; c.strokeStyle = '#1b2f63'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-8, -9); c.lineTo(8, -9); c.lineTo(8, 2); c.quadraticCurveTo(7, 8, 0, 11); c.quadraticCurveTo(-7, 8, -8, 2); c.closePath(); c.fill(); c.stroke(); c.fillStyle = ORANGE; c.beginPath(); c.moveTo(-4.5, -5); c.lineTo(-2, -2.5); c.lineTo(0, -6); c.lineTo(2, -2.5); c.lineTo(4.5, -5); c.quadraticCurveTo(5, 2, 0, 2.5); c.quadraticCurveTo(-5, 2, -4.5, -5); c.fill(); c.fillStyle = '#2f8f4a'; c.fillRect(-0.9, 2, 1.8, 6); c.restore();
  ['#c8202f', '#ffffff', '#1f4fa0'].forEach((col, i) => { c.fillStyle = col; c.fillRect(CX + 16, 254 + br + i * 4, 18, 4); });
  c.strokeStyle = LINE; c.lineWidth = 3; c.stroke(torso);
  // col blanc et cou
  c.fillStyle = SKIN_D; c.beginPath(); c.moveTo(CX - 17, 214 + br); c.lineTo(CX + 17, 214 + br); c.lineTo(CX + 17, 226 + br); c.lineTo(CX, 242 + br); c.lineTo(CX - 17, 226 + br); c.closePath(); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(CX - 19, 227 + br); c.lineTo(CX, 243 + br); c.lineTo(CX + 19, 227 + br); c.stroke(); c.strokeStyle = '#1f4fa0'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(CX - 20, 231 + br); c.lineTo(CX, 247.5 + br); c.lineTo(CX + 20, 231 + br); c.stroke();
  // bras gauche : sur le ventre, en l'air quand il fête, sur la bouche quand ça remonte
  const sh: P = [CX - 43, 246 + br];
  if (p.mood === 'cheer') arm(c, sh, [CX - 104, 240], [CX - 88, 168 + Math.sin(p.now / 90) * 6]); else if (p.mood === 'sick') arm(c, sh, [CX - 98, 276], [CX - 58, 300]); else arm(c, sh, [CX - bw - 34, 290], [CX - bw * 0.72, mid + 14 + Math.sin(p.now / 260) * 2]);
  if (!p.hand) arm(c, [CX + 43, 246 + br], [CX + bw + 34, 290], [CX + bw * 0.72, mid + 14]);
  drawHead(c, p);
}
/** Bras qui tient le verre ; `handOnly` : juste la main (chope : le bras passe derrière le verre, la main sur l'anse). */
export function drawHoldingArm(c: C, p: Pose, handOnly = false) {
  if (!p.hand) return;
  if (handOnly) { ell(c, p.hand[0], p.hand[1], 11, 10.5, SKIN, LINE, 2.5); return; }
  const s: P = [CX + 43, 246 + breathe(p)], h = p.hand, d = Math.hypot(h[0] - s[0], h[1] - s[1]);
  arm(c, s, [(s[0] + h[0]) / 2 + 6, Math.max(s[1], h[1]) + Math.max(8, 46 - d * 0.25)], h);
}
/** Où la main tient le verre (repère du verre). */
export const gripOf = (g: Glass): P => (g.id === 'chope' || g.id === 'masse' ? [g.w + 24, g.h * 0.5] : g.id === 'fut' ? [54, g.h - 2] : g.id === 'botte' ? [50, 52] : [g.w - 5, g.h * 0.52]);
export const restAt = (g: Glass): P => [CX + (g.id === 'fut' ? 66 : 74), Math.min(262, 398 - g.h)];
export { ease, clamp, CX };

// ---------------------------------------------------------------- sons (synthétisés)
export function sndGulp(k: number) { const c = readyAudio(); if (!c) return; const f = 150 + Math.random() * 40 + k * 40; tone(c, 'sine', f, f * 2.1, 0.32, 0, 0.09, 0.008); tone(c, 'sine', f * 1.9, f * 1.1, 0.13, 0.07, 0.08, 0.008); }
export function sndSpill() { const c = readyAudio(); if (c) whoosh(c, 2600, 900, 0.1, 0.16); }
/** Rot : une corde grave et râpeuse qui tremble, filtrée comme une bouche ; plus il est gros, plus c'est long et profond. */
export function sndBurp(g: number) {
  const c = readyAudio(); if (!c) return;
  const t = c.currentTime, d = 0.35 + g * 0.85, o = c.createOscillator(), o2 = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), amp = c.createGain(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), out = c.createGain();
  o.type = 'sawtooth'; o2.type = 'square';
  for (const [x, m] of [[o, 1], [o2, 0.502]] as const) { x.frequency.setValueAtTime((118 - g * 26) * m, t); x.frequency.linearRampToValueAtTime((150 - g * 40) * m, t + d * 0.25); x.frequency.exponentialRampToValueAtTime((62 - g * 14) * m, t + d); }
  lfo.type = 'square'; lfo.frequency.setValueAtTime(31, t); lfo.frequency.linearRampToValueAtTime(17, t + d); depth.gain.value = 0.42; amp.gain.value = 0.58; lfo.connect(depth).connect(amp.gain);
  f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(980, t + d * 0.35); f.frequency.linearRampToValueAtTime(260, t + d);
  f2.type = 'peaking'; f2.frequency.value = 520; f2.gain.value = 9;
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.3 + g * 0.25, t + 0.03); out.gain.setValueAtTime(0.3 + g * 0.25, t + d * 0.7); out.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(f); o2.connect(f); f.connect(f2).connect(amp).connect(out).connect(c.destination);
  for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + d + 0.05); }
  if (g > 0.85) tone(c, 'sine', 70, 34, 0.4, 0.05, d, 0.02);
}
export function sndSick() { const c = readyAudio(); if (!c) return; tone(c, 'sawtooth', 210, 90, 0.12, 0, 0.35, 0.02); whoosh(c, 700, 1900, 0.5, 0.9, 0.25); tone(c, 'triangle', 300, 80, 0.16, 0.5, 0.8); }
export function sndEmpty(clean: boolean, streak: number) {
  const c = readyAudio(); if (!c) return;
  tone(c, 'sine', 160, 60, 0.4, 0.1, 0.14, 0.004); tone(c, 'triangle', 2100, 2050, 0.1, 0.1, 0.3, 0.003); tone(c, 'sine', 3170, 3140, 0.05, 0.1, 0.4, 0.003);
  if (clean) [523, 659, 784].forEach((f, i) => tone(c, 'square', f * 2 ** (Math.min(4, streak - 1) / 12), f * 2 ** (Math.min(4, streak - 1) / 12), 0.045, 0.12 + i * 0.07, 0.14, 0.004));
}
export function sndRip() { const c = readyAudio(); if (c) { whoosh(c, 1500, 4200, 0.45, 0.3); whoosh(c, 3000, 700, 0.3, 0.2, 0.2); } }
export function sndFinal() { const c = readyAudio(); if (!c) return; [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { tone(c, 'square', f, f, 0.05, i * 0.13, i === 6 ? 0.9 : 0.14, 0.006); tone(c, 'triangle', f / 2, f / 2, 0.1, i * 0.13, i === 6 ? 0.9 : 0.14, 0.006); }); }
/** Petite fanfare de bar : « poum-tchak » à la basse et à l'accordéon ; s'emballe à la fin. */
export function startOompah(speed: () => number): () => void {
  const roots = [98, 98, 73.4, 98, 130.8, 98, 73.4, 98], up = [0, 0, 1, 0, 0, 0, 1, 0]; // sol / ré7 / do
  const tune = [12, 16, 19, 16, 14, 18, 21, 18, 12, 16, 19, 24, 23, 21, 19, 0];
  let k = 0, id = 0, dead = false;
  const beat = () => {
    if (dead) return;
    const v = speed(), c = v > 0 ? readyAudio() : null;
    if (c) {
      const bar = (k >> 2) % 8, r = roots[bar];
      if (k % 2 === 0) tone(c, 'triangle', k % 4 ? r * 0.75 : r, k % 4 ? r * 0.75 : r, 0.15, 0, 0.2, 0.008); else for (const m of up[bar] ? [2, 2.52, 3, 3.56] : [2, 2.52, 3]) tone(c, 'square', r * m, r * m, 0.012, 0, 0.1, 0.01);
      const n = tune[(k >> 1) % 16]; if (k % 2 === 0 && n) { const f = 196 * 2 ** (n / 12); tone(c, 'square', f, f, 0.014, 0, 0.2, 0.02); tone(c, 'square', f * 1.006, f * 1.006, 0.01, 0, 0.2, 0.02); }
    }
    k++; id = window.setTimeout(beat, 215 / Math.max(0.6, v || 1));
  };
  beat();
  return () => { dead = true; clearTimeout(id); };
}
