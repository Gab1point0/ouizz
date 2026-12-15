import { describe, expect, it } from 'vitest';
import { CORE, IDENT, LAYERS, apply, at, dot, granitScore, inPoly, makeRock, turn } from './granitGeo';

describe('Creuse un granit', () => {
  const rock = makeRock(1);
  it('roche : 80 blocs, chacun a 3 voisins réciproques', () => {
    expect(rock.faces.length).toBe(80);
    rock.nb.forEach((n, f) => { expect(n.every((x) => x >= 0)).toBe(true); n.forEach((x) => expect(rock.nb[x]).toContain(f)); });
  });
  it('faces orientées vers l’extérieur, couches entre le diamant et la surface', () => {
    for (let v = 0; v < rock.verts.length; v++) {
      const r0 = Math.hypot(...at(rock, v, 0)), r3 = Math.hypot(...at(rock, v, LAYERS));
      expect(r0).toBeCloseTo(CORE, 6);
      expect(r3).toBeGreaterThan(CORE + 0.35);
    }
    rock.faces.forEach(([a, b, c], f) => {
      const A = rock.verts[a], B = rock.verts[b], C = rock.verts[c];
      const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])] as [number, number, number];
      expect(dot(n, rock.center[f])).toBeGreaterThan(0);
    });
  });
  it('rotation : reste une rotation (longueurs gardées)', () => {
    let m = IDENT;
    for (let i = 0; i < 500; i++) m = turn(m, 0.07, -0.05);
    expect(Math.hypot(...apply(m, [0.3, -0.4, 0.5]))).toBeCloseTo(Math.hypot(0.3, 0.4, 0.5), 6);
  });
  it('point dans un triangle', () => {
    expect(inPoly(1, 1, [[0, 0], [4, 0], [0, 4]])).toBe(true);
    expect(inPoly(3, 3, [[0, 0], [4, 0], [0, 4]])).toBe(false);
  });
  it('score : finir bat toujours ne pas finir, plus tôt = mieux', () => {
    expect(granitScore(240, 240, 30)).toBe(1300);
    expect(granitScore(240, 240, 0)).toBe(1000);
    expect(granitScore(239, 240, 50)).toBe(996);
    expect(granitScore(240, 240, 31)).toBeGreaterThan(granitScore(240, 240, 30));
  });
});
