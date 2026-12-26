// Règles de « Junior : le roi de la récep » (vue de côté) : on sert depuis la gauche, la balle rebondit sur Junior (de l'autre côté du filet),
// ce qui fait une passe à l'attaquant, qui smatche dans notre terrain. Unités : px et ms, pas fixes de 16 ms (même service au même instant = même résultat).
// La respiration de Junior est celle du jeu de basket (bellyR).
import { bellyR, TICK } from './anikiPhysics';

export { TICK };
export const W = 520;
export const H = 424;
export const GROUND = 374;
/** Ce que montre l'écran : plus large que le terrain, surtout à gauche, pour que le doigt puisse tirer loin derrière le serveur avant le bord du téléphone. */
export const VIEW = { x: -180, y: H - 530, w: W + 180, h: 530 };
export const BALL_R = 9;
export const GRAVITY = 0.00105;
export const POWER = 0.0034; // vitesse (px/ms) par px tiré
export const MAX_PULL = 170;
export const PULL_WIDTH = 560; // px tirés par largeur d'écran : la force maximale tient entre le ballon et le bord gauche (vérifié par les tests)
export const SERVE = { x: 38, y: GROUND - 114 };
/** Terrain : notre moitié à gauche du filet, celle d'Aniki à droite. */
export const NET = { x: 235, h: 98 };
export const HALF = 183;   // profondeur d'une moitié de terrain (9 m)
export const THREE = 66;   // ligne des 3 m
/** Aniki est dessiné à cette échelle, retourné (pieds vers le filet, tête à droite). */
export const K = 0.75;
export const BELLY = { x: NET.x + 106, y: GROUND - 14 * K };
/**
 * Junior ne renvoie pas la balle comme une boule dure (injouable au doigt) : il l'amortit et fait une passe vers le filet.
 * tilt = penchant vers le filet, spread = effet de l'endroit touché, keep = part de l'élan du service, up / fall = hauteur, breath = il pousse en inspirant, il amortit en expirant.
 */
export const PASS = { tilt: -0.103, spread: 0.088, keep: 0.12, up: 0.5, fall: 0.2, breath: 14 };
export const HEAD = { x: BELLY.x + 84 * K, y: GROUND - 34 * K, r: 18 * K, e: 0.35 };
/** Attaquant : hauteur maximale de frappe, départ de sa course. */
export const REACH = 180;
export const START = NET.x + 238;
const CLEAR = NET.h + BALL_R; // la balle passe juste au-dessus du filet

export interface Ball { x: number; y: number; vx: number; vy: number; rot: number }
export interface Events { belly: boolean; net: boolean; floor: boolean }
export const radius = (t: number) => bellyR(t) * K;

function circle(b: Ball, cx: number, cy: number, r: number, e: number): boolean {
  const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), min = r + BALL_R;
  if (d >= min || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  b.x = cx + nx * min; b.y = cy + ny * min;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
  return true;
}
/** Rebond sur Junior : la passe. */
function belly(b: Ball, t: number): boolean {
  const dx = b.x - BELLY.x, dy = b.y - BELLY.y, min = radius(t) + BALL_R, d = Math.hypot(dx, dy);
  if (b.y >= BELLY.y || d >= min || d === 0) return false;
  b.x = BELLY.x + (dx / d) * min; b.y = BELLY.y + (dy / d) * min;
  if (b.vx * dx + b.vy * dy >= 0) return false;
  const u = dx / d, breath = (radius(t + 1) - radius(t - 1)) / 2;
  b.vx = PASS.tilt + PASS.spread * u + PASS.keep * b.vx;
  b.vy = -Math.max(0.3, PASS.up + PASS.fall * Math.max(0, b.vy) + PASS.breath * breath);
  return true;
}
/** Sol, ou corps d'Aniki (jambes côté filet, buste de l'autre). */
export const groundAt = (x: number) => (x > BELLY.x - 92 && x < BELLY.x + 50 ? GROUND - 15 : GROUND);

/** Avance la balle d'un pas de 16 ms à l'instant t. */
export function step(b: Ball, t: number): Events {
  const ev: Events = { belly: false, net: false, floor: false }, h = TICK / 4;
  for (let i = 0; i < 4; i++) {
    const now = t + i * h, px = b.x;
    b.vy += GRAVITY * h; b.x += b.vx * h; b.y += b.vy * h; b.rot += b.vx * h * 0.05;
    // filet : un mur mince ; en haut, la bande fait rebondir la balle
    if (b.y > GROUND - NET.h) {
      const side = px < NET.x ? -1 : 1;
      if ((b.x - NET.x) * side < BALL_R) { b.x = NET.x + side * BALL_R; b.vx = Math.abs(b.vx) * 0.18 * side; ev.net = true; }
    } else if (circle(b, NET.x, GROUND - NET.h, 1.5, 0.3)) ev.net = true;
    if (belly(b, now)) ev.belly = true;
    circle(b, HEAD.x, HEAD.y, HEAD.r, HEAD.e);
    const g = groundAt(b.x);
    if (b.y + BALL_R > g && !(Math.hypot(b.x - BELLY.x, b.y - BELLY.y) < radius(now) + BALL_R + 2)) { b.y = g - BALL_R; if (b.vy > 0) b.vy = -b.vy * 0.5; b.vx *= 0.8; ev.floor = true; }
  }
  return ev;
}

export const serve = (px: number, py: number): Ball => {
  const m = Math.hypot(px, py), k = (m > MAX_PULL ? MAX_PULL / m : 1) * POWER;
  return { x: SERVE.x, y: SERVE.y, vx: px * k, vy: py * k, rot: 0 };
};

export type Zone = '3m' | 'fond' | 'dehors';
export const POINTS: Record<Zone, number> = { '3m': 3, fond: 1, dehors: 0 };
export interface Attack { after: number; x: number; y: number; land: number; zone: Zone }
/** Où tombe le smash le plus piqué possible, frappé à `dx` du filet et à la hauteur `h` : distance derrière le filet, dans notre terrain. */
export const landing = (dx: number, h: number) => (h <= CLEAR + 4 ? Infinity : (CLEAR * dx) / (h - CLEAR));
export const zoneOf = (land: number): Zone => (land <= THREE ? '3m' : land <= HALF ? 'fond' : 'dehors');

export type Miss = 'filet' | 'repasse' | 'basse' | 'loin';
/** Juste après le rebond sur Junior : l'attaquant choisit le meilleur point de frappe de la passe (ou aucun, si elle est ratée). */
export function plan(ball: Ball, t: number): Attack | Miss {
  const b = { ...ball };
  let best: Attack | null = null, high = 0, why: Miss = 'basse';
  for (let k = 1; k < 260; k++) {
    const ev = step(b, t + (k - 1) * TICK), h = GROUND - b.y, dx = b.x - NET.x;
    high = Math.max(high, h);
    if (ev.net) { why = 'filet'; break; }
    if (dx < 0) { why = 'repasse'; break; }
    if (ev.floor || ev.belly) break;
    if (dx > 262) { why = 'loin'; break; }
    if (b.vy < 0 || h > REACH || dx < BALL_R + 3 || k * TICK < 260) continue;
    const land = landing(dx, h);
    if (land < 330 && (!best || land < best.land)) best = { after: k, x: b.x, y: b.y, land, zone: zoneOf(land) };
  }
  if (best) return best;
  return why === 'basse' && high > CLEAR + 30 ? 'loin' : why;
}

/** Trajectoire prévue si on lâche maintenant : jusqu'à Junior, puis le début de la passe. */
export function predict(px: number, py: number, t: number, afterMs = 430): { x: number; y: number; after: boolean }[] {
  const b = serve(px, py), pts: { x: number; y: number; after: boolean }[] = [];
  let hit = -1;
  for (let k = 0; k < 260; k++) {
    const ev = step(b, t + k * TICK);
    if (ev.belly && hit < 0) hit = k;
    pts.push({ x: b.x, y: b.y, after: hit >= 0 });
    if ((hit >= 0 && (k - hit) * TICK > afterMs) || ev.floor || ev.net || b.x > W + 20) break;
  }
  return pts;
}

/** Service complet lâché à l'instant t (tests, équilibrage). */
export function simulate(px: number, py: number, t: number): Attack | Miss | 'sans' {
  const b = serve(px, py);
  for (let k = 0; k < 400; k++) {
    const ev = step(b, t + k * TICK);
    if (ev.belly) return plan(b, t + (k + 1) * TICK);
    if (ev.net) return 'filet';
    if (ev.floor || b.x > W + 30) break;
  }
  return 'sans';
}

/** Cadre le plus serré, et bord gauche du cadre selon sa largeur (sol fixe) : une seule valeur à animer, donc un seul mouvement. */
export const TIGHT = 370;
export const leftOf = (w: number) => VIEW.x + ((VIEW.w - w) * (92 - VIEW.x)) / (VIEW.w - TIGHT);
export const topOf = (w: number) => H - (w * VIEW.h) / VIEW.w;
export const CAM = { go: 0.0045, back: 0.005 };
/** Caméra : ressort amorti (part et s'arrête en douceur, sans à-coup ni dépassement). */
export function glide(cam: { w: number; v: number }, want: number, dt: number, speed: number) {
  const y = cam.w - want, a = cam.v + speed * y, e = Math.exp(-speed * dt);
  cam.w = want + (y + a * dt) * e; cam.v = (cam.v - speed * a * dt) * e;
  if (Math.abs(cam.w - want) < 0.1 && Math.abs(cam.v) < 0.001) { cam.w = want; cam.v = 0; }
}
/** Largeurs visées : `play` pendant l'échange, puis `hit` (plus serré) à partir de l'instant `at`, quand la passe redescend vers le smasheur. */
export interface Shot { play: number; hit: number; at: number }
export const wanted = (s: Shot, t: number) => (t < s.at ? s.play : s.hit);
/**
 * Cadrage de tout l'échange, choisi une fois au moment du service : le plus serré qui garde la balle à l'écran jusqu'au bout, caméra en mouvement comprise.
 * La caméra ne fait qu'avancer, d'un seul élan (demande de Gabin : fluide, mais en gros plan au moment du smash) ; un smash qui sort loin est filmé de plus loin.
 */
export function framing(ball: Ball, t: number, from: { w: number; v: number } = { w: VIEW.w, v: 0 }): Shot {
  const b = { ...ball }, path: Ball[] = [];
  let land: number | null = null, end = 220, at = Infinity;
  for (let k = 0; k < end; k++) {
    const ev = step(b, t + k * TICK);
    path.push({ ...b });
    if (land !== null && at === Infinity && b.vy > 0) at = t + k * TICK;
    if (ev.belly) { const p = plan(b, t + (k + 1) * TICK); if (typeof p === 'string') end = k + 45; else { end = k + 1 + p.after; land = NET.x - p.land; } }
    else if (ev.net || ev.floor || b.x > W) break;
  }
  for (let hit = TIGHT; hit < VIEW.w; hit += 10) {
    if (land !== null && land - 34 < leftOf(hit)) continue;
    for (let play = hit; play <= (at < Infinity ? VIEW.w : hit); play += 10) {
      const cam = { ...from }, s = { play, hit, at };
      if (path.every((p, k) => { glide(cam, wanted(s, t + k * TICK), TICK, CAM.go); return p.y - BALL_R - 10 > topOf(cam.w) && p.x - BALL_R - 8 > leftOf(cam.w) && p.x < leftOf(cam.w) + cam.w; })) return s;
    }
  }
  return { play: VIEW.w, hit: VIEW.w, at: Infinity };
}
