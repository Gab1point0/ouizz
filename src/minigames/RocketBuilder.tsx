// « Evan Rocket Builder » : inspiré de Stack. Un étage de fusée glisse de gauche à droite ; on touche pour le lâcher.
// Ce qui dépasse est coupé et tombe ; l'étage suivant est donc plus étroit. Lâcher parfait = largeur gardée
// (et après 3 parfaits d'affilée, l'étage s'élargit un peu). Raté complet = fin : la coiffe se pose, les moteurs
// s'allument et la fusée construite décolle. Score = nombre d'étages.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';

const W = 360;
const H = 480;
const GROUND_Y = 430; // sol à l'écran quand la caméra est en bas
const FH = 24; // hauteur d'un étage
const BASE_W = 124;
const PERFECT = 4; // px de tolérance pour un lâcher parfait
const COUNTDOWN = 3000;
const COLORS = [
  { main: '#f4f6f9', dark: '#b8c2cf' }, // blanc
  { main: '#f4f6f9', dark: '#b8c2cf' },
  { main: '#e63946', dark: '#9d1c26' }, // rouge
  { main: '#cfd6df', dark: '#8a96a6' }, // argent
  { main: '#f4f6f9', dark: '#b8c2cf' },
  { main: '#1d5fd1', dark: '#123f8f' }, // bleu
];
const OUT = '#1b2433';
/** Vitesse de l'étage qui glisse (px/ms) selon le nombre d'étages déjà posés. */
const floorSpeed = (fl: number) => 0.14 + fl * 0.0068;

interface Floor { x: number; w: number; c: number }
interface Piece { x: number; y: number; w: number; vx: number; vy: number; rot: number; vr: number; c: number }
interface Puff { x: number; y: number; r: number; vx: number; vy: number; t: number; life: number }
interface St {
  phase: 'play' | 'launch';
  floors: Floor[]; mx: number; mw: number; dir: 1 | -1; speed: number; mc: number;
  pieces: Piece[]; puffs: Puff[]; streak: number; cam: number; pops: { text: string; t: number; col: string }[];
  endAt: number; flash: number; missed: Piece | null;
}
const fresh = (): St => ({
  phase: 'play', floors: [{ x: (W - BASE_W) / 2, w: BASE_W, c: 0 }], mx: -BASE_W, mw: BASE_W, dir: 1, speed: 0.14, mc: 1,
  pieces: [], puffs: [], streak: 0, cam: 0, pops: [], endAt: 0, flash: 0, missed: null,
});

export function RocketBuilder({ onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<St>(fresh());
  if (import.meta.env.DEV) (window as unknown as { __rocket?: { st: St; drop: () => void } }).__rocket = { st: st.current, drop: () => drop() };
  const [t0] = useState(() => Date.now());
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<'count' | 'run' | 'over'>('count');
  const done = useRef(false);
  const finishRef = useRef(() => {});
  finishRef.current = () => { if (done.current) return; done.current = true; setPhase('over'); onFinish(st.current.floors.length - 1); };

  const drop = () => {
    const s = st.current;
    if (s.phase !== 'play' || Date.now() < t0 + COUNTDOWN) return;
    const top = s.floors[s.floors.length - 1];
    const y = s.floors.length;
    const left = Math.max(s.mx, top.x), right = Math.min(s.mx + s.mw, top.x + top.w);
    const wall = Date.now();
    if (right - left <= 1) {
      // raté : l'étage tombe, et la fusée décolle
      s.missed = { x: s.mx, y: y * FH, w: s.mw, vx: s.dir * 0.05, vy: 0, rot: 0, vr: s.dir * 0.003, c: s.mc };
      s.pieces.push(s.missed);
      s.phase = 'launch'; s.endAt = wall;
      navigator.vibrate?.(200);
      return;
    }
    if (Math.abs(s.mx - top.x) <= PERFECT) {
      s.streak++;
      let w = top.w, x = top.x;
      if (s.streak >= 3) { const g = Math.min(10, BASE_W + 10 - w); w += g; x -= g / 2; } // bonus : l'étage s'élargit
      s.floors.push({ x, w, c: s.mc });
      s.flash = wall;
      s.pops.push({ text: s.streak >= 3 ? `PARFAIT ×${s.streak} !` : 'PARFAIT !', t: wall, col: '#ffd23f' });
      navigator.vibrate?.(25);
    } else {
      s.streak = 0;
      s.floors.push({ x: left, w: right - left, c: s.mc });
      // morceau coupé qui tombe
      const cutLeft = s.mx < left;
      const cx = cutLeft ? s.mx : right, cw = cutLeft ? left - s.mx : s.mx + s.mw - right;
      if (cw > 0.5) s.pieces.push({ x: cx, y: y * FH, w: cw, vx: (cutLeft ? -1 : 1) * 0.04, vy: 0, rot: 0, vr: (cutLeft ? -1 : 1) * 0.004, c: s.mc });
      navigator.vibrate?.(10);
    }
    setScore(s.floors.length - 1);
    // étage suivant : même largeur, part de l'autre côté, un peu plus vite
    const nt = s.floors[s.floors.length - 1];
    s.mw = nt.w; s.dir = s.dir === 1 ? -1 : 1;
    s.mx = s.dir === 1 ? -s.mw : W;
    s.speed = floorSpeed(s.floors.length - 1);
    s.mc = (s.mc + 1) % COLORS.length;
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); drop(); } };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  });

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = 0;
    const stars = Array.from({ length: 70 }, (_, i) => ({ x: (Math.sin(i * 91.7) * 0.5 + 0.5) * W, y: (Math.sin(i * 53.3) * 0.5 + 0.5) * H, r: 0.6 + (i % 3) * 0.5 }));

    const frame = (now: number) => {
      const s = st.current;
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      const wall = Date.now();
      if (wall >= t0 + COUNTDOWN) setPhase((p) => (p === 'count' ? 'run' : p));
      const n = s.floors.length;
      const lt = s.phase === 'launch' ? wall - s.endAt : 0; // temps depuis la fin
      // ---- logique
      if (s.phase === 'play' && wall >= t0 + COUNTDOWN) {
        // pas de limite de temps, mais ça accélère : à chaque étage, et en plus après 1 min 15 (≈ ×3 vers 2 min)
        const playT = wall - t0 - COUNTDOWN;
        const rush = 1 + 2 * Math.min(1.5, Math.max(0, (playT - 75000) / 45000)) ** 2;
        s.mx += s.dir * s.speed * rush * dt;
        // va-et-vient d'un bord à l'autre
        if (s.dir === 1 && s.mx > W - s.mw * 0.15) s.dir = -1;
        if (s.dir === -1 && s.mx < -s.mw * 0.85) s.dir = 1;
      }
      for (const p of s.pieces) { p.vy -= 0.0016 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.rot += p.vr * dt; }
      s.pieces = s.pieces.filter((p) => p.y > -300);
      // lancement : 0-700 coiffe, 700-1800 allumage, 1800+ décollage
      const lift = lt > 1800 ? 0.000055 * (lt - 1800) ** 2 : 0; // hauteur gagnée par la fusée (px monde), décollage progressif
      if (s.phase === 'launch' && lt > 700) {
        const base = s.floors[0];
        for (let k = 0; k < 3; k++) s.puffs.push({ x: base.x + base.w * (0.3 + Math.random() * 0.4), y: lift - 14, r: 6 + Math.random() * 8, vx: (Math.random() - 0.5) * 0.16, vy: -0.015 - Math.random() * 0.04, t: wall, life: 1300 + Math.random() * 1200 });
      }
      for (const p of s.puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.995; }
      s.puffs = s.puffs.filter((p) => wall - p.t < p.life);
      if (s.phase === 'launch' && lt > 6600) finishRef.current();
      // caméra : suit le haut de la fusée ; au lancement, dézoome pour la voir en entier
      const towerH = (n + 1.5) * FH;
      const zoomT = s.phase === 'launch' ? Math.min(1, Math.max(0, (lt - 200) / 900)) : 0;
      const fitZoom = Math.min(1, (H - 110) / (towerH + 40));
      const zoom = 1 + (fitZoom - 1) * zoomT;
      // au décollage : la caméra suit la fusée (nuages puis espace), puis la laisse filer vers le haut
      const follow = lt > 1800 ? Math.min(lift, 0.000055 * 3400 ** 2) * 0.82 * zoom : 0;
      const camTarget = s.phase === 'play' ? Math.max(0, n * FH - 240) : (1 - zoomT) * Math.max(0, n * FH - 240) + follow;
      s.cam += (camTarget - s.cam) * Math.min(1, dt / 160);
      // ---- dessin
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const altitude = s.cam / zoom;
      const space = Math.min(1, altitude / 1400);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, mix('#6ec3ff', '#05061a', space)); sky.addColorStop(1, mix('#d8f1ff', '#1b1d4a', space));
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      if (space > 0.15) { ctx.fillStyle = `rgba(255,255,255,${(space - 0.15) * 1.1})`; for (const st2 of stars) { ctx.beginPath(); ctx.arc(st2.x, (st2.y + altitude * 0.05) % H, st2.r, 0, 7); ctx.fill(); } }
      // nuages qui défilent avec la hauteur
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - space)})`;
      for (let i = 0; i < 6; i++) { const cy = ((i * 170 + altitude * 0.5) % (H + 200)) - 100, cx = (i * 97) % W; for (const [dx, r] of [[0, 18], [18, 22], [38, 16]]) { ctx.beginPath(); ctx.arc(cx + dx, cy, r, 0, 7); ctx.fill(); } }
      shake(ctx, s.phase === 'launch' && lt > 700 && lt < 2600 ? Math.min(1, (lt - 700) / 600) * 2.2 : 0);
      // repère monde → écran (avec zoom autour du bas de l'écran)
      ctx.save();
      ctx.translate(W / 2, GROUND_Y); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -GROUND_Y + s.cam);
      const sy = (wy: number) => GROUND_Y - wy; // monde (y vers le haut) → écran
      drawPad(ctx, sy(0));
      // fumée derrière la fusée
      for (const p of s.puffs) { const k = (wall - p.t) / p.life; ctx.fillStyle = `rgba(235,235,240,${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, sy(p.y), p.r * (1 + k * 2.2), 0, 7); ctx.fill(); }
      // fusée (soulevée pendant le décollage)
      ctx.save(); ctx.translate(0, -lift);
      if (s.phase === 'launch' && lt > 700) drawFlame(ctx, s.floors[0], sy(0), wall, Math.min(1, (lt - 700) / 500) * (lt > 1800 ? 1.4 : 0.8));
      s.floors.forEach((f, i) => drawFloor(ctx, f, sy((i + 1) * FH), i, i === n - 1 && wall - s.flash < 260));
      // coiffe : descend puis se pose sur le dernier étage
      if (s.phase === 'launch') {
        const top = s.floors[n - 1];
        const k = Math.min(1, lt / 650);
        const ease = 1 - (1 - k) ** 3;
        drawNose(ctx, top, sy(n * FH) - (1 - ease) * 220);
      }
      ctx.restore();
      // étage qui glisse
      if (s.phase === 'play') drawFloor(ctx, { x: s.mx, w: s.mw, c: s.mc }, sy((n + 1) * FH), n, false);
      // morceaux coupés qui tombent
      for (const p of s.pieces) { ctx.save(); ctx.translate(p.x + p.w / 2, sy(p.y) - FH / 2); ctx.rotate(p.rot); drawFloor(ctx, { x: -p.w / 2, w: p.w, c: p.c }, FH / 2, 1, false); ctx.restore(); }
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // messages
      s.pops = s.pops.filter((p) => wall - p.t < 900);
      for (const p of s.pops) { const k = (wall - p.t) / 900; pop(ctx, p.text, W / 2, 120 - k * 30, p.col, 22, 1 - k * k); }
      if (s.phase === 'launch' && lt > 2400) pop(ctx, `🚀 ${n - 1} étage${n - 1 > 1 ? 's' : ''} !`, W / 2, 70, '#ffffff', 26, Math.min(1, (lt - 2400) / 400));
      if (s.phase === 'play' && n === 1 && wall >= t0 + COUNTDOWN) pop(ctx, '👆 Touche pour poser l’étage', W / 2, 90, '#1b2433', 15, 0.85);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t0]);

  const [, force] = useState(0);
  useEffect(() => { if (phase !== 'count') return; const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, [phase]);
  const count = Math.max(0, Math.ceil((t0 + COUNTDOWN - Date.now()) / 1000));

  return (
    <div className="mg-runner">
      <div className="mg-runner-top">
        <span className="small muted">Touche au bon moment !</span>
        <b>🚀 {score} étage{score > 1 ? 's' : ''}</b>
      </div>
      <div className="mg-runner-area" onPointerDown={(e) => { e.preventDefault(); drop(); }}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {phase === 'count' && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count || 'GO'}</div></div>}
        {phase === 'over' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>Décollage réussi !<br />🚀 {score} étage{score > 1 ? 's' : ''}</div></div>}
      </div>
      <div className="small muted center">Touche l’écran pour poser l’étage qui glisse. Ce qui dépasse est coupé : vise juste ! 3 « parfait » d’affilée élargissent la fusée.</div>
    </div>
  );
}

// ---------------------------------------------------------------- dessins
type C = CanvasRenderingContext2D;
function mix(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
}
function shake(c: C, amp: number) { if (amp > 0) c.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2); }
function pop(c: C, text: string, x: number, y: number, col: string, size: number, alpha: number) {
  c.save(); c.globalAlpha = Math.max(0, alpha); c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 5; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y); c.restore();
}

/** Un étage de fusée : cylindre (dégradé horizontal), rivets, hublot de temps en temps ; l'étage 0 = moteurs + ailerons. */
function drawFloor(c: C, f: Floor, bottomY: number, index: number, flash: boolean) {
  const col = COLORS[f.c % COLORS.length];
  const y = bottomY - FH;
  c.save();
  c.lineJoin = 'round';
  if (index === 0) {
    // ailerons
    for (const side of [-1, 1]) {
      const bx = side < 0 ? f.x : f.x + f.w;
      c.beginPath(); c.moveTo(bx, y + 2); c.lineTo(bx + side * 22, bottomY + 6); c.lineTo(bx + side * 22, bottomY + 12); c.lineTo(bx, bottomY); c.closePath();
      c.fillStyle = '#e63946'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    }
    // tuyères
    for (const k of [0.3, 0.7]) { const cx = f.x + f.w * k; c.beginPath(); c.moveTo(cx - 9, bottomY); c.lineTo(cx + 9, bottomY); c.lineTo(cx + 12, bottomY + 9); c.lineTo(cx - 12, bottomY + 9); c.closePath(); c.fillStyle = '#4b5563'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke(); }
  }
  const g = c.createLinearGradient(f.x, 0, f.x + f.w, 0);
  g.addColorStop(0, col.dark); g.addColorStop(0.35, col.main); g.addColorStop(0.55, col.main); g.addColorStop(1, col.dark);
  c.beginPath(); c.rect(f.x, y, f.w, FH);
  c.fillStyle = index === 0 ? '#2b3445' : g; c.fill();
  c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
  // reflet vertical
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(f.x + f.w * 0.22, y + 2, Math.max(1, f.w * 0.06), FH - 4);
  // rivets
  c.fillStyle = 'rgba(30,40,55,.45)';
  for (let x = f.x + 6; x < f.x + f.w - 4; x += 10) { c.beginPath(); c.arc(x, y + 3.5, 1, 0, 7); c.fill(); }
  // hublot ou inscription
  if (index > 0 && index % 4 === 2 && f.w > 34) {
    const cx = f.x + f.w / 2;
    c.beginPath(); c.arc(cx, y + FH / 2, 8, 0, 7); c.fillStyle = '#cfd6df'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.arc(cx, y + FH / 2, 5.5, 0, 7); c.fillStyle = '#5ec2ff'; c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(cx - 2, y + FH / 2 - 2, 1.8, 0, 7); c.fill();
  }
  if (index === 0) {
    c.fillStyle = '#ffd23f'; c.textAlign = 'center'; c.textBaseline = 'middle';
    let size = 11;
    c.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    while (size > 6 && c.measureText("EVAN'S ROCKET").width > f.w - 10) { size -= 0.5; c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; }
    c.fillText("EVAN'S ROCKET", f.x + f.w / 2, y + FH / 2 + 1);
  }
  if (flash) { c.fillStyle = 'rgba(255,240,150,.6)'; c.fillRect(f.x - 3, y - 3, f.w + 6, FH + 6); }
  c.restore();
}

/** Coiffe (pointe) posée sur le dernier étage. */
function drawNose(c: C, top: Floor, baseY: number) {
  const h = Math.max(30, top.w * 0.9);
  c.save(); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(top.x, baseY); c.quadraticCurveTo(top.x + top.w * 0.08, baseY - h * 0.75, top.x + top.w / 2, baseY - h);
  c.quadraticCurveTo(top.x + top.w * 0.92, baseY - h * 0.75, top.x + top.w, baseY); c.closePath();
  const g = c.createLinearGradient(top.x, 0, top.x + top.w, 0); g.addColorStop(0, '#9d1c26'); g.addColorStop(0.4, '#ff5a67'); g.addColorStop(1, '#9d1c26');
  c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(top.x + top.w * 0.35, baseY - h * 0.45, top.w * 0.05, h * 0.2, 0.2, 0, 7); c.fill();
  c.restore();
}

/** Flammes sous les tuyères. */
function drawFlame(c: C, base: Floor, groundY: number, t: number, power: number) {
  for (const k of [0.3, 0.7]) {
    const cx = base.x + base.w * k;
    const len = (26 + Math.sin(t / 40 + k * 9) * 6) * power * 1.6;
    const y0 = groundY + 9;
    const g = c.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.3, 'rgba(255,210,60,.95)'); g.addColorStop(0.7, 'rgba(255,110,30,.75)'); g.addColorStop(1, 'rgba(255,60,20,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(cx - 11, y0); c.quadraticCurveTo(cx - 8, y0 + len * 0.6, cx, y0 + len); c.quadraticCurveTo(cx + 8, y0 + len * 0.6, cx + 11, y0); c.closePath(); c.fill();
  }
}

/** Pas de tir : dalle de béton, tour de lancement en treillis, petit panneau. */
function drawPad(c: C, groundY: number) {
  c.fillStyle = '#6b8f4e'; c.fillRect(-400, groundY, W + 800, 400);
  c.fillStyle = '#9aa3ad'; c.fillRect(W / 2 - 110, groundY, 220, 12);
  c.strokeStyle = OUT; c.lineWidth = 2; c.strokeRect(W / 2 - 110, groundY, 220, 12);
  c.fillStyle = '#7b848f'; c.fillRect(W / 2 - 110, groundY + 12, 220, 30);
  // tour de lancement (treillis), à droite
  const tx = W / 2 + 92, top = groundY - 230;
  c.strokeStyle = '#c0392b'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(tx, groundY); c.lineTo(tx, top); c.moveTo(tx + 18, groundY); c.lineTo(tx + 18, top); c.stroke();
  c.lineWidth = 1.6;
  for (let y = groundY; y > top; y -= 18) { c.beginPath(); c.moveTo(tx, y); c.lineTo(tx + 18, y - 18); c.moveTo(tx + 18, y); c.lineTo(tx, y - 18); c.stroke(); }
  c.fillStyle = '#1b2433'; c.font = '900 9px "Arial Black", Arial, sans-serif'; c.textAlign = 'center';
  c.fillText('EVAN SPACE', W / 2, groundY + 30);
}
