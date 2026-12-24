// Dessins du rituel « Invoque le GOAST » + note de ressemblance entre le tracé du joueur et le modèle.
// Le joueur dessine où il veut et à la taille qu'il veut : on recale le modèle sur son tracé avant de comparer.
export type P = [number, number];
export type Strokes = P[][];

export interface Sigil { id: string; name: string; strokes: Strokes }

const TAU = Math.PI * 2;
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 28): P[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const ring = (cx: number, cy: number, rx: number, ry = rx, n = 28) => arc(cx, cy, rx, ry, -90, 270, n);
/** Courbe passant par des morceaux quadratiques : départ, puis [contrôle, arrivée]… */
const curve = (start: P, ...parts: [P, P][]): P[] => {
  const out: P[] = [start];
  let a = start;
  for (const [c, b] of parts) {
    for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    a = b;
  }
  return out;
};
const star = (): P[] => Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + ((i * 2) % 5) * (TAU / 5); return [50 + Math.cos(a) * 47, 53 + Math.sin(a) * 47]; });
const spiral = (): P[] => Array.from({ length: 70 }, (_, i) => { const t = i / 69, a = t * TAU * 2.4 - Math.PI / 2; return [50 + Math.cos(a) * (3 + 43 * t), 50 + Math.sin(a) * (3 + 43 * t)]; });
const hexa = (r: number): P[] => Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + (i * TAU) / 6; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]; });

/** Dans l'ordre où ils apparaissent (le même pour tout le monde), du plus simple au plus tordu ; ensuite on recommence. */
export const SIGILS: Sigil[] = [
  { id: 'triangle', name: 'Le triangle maudit', strokes: [[[50, 8], [94, 86], [6, 86], [50, 8]]] },
  { id: 'lune', name: 'La lune noire', strokes: [arc(46, 50, 42, 42, -62, -298, 36), curve([65.7, 12.9], [[28, 50], [65.7, 87.1]])] },
  { id: 'eclair', name: 'La foudre', strokes: [[[64, 4], [26, 54], [60, 48], [34, 96]]] },
  // toujours le 4e dessin (demandé par Gabin, vérifié par le test)
  { id: 'calecon', name: 'Le caleçon hanté', strokes: [[[9, 14], [91, 14], [98, 86], [59, 86], [50, 58], [41, 86], [2, 86], [9, 14]], [[8, 29], [92, 29]], [[50, 29], [50, 58]]] },
  { id: 'etoile', name: 'Le pentagramme', strokes: [star()] },
  { id: 'oeil', name: 'L’œil qui voit tout', strokes: [curve([4, 50], [[50, 2], [96, 50]], [[50, 98], [4, 50]]), ring(50, 50, 14)] },
  { id: 'tombe', name: 'La tombe', strokes: [[[18, 92], [18, 40], ...arc(50, 40, 32, 32, 180, 360), [82, 92], [18, 92]], [[50, 32], [50, 72]], [[36, 46], [64, 46]]] },
  { id: 'sablier', name: 'Le sablier', strokes: [[[18, 8], [82, 8], [18, 92], [82, 92], [18, 8]]] },
  { id: 'spirale', name: 'Le vertige', strokes: [spiral()] },
  { id: 'bougie', name: 'Le cierge', strokes: [[[34, 40], [66, 40], [66, 94], [34, 94], [34, 40]], curve([50, 4], [[70, 26], [50, 34]], [[30, 26], [50, 4]])] },
  { id: 'fantome', name: 'L’âme perdue', strokes: [[[16, 92], [16, 42], ...arc(50, 42, 34, 36, 180, 360), [84, 92], [67, 78], [50, 92], [33, 78], [16, 92]], ring(38, 42, 5, 7), ring(62, 42, 5, 7)] },
  { id: 'cle', name: 'La clé de la crypte', strokes: [ring(50, 24, 19), [[50, 43], [50, 94]], [[50, 76], [70, 76]], [[50, 92], [70, 92]]] },
  { id: 'chauvesouris', name: 'La chauve-souris', strokes: [[...curve([50, 34], [[42, 34], [40, 22]], [[36, 38], [28, 36]], [[14, 34], [3, 22]], [[4, 50], [10, 66]], [[20, 54], [30, 66]], [[40, 58], [50, 78]], [[60, 58], [70, 66]], [[80, 54], [90, 66]], [[96, 50], [97, 22]], [[86, 34], [72, 36]], [[64, 38], [60, 22]], [[58, 34], [50, 34]])]] },
  { id: 'crane', name: 'Le crâne', strokes: [[[34, 94], [34, 74], ...arc(50, 42, 38, 36, 125, 415, 36), [66, 74], [66, 94], [34, 94]], ring(35, 46, 9), ring(65, 46, 9), [[50, 58], [45, 67], [55, 67], [50, 58]]] },
  { id: 'toile', name: 'La toile', strokes: [[[50, 4], [50, 96]], [[10, 27], [90, 73]], [[90, 27], [10, 73]], hexa(32)] },
  { id: 'chaudron', name: 'Le chaudron', strokes: [[[8, 40], [92, 40]], arc(50, 40, 36, 44, 0, 180), [[28, 74], [20, 94]], [[72, 74], [80, 94]], ring(38, 20, 8), ring(62, 12, 6)] },
  { id: 'goast', name: 'Le visage du GOAST', strokes: [ring(50, 58, 38), ring(35, 50, 7, 9), ring(65, 50, 7, 9), ring(50, 62, 5), curve([29, 73], [[50, 94], [71, 73]])] },
];

const len = (s: P[]) => { let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; };
export const inkLength = (st: Strokes) => st.reduce((n, s) => n + len(s), 0);

interface Dot { x: number; y: number; dx: number; dy: number; /** numéro du trait */ k: number }
/** Points régulièrement espacés le long des traits, avec la direction du trait. */
function sample(st: Strokes, total: number): Dot[] {
  const L = inkLength(st);
  const out: Dot[] = [];
  if (L <= 0) return out;
  const step = L / total;
  for (const [k0, s] of st.entries()) {
    let next = step / 2;
    let acc = 0;
    for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1], [bx, by] = s[i];
      const l = Math.hypot(bx - ax, by - ay);
      if (!l) continue;
      while (next <= acc + l) { const k = (next - acc) / l; out.push({ x: ax + (bx - ax) * k, y: ay + (by - ay) * k, dx: (bx - ax) / l, dy: (by - ay) / l, k: k0 }); next += step; }
      acc += l;
    }
  }
  return out;
}
/** Centre et taille (écart moyen au centre) : sert à recaler deux tracés. */
function frameOf(d: Dot[]) {
  let x = 0, y = 0;
  for (const p of d) { x += p.x; y += p.y; }
  x /= d.length; y /= d.length;
  let r = 0;
  for (const p of d) r += (p.x - x) ** 2 + (p.y - y) ** 2;
  return { x, y, r: Math.sqrt(r / d.length) || 1 };
}
const NEAR = 0.08; // écart sans pénalité (1 = « rayon » du dessin)
const FAR = 0.38; // au-delà, le point ne compte plus
const TURN = 0.3; // pénalité si le trait n'a pas la bonne direction (évite les gribouillis)
/** Part des points de `a` retrouvés dans `b`. Moitié moyenne générale, moitié moyenne trait par trait :
 *  un petit détail oublié (les yeux du crâne) se voit dans la note. */
function cover(a: Dot[], b: Dot[], perStroke: boolean): number {
  let sum = 0;
  const by: [number, number][] = [];
  for (const p of a) {
    let best = FAR;
    for (const q of b) {
      const ex = p.x - q.x, ey = p.y - q.y;
      if (ex > best || ex < -best || ey > best || ey < -best) continue;
      const d = Math.sqrt(ex * ex + ey * ey) + TURN * (1 - Math.abs(p.dx * q.dx + p.dy * q.dy));
      if (d < best) best = d;
    }
    const v = best <= NEAR ? 1 : 1 - (best - NEAR) / (FAR - NEAR);
    sum += v;
    const e = (by[p.k] ??= [0, 0]);
    e[0] += v; e[1]++;
  }
  const mean = sum / a.length;
  if (!perStroke) return mean;
  const each = by.filter(Boolean).map(([v, n]) => v / n);
  return (mean + each.reduce((x, v) => x + v, 0) / each.length) / 2;
}

export interface Match { /** 0..1 */ precision: number; /** modèle posé sur le tracé du joueur */ fitted: Strokes }
const N = 110;
// ressemblance brute -> note : LOW = 0 %, HIGH = 100 %
const LOW = 0.4;
const HIGH = 0.95;

/** Ressemblance entre le tracé et le modèle, quelles que soient la place et la taille du tracé. */
export function compare(drawn: Strokes, model: Strokes): Match {
  const clean = drawn.filter((s) => len(s) > 0);
  const d = sample(clean, N), m = sample(model, N);
  if (d.length < 8) return { precision: 0, fitted: [] };
  const fd = frameOf(d), fm = frameOf(m);
  const dn = d.map((p) => ({ ...p, x: (p.x - fd.x) / fd.r, y: (p.y - fd.y) / fd.r }));
  const base = m.map((p) => ({ ...p, x: (p.x - fm.x) / fm.r, y: (p.y - fm.y) / fm.r }));
  let cur = { s: 1, r: 0, x: 0, y: 0 };
  const put = (t: typeof cur) => { const c = Math.cos(t.r) * t.s, s = Math.sin(t.r) * t.s, ur = Math.cos(t.r), us = Math.sin(t.r); return base.map((p) => ({ x: p.x * c - p.y * s + t.x, y: p.x * s + p.y * c + t.y, dx: p.dx * ur - p.dy * us, dy: p.dx * us + p.dy * ur, k: p.k })); };
  const rate = (t: typeof cur) => { const k = put(t); const a = cover(k, dn, true), b = cover(dn, k, false); return a + b > 0 ? (2 * a * b) / (a + b) : 0; };
  let best = rate(cur);
  // petit réglage fin de la place, de la taille et de l'inclinaison (± 14° au plus)
  for (const h of [0.12, 0.06, 0.03]) {
    for (let pass = 0; pass < 2; pass++) {
      for (const [k, v] of [['x', h], ['x', -h], ['y', h], ['y', -h], ['s', h], ['s', -h], ['r', h], ['r', -h]] as const) {
        const t = { ...cur, [k]: cur[k] + v };
        if (Math.abs(t.r) > 0.25 || t.s < 0.75 || t.s > 1.3) continue;
        const r = rate(t);
        if (r > best) { best = r; cur = t; }
      }
    }
  }
  // trop d'encre (gribouillage) : la note baisse
  const ratio = inkLength(clean) / fd.r / ((inkLength(model) / fm.r) * cur.s);
  const ink = ratio > 1.35 ? 1.35 / ratio : 1;
  // un tracé à main levée correct doit donner ~85-95 %, un mauvais dessin rester sous FAIL
  const precision = Math.max(0, Math.min(1, ((best - LOW) / (HIGH - LOW)))) * ink * ink;
  const c = Math.cos(cur.r) * cur.s, s = Math.sin(cur.r) * cur.s;
  const fitted = model.map((st) => st.map(([x, y]): P => { const nx = (x - fm.x) / fm.r, ny = (y - fm.y) / fm.r; return [(nx * c - ny * s + cur.x) * fd.r + fd.x, (nx * s + ny * c + cur.y) * fd.r + fd.y]; }));
  return { precision, fitted };
}

/** En dessous, le dessin est raté : rien ne se passe, il faut recommencer (au 2e échec, on passe au suivant). */
export const FAIL = 0.4;
/** Points d'un dessin réussi : la précision paie plus que la vitesse seule (60 % → 46 pts, 90 % → 85 pts). */
export const sigilPoints = (precision: number) => (precision < FAIL ? 0 : Math.round(100 * precision ** 1.5));
