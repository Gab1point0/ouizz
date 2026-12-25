// « Cul sec, Paillou ! » : Paillou vide un maximum de verres en une minute. On glisse le doigt vers le haut pour pencher
// le verre (zone verte = ça coule bien, rouge = ça déborde) et on lâche le rot au bon moment avec le bouton-jauge.
// Règles et points : paillouRules.ts (testé). Dessins et sons : paillouArt.ts.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { COUNTDOWN } from './countdown';
import { wakeAudio } from './goastArt';
import { BURP_MIN, FULL, MAX_TILT, PaillouSim, RANGE, SICK_LOSS, SWAP, type Ev, type Glass, type P } from './paillouRules';
import { CX, H, W, clamp, drawDial, drawEmpties, drawGlass, drawHoldingArm, drawNeon, drawPaillou, ease, gripOf, mouthAt, paintBar, restAt, sndBurp, sndEmpty, sndFinal, sndGulp, sndRip, sndSick, sndSpill, startOompah, txt, type Pose } from './paillouArt';

const STEP = 1 / 120;
const SAFETY = 700;
/** À la fin du temps, Paillou fête son score ; il part quand c'est fini. */
const FINALE = 3600;
const TEAR = 3.2; // litres : le maillot craque
const rankOf = (l: number) => (l >= 7 ? 'LÉGENDE DU COMPTOIR' : l >= 5 ? 'ROI DE LA PINTE' : l >= 3 ? 'PILIER DE BAR' : l >= 1.5 ? 'BON CLIENT' : 'BUVEUR DE GRENADINE');
const burpText = (g: number) => (g > 0.9 ? 'ROT LÉGENDAIRE !' : g > 0.7 ? 'BUUUUURP !' : g > 0.5 ? 'Burp !' : 'burp…');
const litres = (l: number) => `${l.toFixed(1).replace('.', ',')} L`;

interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; col: string; g: number }
interface Pop { text: string; x: number; y: number; size: number; col: string; t: number; life: number }
interface Fx { drops: Drop[]; pops: Pop[]; empties: Glass[]; shake: number; jolt: number; jig: number; jigV: number; wet: number; raise: number; out: Glass | null; burpG: number; torn: boolean; lastSpill: number; finaleAt: number }

export function PaillouGame({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), gauge = useRef<HTMLElement>(null), button = useRef<HTMLButtonElement>(null);
  const [t0] = useState(() => Date.now());
  const [sim] = useState(() => new PaillouSim());
  const fx = useRef<Fx>({ drops: [], pops: [], empties: [], shake: 0, jolt: 0, jig: 0, jigV: 0, wet: 0, raise: 0, out: null, burpG: 0, torn: false, lastSpill: 0, finaleAt: 0 });
  const [hud, setHud] = useState({ score: 0, l: '0,0 L', streak: 0, finale: false });
  const sent = useRef(false);
  const finger = useRef<number | null>(null);
  const keys = useRef({ up: false, y: 0.9 });
  const startAt = t0 + COUNTDOWN;
  const stopAt = endsAt - SAFETY;
  const drinkEnd = stopAt - FINALE;
  const playing = () => Date.now() >= startAt && !fx.current.finaleAt;

  const pop = (text: string, x: number, y: number, size: number, col: string, life = 1.1) => { fx.current.pops.push({ text, x, y, size, col, t: 0, life }); };
  const spray = (n: number, x: number, y: number, vx: number, vy: number, spread: number, cols: string[], g = 700) => {
    const d = fx.current.drops; if (d.length > 260) return;
    for (let i = 0; i < n; i++) d.push({ x, y, vx: vx + (Math.random() - 0.5) * spread, vy: vy + (Math.random() - 0.5) * spread, r: 2 + Math.random() * 3.5, t: 0, life: 0.5 + Math.random() * 0.7, col: cols[i % cols.length], g });
  };
  const react = (e: Ev, mouth: P) => {
    const f = fx.current, beer = [sim.glass.beer, '#fff8e6', sim.glass.beer];
    if (e.t === 'gulp') { sndGulp(e.k); f.jigV += 26; }
    else if (e.t === 'spill') { spray(3 + Math.round(e.k * 3), mouth[0] - 4, mouth[1] + 6, -30, 30, 130, beer); f.wet = Math.min(1, f.wet + 0.035); if (Date.now() - f.lastSpill > 170) { f.lastSpill = Date.now(); sndSpill(); } }
    else if (e.t === 'surge') { pop('GLOUPS !', mouth[0] + 60, mouth[1] - 60, 24, '#9fe3ff', 0.9); f.shake = Math.max(f.shake, 0.35); }
    else if (e.t === 'early') pop('Pas encore…', CX, 118, 19, '#e8dccb', 0.7);
    else if (e.t === 'serve') { if (e.glass.id === 'botte' || e.glass.id === 'fut' || e.glass.id === 'masse') pop(e.glass.name, 200, 92, 30, '#ffe15a', 1.3); }
    else if (e.t === 'empty') {
      f.out = e.glass; f.empties.push(e.glass); f.jigV += 120; sndEmpty(e.clean, e.streak); navigator.vibrate?.(30);
      if (e.clean) pop(`CUL SEC ! +${e.pts}`, 188, 128, 27, '#7dff9b', 1.25); else pop('Verre vide', 188, 128, 19, '#fff', 0.8);
      if (e.clean && e.streak > 1) pop(`Série ×${e.streak}`, 188, 156, 18, '#ffe15a', 1.25);
    } else if (e.t === 'burp') {
      f.burpG = e.gas; f.shake = 0.25 + e.gas * 0.9; f.jolt = 0.3 + e.gas * 0.9; f.jigV -= 160 + e.gas * 260; sndBurp(e.gas); navigator.vibrate?.(60 + e.gas * 200);
      pop(burpText(e.gas), 196, 104, 20 + e.gas * 14, '#ffe15a', 1.3); pop(`+${e.pts}`, 252, 146, 25, '#7dff9b', 1.3);
      spray(Math.round(6 + e.gas * 14), mouth[0] + 4, mouth[1], 170, -20, 180, ['#fff8e6', '#d8f59a'], 200);
    } else if (e.t === 'sick') { f.shake = 0.8; f.wet = 1; sndSick(); navigator.vibrate?.([80, 60, 200]); pop('TROP TARD !', 180, 100, 32, '#ff6b5e', 1.6); pop(`−${SICK_LOSS}`, 250, 142, 26, '#ff6b5e', 1.6); }
  };
  const burp = () => { wakeAudio(); if (playing()) sim.burp(); };
  const burpRef = useRef(burp); burpRef.current = burp;

  // le temps est vérifié avec setInterval : requestAnimationFrame est suspendu en arrière-plan
  const tick = () => {
    const now = Date.now(), f = fx.current;
    if (!f.finaleAt && now >= drinkEnd) { f.finaleAt = now; sim.release(); finger.current = null; f.pops = []; sndFinal(); setHud((h) => ({ ...h, finale: true })); }
    if (now >= stopAt && !sent.current) { sent.current = true; onFinish(sim.score); }
  };
  const tickRef = useRef(tick); tickRef.current = tick;
  useEffect(() => { const id = setInterval(() => tickRef.current(), 100); return () => clearInterval(id); }, []);
  useEffect(() => startOompah(() => { const now = Date.now(); return now < t0 + 400 || fx.current.finaleAt ? 0 : now > drinkEnd - 15000 ? 1.35 : 1; }), [t0, drinkEnd]);
  useEffect(() => {
    // clavier (aperçu sur ordinateur) : ↑ maintenue pour pencher, espace pour roter
    const on = (e: KeyboardEvent) => {
      const down = e.type === 'keydown';
      if (e.key === 'ArrowUp') { e.preventDefault(); wakeAudio(); keys.current.up = down; if (down && !e.repeat) { keys.current.y = 0.9 - (Math.max(0, sim.need - 2) / MAX_TILT) * RANGE; sim.press(0.9); } if (!down) sim.release(); }
      else if (e.key === ' ' && down) { e.preventDefault(); if (!e.repeat) burpRef.current(); }
    };
    window.addEventListener('keydown', on); window.addEventListener('keyup', on);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); };
  }, [sim]);

  if (import.meta.env.DEV) (window as unknown as { __paillou?: unknown }).__paillou = { sim, fx: fx.current, RANGE, MAX_TILT };

  // ---------- doigt ----------
  const yOf = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return (e.clientY - r.top) / r.height; };
  const down = (e: React.PointerEvent) => { e.preventDefault(); wakeAudio(); if (finger.current !== null || !playing()) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* rien */ } sim.press(yOf(e)); };
  const move = (e: React.PointerEvent) => { if (finger.current === e.pointerId) sim.drag(yOf(e)); };
  const up = (e: React.PointerEvent) => { if (finger.current === e.pointerId) { finger.current = null; sim.release(); } };

  // ---------- rendu ----------
  useEffect(() => {
    const cv = canvas.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
    const bc = bg.getContext('2d')!; bc.scale(dpr, dpr); paintBar(bc);
    let raf = 0, last = 0, acc = 0, shown = '';
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
      const f = fx.current, wall = Date.now(), fin = f.finaleAt ? (wall - f.finaleAt) / 1000 : -1, live = wall >= startAt && fin < 0;
      if (live) {
        if (keys.current.up) { const g = keys.current; g.y -= dt * 0.17; if (sim.phase === 'swap') g.y = 0.9; sim.drag(g.y); }
        acc += dt; while (acc >= STEP) { sim.step(STEP); acc -= STEP; }
      }
      const g = sim.glass, drinking = live && sim.phase === 'drink' && (sim.pressed || sim.tilt > 3);
      f.raise += ((drinking ? 1 : 0) - f.raise) * Math.min(1, dt * 16);
      f.shake = Math.max(0, f.shake - dt * 1.3); f.jolt = Math.max(0, f.jolt - dt * 1.1); f.wet = Math.max(0, f.wet - dt * 0.02);
      f.jigV += (-f.jig * 260 - f.jigV * 7) * dt; f.jig = clamp(f.jig + f.jigV * dt * 0.12, -1.6, 1.6);
      if (!f.torn && sim.litres > TEAR) { f.torn = true; sndRip(); f.jigV += 400; f.shake = 0.6; pop('CRAAAC !', CX, 330, 34, '#ffffff', 1.3); spray(26, CX, 372, 0, -160, 420, ['#ff7a12', '#ffffff', '#d95600']); }
      const over = sim.flow > 1.02, mood: Pose['mood'] = fin >= 0 ? 'cheer' : sim.phase === 'burp' ? 'burp' : sim.phase === 'sick' ? 'sick' : over ? 'over' : sim.flow > 0.02 ? 'drink' : 'idle';
      const pose: Pose = { now, belly: clamp(0.12 + sim.litres / 6, 0, 1.25), jig: f.jig, mood, gas: fin >= 0 ? 0 : sim.phase === 'burp' ? f.burpG : sim.gas, red: clamp(sim.litres / 5), wet: f.wet, tilt: sim.tilt * f.raise, t: sim.since, hand: null, torn: f.torn };
      const mouth = mouthAt(pose);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (f.shake > 0.01) ctx.translate((Math.random() - 0.5) * 13 * f.shake, (Math.random() - 0.5) * 13 * f.shake);
      ctx.drawImage(bg, 0, 0, W, H);
      drawNeon(ctx, now, f.jolt);
      drawEmpties(ctx, f.out ? f.empties.slice(0, -1) : f.empties, f.jolt, now);

      // le verre : à la bouche, au repos dans la main, ou en train d'être remplacé
      const rest = restAt(g), grip = gripOf(g), r = f.raise, swap = sim.phase === 'swap' && live ? sim.since / SWAP : -1;
      let gx = rest[0] + (mouth[0] - rest[0]) * r, gy = rest[1] + (mouth[1] - rest[1]) * r, a = -sim.tilt * r;
      let show = true, shownFill = sim.fill;
      if (swap >= 0) {
        if (swap < 0.42) { const k = swap / 0.42; gx = mouth[0] + (250 - mouth[0]) * k; gy = mouth[1] + (290 - g.h * 0.36 - mouth[1]) * k - Math.sin(k * Math.PI) * 60; a = -90 * (1 - k) - 360 * k; shownFill = 0; }
        else { show = false; f.out = null; }
      } else if (sim.phase === 'drink' && sim.since < 0.28 && sim.fill > FULL - 0.01 && live && sim.n > 0) { const k = ease(sim.since / 0.28); gx += (1 - k) * 190; }
      if (sim.phase !== 'swap') f.out = null;
      if (fin >= 0) { const k = ease(fin / 0.35); gx = rest[0] + (CX + 62 - rest[0]) * k; gy = rest[1] + (118 - rest[1]) * k + Math.sin(now / 90) * 5 * k; a = Math.sin(now / 120) * 6 * k; }
      if (g.id === 'botte' && drinking && sim.fill > 0.4 && sim.fill < 0.55) { gx += Math.sin(now / 16) * 1.8; } // la bulle arrive
      const rad = (a * Math.PI) / 180, held = show && swap < 0;
      if (held) pose.hand = [gx + grip[0] * Math.cos(rad) - grip[1] * Math.sin(rad), gy + grip[0] * Math.sin(rad) + grip[1] * Math.cos(rad)];
      drawPaillou(ctx, pose);
      const mug = g.id === 'chope' || g.id === 'masse';
      if (held && mug) drawHoldingArm(ctx, pose);
      if (show) {
        const sc = swap >= 0 ? 1 - 0.64 * (swap / 0.42) : 1;
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(rad); ctx.scale(sc, sc); drawGlass(ctx, g, shownFill, swap >= 0 ? 0 : -a < 0 ? 0 : -a, now); ctx.restore();
      }
      if (held) drawHoldingArm(ctx, pose, mug);
      if (live && sim.phase === 'drink' && r > 0.4) drawDial(ctx, mouth[0], mouth[1], g, sim.need, sim.tilt, (r - 0.4) / 0.6);

      // nuage du rot, ondes de choc
      if (sim.phase === 'burp' && fin < 0) {
        const k = sim.since / 0.8;
        for (let i = 0; i < 4; i++) { const q = k * 1.5 - i * 0.16; if (q > 0 && q < 1) { ctx.strokeStyle = `rgba(214,245,130,${0.8 * (1 - q)})`; ctx.lineWidth = 6 * (1 - q) + 1.5; ctx.beginPath(); ctx.arc(mouth[0] - 8, mouth[1] + 2, 20 + q * (90 + f.burpG * 130), -0.75, 0.6); ctx.stroke(); } }
      }
      if (sim.phase === 'sick' && sim.since > 0.3 && sim.since < 1.15 && live) spray(5, mouth[0] - 14, mouth[1] - 2, 250, -120, 130, ['#ffc93c', '#fff3cf', '#e8961a']);

      // gouttes et textes
      f.drops = f.drops.filter((d) => (d.t += dt) < d.life);
      for (const d of f.drops) { d.vy += d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; ctx.globalAlpha = Math.min(1, (d.life - d.t) * 3); ctx.fillStyle = d.col; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.3); ctx.fill(); }
      ctx.globalAlpha = 1;
      if (live) {
        if (over) txt(ctx, 'ÇA DÉBORDE !', 180, 82, 20, '#ff6b5e');
        else if (sim.n === 0 && sim.drunk < 60) txt(ctx, sim.pressed ? 'Vise la zone verte !' : 'Glisse vers le haut ⬆', 180, 82, 20, '#fff', 0.75 + Math.sin(now / 200) * 0.25);
        else if (sim.gas > 0.8 && sim.phase === 'drink') txt(ctx, 'ROTE !', CX - 74, 128, 22, '#ff8a5e', 0.6 + Math.sin(now / 70) * 0.4);
        const left = Math.ceil((drinkEnd - wall) / 1000); if (left <= 5 && left > 0) txt(ctx, String(left), 322, 90, 46, '#ffe15a');
      }
      f.pops = f.pops.filter((p) => (p.t += dt) < p.life);
      for (const p of f.pops) { const k = p.t / p.life, s = p.size * (p.t < 0.12 ? 0.6 + (p.t / 0.12) * 0.55 : 1.15 - Math.min(0.15, (p.t - 0.12) * 1.5)); ctx.save(); ctx.font = `900 ${s}px "Arial Black", Arial, sans-serif`; const half = ctx.measureText(p.text).width / 2 + 6; ctx.restore(); txt(ctx, p.text, clamp(p.x, half, Math.max(half, W - half)), p.y - k * 22, s, p.col, (1 - k) * 2.5); }

      if (fin >= 0) {
        const k = ease((fin - 0.25) / 0.4);
        if (Math.random() < 0.3) spray(2, Math.random() * W, -6, 0, 60, 80, ['#ff7a12', '#ffffff', '#ffd23e', '#1f4fa0'], 160);
        txt(ctx, rankOf(sim.litres), 180, 82, 25 * (0.7 + 0.3 * k), '#ffe15a', k);
        ctx.globalAlpha = k * 0.88; ctx.fillStyle = '#3a1608'; ctx.beginPath(); ctx.roundRect(22, 396, 316, 74, 16); ctx.fill(); ctx.globalAlpha = 1;
        txt(ctx, `${litres(sim.litres)} · ${sim.score.toLocaleString('fr-FR')} pts`, 180, 420, 25, '#fff', k);
        txt(ctx, `${f.empties.length} verre${f.empties.length > 1 ? 's' : ''} · ${sim.cleans} cul${sim.cleans > 1 ? 's secs' : ' sec'} · ${sim.burps} rot${sim.burps > 1 ? 's' : ''}`, 180, 450, 14.5, '#ffd9a0', k);
      }
      // réactions après le dessin : la position de la bouche est à jour
      for (const e of sim.events) react(e, mouth);
      sim.events = [];
      const key = `${sim.score}/${litres(sim.litres)}/${sim.streak}`;
      if (key !== shown) { shown = key; setHud((h) => ({ ...h, score: sim.score, l: litres(sim.litres), streak: sim.streak })); }
      if (gauge.current && button.current) { gauge.current.style.width = `${Math.min(100, sim.gas * 100)}%`; button.current.dataset.level = sim.gas < BURP_MIN ? '0' : sim.gas < 0.7 ? '1' : sim.gas < 0.88 ? '2' : '3'; }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, startAt]);

  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, []);
  const nowMs = Date.now();
  const count = Math.max(0, Math.ceil((startAt - nowMs) / 1000));
  const left = clamp((drinkEnd - nowMs) / Math.max(1, drinkEnd - startAt));

  return (
    <div className="mg-runner mg-paillou">
      <div className="mg-67-top">
        <div className="mg-bar"><i style={{ width: `${left * 100}%` }} /></div>
        <b className="granit-pct">🍺 {hud.l}</b>
        <b className="granit-pct">{hud.score.toLocaleString('fr-FR')} pts</b>
      </div>
      <div ref={box} className="mg-runner-area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {count > 0 && <div className="mg-overlay"><div className="center"><div className="mg-count anim-pop" key={count}>{count}</div><div className="paillou-rules"><span>⬆ glisse pour pencher le verre</span><span>🟢 reste dans la zone verte</span><span>💨 rote avant que ça explose</span></div></div></div>}
      </div>
      <button ref={button} className="btn mg-btn paillou-burp" data-level="0" disabled={hud.finale} onPointerDown={(e) => { e.preventDefault(); burp(); }}>
        <i ref={gauge} /><span>💨 ROTER !</span>
      </button>
    </div>
  );
}
