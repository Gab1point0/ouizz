// « Creuse un granit » : une roche de granit en 3D au centre de l'écran. On la fait tourner en glissant le doigt,
// on tape sur les blocs pour les casser couche par couche jusqu'au cœur : un diamant bleu clair.
// Taper sur le diamant = −1 vie (3 vies). Le premier à dégager entièrement son diamant gagne.
// Géométrie et score : granitGeo.ts. Rendu : canvas 2D (tri des faces du fond vers l'avant).
// Wilson, le petit mineur à casquette en bas à gauche, casse de temps en temps un bloc (jamais le diamant).
// Sons synthétisés : craquement de pierre (bruit filtré + coup sourd) et « cling » cristallin sur le diamant.
import { useEffect, useRef, useState } from 'react';
import { isSoundEnabled } from '../sfx';
import type { MinigameProps } from './index';
import { COUNTDOWN } from './countdown';
import { CORE, IDENT, LAYERS, apply, at, cross, dot, granitScore, inPoly, makeRock, sub, turn, type M3, type V3 } from './granitGeo';

const W = 360;
const H = 360;
const SAFETY = 700;
const LIVES = 3;
const SCALE = (W * 0.43) / 1.1;
const EYE = 4.2; // distance de l'œil (légère perspective)
const LIGHT: V3 = (() => { const l: V3 = [-0.45, 0.6, 0.75]; const n = Math.hypot(...l); return [l[0] / n, l[1] / n, l[2] / n]; })();
const rock = makeRock(1);
const TOTAL = rock.faces.length * LAYERS;

/** Couleur de base de chaque couche (de la plus profonde à la surface). */
const LAYER_RGB: [number, number, number][] = [[0, 0, 0], [112, 96, 92], [134, 128, 124], [156, 156, 154]];
const SPECK = ['#2a2a2c', '#3b3a3c', '#f4f2ee', '#d8b3a2', '#1c1c1e'];
/** Mouchetures du granit : 18 points par face (coordonnées barycentriques), identiques pour tout le monde. */
const specks = rock.faces.map((_, f) => Array.from({ length: 18 }, (_, i) => {
  const h = (n: number) => { const s = Math.sin(f * 91.3 + i * 17.7 + n * 3.1) * 43758.5; return s - Math.floor(s); };
  let a = h(1), b = h(2);
  if (a + b > 1) { a = 1 - a; b = 1 - b; }
  return { a, b, col: SPECK[Math.floor(h(3) * SPECK.length)], r: 0.45 + h(4) * 1.05 };
}));
const tint = rock.faces.map((_, f) => Math.round((Math.sin(f * 12.9898) * 43758.5453 % 1) * 14));

interface Chip { x: number; y: number; vx: number; vy: number; rot: number; vr: number; s: number; col: string; t: number; life: number; blue?: boolean }
interface St {
  levels: number[]; m: M3; vx: number; vy: number;
  chips: Chip[]; flash: number; shake: number; removed: number; lives: number;
  over: '' | 'win' | 'dead' | 'time'; endAt: number; hint: number;
  /** Wilson : prochain coup de pioche (Date.now), début du coup en cours (0 = au repos), coup porté */
  wNext: number; wSwing: number; wHit: boolean;
}
interface Item { kind: 'cap' | 'wall' | 'core'; face: number; pts: [number, number][]; z: number; fill: string; specks?: boolean; k?: number; tri?: V3[] }

const rgb = (c: [number, number, number], k: number, d = 0) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round((v + d) * k)))).join(',')})`;

export function GranitGame({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [t0] = useState(() => Date.now());
  const st = useRef<St>({ levels: rock.faces.map(() => LAYERS), m: turn(IDENT, 0.35, -0.25), vx: 0, vy: 0, chips: [], flash: 0, shake: 0, removed: 0, lives: LIVES, over: '', endAt: 0, hint: 0, wNext: t0 + COUNTDOWN + 3500, wSwing: 0, wHit: false });
  const items = useRef<Item[]>([]);
  const [hud, setHud] = useState({ removed: 0, lives: LIVES, over: '' as St['over'], score: 0 });
  const done = useRef(false);
  const startAt = t0 + COUNTDOWN;
  const stopAt = endsAt - SAFETY;

  const finish = (over: St['over']) => {
    if (done.current) return;
    done.current = true;
    const s = st.current;
    s.over = over; s.endAt = Date.now();
    const score = granitScore(s.removed, TOTAL, (stopAt - Date.now()) / 1000);
    setHud({ removed: s.removed, lives: s.lives, over, score });
    onFinish(score);
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // fin du temps : vérifiée avec setInterval (requestAnimationFrame est suspendu en arrière-plan)
  useEffect(() => {
    const id = setInterval(() => { if (Date.now() >= stopAt) finishRef.current('time'); }, 100);
    return () => clearInterval(id);
  }, [stopAt]);

  /** Casse la couche du dessus d'une colonne (x, y = point touché, pour les éclats). */
  const dig = (f: number, x = W / 2, y = H / 2, byWilson = false) => {
    const s = st.current;
    if (s.levels[f] <= 0 || s.over) return;
    const k = s.levels[f];
    s.levels[f] = k - 1;
    s.removed++;
    const base = LAYER_RGB[k];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.08 + Math.random() * 0.22;
      s.chips.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.12, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.02, s: 3 + Math.random() * 5, col: i % 3 ? rgb(base, 0.8 + Math.random() * 0.3) : SPECK[i % SPECK.length], t: 0, life: 650 + Math.random() * 300 });
    }
    crack(k, byWilson ? 0.55 : 1);
    if (!byWilson) navigator.vibrate?.(8);
    setHud((h) => ({ ...h, removed: s.removed }));
    if (s.removed >= TOTAL) finish('win');
  };
  const digRef = useRef(dig);
  digRef.current = dig;
  const hitDiamond = (x: number, y: number) => {
    const s = st.current;
    if (s.over) return;
    s.lives--; s.flash = 1; s.shake = 1;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.05 + Math.random() * 0.2;
      s.chips.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: 0, vr: 0.01, s: 2 + Math.random() * 3, col: '#bfefff', t: 0, life: 700, blue: true });
    }
    cling();
    navigator.vibrate?.([60, 40, 120]);
    setHud((h) => ({ ...h, lives: s.lives }));
    if (s.lives <= 0) finish('dead');
  };

  /** Tape au point (x, y) en coordonnées du canvas : le premier élément dessiné par-dessus gagne. */
  const tapAt = (x: number, y: number) => {
    if (Date.now() < startAt || st.current.over) return;
    const list = items.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.kind === 'core') { if (Math.hypot(x - W / 2, y - H / 2) <= CORE * SCALE) { hitDiamond(x, y); return; } continue; }
      if (inPoly(x, y, it.pts)) { dig(it.face, x, y); return; }
    }
  };

  if (import.meta.env.DEV) (window as unknown as { __granit?: unknown }).__granit = { st: st.current, dig: (f: number) => dig(f), faces: rock.faces.length, tapAt, items };

  // glisser = tourner ; toucher sans bouger = creuser
  const drag = useRef<{ id: number; x: number; y: number; sx: number; sy: number; t: number; moved: boolean; lt: number } | null>(null);
  const toCanvas = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const;
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    audio(); // le son ne peut démarrer qu'après un geste
    if (drag.current) return; // un seul doigt
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const [x, y] = toCanvas(e);
    drag.current = { id: e.pointerId, x, y, sx: x, sy: y, t: Date.now(), moved: false, lt: performance.now() };
    st.current.vx = 0; st.current.vy = 0;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = toCanvas(e);
    if (!d.moved && Math.hypot(x - d.sx, y - d.sy) > 9) d.moved = true;
    if (!d.moved) return;
    const dx = (x - d.x) * 0.012, dy = (y - d.y) * 0.012;
    const s = st.current;
    s.m = turn(s.m, dx, dy);
    const now = performance.now(), dt = Math.max(8, now - d.lt);
    s.vx = dx / dt; s.vy = dy / dt;
    d.x = x; d.y = y; d.lt = now;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) tapAt(d.sx, d.sy);
    else if (performance.now() - d.lt > 80) { st.current.vx = 0; st.current.vy = 0; }
  };

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = 0;
    const proj = (p: V3): [number, number] => { const k = EYE / (EYE - p[2]); return [W / 2 + p[0] * SCALE * k, H / 2 - p[1] * SCALE * k]; };
    const facing = (pts: V3[], n: V3) => { const c = pts[0]; return dot(n, [-c[0], -c[1], EYE - c[2]]) > 0; };

    const frame = (now: number) => {
      const s = st.current;
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      // inertie de la rotation
      if (!drag.current && (Math.abs(s.vx) + Math.abs(s.vy) > 1e-5)) {
        s.m = turn(s.m, s.vx * dt, s.vy * dt);
        const f = Math.pow(0.94, dt / 16); s.vx *= f; s.vy *= f;
      }
      const m = s.m;
      // ---- liste des faces visibles
      const list: Item[] = [];
      const P = (v: number, k: number) => apply(m, at(rock, v, k));
      rock.faces.forEach((fv, f) => {
        const L = s.levels[f];
        if (L <= 0) return;
        const tri = fv.map((v) => P(v, L)) as V3[];
        const n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
        const nl = Math.hypot(...n) || 1;
        if (facing(tri, n)) {
          const sh = 0.38 + 0.72 * Math.max(0, dot(n, LIGHT) / nl);
          list.push({ kind: 'cap', face: f, pts: tri.map(proj), z: (tri[0][2] + tri[1][2] + tri[2][2]) / 3, fill: rgb(LAYER_RGB[L], sh, tint[f]), specks: true, k: sh, tri });
        }
        // parois vers les voisins plus creusés
        for (let i = 0; i < 3; i++) {
          const nbF = rock.nb[f][i];
          const Ln = nbF >= 0 ? s.levels[nbF] : 0;
          if (Ln >= L) continue;
          const a = fv[i], b = fv[(i + 1) % 3];
          const quad = [P(a, L), P(b, L), P(b, Ln), P(a, Ln)] as V3[];
          let wn = cross(sub(quad[1], quad[0]), sub(quad[3], quad[0]));
          const toNb = sub(apply(m, rock.center[nbF >= 0 ? nbF : f]), apply(m, rock.center[f]));
          if (dot(wn, toNb) < 0) wn = [-wn[0], -wn[1], -wn[2]];
          if (!facing(quad, wn)) continue;
          const sh = 0.25 + 0.55 * Math.max(0, dot(wn, LIGHT) / (Math.hypot(...wn) || 1));
          list.push({ kind: 'wall', face: f, pts: quad.map(proj), z: (quad[0][2] + quad[1][2] + quad[2][2] + quad[3][2]) / 4 - 0.02, fill: rgb(LAYER_RGB[Math.max(1, L - 1)], sh, -14) });
        }
      });
      list.sort((a, b) => a.z - b.z);
      // le diamant passe devant ce qui est à l'arrière de la roche
      const coreAt = list.findIndex((it) => it.z >= 0);
      list.splice(coreAt < 0 ? list.length : coreAt, 0, { kind: 'core', face: -1, pts: [], z: 0, fill: '' });
      items.current = list;

      // ---- dessin
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = ctx.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, W * 0.75);
      bg.addColorStop(0, '#3a3f4a'); bg.addColorStop(1, '#14161b');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // ombre au sol
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.ellipse(W / 2, H * 0.93, W * 0.3, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      if (s.shake > 0) { ctx.translate((Math.random() - 0.5) * 10 * s.shake, (Math.random() - 0.5) * 10 * s.shake); s.shake = Math.max(0, s.shake - dt / 350); }
      for (const it of list) {
        if (it.kind === 'core') { drawDiamond(ctx, m, now); continue; }
        ctx.beginPath();
        it.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = it.fill; ctx.fill();
        ctx.strokeStyle = it.kind === 'cap' ? 'rgba(30,28,30,.55)' : 'rgba(20,18,20,.35)';
        ctx.lineWidth = it.kind === 'cap' ? 1.1 : 0.8; ctx.lineJoin = 'round';
        ctx.stroke();
        if (it.specks) {
          const [p0, p1, p2] = it.pts;
          for (const sp of specks[it.face]) {
            const x = p0[0] + (p1[0] - p0[0]) * sp.a + (p2[0] - p0[0]) * sp.b, y = p0[1] + (p1[1] - p0[1]) * sp.a + (p2[1] - p0[1]) * sp.b;
            ctx.globalAlpha = 0.55 + 0.4 * (it.k ?? 1);
            ctx.fillStyle = sp.col; ctx.beginPath(); ctx.arc(x, y, sp.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      // Wilson : un coup de pioche toutes les 4 à 6,5 s ; il vise le bloc visible le plus proche de lui
      const wall0 = Date.now();
      if (!s.over && wall0 >= startAt) {
        if (!s.wSwing && wall0 >= s.wNext) { s.wSwing = wall0; s.wHit = false; }
        if (s.wSwing && !s.wHit && wall0 - s.wSwing >= W_HIT) {
          s.wHit = true;
          let best = -1, bd = Infinity;
          for (const it of list) {
            if (it.kind !== 'cap' || it.z < 0.1) continue;
            const cx = (it.pts[0][0] + it.pts[1][0] + it.pts[2][0]) / 3, cy = (it.pts[0][1] + it.pts[1][1] + it.pts[2][1]) / 3;
            const d = Math.hypot(cx - W_TIP[0], cy - W_TIP[1]);
            if (d < bd) { bd = d; best = list.indexOf(it); }
          }
          if (best >= 0) {
            const it = list[best];
            digRef.current(it.face, (it.pts[0][0] + it.pts[1][0] + it.pts[2][0]) / 3, (it.pts[0][1] + it.pts[1][1] + it.pts[2][1]) / 3, true);
          }
        }
        if (s.wSwing && wall0 - s.wSwing >= W_SWING) { s.wSwing = 0; s.wNext = wall0 + 4000 + Math.random() * 2500; }
      }
      drawWilson(ctx, s.wSwing ? wall0 - s.wSwing : -1, now);
      // éclats
      s.chips = s.chips.filter((c) => (c.t += dt) < c.life);
      for (const c of s.chips) {
        c.vy += 0.0009 * dt * (c.blue ? 0.3 : 1); c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        ctx.save(); ctx.globalAlpha = 1 - c.t / c.life; ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.col;
        if (c.blue) { ctx.beginPath(); ctx.moveTo(0, -c.s); ctx.lineTo(c.s * 0.6, 0); ctx.lineTo(0, c.s); ctx.lineTo(-c.s * 0.6, 0); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(-c.s / 2, -c.s / 3); ctx.lineTo(c.s / 2, -c.s / 2); ctx.lineTo(c.s / 3, c.s / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      // flash rouge (diamant touché)
      if (s.flash > 0) { ctx.fillStyle = `rgba(229,72,77,${0.45 * s.flash})`; ctx.fillRect(0, 0, W, H); s.flash = Math.max(0, s.flash - dt / 400); }
      // aide au début : glisser pour tourner
      const wall = Date.now();
      if (!s.over && wall >= startAt && s.removed < 4) pop(ctx, '👆 Tape la roche · glisse pour tourner', W / 2, 26, '#ffffff', 14, 0.9);
      if (s.over === 'win') pop(ctx, '💎 Diamant dégagé !', W / 2, 32, '#bfefff', 24, Math.min(1, (wall - s.endAt) / 300));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t0]);

  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, []);
  const nowMs = Date.now();
  const count = Math.max(0, Math.ceil((startAt - nowMs) / 1000));
  const pct = Math.floor((hud.removed / TOTAL) * 100);
  const progress = Math.min(1, Math.max(0, (nowMs - startAt) / Math.max(1, stopAt - startAt)));

  return (
    <div className="mg-runner mg-granit">
      <div className="mg-67-top">
        <div className="mg-bar"><i style={{ width: `${(1 - (hud.over ? 1 : progress)) * 100}%` }} /></div>
        <b className="granit-lives">{Array.from({ length: LIVES }, (_, i) => <span key={i} className={i < hud.lives ? '' : 'lost'}>❤️</span>)}</b>
        <b className="granit-pct">⛏️ {pct} %</b>
      </div>
      <div className="mg-runner-area" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {count > 0 && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count}</div></div>}
        {hud.over === 'dead' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '1.8em' }}>💔 Plus de vies !<br />⛏️ {pct} % creusé</div></div>}
        {hud.over === 'win' && <div className="mg-overlay" style={{ background: 'rgba(20,60,90,.35)' }}><div className="mg-count" style={{ fontSize: '1.8em' }}>💎 Bravo !<br />{hud.score} pts</div></div>}
        {hud.over === 'time' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '1.8em' }}>⏱ Temps écoulé<br />⛏️ {pct} % creusé</div></div>}
      </div>
      <div className="small muted center">Tape sur le granit pour le casser, couche par couche. Glisse le doigt pour tourner la roche. <b>Ne tape pas le diamant bleu</b> : −1 vie ! Wilson le mineur t’aide un peu.</div>
    </div>
  );
}

// ---------------------------------------------------------------- dessins
type C = CanvasRenderingContext2D;
function pop(c: C, text: string, x: number, y: number, col: string, size: number, alpha: number) {
  c.save(); c.globalAlpha = Math.max(0, alpha); c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 5; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y); c.restore();
}

/** Le diamant : sphère bleu clair à facettes qui tournent avec la roche, reflets et scintillements. */
const ICO = makeRock(0);
function drawDiamond(c: C, m: M3, now: number) {
  const R = CORE * SCALE, cx = W / 2, cy = H / 2;
  const g = c.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, '#f2fdff'); g.addColorStop(0.35, '#b6ecff'); g.addColorStop(0.8, '#6cc9ef'); g.addColorStop(1, '#3a9fd0');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
  c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
  // facettes
  for (const f of ICO.faces) {
    const p = f.map((v) => apply(m, ICO.verts[v])) as V3[];
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    if (n[2] <= 0) continue;
    const l = Math.max(0, dot(n, LIGHT) / (Math.hypot(...n) || 1));
    c.beginPath();
    p.forEach((q, i) => { const x = cx + q[0] * R * 0.98, y = cy - q[1] * R * 0.98; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.closePath();
    c.fillStyle = `rgba(255,255,255,${(l * l * 0.35).toFixed(3)})`; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1; c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(220,250,255,.9)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  // scintillements
  for (let i = 0; i < 3; i++) {
    const ph = (now / 900 + i * 0.37) % 1, a = Math.sin(ph * Math.PI);
    const x = cx + Math.cos(i * 2.4 + 0.7) * R * 0.55, y = cy + Math.sin(i * 2.4 + 0.7) * R * 0.55, s = 3 + a * 5;
    c.globalAlpha = a; c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.25, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.25, y); c.fill();
    c.beginPath(); c.moveTo(x - s, y); c.lineTo(x, y + s * 0.25); c.lineTo(x + s, y); c.lineTo(x, y - s * 0.25); c.fill();
  }
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- Wilson, le petit mineur
const W_SWING = 820; // durée d'un coup de pioche (ms)
const W_HIT = 470; // instant où la pioche frappe
const W_POS: [number, number] = [38, 354]; // ses pieds
const W_SCALE = 1.3;
const W_TIP: [number, number] = [100, 280]; // où arrive la pioche
/** Angle de la pioche : au repos sur l'épaule, levée en arrière, puis frappe vers la roche. */
function pickAngle(t: number): number {
  if (t < 0) return -0.75;
  if (t < 380) { const k = t / 380; return -0.75 - 1.55 * (k * (2 - k)); } // on lève
  if (t < W_HIT) { const k = (t - 380) / (W_HIT - 380); return -2.3 + 1.95 * k * k; } // on frappe
  if (t < W_HIT + 120) return -0.35; // impact contre la roche
  const k = Math.min(1, (t - W_HIT - 120) / (W_SWING - W_HIT - 120)); return -0.35 - 0.4 * k; // retour
}
function drawWilson(c: C, swing: number, now: number) {
  const [fx, fy] = W_POS;
  const bob = swing < 0 ? Math.sin(now / 320) * 1.2 : 0;
  const lean = swing >= 0 && swing > 380 && swing < W_HIT + 120 ? 3 : 0;
  const O = '#2b1d14';
  const ang = pickAngle(swing);
  const behind = ang < -1.15; // pioche levée : derrière la tête (on lit toujours « WILSON »)
  c.save();
  c.translate(fx, fy);
  c.scale(W_SCALE, W_SCALE);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = O; c.lineWidth = 1.6;
  // ombre
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(2, 0, 20, 4, 0, 0, Math.PI * 2); c.fill();
  // jambes + bottes
  c.fillStyle = '#2f4b8a';
  c.beginPath(); c.roundRect(-9, -22, 8, 18, 2); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(2, -22, 8, 18, 2); c.fill(); c.stroke();
  c.fillStyle = '#3b2a1c';
  c.beginPath(); c.roundRect(-11, -6, 11, 6, 2); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(1, -6, 12, 6, 2); c.fill(); c.stroke();
  c.translate(lean, bob);
  // bras + pioche (tournent autour de l'épaule droite)
  const arm = () => {
    c.save();
    c.translate(9, -42);
    c.rotate(ang);
    c.lineWidth = 5; c.strokeStyle = '#f08a24'; c.beginPath(); c.moveTo(0, 0); c.lineTo(11, 0); c.stroke(); // bras
    c.lineWidth = 3.2; c.strokeStyle = '#8a5a2b'; c.beginPath(); c.moveTo(6, 0); c.lineTo(40, 0); c.stroke(); // manche
    c.lineWidth = 1.2; c.strokeStyle = O; c.fillStyle = '#9aa3ad';
    c.beginPath(); c.moveTo(37, -13); c.quadraticCurveTo(45, -2, 39, 0); c.quadraticCurveTo(45, 2, 37, 13); c.quadraticCurveTo(41, 0, 37, -13); c.fill(); c.stroke(); // fer
    c.fillStyle = '#f2c29b'; c.beginPath(); c.arc(11, 0, 3.2, 0, Math.PI * 2); c.fill(); c.stroke(); // main
    c.restore();
  };
  if (behind) arm();
  // corps : t-shirt orange + salopette bleue
  c.fillStyle = '#f08a24'; c.beginPath(); c.roundRect(-12, -46, 24, 26, 7); c.fill(); c.stroke();
  c.fillStyle = '#3d63b8'; c.beginPath(); c.roundRect(-10, -36, 20, 17, 4); c.fill(); c.stroke();
  c.fillStyle = '#f5c518'; c.beginPath(); c.arc(-6, -34, 1.6, 0, Math.PI * 2); c.arc(6, -34, 1.6, 0, Math.PI * 2); c.fill();
  // tête
  c.fillStyle = '#f2c29b'; c.beginPath(); c.arc(0, -58, 11, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = O; c.beginPath(); c.arc(3, -58, 1.5, 0, Math.PI * 2); c.arc(8, -58, 1.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#e8a07c'; c.beginPath(); c.arc(-6, -55, 2.4, 0, Math.PI * 2); c.fill(); // joue
  // longue barbe (jusqu'au ventre) + moustache
  c.fillStyle = '#8b5a33';
  c.beginPath(); c.moveTo(-7, -56); c.quadraticCurveTo(-2, -50, 4, -51); c.quadraticCurveTo(10, -51, 11.5, -57);
  c.quadraticCurveTo(14, -42, 7, -30); c.quadraticCurveTo(4, -24, 2, -27); c.quadraticCurveTo(-1, -23, -2, -29);
  c.quadraticCurveTo(-9, -38, -7, -56); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(43,29,20,.45)'; c.lineWidth = 0.9;
  c.beginPath(); c.moveTo(2, -47); c.quadraticCurveTo(4, -38, 2, -31); c.moveTo(7, -47); c.quadraticCurveTo(9, -40, 6, -33); c.moveTo(-3, -48); c.quadraticCurveTo(-3, -40, -1, -33); c.stroke();
  c.strokeStyle = O; c.lineWidth = 1.6;
  c.fillStyle = '#7a4b2a'; c.beginPath(); c.ellipse(6, -53, 5, 2, 0, 0, Math.PI * 2); c.fill(); c.stroke(); // moustache
  // lunettes rondes
  c.lineWidth = 1.2; c.fillStyle = 'rgba(190,230,255,.35)';
  c.beginPath(); c.arc(2.6, -58.5, 2.9, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.arc(9, -58.5, 2.9, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-0.3, -59); c.lineTo(-9, -60); c.stroke(); // branche vers l'oreille
  c.lineWidth = 1.6;
  // casquette rouge « WILSON »
  c.fillStyle = '#d62f2f';
  c.beginPath(); c.moveTo(-13, -62); c.quadraticCurveTo(-12, -77, 2, -77); c.quadraticCurveTo(15, -77, 15, -62); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(13, -63); c.lineTo(27, -62); c.quadraticCurveTo(28, -59, 25, -59); c.lineTo(12, -60); c.closePath(); c.fill(); c.stroke(); // visière
  c.fillStyle = '#ffffff'; c.font = '900 6.6px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('WILSON', 1.5, -67.5);
  if (!behind) arm();
  // « tac ! » à l'impact
  if (swing >= W_HIT && swing < W_HIT + 260) {
    c.globalAlpha = 1 - (swing - W_HIT) / 260;
    c.font = '900 13px "Arial Black", Arial, sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.6)'; c.fillStyle = '#ffe28a';
    c.strokeText('tac !', 34, -80); c.fillText('tac !', 34, -80);
    c.globalAlpha = 1;
  }
  c.restore();
}

// ---------------------------------------------------------------- sons
let actx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
function audio(): AudioContext | null {
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    if (!noise) {
      noise = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.25), actx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return actx;
  } catch { return null; }
}
/** Craquement de pierre : bruit filtré très court + petit coup sourd ; plus grave en profondeur. */
function crack(layer: number, vol = 1) {
  const c = audio();
  if (!c || !noise || !isSoundEnabled() || c.state !== 'running') return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.8 + Math.random() * 0.5;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + layer * 380 + Math.random() * 400; bp.Q.value = 1.3;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  src.connect(bp).connect(g).connect(c.destination); src.start(t, Math.random() * 0.1); src.stop(t + 0.16);
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.09);
  const g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.35 * vol, t + 0.005); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g2).connect(c.destination); o.start(t); o.stop(t + 0.12);
}
/** « Cling » cristallin du diamant : quelques harmoniques aiguës qui résonnent. */
function cling() {
  const c = audio();
  if (!c || !isSoundEnabled() || c.state !== 'running') return;
  const t = c.currentTime;
  [[2093, 0.16], [3136, 0.09], [4699, 0.05], [6272, 0.03]].forEach(([f, v], i) => {
    for (const d of [0, 0.075]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * (d ? 1.003 : 1);
      const g = c.createGain(); const t0 = t + d;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v * (d ? 0.6 : 1), t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9 - i * 0.15);
      o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + 1);
    }
  });
}
