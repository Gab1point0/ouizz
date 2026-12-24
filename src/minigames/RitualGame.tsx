// « Invoque le GOAST » : un rituel dans une crypte. Un symbole apparaît sur le parchemin, on le recopie au doigt dans le
// cercle, on valide. Plus c'est ressemblant, plus ça rapporte ; plus on va vite, plus on fait de dessins.
// Chaque dessin réussi allume une bougie et fait apparaître un peu plus le GOAST ; à la fin, il surgit.
// Note de ressemblance : ritualShapes.ts. Dessins et sons : goastArt.ts.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { COUNTDOWN } from './countdown';
import { compare, FAIL, SIGILS, sigilPoints, type P, type Strokes } from './ritualShapes';
import { drawCandle, drawGoast, fog, glow, label, paintCrypt, sndFail, sndOk, sndSummon, startAmbience, trace, wakeAudio } from './goastArt';

const W = 360;
const H = 440;
const TOP = 134; // au-dessus : parchemin et GOAST ; en dessous : zone de dessin
const CX = W / 2, CY = 287, R = 148;
const SAFETY = 700;
/** Le GOAST surgit à la fin du temps ; le score part quand l'animation est finie. */
const FINALE = 3600;
const CANDLES: P[] = [[22, 176], [338, 176], [16, 300], [344, 300], [22, 424], [338, 424]];

interface Ghost { drawn: Strokes; fitted: Strokes; ok: boolean; text: string; t: number }
interface St { strokes: Strokes; index: number; tries: number; done: number; score: number; sum: number; ghosts: Ghost[]; shake: number; finaleAt: number }

/** 2 = grand GOAST, 1 = un peu flou, 0 = courant d'air. */
const tierOf = (score: number) => (score >= 600 ? 2 : score >= 200 ? 1 : 0);
const TIERS = ['Un petit courant d’air…', 'Un GOAST un peu flou…', 'LE GOAST EST LÀ !'];

export function RitualGame({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [t0] = useState(() => Date.now());
  const st = useRef<St>({ strokes: [], index: 0, tries: 0, done: 0, score: 0, sum: 0, ghosts: [], shake: 0, finaleAt: 0 });
  const [hud, setHud] = useState({ score: 0, done: 0, ink: false, finale: false });
  const sent = useRef(false);
  const drawing = useRef<number | null>(null);
  const startAt = t0 + COUNTDOWN;
  const stopAt = endsAt - SAFETY; // envoi du score
  const drawEnd = stopAt - FINALE; // fin des dessins

  const refresh = () => { const s = st.current; setHud({ score: s.score, done: s.done, ink: s.strokes.length > 0, finale: s.finaleAt > 0 }); };
  const playing = () => !st.current.finaleAt && Date.now() >= startAt;

  /** Valide le dessin en cours. `last` : fin du temps, on compte ce qui est déjà dessiné s'il est réussi. */
  const validate = (last = false) => {
    const s = st.current;
    if (s.finaleAt || !s.strokes.some((x) => x.length > 1)) return;
    const model = SIGILS[s.index % SIGILS.length];
    const { precision, fitted } = compare(s.strokes, model.strokes);
    const pct = Math.round(precision * 100);
    const ok = precision >= FAIL;
    if (!ok && last) return;
    drawing.current = null;
    if (ok) {
      const pts = sigilPoints(precision);
      s.score += pts; s.sum += precision; s.done++; s.index++; s.tries = 0;
      s.ghosts.push({ drawn: s.strokes, fitted, ok, text: `${pct >= 90 ? 'Diabolique ! ' : pct >= 70 ? 'Bien ! ' : 'Mouais… '}${pct} %  +${pts}`, t: Date.now() });
      if (!last) sndOk(precision);
      navigator.vibrate?.(25);
    } else {
      s.tries++; s.shake = 1;
      const skip = s.tries >= 2;
      if (skip) { s.index++; s.tries = 0; }
      s.ghosts.push({ drawn: s.strokes, fitted: [], ok, text: skip ? 'Raté… symbole suivant' : 'Raté ! Recommence', t: Date.now() });
      sndFail();
      navigator.vibrate?.([50, 40, 50]);
    }
    s.strokes = [];
    refresh();
  };
  const erase = () => { if (st.current.finaleAt) return; drawing.current = null; st.current.strokes = []; refresh(); };

  const tick = () => {
    const now = Date.now(), s = st.current;
    if (!s.finaleAt && now >= drawEnd) {
      validate(true);
      s.finaleAt = now; s.strokes = []; drawing.current = null;
      sndSummon(tierOf(s.score));
      refresh();
    }
    if (now >= stopAt && !sent.current) { sent.current = true; onFinish(s.score); }
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;
  // le temps est vérifié avec setInterval : requestAnimationFrame est suspendu en arrière-plan
  useEffect(() => { const id = setInterval(() => tickRef.current(), 100); return () => clearInterval(id); }, []);
  useEffect(() => startAmbience(), []);

  if (import.meta.env.DEV) (window as unknown as { __ritual?: unknown }).__ritual = { st: st.current, sigils: SIGILS };

  // ---------- dessin au doigt ----------
  const at = (e: { clientX: number; clientY: number }): P => {
    const r = canvas.current!.getBoundingClientRect();
    return [Math.max(2, Math.min(W - 2, ((e.clientX - r.left) / r.width) * W)), Math.max(TOP + 4, Math.min(H - 2, ((e.clientY - r.top) / r.height) * H))];
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    wakeAudio();
    if (!playing() || drawing.current !== null) return;
    const r = canvas.current!.getBoundingClientRect();
    if (((e.clientY - r.top) / r.height) * H < TOP) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drawing.current = e.pointerId;
    st.current.strokes.push([at(e)]);
    if (!hud.ink) refresh();
  };
  const move = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId) return;
    const cur = st.current.strokes[st.current.strokes.length - 1];
    if (!cur) return;
    const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of list.length ? list : [e.nativeEvent]) {
      const p = at(ev), q = cur[cur.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.5) cur.push(p);
    }
  };
  const up = (e: React.PointerEvent) => { if (drawing.current === e.pointerId) drawing.current = null; };

  // ---------- rendu ----------
  useEffect(() => {
    const cv = canvas.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const bg = document.createElement('canvas');
    bg.width = cv.width; bg.height = cv.height;
    const bc = bg.getContext('2d')!;
    bc.scale(dpr, dpr);
    paintCrypt(bc, W, H, CX, CY, R, TOP);
    let raf = 0, last = 0, seen = 0;
    const frame = (now: number) => {
      const s = st.current, wall = Date.now();
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const fin = s.finaleAt ? (wall - s.finaleAt) / 1000 : -1;
      const tier = tierOf(s.score);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const quake = Math.max(s.shake, fin > 0.85 && fin < 1.9 ? (tier + 1) * 0.5 : 0);
      if (quake > 0) ctx.translate((Math.random() - 0.5) * 9 * quake, (Math.random() - 0.5) * 9 * quake);
      s.shake = Math.max(0, s.shake - dt / 350);
      ctx.drawImage(bg, 0, 0, W, H);
      // lueur du cercle : de plus en plus forte
      const heat = Math.min(1, s.score / 900);
      const cg = ctx.createRadialGradient(CX, CY, 10, CX, CY, R + 20);
      cg.addColorStop(0, `rgba(120,30,160,${0.1 + heat * 0.2 + Math.sin(now / 500) * 0.03})`); cg.addColorStop(1, 'rgba(120,30,160,0)');
      ctx.fillStyle = cg; ctx.fillRect(0, TOP, W, H - TOP);
      // le GOAST se matérialise derrière, à droite du parchemin (avancée lissée)
      seen += (Math.min(1, 0.06 + s.score / 700) - seen) * Math.min(1, dt / 500);
      if (fin < 0) {
        fog(ctx, W, 112, now, 0.16);
        ctx.save(); ctx.beginPath(); ctx.rect(0, -10, W, TOP + 10); ctx.clip();
        drawGoast(ctx, 252, 62 + (1 - seen) * 26, 0.78, 0.05 + seen * 0.9, now, 0);
        ctx.restore();
        fog(ctx, W, 130, now + 9000, 0.2 - seen * 0.08);
      }
      CANDLES.forEach(([x, y], i) => drawCandle(ctx, x, y, Math.floor((s.done + 5 - i) / 6), now, i));
      // parchemin avec le modèle
      if (fin < 0) {
        const model = SIGILS[s.index % SIGILS.length];
        ctx.save(); ctx.translate(70, 68); ctx.rotate(-0.03);
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(-56, -55, 118, 118);
        const pg = ctx.createRadialGradient(0, 0, 20, 0, 0, 84); pg.addColorStop(0, '#f0dfb4'); pg.addColorStop(1, '#b48a4c');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.moveTo(-60, -58);
        for (let i = 1; i <= 8; i++) ctx.lineTo(-60 + i * 15, -58 + (i % 2) * 3); for (let i = 1; i <= 8; i++) ctx.lineTo(60 - (i % 2) * 3, -58 + i * 14.6);
        for (let i = 1; i <= 8; i++) ctx.lineTo(60 - i * 15, 59 - (i % 2) * 3); ctx.closePath(); ctx.fill();
        if (wall >= startAt) {
          ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#6d0f1d'; ctx.lineWidth = 4;
          trace(ctx, model.strokes, 0.98, -49, -49); ctx.stroke();
        } else label(ctx, '?', 0, 2, '#6d0f1d', 60);
        ctx.restore();
        if (wall >= startAt) label(ctx, model.name, CX, TOP + 16, '#e9d3ff', 15, 0.95);
        if (wall >= startAt && s.done === 0 && !s.strokes.length && !s.ghosts.length) label(ctx, 'Recopie le symbole ici', CX, CY, '#c9a9e8', 17, 0.55 + Math.sin(now / 300) * 0.25);
      }
      // anciens dessins qui brûlent, avec le vrai symbole posé dessus
      s.ghosts = s.ghosts.filter((g) => wall - g.t < 1100);
      for (const g of s.ghosts) {
        const k = (wall - g.t) / 1100, a = 1 - k;
        glow(ctx, g.drawn, g.ok ? '#a45cff' : '#ff2840', g.ok ? '#e6ccff' : '#ff8090', 4, a * 0.7);
        if (g.ok) glow(ctx, g.fitted, '#38e07b', '#c8ffdc', 2.5, a);
        label(ctx, g.text, CX, CY - 96 - k * 26, g.ok ? '#b6ffe2' : '#ff8090', 22, a * 1.6);
      }
      glow(ctx, s.strokes, '#ff2a50', '#ffd0d8', 4.5);
      // final : noir, éclair, le GOAST surgit
      if (fin >= 0) {
        ctx.fillStyle = `rgba(4,0,10,${Math.min(0.72, fin)})`; ctx.fillRect(-10, -10, W + 20, H + 20);
        fog(ctx, W, 330, now, Math.min(0.3, fin * 0.3), '110,230,190');
        const k = Math.max(0, Math.min(1, (fin - 0.85) / 0.35)), pop = k * k * (3 - 2 * k);
        const size = [0.7, 1.35, 2.15][tier];
        drawGoast(ctx, CX, 330 - pop * [110, 145, 165][tier], 0.3 + pop * (size - 0.3), Math.min([0.55, 0.75, 1][tier], fin * 0.5 + pop), now, tier === 0 ? 0 : Math.max(0, Math.min(1, (fin - 0.85) * 3)) * (fin > 2.4 ? 0.75 + Math.sin(now / 60) * 0.1 : 1));
        if (fin > 0.85 && fin < 1.25) { ctx.fillStyle = `rgba(225,255,240,${0.75 * (1 - (fin - 0.85) / 0.4)})`; ctx.fillRect(-10, -10, W + 20, H + 20); }
        if (fin < 0.85) label(ctx, 'Le rituel s’achève…', CX, 60, '#e9d3ff', 24, fin * 2);
        else { label(ctx, TIERS[tier], CX, 34, tier === 2 ? '#ff5068' : '#b6ffe2', tier === 2 ? 30 : 24, (fin - 0.85) * 4); label(ctx, `${s.score} pts · ${s.done} dessin${s.done > 1 ? 's' : ''}`, CX, H - 30, '#ffffff', 23, (fin - 1.2) * 3); }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [startAt]);

  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, []);
  const nowMs = Date.now();
  const count = Math.max(0, Math.ceil((startAt - nowMs) / 1000));
  const left = Math.max(0, Math.min(1, (drawEnd - nowMs) / Math.max(1, drawEnd - startAt)));
  const off = !hud.ink || hud.finale;

  return (
    <div className="mg-runner mg-ritual">
      <div className="mg-67-top">
        <div className="mg-bar"><i style={{ width: `${left * 100}%` }} /></div>
        <b className="granit-pct">🕯️ {hud.done}</b>
        <b className="granit-pct">{hud.score} pts</b>
      </div>
      <div className="mg-runner-area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {count > 0 && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count}</div></div>}
      </div>
      <div className="ritual-btns">
        <button className="btn mg-btn" disabled={off} onPointerDown={(e) => { e.preventDefault(); erase(); }}>🧽 Effacer</button>
        <button className="btn mg-btn ritual-go" disabled={off} onPointerDown={(e) => { e.preventDefault(); wakeAudio(); validate(); }}>👻 Invoquer !</button>
      </div>
    </div>
  );
}
