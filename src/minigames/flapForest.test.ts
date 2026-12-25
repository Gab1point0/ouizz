import { describe, expect, it } from 'vitest';
import { FADE_MS, FOREST_CYCLE, FOREST_MS, forestAt, VINE_CYCLE, VINE_EVERY, vineAt } from './flapForest';

describe('Flap Emile : cycles du décor', () => {
  it('les lianes passent de A à D puis recommencent', () => {
    const seen = Array.from({ length: VINE_EVERY * 5 }, (_, n) => VINE_CYCLE[vineAt(n)]);
    expect([0, 1, 2, 3, 4].map((i) => seen[i * VINE_EVERY])).toEqual(['rideau', 'torsade', 'fleurs', 'feuilles', 'rideau']);
    expect(new Set(seen.slice(0, VINE_EVERY)).size).toBe(1);
  });
  it('la forêt va du matin au soir, à la nuit, puis revient au matin', () => {
    expect([0, 1, 2, 3].map((n) => FOREST_CYCLE[forestAt(n * FOREST_MS).a])).toEqual(['matin', 'soir', 'nuit', 'matin']);
    expect(FOREST_CYCLE[forestAt(FOREST_MS * 3 - 1).b]).toBe('matin');
  });
  it('le fondu est continu : 0 au début, 1 au moment de changer', () => {
    expect(forestAt(0).k).toBe(0);
    expect(forestAt(FOREST_MS - FADE_MS).k).toBe(0);
    expect(forestAt(FOREST_MS - 1).k).toBeGreaterThan(0.999);
    expect(forestAt(FOREST_MS).k).toBe(0);
  });
});
