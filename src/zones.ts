// Zones correctes de la question « Point sur l'image ».
// Coordonnées relatives à l'image (0..1). Cercle : centre x,y + rayon r (relatif à la largeur, ar = hauteur/largeur).
// Rectangle : centre x,y + largeur w, hauteur h. Polygone (tracé point par point ou à main levée) : pts.
import type { Question, Zone } from './types';

export function zonesOf(q: Pick<Question, 'zone' | 'zones'>): Zone[] {
  return q.zones ?? (q.zone ? [q.zone] : []);
}

export function inZone(z: Zone, p: { x: number; y: number }): boolean {
  const shape = z.shape ?? 'circle';
  if (shape === 'rect') return Math.abs(p.x - z.x) <= (z.w ?? 0) / 2 && Math.abs(p.y - z.y) <= (z.h ?? 0) / 2;
  if (shape === 'poly') {
    const pts = z.pts ?? [];
    if (pts.length < 3) return false;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  return Math.hypot(p.x - z.x, (p.y - z.y) * (z.ar ?? 1)) <= z.r;
}

/** Distance d'un point au bord d'une zone (0 dedans), en fraction de la largeur de l'image (y corrigé par ar = hauteur/largeur). */
export function zoneDistance(z: Zone, p: { x: number; y: number }): number {
  if (inZone(z, p)) return 0;
  const ar = z.ar ?? 1;
  const shape = z.shape ?? 'circle';
  if (shape === 'rect') {
    const dx = Math.max(0, Math.abs(p.x - z.x) - (z.w ?? 0) / 2), dy = Math.max(0, Math.abs(p.y - z.y) - (z.h ?? 0) / 2);
    return Math.hypot(dx, dy * ar);
  }
  if (shape === 'poly') {
    const pts = z.pts ?? [];
    if (!pts.length) return Infinity;
    let best = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1] * ar, bx = pts[i][0], by = pts[i][1] * ar, px = p.x, py = p.y * ar;
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)) : 0;
      best = Math.min(best, Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay))));
    }
    return best;
  }
  return Math.max(0, Math.hypot(p.x - z.x, (p.y - z.y) * ar) - z.r);
}

/** Distance à la zone la plus proche (0 si le point est dans l'une d'elles). */
export function nearestZoneDistance(zones: Zone[], p: { x: number; y: number }): number {
  return zones.reduce((m, z) => Math.min(m, zoneDistance(z, p)), Infinity);
}

/** Distances proposées pour la notation progressive (0 point à …). */
export const PIN_ZERO_AT: [number, string][] = [[0.05, 'Très près (5 % de la largeur)'], [0.1, 'Près (10 %)'], [0.2, 'Moyen (20 %)'], [0.35, 'Loin (35 %)'], [0.6, 'Très loin (60 %)']];

export function inAnyZone(zones: Zone[], p: { x: number; y: number }): boolean {
  return zones.some((z) => inZone(z, p));
}

/** Simplifie un tracé à main levée (garde les points espacés d'au moins `min`). */
export function simplify(pts: [number, number][], min = 0.012): [number, number][] {
  const out: [number, number][] = [];
  for (const p of pts) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) >= min) out.push(p);
  }
  return out;
}

/** Aire d'un polygone (formule du lacet), en fraction de l'image. */
export function polyArea(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return Math.abs(a / 2);
}

export function zoneOk(z: Zone): boolean {
  const shape = z.shape ?? 'circle';
  // petits seuils : avec le zoom de l'éditeur on peut tracer un tout petit pays
  if (shape === 'rect') return (z.w ?? 0) > 0.001 && (z.h ?? 0) > 0.001;
  if (shape === 'poly') return (z.pts?.length ?? 0) >= 3 && polyArea(z.pts!) > 0.000002;
  return z.r > 0;
}
