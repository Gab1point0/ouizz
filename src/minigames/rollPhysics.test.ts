import { describe, expect, it } from 'vitest';
import { ground, newBall, slope, step, TICK, type Ball } from './rollPhysics';

type Policy = (b: Ball, t: number) => boolean;
const RANK = { perfect: 3, good: 2, bad: 1 } as const;
/** Où et comment la boule atterrirait si on garde (ou pas) le doigt appuyé jusqu'au sol. */
function landing(b: Ball, hold: boolean, t: number) {
  const c = { ...b };
  for (let i = 0; i < 500; i++) {
    const ev = step(c, hold, t + i * TICK);
    if (ev === 'perfect' || ev === 'good' || ev === 'bad') return RANK[ev];
  }
  return 0;
}
/** Bon joueur : appuie dans les descentes, lâche dans les montées ; en vol, appuie seulement si ça améliore l'atterrissage. */
export const smart: Policy = (b, t) => (b.onGround ? slope(b.x) > 0.05 : landing(b, true, t) > landing(b, false, t));

export function run(policy: Policy, ms = 60000) {
  const b = newBall();
  let flights = 0, perfects = 0, bads = 0, maxAir = 0, big = 0, ty = 0, minY = 0;
  for (let t = 0; t < ms; t += TICK) {
    const was = b.onGround;
    const ev = step(b, policy(b, t), t);
    if (ev === 'takeoff') { flights++; ty = b.y; minY = b.y; }
    if (!b.onGround) minY = Math.min(minY, b.y);
    if (!was && b.onGround && ty - minY > 400) big++;
    if (ev === 'perfect') perfects++;
    if (ev === 'bad') bads++;
    maxAir = Math.max(maxAir, ground(b.x) - b.y);
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) throw new Error('NaN');
  }
  return { dist: Math.round(b.x / 10), flights, big, perfects, bads, maxAir: Math.round(maxAir) };
}

describe('La roulade de Rondoudou : physique', () => {
  it('bien jouer (plonger dans les descentes, bien atterrir) mène bien plus loin et fait s’envoler très haut', () => {
    const idle = run(() => false);
    const good = run(smart);
    const mash = run(() => true);
    console.log('rien :', idle, '| bon joueur :', good, '| appuie tout le temps :', mash);
    expect(good.dist).toBeGreaterThan(idle.dist * 1.5);
    expect(good.dist).toBeGreaterThan(mash.dist * 1.5);
    expect(good.flights).toBeGreaterThan(10);
    expect(good.perfects).toBeGreaterThan(5);
    expect(good.big).toBeGreaterThanOrEqual(5); // de vrais envols : au moins 5 vols qui montent à plus de 400 px (≈ un écran)
  });
});
