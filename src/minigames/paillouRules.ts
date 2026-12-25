// Règles de « Cul sec, Paillou ! » (sans dessin, testées par paillouRules.test.ts).
// Le verre est un vrai récipient vu de profil : la bière reste à l'horizontale, donc plus il se vide, plus il faut le pencher.
// Pas assez penché = rien ne coule ; dans la zone verte = Paillou avale ; trop penché = ça déborde et il s'étouffe.
export type P = [number, number];

export interface Glass {
  id: 'demi' | 'pinte' | 'chope' | 'masse' | 'botte' | 'fut';
  name: string;
  ml: number;
  /** largeur de la zone verte (degrés) */
  win: number;
  /** contour intérieur ; (0,0) = le bord d'où la bière coule, y vers le bas */
  outline: P[];
  w: number; h: number;
  beer: string; dark: string;
}
const GLASSES: Record<Glass['id'], Glass> = {
  demi: { id: 'demi', name: 'Un demi', ml: 250, win: 17, w: 44, h: 72, beer: '#ffc93c', dark: '#e8961a', outline: [[0, 0], [44, 0], [38, 72], [6, 72]] },
  pinte: { id: 'pinte', name: 'Une pinte', ml: 500, win: 15, w: 56, h: 100, beer: '#ffbe2e', dark: '#dd8412', outline: [[0, 0], [56, 0], [54, 26], [47, 100], [9, 100], [2, 26]] },
  chope: { id: 'chope', name: 'Une chope', ml: 500, win: 14, w: 64, h: 82, beer: '#e07a26', dark: '#a8480f', outline: [[0, 0], [64, 0], [64, 82], [0, 82]] },
  masse: { id: 'masse', name: 'Un litre !', ml: 1000, win: 13, w: 78, h: 112, beer: '#ffc437', dark: '#e08a14', outline: [[0, 0], [78, 0], [78, 112], [0, 112]] },
  botte: { id: 'botte', name: 'La botte !', ml: 1000, win: 13, w: 56, h: 132, beer: '#f5a623', dark: '#c46a0c', outline: [[0, 0], [56, 0], [52, 62], [58, 86], [96, 100], [106, 114], [104, 132], [2, 132], [6, 70]] },
  fut: { id: 'fut', name: 'LE FÛT !!!', ml: 3000, win: 12, w: 104, h: 134, beer: '#ffb627', dark: '#c9720e', outline: [[0, 0], [98, 0], [104, 40], [104, 94], [98, 134], [0, 134], [-4, 94], [-4, 40]] },
};
/** Ordre de service ; après le fût, on recommence à la chope. */
export const MENU: Glass[] = (['demi', 'pinte', 'chope', 'botte', 'pinte', 'masse', 'botte', 'fut'] as const).map((k) => GLASSES[k]);
export const glassAt = (n: number): Glass => (n < MENU.length ? MENU[n] : MENU[2 + ((n - MENU.length) % (MENU.length - 2))]);

export const MAX_TILT = 118; // degrés
export const FULL = 0.95; // verre servi (le reste, c'est la mousse)
const EMPTY = 0.02;
/** ce que Paillou peut avaler au maximum (ml/s) */
export const SWALLOW = 230;
/** gaz : litres pour remplir la jauge de zéro */
const GAS_L = 1.05;
export const BURP_MIN = 0.3;
export const SWAP = 0.75, BURP = 0.8, SICK = 1.8; // s
/** hauteur de glisser (part de la hauteur de la scène) pour pencher à fond */
export const RANGE = 0.52;
export const SICK_LOSS = 100;
const RAD = Math.PI / 180;

/** Partie du contour sous la surface horizontale Y = ys, verre penché de `deg`. */
export function below(poly: P[], deg: number, ys: number): P[] {
  const s = Math.sin(deg * RAD), c = Math.cos(deg * RAD), Y = (p: P) => -p[0] * s + p[1] * c - ys;
  const out: P[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], ya = Y(a), yb = Y(b);
    if (ya >= 0) out.push(a);
    if (ya >= 0 !== yb >= 0) { const k = ya / (ya - yb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  });
  return out;
}
export const area = (p: P[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

/** Hauteur de la surface pour un verre rempli à f (0 à 1) ; jamais plus haut que le bord. */
export function surface(g: Glass, deg: number, f: number): number {
  let lo = -260, hi = 260;
  const want = area(g.outline) * f;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (area(below(g.outline, deg, m)) > want) lo = m; else hi = m; }
  return Math.max(-5, (lo + hi) / 2);
}

const caps = new Map<string, number[]>();
/** Ce que le verre peut contenir sans couler, degré par degré. */
function capTable(g: Glass): number[] {
  let t = caps.get(g.id);
  if (!t) {
    const all = area(g.outline);
    let min = 1;
    t = Array.from({ length: MAX_TILT + 1 }, (_, d) => (min = Math.min(min, area(below(g.outline, d, 0)) / all)));
    caps.set(g.id, t);
  }
  return t;
}
/** Angle à partir duquel la bière commence à couler. */
export function needed(g: Glass, f: number): number {
  const t = capTable(g), i = t.findIndex((c) => c <= f);
  if (i <= 0) return i < 0 ? MAX_TILT : 0;
  return i - 1 + (t[i - 1] - f) / Math.max(1e-9, t[i - 1] - t[i]);
}

export const burpPoints = (gas: number) => (gas < BURP_MIN ? 0 : Math.round(20 + 130 * ((Math.min(1, gas) - BURP_MIN) / (1 - BURP_MIN)) ** 1.6));

export type Ev =
  | { t: 'gulp'; k: number } | { t: 'spill'; k: number } | { t: 'surge' } | { t: 'early' } | { t: 'serve'; glass: Glass }
  | { t: 'empty'; glass: Glass; clean: boolean; streak: number; pts: number }
  | { t: 'burp'; gas: number; pts: number } | { t: 'sick' };

export class PaillouSim {
  time = 0;
  n = 0;
  glass = glassAt(0);
  /** niveau du verre (0 à 1) */
  fill = FULL;
  tilt = 0;
  /** angle demandé par le doigt */
  aim = 0;
  pressed = false;
  gas = 0;
  phase: 'drink' | 'swap' | 'burp' | 'sick' = 'drink';
  phaseAt = -9;
  drunk = 0; // ml
  spilled = 0; // ml
  points = 0;
  streak = 0;
  cleans = 0;
  burps = 0;
  best = 0;
  /** débit actuel, 1 = tout ce qu'il peut avaler ; au-delà, ça déborde */
  flow = 0;
  surgeUntil = -1;
  events: Ev[] = [];
  private y0 = 0;
  private lost = 0;
  private started = false;
  private dry = 0;
  private gulpT = 0;
  private spillT = 0;
  private surged = false;

  get score() { return Math.max(0, Math.round(this.points)); }
  get litres() { return this.drunk / 1000; }
  get need() { return needed(this.glass, this.fill); }
  get since() { return this.time - this.phaseAt; }
  /** « cul sec » encore possible sur ce verre */
  get clean() { return this.lost <= this.glass.ml * 0.06 && this.dry < 0.7; }

  // y : hauteur du doigt, en part de la scène (0 = haut)
  press(y: number) { this.pressed = true; this.y0 = y; this.aim = 0; }
  drag(y: number) { if (!this.pressed) return; if (y > this.y0) this.y0 = y; this.last = y; this.aim = Math.min(MAX_TILT, ((this.y0 - y) / RANGE) * MAX_TILT); }
  release() { this.pressed = false; this.aim = 0; }
  private last = 0;

  burp(): boolean {
    if (this.phase === 'burp' || this.phase === 'sick') return false;
    if (this.gas < BURP_MIN) { this.events.push({ t: 'early' }); return false; }
    if (this.phase === 'swap') this.serve();
    const pts = burpPoints(this.gas);
    this.points += pts; this.burps++; this.best = Math.max(this.best, pts);
    this.events.push({ t: 'burp', gas: this.gas, pts });
    this.gas = 0; this.go('burp');
    return true;
  }
  private go(p: PaillouSim['phase']) { this.phase = p; this.phaseAt = this.time; this.flow = 0; }
  private serve() {
    this.n++; this.glass = glassAt(this.n); this.fill = FULL; this.tilt = 0; this.lost = 0; this.dry = 0; this.started = false; this.surged = false; this.surgeUntil = -1;
    // le doigt repart de zéro là où il est : un verre plein ne se renverse jamais tout seul
    this.y0 = this.last; this.aim = 0;
    this.events.push({ t: 'serve', glass: this.glass });
    this.go('drink');
  }

  step(dt: number) {
    this.time += dt;
    if (this.phase === 'swap' && this.since > SWAP) this.serve();
    if ((this.phase === 'burp' && this.since > BURP) || (this.phase === 'sick' && this.since > SICK)) this.go('drink');
    const want = this.phase === 'drink' ? this.aim : 0;
    this.tilt += (want - this.tilt) * Math.min(1, dt * 15);
    this.flow = 0;
    if (this.phase !== 'drink') return;
    const g = this.glass;
    // la botte : une bulle d'air remonte de la pointe et la bière arrive d'un coup
    if (g.id === 'botte' && !this.surged && this.fill < 0.4) { this.surged = true; this.surgeUntil = this.time + 0.55; this.events.push({ t: 'surge' }); }
    const over = this.tilt - this.need + (this.time < this.surgeUntil ? 6 : 0);
    if (over > 0) {
      this.started = true; this.dry = 0;
      this.flow = Math.min(2.2, over / g.win);
      const out = Math.min(this.flow * SWALLOW * dt, this.fill * g.ml), inn = Math.min(out, SWALLOW * dt * Math.max(0.3, 1 - 0.4 * Math.max(0, this.flow - 1))), lost = out - inn;
      this.fill -= out / g.ml; this.drunk += inn; this.spilled += lost; this.lost += lost;
      this.points += inn * 0.2 - lost * 0.4;
      this.gas += (inn / 1000 / GAS_L) * (0.85 + 0.3 * Math.min(1, this.flow));
      this.gulpT += dt * (0.5 + Math.min(1, this.flow));
      if (this.gulpT > 0.3) { this.gulpT = 0; this.events.push({ t: 'gulp', k: Math.min(1, this.flow) }); }
      if (lost > 0) { this.spillT += dt; if (this.spillT > 0.07) { this.spillT = 0; this.events.push({ t: 'spill', k: this.flow - 1 }); } }
    } else if (this.started) this.dry += dt;
    if (this.gas >= 1) {
      this.points = Math.max(0, this.points - SICK_LOSS); this.gas = 0.1; this.streak = 0; this.lost = g.ml; this.events.push({ t: 'sick' }); this.go('sick');
      return;
    }
    if (this.fill < EMPTY) {
      const clean = this.clean;
      this.streak = clean ? this.streak + 1 : 0; if (clean) this.cleans++;
      const pts = clean ? Math.round((g.ml / 1000) * 100 * (1 + 0.25 * Math.min(4, this.streak - 1))) : 0;
      this.points += pts;
      this.events.push({ t: 'empty', glass: g, clean, streak: this.streak, pts }); this.go('swap');
    }
  }
}
