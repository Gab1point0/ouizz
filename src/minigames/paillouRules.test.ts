import { describe, expect, it } from 'vitest';
import { FULL, MAX_TILT, MENU, PaillouSim, RANGE, SICK_LOSS, area, below, burpPoints, glassAt, needed, surface } from './paillouRules';

const DT = 1 / 120;
/** Joueur simulé : vise `aim` (part de la zone verte) avec un retard, tremble, et rote quand la jauge atteint `burpAt`. */
function play(aim: number, delay: number, shake: number, burpAt: number, seconds = 60) {
  const s = new PaillouSim(), seen: number[] = [], log: string[] = [];
  let y = 0.9, i = 0, wasSwap = false;
  s.press(y);
  while (s.time < seconds) {
    i++;
    if (s.phase === 'swap') wasSwap = true;
    else if (wasSwap) { wasSwap = false; s.release(); y = 0.9; s.press(y); seen.length = 0; }
    seen.push(s.need + s.glass.win * aim);
    const want = seen[Math.max(0, seen.length - 1 - Math.round(delay / DT))] + Math.sin(i / 37) * shake + Math.sin(i / 11) * shake * 0.4;
    y += Math.max(-1.6 * DT, Math.min(1.6 * DT, 0.9 - (want / MAX_TILT) * RANGE - y));
    s.drag(y);
    if (s.gas >= burpAt && s.phase !== 'burp') s.burp();
    s.step(DT);
    log.push(...s.events.map((e) => e.t)); s.events = [];
  }
  return { s, log };
}

describe('Cul sec, Paillou !', () => {
  it('le verre : plus il est vide, plus il faut pencher, et on peut toujours le finir', () => {
    for (const g of MENU) {
      const a = [FULL, 0.8, 0.6, 0.4, 0.2, 0.05].map((f) => needed(g, f));
      for (let i = 1; i < a.length; i++) expect(a[i], g.id).toBeGreaterThan(a[i - 1]);
      expect(a[0]).toBeLessThan(18);
      expect(needed(g, 0.02) + g.win, g.id).toBeLessThan(MAX_TILT);
      // la surface dessinée correspond bien au volume restant
      const ys = surface(g, 40, 0.35);
      expect(area(below(g.outline, 40, ys)) / area(g.outline)).toBeCloseTo(0.35, 2);
    }
    expect(glassAt(MENU.length).id).toBe('chope');
  });
  it('pas assez penché : rien ne coule ; trop : ça déborde et coûte des points', () => {
    const s = new PaillouSim(); s.press(0.9); s.drag(0.89);
    for (let i = 0; i < 60; i++) s.step(DT);
    expect(s.drunk).toBe(0);
    s.drag(0.3); for (let i = 0; i < 40; i++) s.step(DT);
    expect(s.spilled).toBeGreaterThan(20); expect(s.events.some((e) => e.t === 'spill')).toBe(true); expect(s.clean).toBe(false);
  });
  it('un verre plein n’est jamais renversé par un doigt resté en haut', () => {
    const s = new PaillouSim(); s.press(0.9);
    for (let i = 0; i < 2000 && s.n === 0; i++) { s.drag(0.9 - ((s.need + 10) / MAX_TILT) * RANGE); s.step(DT); }
    expect(s.n).toBe(1);
    const before = s.spilled; s.drag(0.42); const y = 0.42;
    for (let i = 0; i < 60; i++) { s.drag(y); s.step(DT); }
    expect(s.spilled - before).toBeLessThan(5); expect(s.fill).toBeGreaterThan(0.9);
  });
  it('rot : rien trop tôt, de mieux en mieux, et trop tard il recrache tout', () => {
    expect(burpPoints(0.1)).toBe(0); expect(burpPoints(0.5)).toBeLessThan(burpPoints(0.8)); expect(burpPoints(1)).toBe(150);
    const s = new PaillouSim(); expect(s.burp()).toBe(false); expect(s.events[0].t).toBe('early');
    const { s: a, log } = play(0.75, 0.1, 1, 2);
    expect(log.filter((e) => e === 'sick').length).toBeGreaterThan(2); expect(a.burps).toBe(0);
    const b = play(0.75, 0.1, 1, 0.85).s;
    expect(b.score).toBeGreaterThan(a.score + 3 * SICK_LOSS);
  });
  it('mieux on joue, plus on marque ; un très bon joueur atteint le fût', () => {
    const pro = play(0.85, 0.08, 0.5, 0.92).s, bon = play(0.7, 0.15, 3, 0.8).s, moyen = play(0.6, 0.25, 6, 0.6).s, brute = play(1.7, 0.2, 5, 0.6).s;
    console.log(Object.entries({ pro, bon, moyen, brute }).map(([k, s]) => `${k}: ${s.score} pts, ${s.litres.toFixed(1)} L, renversé ${(s.spilled / 1000).toFixed(1)} L, verres ${s.n}, culs secs ${s.cleans}, rots ${s.burps}`).join('\n'));
    expect(pro.score).toBeGreaterThan(bon.score); expect(bon.score).toBeGreaterThan(moyen.score); expect(moyen.score).toBeGreaterThan(brute.score); expect(brute.score).toBeGreaterThan(0);
    expect(pro.n).toBeGreaterThanOrEqual(MENU.length - 1);
  });
});
