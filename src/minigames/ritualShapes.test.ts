import { describe, expect, it } from 'vitest';
import { compare, FAIL, SIGILS, sigilPoints, type P, type Strokes } from './ritualShapes';

const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Imite un dessin au doigt : autre taille, autre place, tremblement lent (`amp` en % de la taille). */
const byHand = (st: Strokes, amp: number, seed = 7): Strokes => {
  const r = rnd(seed);
  return st.map((s) => {
    const ox = (r() - 0.5) * amp, oy = (r() - 0.5) * amp;
    const p1 = r() * 6, p2 = r() * 6;
    const out: P[] = [];
    let l = 0;
    for (let i = 0; i < s.length; i++) {
      const prev = s[Math.max(0, i - 1)], n = i ? Math.max(1, Math.ceil(Math.hypot(s[i][0] - prev[0], s[i][1] - prev[1]) / 3)) : 1;
      for (let k = 1; k <= n; k++) {
        const x = prev[0] + ((s[i][0] - prev[0]) * k) / n, y = prev[1] + ((s[i][1] - prev[1]) * k) / n;
        l += 3;
        out.push([(x + ox + Math.sin(l / 17 + p1) * amp * 0.6) * 1.7 + 40, (y + oy + Math.cos(l / 21 + p2) * amp * 0.6) * 1.7 + 110]);
      }
    }
    return out;
  });
};
const pct = (v: number) => Math.round(v * 100);

describe('rituel : note des dessins', () => {
  it('le 4e dessin est toujours le caleçon', () => expect(SIGILS[3].id).toBe('calecon'));
  it('le modèle recopié à une autre place et une autre taille vaut 100 %', () => {
    for (const s of SIGILS) expect(compare(byHand(s.strokes, 0), s.strokes).precision, s.id).toBeGreaterThan(0.97);
  });
  it('un dessin à main levée correct est bien noté, un dessin bâclé moins', () => {
    const rows = SIGILS.map((s) => [s.id, pct(compare(byHand(s.strokes, 5), s.strokes).precision), pct(compare(byHand(s.strokes, 14), s.strokes).precision)] as const);
    for (const [id, good, bad] of rows) { expect(good, id).toBeGreaterThan(78); expect(bad, id).toBeLessThan(good); }
  });
  it('un gribouillis ou un simple trait sont ratés, un autre symbole est nettement moins bien noté', () => {
    const r = rnd(3);
    const scribble: Strokes = [Array.from({ length: 70 }, (): P => [r() * 200, r() * 200])];
    const zigzag: Strokes = [Array.from({ length: 24 }, (_, i): P => [i % 2 ? 200 : 0, i * 9])];
    const line: Strokes = [[[0, 0], [100, 100]]];
    const bad: string[] = [];
    for (const s of SIGILS) {
      for (const [n, d] of [['gribouillis', scribble], ['zigzag', zigzag], ['trait', line]] as const) { const v = compare(d, s.strokes).precision; if (v >= FAIL) bad.push(`${s.id}/${n} ${pct(v)}`); }
      for (const o of SIGILS) if (o !== s) { const v = compare(o.strokes, s.strokes).precision; if (v >= 0.75) bad.push(`${s.id}/${o.id} ${pct(v)}`); }
    }
    expect(bad).toEqual([]);
  });
  it('tracé vide = 0 ; plus précis = plus de points', () => {
    expect(compare([], SIGILS[0].strokes).precision).toBe(0);
    expect(compare([[[5, 5]]], SIGILS[0].strokes).precision).toBe(0);
    expect(sigilPoints(0.3)).toBe(0);
    expect(sigilPoints(1)).toBe(100);
    expect(sigilPoints(0.9)).toBeGreaterThan(sigilPoints(0.6));
  });
});
