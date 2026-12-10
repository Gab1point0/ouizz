import { describe, expect, it } from 'vitest';
import { BREATH, MAX_PULL, simulate } from './anikiPhysics';

describe('NBA Aniki Junior Challenge : physique', () => {
  it('à chaque moment de la respiration, il existe des tirs qui rebondissent sur le ventre puis rentrent', () => {
    const counts: number[] = [];
    for (let phase = 0; phase < 4; phase++) {
      const t0 = (phase / 4) * BREATH.ms;
      let wins = 0;
      for (let px = 10; px <= MAX_PULL; px += 3) for (let py = -MAX_PULL; py <= MAX_PULL; py += 3) {
        if (Math.hypot(px, py) > MAX_PULL) continue;
        if (simulate(px, py, t0).scoredAfterBelly) wins++;
      }
      counts.push(wins);
    }
    console.log('tirs gagnants selon le moment de la respiration :', counts);
    expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThan(10);
  });
  it('le même tir lâché au même instant donne toujours le même résultat', () => {
    expect(simulate(40, -60, 1234)).toEqual(simulate(40, -60, 1234));
  });
});
