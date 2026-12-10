// Physique de « La roulade de Rondoudou » (style « Tiny Wings ») : collines sans fin, la boule roule, plonge quand on appuie
// (gravité plus forte), décolle des sommets quand elle va vite, et prend un élan si elle atterrit bien dans la pente.
// Coordonnées : x vers la droite, y vers le BAS (comme l'écran). Unités : px et ms. Pas fixes de 16 ms.

export const TICK = 16;
/** Réglages (modifiables par le test de réglage). */
export const TUNE = { hw: 230, hA0: 230, hA1: 90, hp: 2.2, gN: 0.0011, gAir: 0.0006, gH: 0.0055, fric: 0.9997, upBrake: 0.9975, perfCos: 0.985, goodCos: 0.85, perfBoost: 1.12, badKeep: 0.6, minSpeed: 0.12, maxSpeed: 2.8 };
export const R = 24; // rayon de la boule (Rondoudou dessiné en grand)

/**
 * Hauteur du sol en x (y vers le bas). Collines pointues : h = a · ((1 + cos θ) / 2)^p — sommets serrés, pentes raides,
 * creux arrondis. Hauteur variable d'une colline à l'autre, qui grandit avec la distance.
 */
export function ground(x: number): number {
  const T = TUNE;
  const k = Math.min(1, x / 15000);
  const th = x / T.hw;
  const a = (T.hA0 + T.hA1 * k) * (0.82 + 0.18 * Math.sin(x / 2300 + 1));
  return 470 - a * Math.pow((1 + Math.cos(th)) / 2, T.hp);
}
/** x du creux de la colline n (pour colorier une colline par couleur). */
export const valleyX = (n: number) => TUNE.hw * Math.PI * (2 * n + 1);
export const slope = (x: number) => (ground(x + 1) - ground(x - 1)) / 2;

export interface Ball {
  x: number; y: number; vx: number; vy: number;
  onGround: boolean; s: number; // s = vitesse le long de la pente (au sol)
  rot: number; perfects: number; fever: number; lastLand: 'perfect' | 'good' | 'bad' | null; airTime: number;
}
export const newBall = (): Ball => ({ x: 120, y: ground(120) - R, vx: 0.25, vy: 0, onGround: true, s: 0.25, rot: 0, perfects: 0, fever: 0, lastLand: null, airTime: 0 });

/** Un pas de 16 ms. hold = doigt appuyé (plongeon). Renvoie l'événement d'atterrissage éventuel. */
export function step(b: Ball, hold: boolean, t: number): 'perfect' | 'good' | 'bad' | 'takeoff' | null {
  let ev: 'perfect' | 'good' | 'bad' | 'takeoff' | null = null;
  const fever = b.fever > t;
  const T = TUNE;
  const g = hold ? T.gH : T.gN; // au sol
  const ga = hold ? T.gH : T.gAir; // en vol : plus léger (il plane), sauf si on appuie pour plonger
  const h = TICK / 4;
  for (let i = 0; i < 4; i++) {
    if (b.onGround) {
      const sl = slope(b.x);
      const len = Math.hypot(1, sl);
      // accélération le long de la pente (descente = plus vite)
      b.s += g * (sl / len) * h;
      b.s *= T.fric; // léger frottement : sans plonger dans les descentes, on finit par ralentir
      if (hold && sl < -0.05) b.s *= T.upBrake; // lourd dans une montée : on freine beaucoup (il faut lâcher pour remonter)
      b.s = Math.max(T.minSpeed + (fever ? 0.15 : 0), Math.min(T.maxSpeed, b.s));
      const dx = (b.s / len) * h;
      // décollage : au sommet, si le sol s'incurve plus vite que la gravité ne peut retenir la boule (v² × courbure > g)
      const nx = b.x + dx;
      const curv = (ground(b.x + 4) + ground(b.x - 4) - 2 * ground(b.x)) / 16; // > 0 sur un sommet (y vers le bas)
      const vxg = b.s / len;
      if (!hold && curv > 0 && vxg * vxg * curv > T.gAir && b.s > 0.3) {
        b.onGround = false; b.vx = vxg; b.vy = (b.s * sl) / len; b.airTime = 0;
        b.x = nx; b.y = b.y + b.vy * h;
        ev = 'takeoff';
      } else {
        b.x = nx; b.y = ground(nx) - R;
        b.vx = b.s / len; b.vy = (b.s * slope(nx)) / Math.hypot(1, slope(nx));
      }
      b.rot += dx / R;
    } else {
      b.vy += ga * h;
      b.x += b.vx * h; b.y += b.vy * h;
      b.airTime += h;
      b.rot += (b.vx * h) / R * 0.25;
      const gy = ground(b.x) - R;
      if (b.y >= gy) {
        // atterrissage : on garde la vitesse projetée sur la pente ; perte si l'angle est mauvais
        const sl = slope(b.x);
        const len = Math.hypot(1, sl);
        const tx = 1 / len, ty = sl / len;
        const sp = Math.hypot(b.vx, b.vy);
        const along = b.vx * tx + b.vy * ty;
        const cos = along / (sp || 1);
        b.y = gy; b.onGround = true;
        if (cos > T.perfCos && sl > 0.08) {
          b.s = along * T.perfBoost; b.perfects++; ev = 'perfect';
          if (b.perfects >= 3) { b.fever = t + 4000; b.perfects = 0; }
        } else if (cos > T.goodCos) { b.s = along * 0.97; ev = 'good'; b.perfects = 0; }
        else { b.s = Math.max(T.minSpeed, along * T.badKeep); ev = 'bad'; b.perfects = 0; }
        b.s = Math.min(T.maxSpeed, Math.max(T.minSpeed, b.s));
      }
    }
  }
  return ev;
}
