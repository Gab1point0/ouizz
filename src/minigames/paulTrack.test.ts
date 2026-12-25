import { describe, expect, it } from 'vitest';
import { LANE, OBS, PaulSim, POINTS, Track, gapTime, speedAt } from './paulTrack';

const DT = 1 / 60;
/** Joueur attentif : regarde `see` secondes devant et se place dans la voie la plus longtemps libre (réagit toutes les `lag` s). */
function bot(sim: PaulSim, see: number, lag: number, seconds: number) {
  let next = 0;
  while (!sim.over && sim.time < seconds) {
    if (sim.time >= next) {
      next = sim.time + lag;
      const d = sim.dist;
      const room = (l: number) => Math.min(see * sim.speed, ...sim.track.obstacles.filter((o) => !o.hit && o.lane === l && o.z + OBS[o.kind].len > d - 0.5).map((o) => Math.max(0, o.z - d)));
      const best = [-1, 0, 1].map((l) => ({ l, r: room(l) - Math.abs(l - sim.lane) * 0.5 })).sort((a, b) => b.r - a.r)[0];
      const dir = Math.sign(best.l - sim.lane) as -1 | 0 | 1;
      // jamais se rabattre sur ce qui est à côté
      if (dir && best.r > room(sim.lane) + 0.6 && room(sim.lane + dir) > 1.5) sim.move(dir);
    }
    sim.step(DT);
    sim.events = [];
  }
  return sim;
}

describe('Cours, Paul, cours !', () => {
  it('il reste toujours une voie libre et joignable', () => {
    for (let seed = 1; seed < 40; seed++) {
      const t = new Track(seed);
      t.extend(6000);
      t.safe.forEach((s, i) => {
        expect(t.obstacles.some((o) => o.lane === s.lane && o.z < s.end + 0.01 && o.z + OBS[o.kind].len > s.z)).toBe(false);
        const n = t.safe[i + 1];
        // le temps entre deux rangées suffit pour changer de voie autant de fois que nécessaire
        if (n) expect((n.z - s.end) / speedAt(n.z)).toBeGreaterThan(Math.abs(n.lane - s.lane) * 0.3);
      });
      // rien à ramasser à l'intérieur d'un obstacle
      for (const it of t.items) expect(t.obstacles.some((o) => o.lane === it.lane && it.z > o.z - 0.5 && it.z < o.z + OBS[o.kind].len + 0.5)).toBe(false);
    }
  });
  it('même graine = même route', () => {
    const a = new Track(5), b = new Track(5), c = new Track(6);
    [a, b, c].forEach((t) => t.extend(800));
    expect(a.obstacles).toEqual(b.obstacles);
    expect(a.obstacles).not.toEqual(c.obstacles);
  });
  it('ça accélère et ça se resserre sans fin', () => {
    expect(speedAt(1000)).toBeGreaterThan(speedAt(100));
    expect(speedAt(9000)).toBeGreaterThan(speedAt(5000));
    expect(gapTime(5000)).toBeLessThan(gapTime(500));
  });
  it('sans bouger, Paul perd ses 3 vies et se fait rattraper', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = new PaulSim(seed);
      const ev: string[] = [];
      while (!s.over && s.time < 120) { s.step(DT); ev.push(...s.events.map((e) => e.t)); s.events = []; }
      expect(s.over).toBe(true);
      expect(ev.filter((e) => e === 'hit')).toHaveLength(3);
      expect(ev.at(-1)).toBe('caught');
      expect(s.time).toBeGreaterThan(5);
    }
  });
  it('points : 1 par mètre, 100 / 300 / 500 par objet', () => {
    expect(POINTS).toEqual({ coin: 100, dumbbell: 300, bucket: 500 });
    const s = bot(new PaulSim(3), 1.6, 0.05, 40);
    expect(s.score).toBe(Math.floor(s.dist) + s.got.coin * 100 + s.got.dumbbell * 300 + s.got.bucket * 500);
    expect(s.got.coin).toBeGreaterThan(3);
  });
  it('un joueur attentif va bien plus loin qu’un joueur lent, et marque plus', () => {
    const avg = (see: number, lag: number) => { let d = 0, p = 0; for (let k = 1; k <= 20; k++) { const s = bot(new PaulSim(k * 31), see, lag, 400); d += s.dist / 20; p += s.score / 20; } return { d, p }; };
    const good = avg(1.5, 0.05), slow = avg(0.9, 0.55);
    console.log('attentif', good, 'lent', slow);
    expect(good.d).toBeGreaterThan(slow.d * 2);
    expect(good.p).toBeGreaterThan(slow.p * 1.8);
  });
  it('se rabattre contre un bus coûte une vie et fait rebondir', () => {
    const s = new PaulSim(1);
    s.track.obstacles = [{ id: 1, kind: 'bus', lane: 1, z: 6, skin: 0 }];
    s.track.items = [];
    while (s.dist < 12) s.step(DT);
    s.move(1);
    while (s.dist < 14) s.step(DT);
    expect(s.lives).toBe(2);
    expect(s.lane).toBe(0);
    while (s.dist < 17) s.step(DT);
    expect(Math.abs(s.x)).toBeLessThan(LANE / 2);
  });
});
