// « Creuse un granit » : géométrie de la roche (sans dépendance, testée par granitGeo.test.ts).
// La roche = icosphère (80 triangles). Chaque triangle est une « colonne » de LAYERS couches de granit
// posées sur le diamant (sphère de rayon CORE). Taper une colonne enlève sa couche du dessus ;
// une colonne à 0 laisse voir le diamant. Même roche pour tous les joueurs (bosses déterministes).

export type V3 = [number, number, number];
export const LAYERS = 3;
export const CORE = 0.52;

export interface Rock {
  verts: V3[]; // directions unitaires
  radius: number[]; // rayon extérieur de chaque sommet (roche bosselée)
  faces: [number, number, number][];
  /** voisins par arête : nb[f][i] = face de l'autre côté de l'arête (faces[f][i], faces[f][(i+1)%3]) */
  nb: number[][];
  /** centre (direction unitaire) de chaque face */
  center: V3[];
}

const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hash = (v: V3) => { const s = Math.sin(v[0] * 127.1 + v[1] * 311.7 + v[2] * 74.7) * 43758.5453; return s - Math.floor(s); };

export function makeRock(subdiv = 1): Rock {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm);
  let faces: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < subdiv; s++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      let i = cache.get(k);
      if (i === undefined) { const va = verts[a], vb = verts[b]; i = verts.length; verts = [...verts, norm([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2])]; cache.set(k, i); }
      return i;
    };
    faces = faces.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]] as [number, number, number][]; });
  }
  // sommets dans le sens direct vu de l'extérieur
  faces = faces.map(([a, b, c]) => (dot(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), verts[a]) < 0 ? [a, c, b] : [a, b, c]));
  const radius = verts.map((v) => 0.9 + 0.2 * hash(v));
  const edge = new Map<string, number>();
  faces.forEach((f, fi) => { for (let i = 0; i < 3; i++) edge.set(`${f[i]}_${f[(i + 1) % 3]}`, fi); });
  const nb = faces.map((f) => [0, 1, 2].map((i) => edge.get(`${f[(i + 1) % 3]}_${f[i]}`) ?? -1));
  const center = faces.map(([a, b, c]) => norm([verts[a][0] + verts[b][0] + verts[c][0], verts[a][1] + verts[b][1] + verts[c][1], verts[a][2] + verts[b][2] + verts[c][2]]));
  return { verts, radius, faces, nb, center };
}

/** Position 3D du sommet v au niveau k (0 = surface du diamant, LAYERS = surface de la roche). */
export const at = (rock: Rock, v: number, k: number): V3 => {
  const r = CORE + (rock.radius[v] - CORE) * (k / LAYERS);
  const d = rock.verts[v];
  return [d[0] * r, d[1] * r, d[2] * r];
};

/** Matrice 3×3 (lignes) : rotation de vue. */
export type M3 = [V3, V3, V3];
export const IDENT: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const apply = (m: M3, v: V3): V3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
/** Tourne la vue : dx (radians) autour de l'axe vertical de l'écran, dy autour de l'axe horizontal. */
export function turn(m: M3, dx: number, dy: number): M3 {
  const cy = Math.cos(dx), sy = Math.sin(dx), cx = Math.cos(dy), sx = Math.sin(dy);
  const ry: M3 = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const rx: M3 = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const mul = (a: M3, b: M3): M3 => [0, 1, 2].map((i) => [0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])) as M3;
  const r = mul(rx, mul(ry, m));
  // ré-orthonormalise (évite la dérive des arrondis)
  const a = norm(r[0]); const c = norm(cross(a, r[1])); const b = cross(c, a);
  return [a, b, c];
}

/** Point dans un polygone (coordonnées écran). */
export function inPoly(x: number, y: number, pts: [number, number][]): boolean {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

/** Score : roche entièrement creusée = 1000 + 10 par seconde restante ; sinon 10 par % creusé (max 999). */
export function granitScore(removed: number, total: number, secondsLeft: number): number {
  if (removed >= total) return 1000 + Math.max(0, Math.round(secondsLeft * 10));
  return Math.min(999, Math.round((removed / total) * 1000));
}
