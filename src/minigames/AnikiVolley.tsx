// « Junior : le roi de la récep » : on sert depuis notre côté ; la balle rebondit sur Junior (le ventre d'Aniki, qui dort de l'autre côté du filet),
// ce qui fait une passe à l'attaquant. Plus la passe est haute et près du filet, plus il smatche court dans notre terrain :
// dans les 3 mètres = 3 points, fond de terrain = 1 point, dehors = 0. Règles dans volleyPhysics.ts, dessins dans volleyArt.ts.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { BALL_R, BELLY, CAM, GROUND, H, K, MAX_PULL, NET, POINTS, PULL_WIDTH, SERVE, START, TICK, VIEW, W, framing, glide, leftOf, plan, predict, radius, serve, step, wanted, type Attack, type Ball, type Miss, type Shot, type Zone } from './volleyPhysics';
import { COL, drawImpact, drawNet, drawPlayer, drawTarget, drawTrail, flashZone, KITS, makeGym, mix, POSES, run, type Mood, type Pose } from './volleyArt';
import { BELLY as BELLY0, GROUND as GROUND0 } from './anikiPhysics';
import { cacheAniki, drawAniki, drawZzz, volleyball } from './anikiBody';
import { drawBoom, drawComet, drawCrater, drawFlashes, drawTension, makeFx, sndBoom, sndMega } from './volleyBoom';
import { popText } from './anikiArt';
import { readyAudio, tone, wakeAudio, whoosh } from './goastArt';
import { COUNTDOWN } from './countdown';

const SAFETY = 700, SPEED = 0.85; // vitesse du smash (px/ms)
const freezeOf = (a: Attack) => (a.zone === '3m' ? 230 : 110); // arrêt sur image à la frappe (ms), plus long quand ça va faire mal
const speedOf = (a: Attack) => (a.zone === '3m' ? SPEED * 1.35 : SPEED);
const MISS: Record<Miss | 'sans', string> = { sans: 'Pas touché Junior : pas de passe !', filet: 'Dans le filet !', repasse: 'La passe repasse le filet !', basse: 'Passe trop basse !', loin: 'Passe trop loin du filet !' };
const HIT: Record<Zone, string> = { '3m': 'DANS LES 3 MÈTRES ! +3', fond: 'FOND DE TERRAIN +1', dehors: 'DEHORS !' };

interface Pop { text: string; x: number; y: number; t: number; col: string; size: number; world?: boolean; slam?: boolean }
interface St {
  clock: number; acc: number; mode: 'aim' | 'fly' | 'set' | 'smash' | 'end'; ball: Ball; drag: { x: number; y: number } | null; pull: { x: number; y: number };
  servedAt: number; setAt: number; steps: number; attack: Attack | null; hitAt: number; landAt: number; endAt: number; result: Zone | null;
  squashAt: number; netAt: number; score: number; shots: number; log: (Zone | 'rate')[]; pops: Pop[]; over: boolean; cam: { w: number; v: number }; shot: Shot;
}
const rest = (): Ball => ({ x: SERVE.x, y: SERVE.y, vx: 0, vy: 0, rot: 0 });
const NEVER = -1e6;
const fresh = (): St => ({ clock: 0, acc: 0, mode: 'aim', ball: rest(), drag: null, pull: { x: 0, y: 0 }, servedAt: NEVER, setAt: NEVER, steps: 0, attack: null, hitAt: NEVER, landAt: NEVER, endAt: NEVER, result: null, squashAt: NEVER, netAt: NEVER, score: 0, shots: 0, log: [], pops: [], over: false, cam: { w: VIEW.w, v: 0 }, shot: { play: W, hit: W, at: Infinity } });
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
    s.ball = serve(s.pull.x, s.pull.y); s.shot = framing(s.ball, s.clock, s.cam);
    s.mode = 'fly'; s.servedAt = s.clock; s.attack = null; s.result = null; s.shots++;
    sound('service'); navigator.vibrate?.(15);
  };

  useEffect(() => {
    const cv = canvas.current, ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    // dpr = pixels par unité, vue large ; ui = la même chose pour les textes, dessinés comme sur un écran de W de large
    const dpr = (Math.min(2, window.devicePixelRatio || 1) * 414) / VIEW.w;
    cv.width = Math.round(VIEW.w * dpr); cv.height = Math.round(VIEW.h * dpr);
    const ui = cv.width / W;
    const gym = makeGym(dpr), gymNear = makeGym(dpr * 1.7), aniki = cacheAniki(dpr * K * 1.8, true), fx = makeFx();
    let raf = 0, last = 0;
    const pop = (s: St, text: string, x: number, y: number, col: string, size: number, kind: { world?: boolean; slam?: boolean } = {}) => s.pops.push({ text, x, y, t: s.clock, col, size, ...kind });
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
          pop(s, 'BOING !', BELLY.x + 34, BELLY.y - 62, '#e63946', 17, { world: true });
          const p = plan(b, s.clock);
          if (typeof p === 'string') end(s, null, p); else { s.attack = p; s.mode = 'set'; }
        } else if (ev.net) end(s, null, 'filet');
        else if (ev.floor || b.x > W + 30) end(s, null, 'sans');
      } else if (s.mode === 'set') {
        step(b, t); s.steps++;
        if (s.steps >= s.attack!.after) { s.mode = 'smash'; s.hitAt = s.clock; b.x = s.attack!.x; b.y = s.attack!.y; if (s.attack!.zone === '3m') sndMega(freezeOf(s.attack!) / 1000); else sound('smash'); navigator.vibrate?.([25, 20, 40]); }
      } else if (s.mode === 'smash') {
        const a = s.attack!, x1 = NET.x - a.land, y1 = GROUND - BALL_R, d = Math.hypot(a.x - x1, a.y - y1), k = Math.max(0, s.clock - s.hitAt - freezeOf(a)) * speedOf(a) / d;
        b.x = a.x + (x1 - a.x) * Math.min(1, k); b.y = a.y + (y1 - a.y) * Math.min(1, k); b.rot -= 0.5;
        if (k >= 1) {
          const mega = a.zone === '3m';
          s.landAt = s.clock; b.vx = mega ? -0.34 : -0.3; b.vy = mega ? -0.92 : -0.5; end(s, a.zone); if (mega) { sndBoom(); pop(s, 'BOUM !', x1 + 4, GROUND - 128, '#ff5a1f', 32, { world: true, slam: true }); } else sound('sol');
          const pts = POINTS[a.zone];
          if (pts) { s.score += pts; setScore(s.score); if (!mega) sound('point'); navigator.vibrate?.(mega ? [120, 40, 90, 40, 60] : [30, 40, 30]); } else sound('rate');
          pop(s, HIT[a.zone], W / 2, mega ? 60 : 84, a.zone === '3m' ? '#118a4c' : a.zone === 'fond' ? '#b87400' : '#d62828', a.zone === '3m' ? 30 : 22, { slam: mega });
        }
      } else if (s.mode === 'end') {
        const ev = step(b, t); if (ev.net) s.netAt = s.clock;
        if (s.clock - s.endAt > (s.result === '3m' ? 1350 : s.result ? 1050 : 1000)) { s.mode = 'aim'; s.ball = rest(); }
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
          const v = Math.max(0, t - s.hitAt - freezeOf(a)); x = tx; h = Math.max(0, top - 0.00095 * v * v); pose = mix(POSES.smash, POSES.suite, v / 130); mood = 'effort';
          if (s.mode === 'end' && h <= 0) { const w = t - s.endAt; mood = s.result === 'dehors' ? 'surpris' : 'content'; pose = mix(POSES.suite, s.result === 'dehors' ? POSES.zut : POSES.joie, w / 160); if (s.result === '3m') h = Math.abs(Math.sin(w / 130)) * 15 * ease(w / 200); }
        }
      } else if (s.mode === 'end' && s.setAt > s.servedAt) { const k = ease((t - s.setAt) / 500); x = START - 60 * k; pose = k < 1 ? run(t / 62) : POSES.zut; mood = 'surpris'; }
      else if (s.mode === 'aim' && s.shots && t - s.endAt < 1700) { const k = (t - s.endAt - 1000) / 600, from = a ? a.x + 13 : s.setAt > s.servedAt ? START - 60 : START; if (k < 1 && from !== START) { x = from + (START - from) * ease(k); dir = 1; pose = run(t / 75); } }
      // libéro (chez nous) : il plonge… trop tard
      const lx = NET.x - 112; let px = lx, ph = 0, lp: Pose = breath(POSES.attente), lm: Mood = 'normal', ld: 1 | -1 = 1;
      if ((s.mode === 'smash' || s.mode === 'end') && a && t - s.hitAt > freezeOf(a) + 40) {
        const w = t - s.hitAt - freezeOf(a) - 40;
        if (a.zone === 'dehors') { lm = s.mode === 'end' ? 'content' : 'surpris'; lp = s.mode === 'end' ? mix(POSES.debout, POSES.joie, (t - s.landAt) / 200) : POSES.debout; ld = -1; }
        else { const goal = NET.x - a.land; ld = goal > lx ? 1 : -1; px = lx + (goal - lx - ld * 52) * ease(w / 330); lp = mix(POSES.attente, POSES.plonge, w / 230); lm = 'surpris';
          // soufflé par l'explosion
          if (s.mode === 'end' && a.zone === '3m') { const u = t - s.landAt, k = Math.min(1, u / 620); ld = 1; px = goal - 36 - 14 * k; ph = 62 * Math.sin(k * Math.PI); lp = k < 1 ? mix(POSES.saut, POSES.joie, k) : mix(POSES.joie, POSES.zut, (u - 620) / 160); } }
      }
      // serveur (nous)
      const pw = s.mode === 'aim' && s.drag ? Math.min(1, Math.hypot(s.pull.x, s.pull.y) / MAX_PULL) : 0, since = t - s.servedAt;
      let sp: Pose = s.mode === 'aim' ? mix(breath(POSES.vise), POSES.arme, pw * 1.2) : since < 150 ? mix(POSES.arme, POSES.frappe, since / 60) : mix(POSES.frappe, breath(POSES.debout), (since - 150) / 260), sm: Mood = pw ? 'effort' : 'normal';
      if (s.mode === 'end' && s.result === 'dehors') { sp = mix(POSES.debout, POSES.attente, (t - s.endAt) / 90); sm = 'surpris'; }
      return { attacker: () => drawPlayer(ctx, x, h, dir, pose, KITS.attaquant, mood), ours: () => { drawPlayer(ctx, px, ph, ld, lp, KITS.libero, lm); drawPlayer(ctx, SERVE.x - 14, 0, 1, sp, KITS.serveur, sm); } };
    };

    const frame = (now: number) => {
      const s = st.current, dt = last ? Math.min(40, now - last) : 16, wall = Date.now();
      last = now;
      if (wall >= endsAt - SAFETY && !s.over) finishRef.current();
      if (wall >= t0 + COUNTDOWN && !s.over) setPhase((p) => (p === 'count' ? 'run' : p));
      const slow = s.result === '3m' && s.mode === 'end' && s.clock - s.landAt < 55 ? 0.35 : 1; // l'impact dure un instant de plus
      if (!s.over) { s.acc += dt * slow; while (s.acc >= TICK) { s.acc -= TICK; tick(s); } }
      const t = s.clock, b = s.ball;
      // caméra : un seul aller-retour par lancer. Large pour viser, elle glisse au service vers le cadrage de l'échange, n'en bouge plus, puis revient après le résultat.
      // Le coin en bas à droite reste fixe : seule la marge de gauche apparaît ou disparaît.
      const aim = s.mode === 'aim' || (s.mode === 'end' && t - s.endAt > (s.result === '3m' ? 850 : 600));
      glide(s.cam, aim ? VIEW.w : wanted(s.shot, t), dt, aim ? CAM.back : CAM.go);
      const z = VIEW.w / s.cam.w, scale = dpr * z, a = s.attack;
      const mega = a?.zone === '3m' && s.hitAt > s.servedAt, since = mega && s.landAt > s.hitAt ? t - s.landAt : -1; // temps depuis l'explosion
      const jolt = since < 0 && s.landAt > 0 && t - s.landAt < 220 && s.result !== 'dehors' ? (1 - (t - s.landAt) / 220) * 4 * Math.sin(t / 14) : 0;
      const quake = since >= 0 && since < 520 ? (1 - since / 520) ** 2 * 11 : 0;
      const ox = -leftOf(s.cam.w) * scale + dpr * quake * Math.sin(t / 11), oy = cv.height - H * scale + dpr * (jolt + quake * Math.cos(t / 9));
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      // ---- dessin
      if (z === 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); if (jolt) ctx.drawImage(gym, 0, 0); ctx.drawImage(gym, 0, Math.round(dpr * jolt)); ctx.setTransform(scale, 0, 0, scale, ox, oy); } // pile sur les pixels : bien plus rapide
      else ctx.drawImage(gymNear, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      if (mega && since < 900) drawTension(ctx, b.x, b.y, since < 0 ? Math.min(1, (t - s.hitAt) / 110) : 1 - since / 160, t);
      if (since >= 0) { drawFlashes(ctx, fx, since, s.shots); drawCrater(ctx, NET.x - a!.land, s.mode === 'end' ? 1 : 1 - (t - s.endAt - 1350) / 900, s.shots); }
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
      if (s.mode === 'smash' && a) {
        const u = t - s.hitAt - freezeOf(a);
        if (mega) drawComet(ctx, fx, b.x, b.y, Math.atan2(GROUND - BALL_R - a.y, NET.x - a.land - a.x), 0.55 + 0.75 * Math.min(1, (t - s.hitAt) / 200), u > 0 ? 22 + Math.min(120, u * 1.1) : 20, wall);
        else drawTrail(ctx, a.x, a.y, b.x, b.y, COL[a.zone]);
      }
      if (since >= 0) drawBoom(ctx, fx, NET.x - a!.land, since, s.shots);
      const toss = s.mode === 'aim' ? Math.sin(wall / 330) * 1.2 : 0;
      ctx.save(); ctx.translate(b.x, b.y - toss); ctx.rotate(b.rot); volleyball(ctx, BALL_R); ctx.restore();
      if (s.attack && s.hitAt > s.servedAt) drawImpact(ctx, s.attack.x, s.attack.y, (t - s.hitAt) / 260, 13);
      if (s.mode === 'end' && s.result && !mega) drawImpact(ctx, NET.x - s.attack!.land, GROUND - 3, (t - s.landAt) / 340, 14);
      // ---- textes : hors caméra
      ctx.setTransform(ui, 0, 0, ui, 0, 0);
      s.log.slice(-10).forEach((r, i) => { ctx.beginPath(); ctx.arc(18 + i * 17, 18, 6, 0, 7); ctx.fillStyle = r === 'rate' ? '#7b8499' : COL[r]; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(); });
      s.pops = s.pops.filter((p) => t - p.t < 1150);
      for (const p of s.pops) { const k = (t - p.t) / (p.world && p.slam ? 700 : 1150), on = p.world, slam = p.slam ? 1 + (on ? 0.9 : 0.16) * Math.max(0, 1 - (t - p.t) / 130) ** 2 : 1; if (k >= 1) continue; popText(ctx, p.text, on ? (p.x * scale + ox) / ui : p.x, (on ? (p.y * scale + oy) / ui : p.y) - k * (p.slam ? 6 : 24), p.col, p.size * slam, 1 - k ** (p.slam ? 6 : 3)); }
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
