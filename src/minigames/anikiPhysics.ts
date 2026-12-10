// Physique de « NBA Aniki Junior Challenge » (vue de côté, une seule image fixe).
// Unités : px et ms. La balle part du lance-pierre, doit rebondir sur le ventre de Junior (trampoline), puis entrer dans le panier.
// Aniki dort : son ventre gonfle et dégonfle (respiration) → la trajectoire change selon le moment où l'on lâche.
// Le temps est compté en pas fixes de 16 ms : un tir lâché au même instant donne toujours le même résultat (et la prévisualisation est exacte).

export const W = 360;
export const H = 420;
export const GROUND = 384;
export const BALL_R = 10;
export const GRAVITY = 0.0024;
export const POWER = 0.0075; // vitesse (px/ms) par px tiré
export const MAX_PULL = 95;
export const TICK = 16;
export const SLING = { x: 46, y: 300 };
/** Ventre de Junior : disque rebondissant (seule la partie au-dessus du torse dépasse). */
export const BELLY = { x: 176, y: 370, r: 44, e: 1.9 }; // e > 1 : vrai trampoline, renvoie la balle plus haut
export const BREATH = { ms: 3600, amp: 9 }; // une respiration toutes les 3,6 s, le ventre gagne/perd 9 px
export const HEAD = { x: 92, y: 366, r: 17, e: 0.35 };
export const RIM = { y: 178, left: 272, right: 331, r: 3 };
export const BOARD = { x: 334, top: 104, bottom: 200 };

export interface Ball { x: number; y: number; vx: number; vy: number; rot: number }
export interface Events { belly: boolean; score: boolean; rim: boolean; board: boolean }

/** Rayon du ventre à l'instant t (ms) : respiration lente, un peu irrégulière. */
export function bellyR(t: number): number {
  const a = (t / BREATH.ms) * Math.PI * 2;
  return BELLY.r + BREATH.amp * (Math.sin(a) * 0.85 + Math.sin(a * 0.5 + 1) * 0.15);
}
/** Vitesse de gonflement (px/ms) : le ventre pousse un peu la balle quand il inspire. */
const bellyV = (t: number) => (bellyR(t + 1) - bellyR(t - 1)) / 2;

/** Hauteur du sol (ou du corps allongé) à l'abscisse x : jambes et torse forment un petit relief. */
export function groundAt(x: number): number {
  if (x > 200 && x < 300) return GROUND - 18; // jambes en jean
  if (x > 110 && x <= 200) return GROUND - 22; // torse (le ventre est géré à part)
  return GROUND;
}

function bounceCircle(b: Ball, cx: number, cy: number, r: number, e: number, push = 0): boolean {
  const dx = b.x - cx, dy = b.y - cy;
  const d = Math.hypot(dx, dy);
  const min = r + BALL_R;
  if (d >= min || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  b.x = cx + nx * min; b.y = cy + ny * min;
  const vn = b.vx * nx + b.vy * ny - push;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
  return true;
}

/** Avance la balle d'un pas de 16 ms (4 sous-pas de 4 ms), à l'instant t (ms de jeu). */
export function step(b: Ball, t: number): Events {
  const ev: Events = { belly: false, score: false, rim: false, board: false };
  const h = TICK / 4;
  for (let i = 0; i < 4; i++) {
    const now = t + i * h;
    const prevY = b.y;
    b.vy += GRAVITY * h;
    b.x += b.vx * h; b.y += b.vy * h;
    b.rot += b.vx * h * 0.06;
    // panier : la balle traverse le cercle du haut vers le bas, entre les deux bords
    if (prevY < RIM.y && b.y >= RIM.y && b.vy > 0 && b.x > RIM.left + RIM.r && b.x < RIM.right - RIM.r) ev.score = true;
    // ventre (trampoline qui respire) : seule la partie bombée au-dessus du torse
    if (b.y < BELLY.y && bounceCircle(b, BELLY.x, BELLY.y, bellyR(now), BELLY.e, Math.max(0, bellyV(now)))) ev.belly = true;
    bounceCircle(b, HEAD.x, HEAD.y, HEAD.r, HEAD.e);
    if (bounceCircle(b, RIM.left, RIM.y, RIM.r, 0.55)) ev.rim = true;
    if (bounceCircle(b, RIM.right, RIM.y, RIM.r, 0.55)) ev.rim = true;
    if (b.y > BOARD.top && b.y < BOARD.bottom && b.x + BALL_R > BOARD.x && b.x < BOARD.x + 6 && b.vx > 0) { b.x = BOARD.x - BALL_R; b.vx = -b.vx * 0.6; ev.board = true; }
    const g = groundAt(b.x);
    if (b.y + BALL_R > g && !(Math.hypot(b.x - BELLY.x, b.y - BELLY.y) < bellyR(now) + BALL_R + 2)) {
      b.y = g - BALL_R;
      if (b.vy > 0) b.vy = -b.vy * 0.45;
      b.vx *= 0.82;
    }
    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * 0.5; }
  }
  return ev;
}

export const launch = (pullX: number, pullY: number, from = SLING): Ball => {
  const m = Math.hypot(pullX, pullY);
  const k = m > MAX_PULL ? MAX_PULL / m : 1;
  return { x: from.x, y: from.y, vx: pullX * k * POWER, vy: pullY * k * POWER, rot: 0 };
};

/** Trajectoire prévue si l'on lâche maintenant (instant t), pour l'affichage pendant la visée. */
export function predict(pullX: number, pullY: number, t: number, from: { x: number; y: number }, afterBellyMs = 650): { pts: { x: number; y: number; after: boolean }[] } {
  const b = launch(pullX, pullY, from);
  const pts: { x: number; y: number; after: boolean }[] = [];
  let bellyAt = -1;
  for (let k = 0; k < 220; k++) {
    const ev = step(b, t + k * TICK);
    if (ev.belly && bellyAt < 0) bellyAt = k;
    pts.push({ x: b.x, y: b.y, after: bellyAt >= 0 });
    if (bellyAt >= 0 && (k - bellyAt) * TICK > afterBellyMs) break;
    if (b.x > W + 20 || b.y > GROUND) break;
  }
  return { pts };
}

/** Simule un tir complet lâché à l'instant t0 (tests / équilibrage) : rebond sur le ventre puis panier ? */
export function simulate(pullX: number, pullY: number, t0 = 0, ms = 6000): { belly: boolean; score: boolean; scoredAfterBelly: boolean } {
  const b = launch(pullX, pullY);
  let belly = false, score = false, after = false;
  for (let k = 0; k * TICK < ms; k++) {
    const ev = step(b, t0 + k * TICK);
    if (ev.belly) belly = true;
    if (ev.score) { score = true; if (belly) after = true; break; }
    if (b.x > W + 30 || (b.y > GROUND - 15 && Math.hypot(b.vx, b.vy) < 0.02)) break;
  }
  return { belly, score, scoredAfterBelly: after };
}
