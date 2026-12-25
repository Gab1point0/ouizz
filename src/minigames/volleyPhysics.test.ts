import { describe, expect, it } from 'vitest';
import { BALL_R, framing, glide, GROUND, H, HALF, landing, MAX_PULL, NET, POINTS, PULL_WIDTH, REACH, serve, SERVE, simulate, step, THREE, TICK, VIEW, W, zoneOf } from './volleyPhysics';

describe('Junior : le roi de la récep : règles', () => {
  it('plus la passe est haute et près du filet, plus le smash tombe court', () => {
    expect(landing(20, REACH)).toBeLessThan(landing(60, REACH));
    expect(landing(40, REACH)).toBeLessThan(landing(40, REACH - 40));
    expect(landing(30, NET.h)).toBe(Infinity); // sous le filet : pas de smash possible
    expect([zoneOf(THREE - 1), zoneOf(THREE + 1), zoneOf(HALF + 1)].map((z) => POINTS[z])).toEqual([3, 1, 0]);
    expect(zoneOf(landing(30, REACH))).toBe('3m');
  });
  it('à tout moment, les trois sortes d’attaque existent et les 3 mètres restent à la portée du doigt', () => {
    for (const t of [0, 1300, 5000, 12000, 20000, 31000, 44000, 58000]) {
      const n: Record<string, number> = {};
      for (let px = 10; px <= MAX_PULL; px += 5) for (let py = -MAX_PULL; py <= 0; py += 5) if (Math.hypot(px, py) <= MAX_PULL) { const r = simulate(px, py, t), k = typeof r === 'string' ? r : r.zone; n[k] = (n[k] ?? 0) + 1; }
      expect(n['3m'], `3 m à ${t}`).toBeGreaterThanOrEqual(12);
      expect(n.fond, `fond à ${t}`).toBeGreaterThan(n['3m']);
      expect(n.sans).toBeGreaterThan(100); // viser compte : beaucoup de services ratent Junior
    }
  }, 20000);
  it('le moment où on lâche compte : un même tir ne donne pas toujours la même zone', () => {
    const seen = new Set<string>();
    for (let t = 0; t < 12000; t += 200) { const r = simulate(108, -96, t); seen.add(typeof r === 'string' ? r : r.zone); }
    expect(seen.size).toBeGreaterThanOrEqual(2);
    expect(simulate(108, -96, 1234)).toEqual(simulate(108, -96, 1234));
  });
  it('en partant du ballon, le doigt atteint la force maximale avant le bord gauche de l’écran', () => {
    expect((SERVE.x - VIEW.x) / VIEW.w).toBeGreaterThan(MAX_PULL / PULL_WIDTH);
  });
  it('un seul cadrage par lancer : la balle y reste jusqu’à Junior, et la caméra glisse sans dépasser', () => {
    for (let px = 20; px <= 160; px += 14) for (let py = -150; py <= -20; py += 13) {
      const b = serve(px, py), w = framing(b, 3000), top = H - (w * VIEW.h) / VIEW.w;
      expect(w).toBeGreaterThanOrEqual(W); expect(w).toBeLessThanOrEqual(VIEW.w);
      if (w < VIEW.w) for (let k = 0; k < 200; k++) { const ev = step(b, 3000 + k * TICK); expect(b.y - BALL_R).toBeGreaterThan(top); if (ev.belly || ev.net || ev.floor) break; }
    }
    expect(GROUND).toBeLessThan(H);
    const cam = { w: VIEW.w, v: 0 }; let last = cam.w;
    for (let i = 0; i < 150; i++) { glide(cam, W, 16, 0.0055); expect(cam.w).toBeLessThanOrEqual(last); expect(cam.w).toBeGreaterThanOrEqual(W); last = cam.w; }
    expect(cam.w).toBe(W);
  });
});
