import { describe, expect, it } from 'vitest';
import { BELLY, bellyR, BREATH, MAX_PULL, simulate } from './anikiPhysics';

describe('NBA Aniki Junior Challenge : physique', () => {
  it('à tout moment (respiration calme puis chaotique), il existe des tirs gagnants', () => {
    const counts: number[] = [];
    for (const t0 of [0, 900, 1800, 2700, 9000, 13000, 17000, 21000, 26000, 31000]) {
      let wins = 0;
      for (let px = 10; px <= MAX_PULL; px += 3) for (let py = -MAX_PULL; py <= MAX_PULL; py += 3) {
        if (Math.hypot(px, py) > MAX_PULL) continue;
        if (simulate(px, py, t0).scoredAfterBelly) wins++;
      }
      counts.push(wins);
    }
    console.log('tirs gagnants selon le moment :', counts);
    expect(counts.filter((c) => c > 0).length).toBeGreaterThanOrEqual(7);
    expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThan(40);
  });
  it('le ventre reste dans des limites raisonnables, régulier au début puis irrégulier', () => {
    let min = 99, max = 0;
    for (let t = 0; t < 60000; t += 16) { const r = bellyR(t); min = Math.min(min, r); max = Math.max(max, r); }
    expect(min).toBeGreaterThan(BELLY.r - 18);
    expect(max).toBeLessThan(BELLY.r + 20);
    // au début : périodique (même rayon une respiration plus tard)
    expect(Math.abs(bellyR(1000) - bellyR(1000 + BREATH.ms * 2))).toBeLessThan(2.5);
    // plus tard : plus du tout périodique
    let diff = 0;
    for (let t = 20000; t < 30000; t += 500) diff += Math.abs(bellyR(t) - bellyR(t + BREATH.ms));
    expect(diff / 20).toBeGreaterThan(3);
  });
  it('le même tir lâché au même instant donne toujours le même résultat', () => {
    expect(simulate(40, -60, 1234)).toEqual(simulate(40, -60, 1234));
  });
});
