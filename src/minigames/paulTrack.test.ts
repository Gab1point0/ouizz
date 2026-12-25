import { describe, expect, it } from 'vitest';
import { LANE, OBS, PaulSim, POINTS, SHAKER_TIME, SPRING_JUMP, Track, gapTime, jumpTime, speedAt, type Item, type ObsKind } from './paulTrack';

const DT = 1 / 120;
/** Joueur qui suit le passage prévu : change de voie, saute, roule ou monte la rampe. `late` = retard (s), `miss` = part de gestes oubliés. */
function play(sim: PaulSim, seconds: number, late = 0, miss: number | ((gap: number) => number) = 0) {
  let done = -1, next = 0, skip = false, n = 0;
  while (!sim.over && sim.time < seconds) {
    const row = sim.track.safe.find((s) => s.end > sim.dist - 0.4)!;
    if (row.z !== next) { next = row.z; n++; skip = ((n * 7919 + Math.floor(row.z * 13)) % 100) / 100 < (typeof miss === 'number' ? miss : miss(gapTime(row.z))); }
    const v = sim.speed, d = sim.dist - late * v;
    // avec les ressorts : plonger une fois l'obstacle passé
    if (sim.springs && !sim.ground && sim.vy > -20 && sim.dist > row.z - v * 0.55 && done !== row.z && sim.y > 1) sim.roll();
    if (!skip) {
      if (sim.lane !== row.lane && Math.abs(sim.x - sim.lane * LANE) < 0.05) sim.move(Math.sign(row.lane - sim.lane) as 1 | -1);
      if (done !== row.z && row.act === 'jump' && d > row.z + 0.4 - (v * jumpTime(v)) / 2 && sim.ground) { sim.jump(); done = row.z; }
      if (done !== row.z && row.act === 'duck' && d > row.z - v * 0.2) { sim.roll(); done = row.z; }
    }
    sim.step(DT);
    sim.events = [];
  }
  return sim;
}
const scene = (kind: ObsKind | null, z: number, lane = 0, items: Partial<Item>[] = []) => {
  const s = new PaulSim(1);
  s.track.extend = () => {};
  s.track.obstacles = kind ? [{ id: 1, kind, lane, z, skin: 0 }] : [];
  s.track.items = items.map((x, i) => ({ id: 50 + i, kind: 'coin', lane: 0, z: 5, y: 0, ...x }));
  return s;
};
const to = (s: PaulSim, d: number) => { while (s.dist < d && !s.over) s.step(DT); return s; };

describe('Cours, Paul, cours !', () => {
  it('le parcours est toujours faisable : le passage prévu ne coûte jamais une vie', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = play(new PaulSim(seed), 130);
      expect(s.lives, `graine ${seed}, ${s.meters} m`).toBe(3);
      expect(s.dist).toBeGreaterThan(3500);
    }
  });
  it('tous les obstacles et les ressorts apparaissent, rien à ramasser dans un obstacle', () => {
    for (let seed = 1; seed < 30; seed++) {
      const t = new Track(seed);
      t.extend(3000);
      expect(new Set(t.obstacles.map((o) => o.kind)).size).toBe(8);
      expect(new Set(t.safe.map((o) => o.act)).size).toBe(4);
      expect(t.items.filter((i) => i.kind === 'spring').length).toBeGreaterThan(2);
      expect(t.items.filter((i) => i.kind === 'shaker').length).toBeGreaterThan(1);
      expect(t.obstacles.every((o, i, a) => !i || a[i - 1].z <= o.z)).toBe(true);
      for (const it of t.items) expect(t.obstacles.some((o) => o.lane === it.lane && !OBS[o.kind].under && it.z > o.z - 0.3 && it.z < o.z + OBS[o.kind].len + 0.3 && it.y < OBS[o.kind].top - 0.35), JSON.stringify(it)).toBe(false);
    }
  });
  it('même graine = même route', () => {
    const a = new Track(5), b = new Track(5), c = new Track(6);
    [a, b, c].forEach((t) => t.extend(800));
    expect(a.obstacles).toEqual(b.obstacles);
    expect(a.obstacles).not.toEqual(c.obstacles);
  });
  it('ça accélère et ça se resserre sans fin', () => {
    expect(speedAt(5000)).toBeGreaterThan(speedAt(3000));
    expect(gapTime(5000)).toBeLessThan(gapTime(500));
    // vitesse au fil du temps, sans choc
    const at = (t: number) => { const s = new PaulSim(1); s.track.extend = () => {}; s.track.obstacles = []; s.track.items = []; while (s.time < t) s.step(DT); return s.speed; };
    expect([0, 30, 60, 90, 120].map((t) => Math.round(at(t)))).toEqual([12, 17, 25, 37, 54]);
  });
  it('une partie dure en moyenne 1 min 30 à 2 min pour un bon joueur', () => {
    // plus l'écart entre deux obstacles est court, plus on rate de gestes (moitié ratée quand il reste 0,58 s)
    const human = (gap: number) => 0.015 + 1 / (1 + Math.exp((gap - 0.58) / 0.05));
    const ts = Array.from({ length: 60 }, (_, i) => play(new PaulSim(i * 17 + 3), 400, 0.03, human).time).sort((a, b) => a - b);
    console.log('durées (s) : 10 %', Math.round(ts[6]), 'médiane', Math.round(ts[30]), '90 %', Math.round(ts[54]), 'max', Math.round(ts[59]));
    expect(ts[30]).toBeGreaterThan(88); expect(ts[30]).toBeLessThan(122);
    expect(ts[59]).toBeLessThan(160);
  });
  it('le shaker rend invincible : tout s’envole, puis ça s’arrête', () => {
    const s = scene('tram', 16, 0, [{ kind: 'shaker', z: 4 }]);
    s.track.obstacles.push({ id: 2, kind: 'tram', lane: 0, z: 28, skin: 0 }, { id: 3, kind: 'beam', lane: 0, z: 44, skin: 0 }, { id: 4, kind: 'bus', lane: 1, z: 48, skin: 0 }, { id: 5, kind: 'barrier', lane: 1, z: 300, skin: 0 });
    const ev: string[] = [];
    const go = (d: number) => { while (s.dist < d) { s.step(DT); ev.push(...s.events.map((e) => e.t)); s.events = []; } };
    go(52); s.move(1); go(60);
    expect(ev.filter((e) => e === 'smash')).toHaveLength(4); expect(ev).not.toContain('hit'); expect(s.lives).toBe(3); expect(s.y).toBe(0);
    go(310);
    expect(s.time).toBeGreaterThan(SHAKER_TIME); expect(s.powered).toBe(false); expect(ev).toContain('unsuper'); expect(s.lives).toBe(2);
  });
  it('sauter passe une barrière, des poubelles ou une voiture, pas une camionnette', () => {
    for (const [kind, ok] of [['barrier', true], ['bins', true], ['car', true], ['van', false], ['bus', false], ['tram', false], ['beam', false]] as const) {
      const s = to(scene(kind, 10), 10 - 3);
      s.jump(); to(s, 32);
      expect(s.lives, kind).toBe(ok ? 3 : 2);
      expect(s.y).toBe(0);
    }
  });
  it('se baisser passe sous un portique, rester debout non', () => {
    const a = to(scene('beam', 10), 8.5); a.roll(); to(a, 14); expect(a.lives).toBe(3);
    expect(to(scene('beam', 10), 14).lives).toBe(2);
    // se baisser ne sert à rien contre une barrière
    const c = to(scene('barrier', 10), 8.5); c.roll(); to(c, 14); expect(c.lives).toBe(2);
  });
  it('en l’air, se baisser fait plonger puis rouler', () => {
    const s = scene(null, 0); s.jump(); to(s, 2.5); expect(s.y).toBeGreaterThan(1); s.roll();
    to(s, 4.2); expect(s.y).toBe(0); expect(s.rolling).toBe(true);
  });
  it('la rampe mène sur le toit du tram, puis on retombe', () => {
    const s = scene('ramp', 10, 0, [{ z: 22, y: 3.3 }, { z: 22, y: 0, lane: 0 }]);
    s.track.obstacles.push({ id: 2, kind: 'tram', lane: 0, z: 16, skin: 0 });
    to(s, 20); expect(s.y).toBeCloseTo(3.3); expect(s.lives).toBe(3);
    to(s, 40); expect(s.y).toBe(0); expect(s.lives).toBe(3);
    expect(s.got.coin).toBe(1); // celle du toit, pas celle de la route
  });
  it('les ressorts font passer au-dessus de tout, pendant un temps limité', () => {
    for (const kind of ['van', 'bus', 'tram', 'beam'] as const) {
      const s = scene(kind, 16, 0, [{ kind: 'spring', z: 4 }]);
      to(s, 12); expect(s.springs).toBe(true);
      s.jump(); to(s, 45);
      expect(s.lives, kind).toBe(3); expect(s.y).toBe(0);
    }
    expect(SPRING_JUMP).toBeGreaterThan(Math.max(...Object.values(OBS).map((o) => o.top)) + 1);
    const s = scene(null, 0, 0, [{ kind: 'spring', z: 4 }]);
    while (s.time < 14) s.step(DT);
    expect(s.springs).toBe(false); expect(s.bonus).toBe(0);
  });
  it('invincible, il monte quand même la rampe et court sur le toit', () => {
    const s = scene('ramp', 14, 0, [{ kind: 'shaker', z: 4 }]);
    s.track.obstacles.push({ id: 2, kind: 'tram', lane: 0, z: 20, skin: 0 });
    to(s, 24); expect(s.powered).toBe(true); expect(s.y).toBeCloseTo(3.3); expect(s.track.obstacles[1].gone).toBeFalsy();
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
  it('points : 1 par mètre, 100 / 300 / 500 par objet, et mieux jouer rapporte plus', () => {
    expect(POINTS).toEqual({ coin: 100, dumbbell: 300, bucket: 500, spring: 0, shaker: 0 });
    const avg = (late: number, miss: number) => { let d = 0, p = 0, t = 0; for (let k = 1; k <= 20; k++) { const s = play(new PaulSim(k * 31), 400, late, miss); expect(s.score).toBe(Math.floor(s.dist) + s.got.coin * 100 + s.got.dumbbell * 300 + s.got.bucket * 500); d += s.dist / 20; p += s.score / 20; t += s.time / 20; } return { d: Math.round(d), p: Math.round(p), t: Math.round(t) }; };
    const good = avg(0.02, 0.06), slow = avg(0.05, 0.2);
    console.log('oublie 6 %', good, 'oublie 20 %', slow);
    expect(good.d).toBeGreaterThan(slow.d * 1.5);
    expect(good.p).toBeGreaterThan(slow.p * 1.4);
  });
  it('se rabattre contre un bus coûte une vie et fait rebondir', () => {
    const s = to(scene('bus', 6, 1), 12);
    s.move(1); to(s, 14);
    expect(s.lives).toBe(2);
    expect(s.lane).toBe(0);
    to(s, 17);
    expect(Math.abs(s.x)).toBeLessThan(LANE / 2);
  });
});
