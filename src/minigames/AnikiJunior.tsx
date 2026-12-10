// « NBA Aniki Junior Challenge » : on tire le ballon en arrière au lance-pierre et on lâche ;
// il doit rebondir sur Junior (le gros ventre au smiley d'Aniki, allongé par terre) puis entrer dans le panier.
// 1 point par panier qui a rebondi sur Junior. Image fixe, vue de côté.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { BELLY, GROUND, H, MAX_PULL, RIM, SLING, TICK, W, bellyR, launch, predict, step, type Ball } from './anikiPhysics';
import { drawAniki, drawBall, drawBand, drawHoop, makeCourt, popText } from './anikiArt';

const COUNTDOWN = 3000;
const SAFETY = 700;

interface Pop { text: string; x: number; y: number; t: number; col: string; size: number }
interface St { clock: number; acc: number; mode: 'aim' | 'fly'; ball: Ball; drag: { x: number; y: number } | null; pull: { x: number; y: number }; bellyHit: boolean; flyT: number; stillT: number; scoredAt: number; squashAt: number; swishAt: number; score: number; shots: number; pops: Pop[]; over: boolean }
const rest = (): Ball => ({ x: SLING.x, y: SLING.y, vx: 0, vy: 0, rot: 0 });
const fresh = (): St => ({ clock: 0, acc: 0, mode: 'aim', ball: rest(), drag: null, pull: { x: 0, y: 0 }, bellyHit: false, flyT: 0, stillT: 0, scoredAt: 0, squashAt: 0, swishAt: 0, score: 0, shots: 0, pops: [], over: false });

export function AnikiJunior({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<St>(fresh());
  // en développement seulement : état visible pour les tests automatiques
  if (import.meta.env.DEV) (window as unknown as { __aniki?: St }).__aniki = st.current;
  const [t0] = useState(() => Date.now());
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<'count' | 'run' | 'over'>('count');
  const done = useRef(false);
  const finish = () => { if (done.current) return; done.current = true; st.current.over = true; setPhase('over'); onFinish(st.current.score); };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    const id = setInterval(() => { if (Date.now() >= endsAt - SAFETY) finishRef.current(); }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  const toCanvas = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onDown = (e: React.PointerEvent) => {
    const s = st.current;
    if (s.mode !== 'aim' || s.over || Date.now() < t0 + COUNTDOWN) return;
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* rien */ }
    s.drag = toCanvas(e);
    s.pull = { x: 0, y: 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    const p = toCanvas(e);
    // la balle suit le doigt (en arrière) ; le tir part dans l'autre sens
    let dx = p.x - s.drag.x, dy = p.y - s.drag.y;
    const m = Math.hypot(dx, dy);
    if (m > MAX_PULL) { dx = (dx / m) * MAX_PULL; dy = (dy / m) * MAX_PULL; }
    s.pull = { x: -dx, y: -dy };
    s.ball.x = SLING.x + dx; s.ball.y = SLING.y + dy;
  };
  const onUp = () => {
    const s = st.current;
    if (!s.drag) return;
    s.drag = null;
    if (Math.hypot(s.pull.x, s.pull.y) < 12) { s.ball = rest(); return; } // trop court : annulé
    s.ball = launch(s.pull.x, s.pull.y); // le ballon part du lance-pierre (comme la trajectoire affichée)
    s.mode = 'fly'; s.bellyHit = false; s.flyT = 0; s.stillT = 0; s.scoredAt = 0; s.shots++;
    navigator.vibrate?.(15);
  };

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const court = makeCourt(dpr);
    let raf = 0, last = 0;

    const frame = (now: number) => {
      const s = st.current;
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      const wall = Date.now();
      if (wall >= endsAt - SAFETY && !s.over) finishRef.current();
      if (wall >= t0 + COUNTDOWN && !s.over) setPhase((p) => (p === 'count' ? 'run' : p));
      // l'horloge de respiration tourne aussi pendant qu'on vise
      if (s.mode !== 'fly' && !s.over) { s.acc += dt; while (s.acc >= TICK) { s.acc -= TICK; s.clock += TICK; } }
      if (s.mode === 'fly' && !s.over) {
        // pas de temps fixes (16 ms) : le même tir lâché au même instant donne toujours le même résultat
        s.acc += dt;
        const ev = { belly: false, score: false };
        while (s.acc >= TICK) { const e = step(s.ball, s.clock); ev.belly ||= e.belly; ev.score ||= e.score; s.acc -= TICK; s.clock += TICK; s.flyT += TICK; }
        if (ev.belly) { s.bellyHit = true; s.squashAt = wall; s.pops.push({ text: 'BOING !', x: BELLY.x, y: BELLY.y - BELLY.r - 26, t: wall, col: '#e63946', size: 18 }); navigator.vibrate?.(20); }
        if (ev.score && !s.scoredAt) {
          s.scoredAt = wall;
          if (s.bellyHit) {
            s.score++; setScore(s.score); s.swishAt = wall;
            s.pops.push({ text: 'PANIER ! +1', x: (RIM.left + RIM.right) / 2 - 30, y: RIM.y - 34, t: wall, col: '#1aa36f', size: 22 });
            navigator.vibrate?.([30, 40, 30]);
          } else s.pops.push({ text: 'Sans Junior, ça compte pas !', x: W / 2, y: 90, t: wall, col: '#d62828', size: 15 });
        }
        const slow = Math.hypot(s.ball.vx, s.ball.vy) < 0.04 && s.ball.y > GROUND - 40;
        s.stillT = slow ? s.stillT + dt : 0;
        const out = s.ball.x > W + 30 || s.ball.y > H + 30;
        if (out || s.stillT > 250 || s.flyT > 5500 || (s.scoredAt && wall - s.scoredAt > 700)) { s.mode = 'aim'; s.ball = rest(); }
      }
      // ---- dessin
      ctx.drawImage(court, 0, 0, W, H);
      const sq = Math.max(0, 1 - (wall - s.squashAt) / 220);
      drawAniki(ctx, Math.sin(sq * Math.PI) * 1, wall, bellyR(s.clock));
      // trajectoire prévue si on lâche maintenant : elle bouge avec la respiration de Junior
      if (s.drag && Math.hypot(s.pull.x, s.pull.y) >= 12) {
        const { pts } = predict(s.pull.x, s.pull.y, s.clock, SLING);
        pts.forEach((p, i) => {
          if (i % 2) return;
          ctx.fillStyle = p.after ? 'rgba(255,214,60,.95)' : 'rgba(255,255,255,.9)';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.after ? 3.4 : 2.8, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.8; ctx.stroke();
        });
      }
      if (s.mode === 'aim') drawBand(ctx, s.ball.x - 8, s.ball.y, false);
      drawBall(ctx, s.ball.x, s.ball.y, s.ball.rot);
      if (s.mode === 'aim') drawBand(ctx, s.ball.x - 8, s.ball.y, true);
      drawHoop(ctx, Math.max(0, 1 - (wall - s.swishAt) / 400));
      s.pops = s.pops.filter((p) => wall - p.t < 1100);
      for (const p of s.pops) { const k = (wall - p.t) / 1100; popText(ctx, p.text, p.x, p.y - k * 26, p.col, p.size, 1 - k * k); }
      if (s.mode === 'aim' && !s.drag && s.shots === 0 && wall >= t0 + COUNTDOWN) popText(ctx, '👆 Tire le ballon en arrière, puis lâche', W / 2, 60, '#1f2937', 13, 0.8 + Math.sin(wall / 250) * 0.2);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, t0]);

  const [, force] = useState(0);
  useEffect(() => { if (phase !== 'count') return; const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, [phase]);
  const count = Math.max(0, Math.ceil((t0 + COUNTDOWN - Date.now()) / 1000));

  return (
    <div className="mg-runner">
      <div className="mg-runner-top">
        <span className="small muted">Rebond sur Junior obligatoire 😁</span>
        <b>🏀 {score}</b>
      </div>
      <div className="mg-runner-area" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {phase === 'count' && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count || 'GO'}</div></div>}
        {phase === 'over' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>Fin du match !<br />🏀 {score}</div></div>}
      </div>
      <div className="small muted center">Pose le doigt et tire en arrière : les pointillés montrent le tir. Junior respire, son ventre bouge : lâche au bon moment pour rebondir dessus et marquer !</div>
    </div>
  );
}
