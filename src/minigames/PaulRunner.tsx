// « Cours, Paul, cours ! » : course sans fin en 3D vue de derrière, façon Subway Surfers. Paul (très musclé, lunettes,
// débardeur) change de voie, saute, roule sous les portiques et monte sur les trams par les rampes ; il ramasse pièces,
// haltères, buckets, chaussures à ressort (sauts géants) et shakers (invincible, tout s'envole) ; la police le poursuit.
// Règles et points : paulTrack.ts (testé). Dessin : paulScene.ts + paulModels.ts, chargés à la demande (three.js).
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { COUNTDOWN } from './countdown';
import { LIVES, OBS, PaulSim, SHAKER_TIME, SPRING_TIME, seedOfDay, type PaulEvent } from './paulTrack';
import type { PaulScene } from './paulScene';
import { readyAudio, tone, wakeAudio, whoosh } from './goastArt';

const STEP = 1 / 120;
const INTRO = 1900; // ms : la caméra passe derrière Paul à la fin du compte à rebours
const OUTRO = 3400; // ms : la police rattrape Paul, puis le score part
const SWIPE = 22; // px

export const loadPaul = () => import('./paulScene');

// ---------------------------------------------------------------- sons
let combo = 0, comboAt = 0;
function sound(e: PaulEvent) {
  const c = readyAudio(); if (!c) return;
  if (e.t === 'move') whoosh(c, 500, 1500, 0.05, 0.14);
  else if (e.t === 'item') {
    if (e.item.kind === 'coin') { const now = Date.now(); combo = now - comboAt < 700 ? Math.min(7, combo + 1) : 0; comboAt = now; const f = 990 * 2 ** (combo / 12); tone(c, 'square', f, f, 0.035, 0, 0.07, 0.004); tone(c, 'square', f * 1.5, f * 1.5, 0.035, 0.06, 0.16, 0.004); }
    else if (e.item.kind === 'dumbbell') { tone(c, 'triangle', 620, 600, 0.16, 0, 0.5, 0.003); tone(c, 'sine', 1610, 1590, 0.07, 0, 0.7, 0.003); tone(c, 'sine', 95, 60, 0.3, 0.02, 0.16, 0.004); }
    else if (e.item.kind === 'shaker') { [262, 392, 523, 784, 1047].forEach((f, i) => tone(c, 'sawtooth', f, f * 1.02, 0.07, i * 0.06, 0.22, 0.006)); tone(c, 'sine', 60, 140, 0.35, 0, 0.5, 0.02); }
    else if (e.item.kind === 'spring') [330, 440, 587, 880].forEach((f, i) => tone(c, 'sine', f * 0.7, f * 1.5, 0.16, i * 0.09, 0.14, 0.005));
    else [523, 659, 784, 1047].forEach((f, i) => tone(c, 'triangle', f, f, 0.12, i * 0.07, 0.2, 0.006));
  } else if (e.t === 'smash') { const big = OBS[e.obstacle.kind].len > 2; tone(c, 'sine', big ? 130 : 190, 32, big ? 0.6 : 0.35, 0, big ? 0.5 : 0.25, 0.004); whoosh(c, big ? 1400 : 2200, 120, big ? 0.55 : 0.35, big ? 0.6 : 0.3); if (big) tone(c, 'triangle', 700, 240, 0.1, 0.02, 0.5, 0.004); }
  else if (e.t === 'unsuper') tone(c, 'triangle', 620, 200, 0.12, 0, 0.4, 0.01);
  else if (e.t === 'jump') { if (e.spring) { tone(c, 'sine', 180, 900, 0.2, 0, 0.32, 0.006); tone(c, 'triangle', 240, 1200, 0.07, 0.03, 0.3, 0.006); } else tone(c, 'sine', 260, 560, 0.12, 0, 0.16, 0.006); }
  else if (e.t === 'roll') whoosh(c, 300, 900, 0.09, 0.3);
  else if (e.t === 'land') { if (e.fall > 1) tone(c, 'sine', 120, 55, 0.2, 0, 0.12, 0.004); }
  else if (e.t === 'unspring') tone(c, 'triangle', 500, 220, 0.1, 0, 0.3, 0.01);
  else if (e.t === 'hit') { tone(c, 'sine', 170, 45, 0.5, 0, 0.3, 0.004); whoosh(c, 900, 200, 0.4, 0.28); tone(c, 'sine', 2350, 2200, 0.05, 0.3, 0.12); tone(c, 'sine', 2350, 2150, 0.06, 0.46, 0.4); } // choc puis coup de sifflet
  else if (e.t === 'caught') [660, 520, 660, 520, 660, 520].forEach((f, i) => tone(c, 'triangle', f, f, 0.09, 0.35 + i * 0.3, 0.3, 0.02));
}

export function PaulRunner({ endsAt, onFinish }: MinigameProps) {
  const host = useRef<HTMLDivElement>(null);
  const [sim] = useState(() => new PaulSim(seedOfDay()));
  const [t0] = useState(() => Date.now());
  const startAt = useRef(t0 + COUNTDOWN);
  const overAt = useRef(0);
  const [hud, setHud] = useState({ m: 0, score: 0, lives: LIVES, spring: 0, power: 0 });
  const [phase, setPhase] = useState<'count' | 'run' | 'over'>('count');
  const [state, setState] = useState<'loading' | 'ok' | 'fail'>('loading');
  const done = useRef(false);
  const send = useRef(() => {});
  send.current = () => { if (done.current) return; done.current = true; onFinish(sim.score); };

  type Go = 'left' | 'right' | 'up' | 'down';
  const act = (g: Go) => {
    if (Date.now() < startAt.current || done.current) return;
    if (g === 'up') sim.jump(); else if (g === 'down') sim.roll(); else sim.move(g === 'left' ? -1 : 1);
  };
  const actRef = useRef(act); actRef.current = act;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const g: Go | undefined = ({ arrowleft: 'left', q: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', z: 'up', w: 'up', ' ': 'up', arrowdown: 'down', s: 'down' } as Record<string, Go>)[k];
      if (g) { e.preventDefault(); if (!e.repeat) { wakeAudio(); actRef.current(g); } }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    let dead = false, raf = 0, last = 0, acc = 0, scene: PaulScene | null = null, shown = '', sirenAt = 0, beat = 0, beatAt = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      const wall = Date.now();
      const intro = Math.max(0, Math.min(1, (wall - startAt.current + INTRO) / INTRO));
      if (wall >= startAt.current && !sim.over) {
        setPhase((p) => (p === 'count' ? 'run' : p));
        acc += dt;
        while (acc >= STEP) { sim.step(STEP); acc -= STEP; }
        // petit air survolté tant que le shaker agit
        if (sim.powered && wall - beatAt > 115) { beatAt = wall; const c = readyAudio(), n = [0, 7, 12, 7, 3, 10, 15, 10, 5, 12, 17, 12, 7, 14, 19, 14][beat++ % 16]; if (c) { tone(c, 'square', 330 * 2 ** (n / 12), 330 * 2 ** (n / 12), 0.035, 0, 0.1, 0.004); if (beat % 2) tone(c, 'sine', 110, 50, 0.16, 0, 0.09, 0.004); } }
        if (!sim.powered && sim.lives === 1 && wall - sirenAt > 1300) { sirenAt = wall; const c = readyAudio(); if (c) { tone(c, 'triangle', 660, 660, 0.03, 0, 0.45, 0.04); tone(c, 'triangle', 520, 520, 0.03, 0.5, 0.45, 0.04); } }
      }
      for (const e of sim.events) {
        scene!.event(e); sound(e);
        if (e.t === 'hit') navigator.vibrate?.(160);
        if (e.t === 'smash') navigator.vibrate?.(60);
        if (e.t === 'item' && e.item.kind !== 'coin') navigator.vibrate?.(25);
        if (e.t === 'caught') { overAt.current = wall; setPhase('over'); }
      }
      sim.events = [];
      const spring = Math.max(0, Math.ceil(((sim.springUntil - sim.time) / SPRING_TIME) * 50) / 50);
      const power = Math.max(0, Math.ceil(((sim.superUntil - sim.time) / SHAKER_TIME) * 50) / 50);
      const key = `${sim.meters}/${sim.score}/${sim.lives}/${spring}/${power}`;
      if (key !== shown) { shown = key; setHud({ m: sim.meters, score: sim.score, lives: sim.lives, spring, power }); }
      scene!.update(dt, intro, overAt.current ? (wall - overAt.current) / 1000 : -1);
    };
    loadPaul().then(({ createPaulScene }) => {
      if (dead || !host.current) return;
      scene = createPaulScene(host.current, sim);
      // téléphone lent à charger : on laisse quand même voir l'arrivée derrière Paul
      startAt.current = Math.max(startAt.current, Date.now() + INTRO);
      setState('ok');
      raf = requestAnimationFrame(frame);
      if (import.meta.env.DEV) (window as unknown as { __paul: unknown }).__paul = { sim, startAt, overAt };
    }).catch((e) => { console.error(e); if (!dead) setState('fail'); });
    return () => { dead = true; cancelAnimationFrame(raf); scene?.dispose(); };
  }, [sim]);

  // envoi du score : après la capture, ou à la fin du temps (même si l'animation est suspendue)
  useEffect(() => {
    const id = setInterval(() => { if ((overAt.current && Date.now() - overAt.current > OUTRO) || Date.now() >= endsAt - 700) send.current(); }, 200);
    return () => clearInterval(id);
  }, [endsAt]);
  const [, force] = useState(0);
  useEffect(() => { if (phase !== 'count') return; const id = setInterval(() => force((x) => x + 1), 150); return () => clearInterval(id); }, [phase]);

  // glisser dans les 4 sens (plusieurs fois de suite sans lever le doigt) ou toucher le côté gauche / droit
  const drag = useRef<{ id: number; x: number; y: number; moved: Go | null } | null>(null);
  const down = (e: React.PointerEvent) => { wakeAudio(); drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: null }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* rien */ } };
  const drift = (e: React.PointerEvent) => {
    const g = drag.current; if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, side = Math.abs(dx) > Math.abs(dy), len = Math.max(Math.abs(dx), Math.abs(dy));
    const go: Go = side ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    // dans le même geste, il faut aller nettement plus loin pour recommencer dans le même sens, un peu plus pour changer de sens
    if (len < SWIPE * (g.moved === go ? 3 : g.moved ? 1.8 : 1)) return;
    g.moved = go; g.x = e.clientX; g.y = e.clientY;
    act(go);
  };
  const up = (e: React.PointerEvent) => {
    const g = drag.current; drag.current = null;
    if (!g || g.id !== e.pointerId || g.moved) return;
    const r = e.currentTarget.getBoundingClientRect();
    act(e.clientX < r.left + r.width / 2 ? 'left' : 'right');
  };

  const count = Math.max(0, Math.ceil((startAt.current - Date.now()) / 1000));
  if (state === 'fail') return (
    <div className="center col" style={{ alignItems: 'center' }}>
      <div className="big-emoji">😵</div><h3>Ce téléphone n’arrive pas à afficher le jeu en 3D.</h3>
      <button className="btn btn-primary" onClick={() => send.current()}>Passer ce jeu</button>
    </div>
  );
  return (
    <div className="mg-runner mg-paul">
      <div className="mg-runner-area" onPointerDown={down} onPointerMove={drift} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
        <div ref={host} className="paul-3d" />
        {phase === 'run' && hud.lives === 1 && <div className="paul-alert" />}
        <div className="paul-hud">
          <span className="mg-lives">{'❤️'.repeat(hud.lives)}{'🖤'.repeat(LIVES - hud.lives)}</span>
          <span className="paul-score"><b>{hud.score.toLocaleString('fr-FR')}</b><small>{hud.m} m</small></span>
        </div>
        {phase === 'run' && <div className="paul-powers">
          {hud.power > 0 && <div className="paul-power prot"><span>🥤 Invincible !</span><i><b style={{ width: `${hud.power * 100}%` }} /></i></div>}
          {hud.spring > 0 && <div className="paul-power"><span>👟 Ressorts</span><i><b style={{ width: `${hud.spring * 100}%` }} /></i></div>}
        </div>}
        {phase === 'count' && <div className="paul-keys"><span>⬆ sauter</span><span>⬅ ➡ changer de voie</span><span>⬇ se baisser</span></div>}
        {phase === 'count' && <div className="paul-count">{state === 'loading' ? <div className="paul-load">Paul s’échauffe…</div> : <div className="mg-count anim-pop" key={count}>{count || 'GO'}</div>}</div>}
        {phase === 'over' && <div className="paul-over anim-pop"><b>Rattrapé par la police !</b><span>{hud.score.toLocaleString('fr-FR')} pts · {hud.m} m</span></div>}
      </div>
      <div className="small muted center">Glisse ⬅ ➡ changer de voie · ⬆ sauter · ⬇ se baisser. 1 m = 1 pt · 🪙 100 · 🏋️ 300 · 🍗 500</div>
    </div>
  );
}
