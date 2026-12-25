// « Junior : le roi de la récep » : on sert depuis notre côté ; la balle rebondit sur Junior (le ventre d'Aniki, qui dort de l'autre côté du filet),
// ce qui fait une passe à l'attaquant. Plus la passe est haute et près du filet, plus il smatche court dans notre terrain :
// dans les 3 mètres = 3 points, fond de terrain = 1 point, dehors = 0. Règles dans volleyPhysics.ts, dessins dans volleyArt.ts.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { BALL_R, BELLY, GROUND, H, K, MAX_PULL, NET, POINTS, PULL_WIDTH, SERVE, START, TICK, VIEW, W, plan, predict, radius, serve, step, type Attack, type Ball, type Miss, type Zone } from './volleyPhysics';
import { COL, drawImpact, drawNet, drawPlayer, drawTarget, drawTrail, flashZone, KITS, makeGym, mix, POSES, run, type Mood, type Pose } from './volleyArt';
import { BELLY as BELLY0, GROUND as GROUND0 } from './anikiPhysics';
import { cacheAniki, drawAniki, drawZzz, volleyball } from './anikiBody';
import { popText } from './anikiArt';
import { readyAudio, tone, wakeAudio, whoosh } from './goastArt';
import { COUNTDOWN } from './countdown';

const SAFETY = 700, FREEZE = 110, SPEED = 0.85; // arrêt sur image à la frappe (ms), vitesse du smash (px/ms)
const MISS: Record<Miss | 'sans', string> = { sans: 'Pas touché Junior : pas de passe !', filet: 'Dans le filet !', repasse: 'La passe repasse le filet !', basse: 'Passe trop basse !', loin: 'Passe trop loin du filet !' };
const HIT: Record<Zone, string> = { '3m': 'DANS LES 3 MÈTRES ! +3', fond: 'FOND DE TERRAIN +1', dehors: 'DEHORS !' };

interface Pop { text: string; x: number; y: number; t: number; col: string; size: number }
interface St {
  clock: number; acc: number; mode: 'aim' | 'fly' | 'set' | 'smash' | 'end'; ball: Ball; drag: { x: number; y: number } | null; pull: { x: number; y: number };
  servedAt: number; setAt: number; steps: number; attack: Attack | null; hitAt: number; landAt: number; endAt: number; result: Zone | null;
  squashAt: number; netAt: number; score: number; shots: number; log: (Zone | 'rate')[]; pops: Pop[]; over: boolean; cam: { z: number; x: number };
}
const rest = (): Ball => ({ x: SERVE.x, y: SERVE.y, vx: 0, vy: 0, rot: 0 });
const NEVER = -1e6;
const fresh = (): St => ({ clock: 0, acc: 0, mode: 'aim', ball: rest(), drag: null, pull: { x: 0, y: 0 }, servedAt: NEVER, setAt: NEVER, steps: 0, attack: null, hitAt: NEVER, landAt: NEVER, endAt: NEVER, result: null, squashAt: NEVER, netAt: NEVER, score: 0, shots: 0, log: [], pops: [], over: false, cam: { z: 1, x: VIEW.x + VIEW.w / 2 } });
const ease = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };

const sound = (kind: 'service' | 'junior' | 'smash' | 'sol' | 'point' | 'rate') => {
  const c = readyAudio(); if (!c) return;
  if (kind === 'service') { tone(c, 'sine', 210, 90, 0.35, 0, 0.1); whoosh(c, 900, 300, 0.12, 0.12); }
  if (kind === 'junior') tone(c, 'sine', 130, 420, 0.4, 0, 0.26);
  if (kind === 'smash') { tone(c, 'triangle', 320, 60, 0.6, 0, 0.12); whoosh(c, 2600, 500, 0.4, 0.16); }
  if (kind === 'sol') tone(c, 'sine', 150, 45, 0.55, 0, 0.16);
  if (kind === 'point') [523, 659, 784].forEach((f, i) => tone(c, 'triangle', f, f, 0.2, i * 0.08, 0.16));
  if (kind === 'rate') tone(c, 'triangle', 260, 150, 0.2, 0, 0.28);
};

export function AnikiVolley({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<St>(null as unknown as St);
  st.current ??= fresh();
  // en développement seulement : état visible pour les tests automatiques
  if (import.meta.env.DEV) (window as unknown as { __volley?: St }).__volley = st.current;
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

  const toCanvas = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PULL_WIDTH, y: ((e.clientY - r.top) / r.width) * PULL_WIDTH }; };
  const onDown = (e: React.PointerEvent) => {
    const s = st.current;
    wakeAudio();
    if (s.mode !== 'aim' || s.over || Date.now() < t0 + COUNTDOWN) return;
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* rien */ }
    s.drag = toCanvas(e); s.pull = { x: 0, y: 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    const p = toCanvas(e);
    let dx = p.x - s.drag.x, dy = p.y - s.drag.y; const m = Math.hypot(dx, dy);
    if (m > MAX_PULL) { dx = (dx / m) * MAX_PULL; dy = (dy / m) * MAX_PULL; }
    s.pull = { x: -dx, y: -dy };
  };
  const onUp = () => {
    const s = st.current;
    wakeAudio(); // iPhone : le son n'est autorisé qu'au moment où le doigt se relève
    if (!s.drag) return;
    s.drag = null;
    if (Math.hypot(s.pull.x, s.pull.y) < 16) return; // trop court : annulé
    s.ball = serve(s.pull.x, s.pull.y);
    s.mode = 'fly'; s.servedAt = s.clock; s.attack = null; s.result = null; s.shots++;
    sound('service'); navigator.vibrate?.(15);
  };

  useEffect(() => {
    const cv = canvas.current, ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    // dpr = pixels par unité, vue large ; ui = la même chose pour les textes, dessinés comme sur un écran de W de large
    const dpr = (Math.min(2, window.devicePixelRatio || 1) * 414) / VIEW.w;
    cv.width = Math.round(VIEW.w * dpr); cv.height = Math.round(VIEW.h * dpr);
    const ui = cv.width / W, WIDE = VIEW.w / W; // WIDE : zoom qui montre tout le terrain, sans la marge de gauche
    const gym = makeGym(dpr), gymNear = makeGym(dpr * 1.6), aniki = cacheAniki(dpr * K * 1.5, true);
    let raf = 0, last = 0;
    const pop = (s: St, text: string, x: number, y: number, col: string, size: number) => s.pops.push({ text, x, y, t: s.clock, col, size });
    const end = (s: St, zone: Zone | null, why?: Miss | 'sans') => {
      s.mode = 'end'; s.endAt = s.clock; s.result = zone; s.log.push(zone ?? 'rate');
      if (why) { pop(s, MISS[why], W / 2, 84, '#d62828', 21); sound('rate'); }
    };

    const tick = (s: St) => {
      const t = s.clock, b = s.ball;
      s.clock += TICK;
      if (s.mode === 'fly') {
        const ev = step(b, t);
        if (ev.net) s.netAt = s.clock;
        if (ev.belly) {
          s.squashAt = s.clock; s.setAt = s.clock; s.steps = 0; sound('junior'); navigator.vibrate?.(20);
          pop(s, 'BOING !', BELLY.x + 34, BELLY.y - 62, '#e63946', 17);
          const p = plan(b, s.clock);
          if (typeof p === 'string') end(s, null, p); else { s.attack = p; s.mode = 'set'; }
        } else if (ev.net) end(s, null, 'filet');
        else if (ev.floor || b.x > W + 30) end(s, null, 'sans');
      } else if (s.mode === 'set') {
        step(b, t); s.steps++;
        if (s.steps >= s.attack!.after) { s.mode = 'smash'; s.hitAt = s.clock; b.x = s.attack!.x; b.y = s.attack!.y; sound('smash'); navigator.vibrate?.([25, 20, 40]); }
      } else if (s.mode === 'smash') {
        const a = s.attack!, x1 = NET.x - a.land, y1 = GROUND - BALL_R, d = Math.hypot(a.x - x1, a.y - y1), k = Math.max(0, s.clock - s.hitAt - FREEZE) * SPEED / d;
        b.x = a.x + (x1 - a.x) * Math.min(1, k); b.y = a.y + (y1 - a.y) * Math.min(1, k); b.rot -= 0.5;
        if (k >= 1) {
          s.landAt = s.clock; b.vx = -0.3; b.vy = -0.5; end(s, a.zone); sound('sol');
          const pts = POINTS[a.zone];
          if (pts) { s.score += pts; setScore(s.score); sound('point'); navigator.vibrate?.([30, 40, 30]); } else sound('rate');
          pop(s, HIT[a.zone], W / 2, 84, a.zone === '3m' ? '#118a4c' : a.zone === 'fond' ? '#b87400' : '#d62828', a.zone === '3m' ? 26 : 22);
        }
      } else if (s.mode === 'end') {
        const ev = step(b, t); if (ev.net) s.netAt = s.clock;
        if (s.clock - s.endAt > (s.result ? 1050 : 1000)) { s.mode = 'aim'; s.ball = rest(); }
      }
    };

    const people = (s: St, wall: number) => {
      const t = s.clock, a = s.attack, live = s.mode === 'set' || s.mode === 'smash' || (s.mode === 'end' && a), idle = Math.sin(wall / 330) * 1.2;
      const breath = (p: Pose) => p.map((v, i) => (i === 1 ? v + idle : v));
      // attaquant
      let x = START, h = 0, pose: Pose = breath(POSES.attente), mood: Mood = 'normal', dir: 1 | -1 = -1;
      if (live && a) {
        const D = a.after * TICK, J = Math.min(400, D * 0.5), u = t - s.setAt, tx = a.x + 13, off = tx + 26, top = Math.max(0, GROUND - a.y - 114);
        if (s.mode === 'set' && u < D - J) { const k = u / (D - J); x = START + (off - START) * k; pose = mix(POSES.attente, run(u / 62), Math.min(1, u / 120)); mood = 'effort'; if (off > START - 8) dir = -1; }
        else if (s.mode === 'set') { const k = (u - D + J) / J; x = off + (tx - off) * k; h = top * Math.sin((k * Math.PI) / 2); pose = k < 0.75 ? mix(run((D - J) / 62), POSES.saut, k / 0.45) : mix(POSES.saut, POSES.smash, (k - 0.75) / 0.25); mood = 'effort'; }
        else {
          const v = Math.max(0, t - s.hitAt - FREEZE); x = tx; h = Math.max(0, top - 0.00095 * v * v); pose = mix(POSES.smash, POSES.suite, v / 130); mood = 'effort';
          if (s.mode === 'end' && h <= 0) { const w = t - s.endAt; mood = s.result === 'dehors' ? 'surpris' : 'content'; pose = mix(POSES.suite, s.result === 'dehors' ? POSES.zut : POSES.joie, w / 160); if (s.result === '3m') h = Math.abs(Math.sin(w / 130)) * 15 * ease(w / 200); }
        }
      } else if (s.mode === 'end' && s.setAt > s.servedAt) { const k = ease((t - s.setAt) / 500); x = START - 60 * k; pose = k < 1 ? run(t / 62) : POSES.zut; mood = 'surpris'; }
      else if (s.mode === 'aim' && s.shots && t - s.endAt < 1700) { const k = (t - s.endAt - 1000) / 600, from = a ? a.x + 13 : s.setAt > s.servedAt ? START - 60 : START; if (k < 1 && from !== START) { x = from + (START - from) * ease(k); dir = 1; pose = run(t / 75); } }
      // libéro (chez nous) : il plonge… trop tard
      const lx = NET.x - 112; let px = lx, lp: Pose = breath(POSES.attente), lm: Mood = 'normal', ld: 1 | -1 = 1;
      if ((s.mode === 'smash' || s.mode === 'end') && a && t - s.hitAt > FREEZE + 40) {
        const w = t - s.hitAt - FREEZE - 40;
        if (a.zone === 'dehors') { lm = s.mode === 'end' ? 'content' : 'surpris'; lp = s.mode === 'end' ? mix(POSES.debout, POSES.joie, (t - s.landAt) / 200) : POSES.debout; ld = -1; }
        else { const goal = NET.x - a.land; ld = goal > lx ? 1 : -1; px = lx + (goal - lx - ld * 52) * ease(w / 330); lp = mix(POSES.attente, POSES.plonge, w / 230); lm = 'surpris'; }
      }
      // serveur (nous)
      const pw = s.mode === 'aim' && s.drag ? Math.min(1, Math.hypot(s.pull.x, s.pull.y) / MAX_PULL) : 0, since = t - s.servedAt;
      let sp: Pose = s.mode === 'aim' ? mix(breath(POSES.vise), POSES.arme, pw * 1.2) : since < 150 ? mix(POSES.arme, POSES.frappe, since / 60) : mix(POSES.frappe, breath(POSES.debout), (since - 150) / 260), sm: Mood = pw ? 'effort' : 'normal';
      if (s.mode === 'end' && s.result === 'dehors') { sp = mix(POSES.debout, POSES.attente, (t - s.endAt) / 90); sm = 'surpris'; }
      return { attacker: () => drawPlayer(ctx, x, h, dir, pose, KITS.attaquant, mood), ours: () => { drawPlayer(ctx, px, 0, ld, lp, KITS.libero, lm); drawPlayer(ctx, SERVE.x - 14, 0, 1, sp, KITS.serveur, sm); } };
    };

    const frame = (now: number) => {
      const s = st.current, dt = last ? Math.min(40, now - last) : 16, wall = Date.now();
      last = now;
      if (wall >= endsAt - SAFETY && !s.over) finishRef.current();
      if (wall >= t0 + COUNTDOWN && !s.over) setPhase((p) => (p === 'count' ? 'run' : p));
      if (!s.over) { s.acc += dt; while (s.acc >= TICK) { s.acc -= TICK; tick(s); } }
      const t = s.clock, b = s.ball;
      // caméra : très large pour viser (place à gauche pour le doigt), le terrain pour le service et le smash, plus près pour la passe
      const near = (s.mode === 'fly' && b.x > NET.x - 20) || s.mode === 'set', hb = GROUND - b.y;
      const aim = s.mode === 'aim' || (s.attack !== null && s.mode !== 'set' && s.attack.land > NET.x - 20); // un smash qui sort très loin se voit aussi
      const want = aim ? 1 : Math.max(1, Math.min(near ? WIDE * 1.42 : WIDE, VIEW.h / (hb + (H - GROUND) + 46))), q = 1 - Math.exp(-dt / (near ? 190 : aim ? 150 : 110));
      s.cam.z += (want - s.cam.z) * q; if (Math.abs(want - s.cam.z) < 0.002) s.cam.z = want;
      s.cam.x += ((near ? NET.x + 118 : aim ? VIEW.x + VIEW.w / 2 : W / 2) - s.cam.x) * q;
      const z = s.cam.z, half = VIEW.w / 2 / z, cx = Math.max(VIEW.x + half, Math.min(W - half, s.cam.x)), scale = dpr * z;
      const jolt = s.landAt > 0 && t - s.landAt < 220 && s.result !== 'dehors' ? (1 - (t - s.landAt) / 220) * 4 * Math.sin(t / 14) : 0;
      const ox = (half - cx) * scale, oy = cv.height - H * scale + dpr * jolt;
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      // ---- dessin
      if (z === 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); if (jolt) ctx.drawImage(gym, 0, 0); ctx.drawImage(gym, 0, Math.round(dpr * jolt)); ctx.setTransform(scale, 0, 0, scale, ox, oy); } // pile sur les pixels : bien plus rapide
      else ctx.drawImage(z > 1.15 ? gymNear : gym, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      if (s.mode === 'end' && s.result) flashZone(ctx, s.result, 1 - (t - s.landAt) / 700);
      const who = people(s, wall);
      who.attacker();
      drawNet(ctx, t - s.netAt < 500 ? Math.sin((t - s.netAt) / 45) * (1 - (t - s.netAt) / 500) : 0);
      const sq = Math.max(0, 1 - (t - s.squashAt) / 240);
      ctx.save(); ctx.translate(BELLY.x, GROUND); ctx.scale(-K, K); ctx.translate(-BELLY0.x, -GROUND0); drawAniki(ctx, Math.sin(sq * Math.PI), wall, radius(t) / K, true, aniki); ctx.restore();
      ctx.save(); ctx.translate(BELLY.x + 48, GROUND); ctx.scale(K, K); ctx.translate(0, -GROUND0); drawZzz(ctx, wall, 0, 62); ctx.restore();
      who.ours();
      const pulling = s.drag && Math.hypot(s.pull.x, s.pull.y) >= 16;
      drawTarget(ctx, wall, s.mode === 'aim' ? (pulling ? 1 : 0.6) : s.mode === 'fly' || s.mode === 'set' ? 0.55 : 0);
      // trajectoire prévue si on lâche maintenant : elle bouge avec la respiration de Junior
      if (pulling) predict(s.pull.x, s.pull.y, t).forEach((p, i) => {
        if (i % 3) return;
        ctx.fillStyle = p.after ? '#ffd63c' : '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.after ? 4.4 : 3.4, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1; ctx.stroke();
      });
      if (s.mode === 'smash' && s.attack) drawTrail(ctx, s.attack.x, s.attack.y, b.x, b.y, COL[s.attack.zone]);
      const toss = s.mode === 'aim' ? Math.sin(wall / 330) * 1.2 : 0;
      ctx.save(); ctx.translate(b.x, b.y - toss); ctx.rotate(b.rot); volleyball(ctx, BALL_R); ctx.restore();
      if (s.attack && s.hitAt > s.servedAt) drawImpact(ctx, s.attack.x, s.attack.y, (t - s.hitAt) / 260, 13);
      if (s.mode === 'end' && s.result) drawImpact(ctx, NET.x - s.attack!.land, GROUND - 3, (t - s.landAt) / 340, 14);
      // ---- textes : hors caméra
      ctx.setTransform(ui, 0, 0, ui, 0, 0);
      s.log.slice(-10).forEach((r, i) => { ctx.beginPath(); ctx.arc(18 + i * 17, 18, 6, 0, 7); ctx.fillStyle = r === 'rate' ? '#7b8499' : COL[r]; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(); });
      s.pops = s.pops.filter((p) => t - p.t < 1150);
      for (const p of s.pops) { const k = (t - p.t) / 1150, on = p.text === 'BOING !'; popText(ctx, p.text, on ? (p.x * scale + ox) / ui : p.x, (on ? (p.y * scale + oy) / ui : p.y) - k * 24, p.col, p.size, 1 - k ** 3); }
      if (s.mode === 'aim' && !s.drag && s.shots === 0 && wall >= t0 + COUNTDOWN) popText(ctx, '👆 Tire en arrière, puis lâche pour servir', W / 2, 78, '#1f2937', 17, 0.8 + Math.sin(wall / 250) * 0.2);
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
        <span className="small muted">Fais la passe avec Junior 😁</span>
        <b>🏐 {score}</b>
      </div>
      <div className="mg-runner-area" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${VIEW.w} / ${VIEW.h}`, display: 'block', borderRadius: 16 }} />
        {phase === 'count' && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count || 'GO'}</div></div>}
        {phase === 'over' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>Fin du match !<br />🏐 {score}</div></div>}
      </div>
      <div className="small muted center">Tire en arrière et lâche pour servir sur Junior. Amène la passe dans le cadre vert, haut et près du filet : le smash tombera dans les 3 mètres (+3). Fond de terrain : +1. Dehors : 0.</div>
    </div>
  );
}
