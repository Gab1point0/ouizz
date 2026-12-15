// « La roulade de Rondoudou » (inspiré de Tiny Wings) : on appuie pour plonger dans les descentes, on lâche pour
// décoller des sommets. Atterrir bien dans la pente = élan (« Parfait ! ») ; 3 parfaits d'affilée = fièvre.
// Le but : aller le plus loin possible en 1 minute. Personnage original (boule rose), vu de face, qui roule.
// Départ : Rondoudou plane déjà en l'air avec de la vitesse ; la minute et les mètres démarrent à la première pression.
import { COUNTDOWN } from './countdown';
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { ground, newBall, R, step, TICK, valleyX, type Ball } from './rollPhysics';

const W = 360;
const H = 480;
const PLAY = 60000; // durée d'une partie, à partir de la première pression
const CRUISE = 1.5; // vitesse de croisière avant le départ (px/ms)
const SAFETY = 700;
const OUT = '#5a2340';
const HILLS = [['#7bd389', '#5fbf73'], ['#ffd166', '#f4b942'], ['#ff8fab', '#f36d93'], ['#7fc8f8', '#5aaee8'], ['#c3a6ff', '#a283f0'], ['#ffb37a', '#f7955a']];

/** Altitude de croisière avant le départ : bien au-dessus des collines qui arrivent. */
const cruiseY = (x: number) => { let top = Infinity; for (let k = x - 100; k <= x + 500; k += 20) top = Math.min(top, ground(k)); return top - 200; };

interface Pop { text: string; t: number; col: string }
interface Star { x: number; y: number; t: number; c: string }
interface St { ball: Ball; acc: number; clock: number; hold: boolean; angle: number; pops: Pop[]; trail: Star[]; camX: number; camY: number; zoom: number; over: boolean; landFlash: number; started: boolean; startX: number; startWall: number }

export function RollGame({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<St>({
    ball: { ...newBall(), x: 200, y: cruiseY(200), vx: CRUISE, vy: 0, s: CRUISE, onGround: false },
    acc: 0, clock: 0, hold: false, angle: 0, pops: [], trail: [], camX: 0, camY: 0, zoom: 0.8, over: false, landFlash: 0, started: false, startX: 0, startWall: 0,
  });
  if (import.meta.env.DEV) (window as unknown as { __roll?: St }).__roll = st.current;
  const [dist, setDist] = useState(0);
  const [phase, setPhase] = useState<'wait' | 'run' | 'over'>('wait');
  const [t0] = useState(() => Date.now());
  const done = useRef(false);
  const finishRef = useRef(() => {});
  finishRef.current = () => {
    if (done.current) return;
    const s = st.current;
    done.current = true; s.over = true; setPhase('over');
    onFinish(s.started ? Math.round((s.ball.x - s.startX) / 10) : 0);
  };

  useEffect(() => {
    // fin : 1 minute après la première pression, ou à la fin du temps de la question (setInterval : marche aussi en arrière-plan)
    const id = setInterval(() => { const s = st.current; const now = Date.now(); if (now >= endsAt - SAFETY || (s.started && now >= s.startWall + PLAY)) finishRef.current(); }, 250);
    return () => clearInterval(id);
  }, [endsAt]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); st.current.hold = true; } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') st.current.hold = false; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    let raf = 0, last = 0, lastDist = -1;

    const frame = (now: number) => {
      const s = st.current;
      const b = s.ball;
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      const wall = Date.now();
      // avant le départ : il plane tout seul au-dessus des collines ; la première pression lance la partie
      if (!s.started && !s.over) {
        // pendant le compte à rebours (le temps de lire les règles), appuyer ne lance pas encore la partie
        if (s.hold && wall >= t0 + COUNTDOWN) { s.started = true; s.startX = b.x; s.startWall = wall; s.clock = 0; s.acc = 0; setPhase('run'); }
        else {
          b.x += CRUISE * dt; b.vx = CRUISE; b.vy = 0;
          b.y += (cruiseY(b.x) + Math.sin(wall / 260) * 8 - b.y) * Math.min(1, dt / 200);
        }
      }
      const playing = s.started && !s.over;
      if (playing) {
        s.acc += dt;
        while (s.acc >= TICK) {
          const ev = step(b, s.hold, s.clock);
          s.acc -= TICK; s.clock += TICK;
          if (ev === 'perfect') { s.pops.push({ text: b.fever > s.clock ? 'FIÈVRE ! 🔥' : 'Parfait !', t: wall, col: b.fever > s.clock ? '#ff5a36' : '#ffd23f' }); s.landFlash = wall; navigator.vibrate?.(15); }
          else if (ev === 'bad') { s.pops.push({ text: 'Aïe !', t: wall, col: '#ffffff' }); navigator.vibrate?.(40); }
        }
        const d = Math.round((b.x - s.startX) / 10);
        if (d !== lastDist) { lastDist = d; setDist(d); }
      }
      // ---- caméra : le bas de l'écran suit le creux le plus bas visible. Vue dézoomée de base, et encore plus
      // quand il va vite ou vole haut : on voit les collines qui arrivent pour savoir quand appuyer.
      const gy = ground(b.x);
      const height = gy - b.y;
      const span = W / s.zoom;
      let low = -Infinity;
      for (let x = b.x - span * 0.25; x <= b.x + span * 0.8; x += 12) low = Math.max(low, ground(x));
      const bottom = low + 40;
      const speed = b.onGround ? b.s : Math.hypot(b.vx, b.vy);
      const speedZoom = (0.8 - 0.24 * Math.min(1, Math.max(0, (speed - 0.6) / 1.8))) * (b.onGround ? 1 : 0.9);
      const wantZoom = Math.max(0.28, Math.min(speedZoom, (H - 90) / Math.max(1, bottom - b.y + R)));
      s.zoom += (wantZoom - s.zoom) * Math.min(1, dt / (wantZoom < s.zoom ? 250 : 600));
      s.camY = s.camY ? s.camY + (bottom - s.camY) * Math.min(1, dt / 300) : bottom;
      s.camX = b.x - (W * 0.25) / s.zoom;
      // ---- angle affiché : roule au sol, se redresse en vol
      if (b.onGround) s.angle = b.rot;
      else { const target = Math.round(s.angle / (Math.PI * 2)) * Math.PI * 2; s.angle += (target - s.angle) * Math.min(1, dt / 220); b.rot = s.angle; }
      // ---- dessin
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const p = s.started ? Math.min(1, Math.max(0, (wall - s.startWall) / PLAY)) : 0; // avancement de la minute (le jour passe)
      drawSky(ctx, p, s.camX);
      ctx.save();
      // monde → écran : bas de l'écran = camY (y monde), zoom autour du bas
      ctx.translate(0, H); ctx.scale(s.zoom, s.zoom); ctx.translate(-s.camX, -s.camY);
      drawHills(ctx, s.camX, s.camX + W / s.zoom, s.camY);
      // traînée d'étoiles en vol
      if (!b.onGround) s.trail.push({ x: b.x - 10, y: b.y + (Math.random() - 0.5) * 16, t: wall, c: ['#ffd23f', '#ff8fab', '#ffffff'][Math.floor(Math.random() * 3)] });
      s.trail = s.trail.filter((t) => wall - t.t < 700);
      for (const t of s.trail) { const k = (wall - t.t) / 700; star(ctx, t.x, t.y, (6 / Math.sqrt(s.zoom)) * (1 - k), t.c, 1 - k); }
      const mood = !b.onGround ? (s.hold ? 'dive' : 'fly') : s.hold ? 'dive' : 'roll';
      // vu de loin (dézoomé), on le dessine un peu plus gros pour qu'il reste bien visible
      const big = Math.min(1.8, Math.max(1, 0.62 / s.zoom));
      drawPuff(ctx, b.x, b.y - R * (big - 1), s.angle, mood, wall, b.fever > s.clock, wall - s.landFlash < 250, big);
      ctx.restore();
      // ---- textes
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.pops = s.pops.filter((q) => wall - q.t < 900);
      for (const q of s.pops) { const k = (wall - q.t) / 900; text(ctx, q.text, W * 0.32, 120 - k * 30, q.col, 22, 1 - k * k); }
      if (b.fever > s.clock && playing) text(ctx, '🔥 FIÈVRE 🔥', W / 2, 40, '#ff5a36', 18, 0.75 + Math.sin(wall / 90) * 0.25);
      if (s.started && height > 140 && !b.onGround) text(ctx, `${Math.round(height / 10)} m de haut !`, W - 80, 70, height > 600 ? '#ffd23f' : '#ffffff', height > 600 ? 17 : 13, 0.95);
      // sorti par le haut de l'écran : flèche + petite bulle rose à sa position
      const sy = H + s.zoom * (b.y - s.camY), sx = s.zoom * (b.x - s.camX);
      if (sy < 6) {
        ctx.save(); ctx.translate(sx, 22);
        ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(9, -6); ctx.lineTo(-9, -6); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 4, 9, 0, 7); ctx.fillStyle = '#ffb3d4'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
      if (!s.started && !s.over && wall >= t0 + COUNTDOWN) {
        text(ctx, '👆 Appuie pour plonger !', W / 2, H * 0.3, '#ffffff', 24, 0.8 + Math.sin(wall / 180) * 0.2);
        text(ctx, 'La minute démarre quand tu appuies', W / 2, H * 0.3 + 32, '#ffffff', 13, 0.9);
      }
      if (playing && s.clock < 4000) text(ctx, 'Lâche dans les montées pour t’envoler !', W / 2, 70, '#ffffff', 14, 0.9);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 250); return () => clearInterval(id); }, []);
  const s = st.current;
  const end = Math.min(endsAt - SAFETY, s.started ? s.startWall + PLAY : Date.now() + PLAY);
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  const count = Math.max(0, Math.ceil((t0 + COUNTDOWN - Date.now()) / 1000));
  const press = (v: boolean) => (e: React.PointerEvent) => { e.preventDefault(); st.current.hold = v; };

  return (
    <div className="mg-runner">
      <div className="mg-runner-top">
        <span className="small muted">⏱ {Number.isFinite(left) ? `${left} s` : ''}</span>
        <b>🎈 {dist} m</b>
      </div>
      <div className="mg-runner-area" onPointerDown={press(true)} onPointerUp={press(false)} onPointerCancel={press(false)} onPointerLeave={press(false)}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {phase === 'wait' && count > 0 && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count}</div></div>}
        {phase === 'over' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>Quelle roulade !<br />🎈 {dist} m</div></div>}
      </div>
      <div className="small muted center">Appuie pour lancer la partie. Garde le doigt appuyé dans les descentes pour prendre de la vitesse, lâche avant les montées pour t’envoler. Atterris bien dans la pente !</div>
    </div>
  );
}

// ---------------------------------------------------------------- dessins
type C = CanvasRenderingContext2D;
const hsl = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
/** Mélange deux couleurs en passant par la roue des couleurs (pas de gris entre le bleu et l'orange). */
const mix = (a: string, b: string, k: number) => {
  const [h1, s1, l1] = hsl(a), [h2, s2, l2] = hsl(b);
  let dh = h2 - h1; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  return `hsl(${(h1 + dh * k + 360) % 360} ${(s1 + (s2 - s1) * k) * 100}% ${(l1 + (l2 - l1) * k) * 100}%)`;
};
/** Ciel qui passe du matin au crépuscule pendant la minute, soleil qui traverse, nuages en parallaxe. */
export function drawSky(c: C, p: number, camX: number) {
  const keys: [string, string][] = [['#8fd3ff', '#ffe6c7'], ['#4fb0ff', '#bfe6ff'], ['#ff9a6b', '#ffd08a'], ['#5b3d8f', '#ff8fab'], ['#1d1a4a', '#5b3d8f']];
  const f = p * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f)), k = f - i;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix(keys[i][0], keys[i + 1][0], k)); g.addColorStop(1, mix(keys[i][1], keys[i + 1][1], k));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (p > 0.7) { c.fillStyle = `rgba(255,255,255,${(p - 0.7) * 2.5})`; for (let n = 0; n < 40; n++) { c.beginPath(); c.arc((n * 97.3) % W, (n * 53.1) % (H * 0.6), 1 + (n % 2) * 0.6, 0, 7); c.fill(); } }
  // soleil (puis lune)
  const sx = W * (0.1 + p * 0.85), sy = 150 - Math.sin(p * Math.PI) * 90;
  const sun = c.createRadialGradient(sx, sy, 4, sx, sy, 60); sun.addColorStop(0, p < 0.8 ? 'rgba(255,245,190,1)' : 'rgba(240,240,255,1)'); sun.addColorStop(0.35, p < 0.8 ? 'rgba(255,214,110,.8)' : 'rgba(200,200,255,.5)'); sun.addColorStop(1, 'rgba(255,214,110,0)');
  c.fillStyle = sun; c.fillRect(sx - 60, sy - 60, 120, 120);
  // montagnes lointaines
  c.fillStyle = mix('#a8d8c8', '#3b2f6b', p);
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, 300 + Math.sin((x + camX * 0.1) / 70) * 26 + Math.sin((x + camX * 0.1) / 31) * 10);
  c.lineTo(W, H); c.closePath(); c.fill();
  // nuages
  c.fillStyle = `rgba(255,255,255,${0.85 - p * 0.5})`;
  for (let n = 0; n < 5; n++) {
    const x = ((n * 140 - camX * 0.25) % (W + 160) + W + 160) % (W + 160) - 80, y = 50 + (n * 37) % 120;
    for (const [dx, dy, r] of [[0, 0, 16], [16, -7, 20], [34, 0, 15], [17, 6, 15]]) { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill(); }
  }
}
/** Collines à rayures (une couleur par colline), bord lumineux. */
export function drawHills(c: C, x0: number, x1: number, bottom: number) {
  const step = 4;
  const path = () => { c.beginPath(); c.moveTo(x0 - 10, bottom + 10); for (let x = x0 - 10; x <= x1 + 10; x += step) c.lineTo(x, ground(x)); c.lineTo(x1 + 10, bottom + 10); c.closePath(); };
  c.save(); path(); c.clip();
  // une couleur par colline (demi-période)
  // une couleur par colline, d'un creux à l'autre (les creux de la grande vague)
  const per = valleyX(1) - valleyX(0);
  for (let k = Math.floor((x0 - valleyX(0)) / per) - 1; k <= Math.ceil((x1 - valleyX(0)) / per) + 1; k++) {
    const [a, b2] = HILLS[((k % HILLS.length) + HILLS.length) % HILLS.length];
    const xa = valleyX(k), xb = xa + per;
    c.fillStyle = a; c.fillRect(xa, 0, per, bottom + 20);
    // rayures en biais
    c.fillStyle = b2;
    for (let x = xa - 400; x < xb; x += 26) { c.beginPath(); c.moveTo(x, bottom + 20); c.lineTo(x + 13, bottom + 20); c.lineTo(x + 213, -100); c.lineTo(x + 200, -100); c.closePath(); c.fill(); }
  }
  // ombre en bas
  const sh = c.createLinearGradient(0, bottom - 200, 0, bottom); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
  c.fillStyle = sh; c.fillRect(x0 - 10, bottom - 200, x1 - x0 + 20, 220);
  c.restore();
  // liseré
  c.beginPath(); for (let x = x0 - 10; x <= x1 + 10; x += step) { if (x === x0 - 10) c.moveTo(x, ground(x)); else c.lineTo(x, ground(x)); }
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.5; c.stroke();
}
function star(c: C, x: number, y: number, r: number, col: string, a: number) {
  c.save(); c.globalAlpha = Math.max(0, a); c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
  c.closePath(); c.fill(); c.restore();
}
function text(c: C, t: string, x: number, y: number, col: string, size: number, a: number) {
  c.save(); c.globalAlpha = Math.max(0, a); c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(40,20,40,.75)'; c.lineWidth = 5; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); c.restore();
}

/**
 * Rondoudou (création originale) : boule rose toute ronde, touffe de duvet sur le dessus, petites oreilles noires dedans, grands yeux bleus, joues roses.
 * roll = roule (tout le corps tourne, visage compris) ; dive = plonge (écrasé, regard déterminé) ; fly = vole (redressé, bras qui battent).
 */
export function drawPuff(c: C, x: number, y: number, angle: number, mood: 'roll' | 'dive' | 'fly', t: number, fever: boolean, flash: boolean, size = 1) {
  const r = 19, k = (R + 1) / 21; // dessin à l'échelle de la boule physique
  c.save();
  c.translate(x, y);
  c.scale(k * size, k * size);
  // ombre douce et halo de fièvre
  if (fever) { const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.2); g.addColorStop(0, 'rgba(255,120,60,.55)'); g.addColorStop(1, 'rgba(255,120,60,0)'); c.fillStyle = g; c.fillRect(-r * 2.2, -r * 2.2, r * 4.4, r * 4.4); }
  c.rotate(angle);
  const sq = mood === 'dive' ? 0.84 : 1;
  c.scale(2 - sq, sq);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // bras : collés au corps en roulant, écartés et qui battent en vol
  const flap = mood === 'fly' ? Math.sin(t / 70) * 0.6 : 0;
  for (const sx of [-1, 1]) {
    c.save(); c.translate(sx * r * 0.92, r * 0.15); c.rotate(sx * (mood === 'fly' ? -0.9 + flap : 0.4));
    c.beginPath(); c.ellipse(sx * 4, 0, 6, 4.2, 0, 0, 7); c.fillStyle = '#f48cbb'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke();
    c.restore();
  }
  // pieds
  for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * r * 0.45, r * 0.92, 6, 3.6, 0, 0, 7); c.fillStyle = '#f48cbb'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke(); }
  // petites oreilles pointues (dessinées derrière le corps) : rose dehors, noir dedans
  for (const sx of [-1, 1]) {
    c.save(); c.rotate(sx * 0.72); c.translate(0, -r + 2); c.scale(0.78, 0.78); c.translate(0, r - 2);
    c.beginPath(); c.moveTo(-6.5, -r + 3); c.quadraticCurveTo(-3, -r - 9, 1.5, -r - 12); c.quadraticCurveTo(4, -r - 4, 6.5, -r + 3); c.closePath();
    c.fillStyle = '#ffb3d4'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke();
    c.beginPath(); c.moveTo(-3.6, -r + 1.5); c.quadraticCurveTo(-1.5, -r - 6.5, 1.3, -r - 9); c.quadraticCurveTo(2.8, -r - 3, 3.8, -r + 1.5); c.closePath();
    c.fillStyle = '#1d1420'; c.fill();
    c.restore();
  }
  // corps
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, 2, 0, 0, r * 1.1);
  g.addColorStop(0, '#ffe0ee'); g.addColorStop(0.45, '#ffb3d4'); g.addColorStop(1, '#f07fb1');
  c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2.4; c.stroke();
  // touffe de duvet sur le dessus (trois petites boules)
  for (const [dx, dy, rr] of [[-5, -r - 2, 4.2], [0, -r - 5, 5], [5, -r - 2, 4.2]]) { c.beginPath(); c.arc(dx, dy, rr, 0, 7); c.fillStyle = '#ffc4de'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke(); }
  c.beginPath(); c.arc(-r * 0.4, -r * 0.45, r * 0.22, 0, 7); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); // reflet
  // joues
  const cheek = mood === 'dive' ? 1.35 : 1;
  c.fillStyle = 'rgba(255,90,140,.45)';
  for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * r * 0.58, r * 0.22, 4.2 * cheek, 2.8 * cheek, 0, 0, 7); c.fill(); }
  // yeux
  if (mood === 'dive') {
    // regard déterminé : yeux plissés « > < » et sourcils froncés
    c.strokeStyle = OUT; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-r * 0.55, -r * 0.18); c.lineTo(-r * 0.25, -r * 0.05); c.lineTo(-r * 0.55, r * 0.08); c.stroke();
    c.beginPath(); c.moveTo(r * 0.55, -r * 0.18); c.lineTo(r * 0.25, -r * 0.05); c.lineTo(r * 0.55, r * 0.08); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 0.6, -r * 0.42); c.lineTo(-r * 0.2, -r * 0.3); c.moveTo(r * 0.6, -r * 0.42); c.lineTo(r * 0.2, -r * 0.3); c.stroke();
  } else {
    const big = mood === 'fly' ? 1.15 : 1;
    for (const sx of [-1, 1]) {
      c.beginPath(); c.ellipse(sx * r * 0.36, -r * 0.08, 4.6 * big, 6 * big, 0, 0, 7); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke();
      // iris bleu, pupille foncée
      const ix = sx * r * 0.36 + sx * 0.5, iy = -r * 0.03;
      const ig = c.createRadialGradient(ix, iy + 1.5, 0.5, ix, iy, 4.4 * big);
      ig.addColorStop(0, '#7fd3ff'); ig.addColorStop(0.6, '#2f8fd8'); ig.addColorStop(1, '#1b5fa8');
      c.beginPath(); c.ellipse(ix, iy, 3.4 * big, 4.5 * big, 0, 0, 7); c.fillStyle = ig; c.fill();
      c.beginPath(); c.ellipse(ix, iy + 0.3, 1.7 * big, 2.4 * big, 0, 0, 7); c.fillStyle = '#10203a'; c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(sx * r * 0.36 - 1, -r * 0.18, 1.6 * big, 0, 7); c.fill(); c.beginPath(); c.arc(sx * r * 0.36 + 1.4, -r * 0.0, 0.8 * big, 0, 7); c.fill();
    }
  }
  // bouche
  c.strokeStyle = OUT; c.lineWidth = 1.8;
  if (mood === 'fly') { c.beginPath(); c.ellipse(0, r * 0.38, 3.6, 4.2, 0, 0, 7); c.fillStyle = '#c2185b'; c.fill(); c.stroke(); c.fillStyle = '#ff8fab'; c.beginPath(); c.ellipse(0, r * 0.48, 2.2, 1.4, 0, 0, 7); c.fill(); }
  else if (mood === 'dive') { c.beginPath(); c.moveTo(-3, r * 0.38); c.lineTo(3, r * 0.38); c.stroke(); }
  else { c.beginPath(); c.arc(0, r * 0.26, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  if (flash) { c.globalAlpha = 0.5; c.beginPath(); c.arc(0, 0, r + 3, 0, 7); c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.stroke(); c.globalAlpha = 1; }
  c.restore();
}
