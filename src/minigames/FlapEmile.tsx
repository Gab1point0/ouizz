// « Flap Emile » : un petit avion « Emile Airlines » dans la forêt, façon jeu à battements d'ailes.
// Toucher l'écran = remonter. Il faut passer entre les arbres (en bas) et les lianes (en haut).
// Le décor évolue : les lianes changent tous les 8 arbres, la forêt passe du matin au soir puis à la nuit, en boucle.
// Des singes dans les arbres lancent des bananes (inoffensives : elles rebondissent sur l'avion). 3 vies ; score = arbres passés.
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';
import { drawBanana, makeFlapSprites, popText } from './flapArt';
import { drawPlane, makePlane } from './flapPlane';
import { flapSound } from './flapSound';
import { wakeAudio } from './goastArt';
import { drawForest, drawFront, drawObstacle, FOREST_CYCLE, forestAt, makeForestSprites, vineAt, warm, type Forest, type Scene } from './flapForest';

const W = 360;
const H = 480;
const GROUND = 444;
const PX = 90;
const GRAVITY = 0.0013;
const FLAP = -0.4;
const GAP0 = 165; // ouverture au départ, se resserre
const TREE_W = 62;
import { COUNTDOWN } from './countdown';
const SAFETY = 700;

interface Tree { x: number; gapY: number; gap: number; passed: boolean; monkey: boolean; threwAt: number; v: number; vine: number }
interface Banana { x: number; y: number; vx: number; vy: number; rot: number; bounced: boolean }
interface Puff { x: number; y: number; t: number }
interface St { puffs: Puff[]; t: number; y: number; vy: number; trees: Tree[]; bananas: Banana[]; nextIn: number; spawned: number; score: number; lives: number; inv: number; over: boolean; scroll: number; pops: { text: string; x: number; y: number; t: number }[] }
const fresh = (): St => ({ puffs: [], t: 0, y: H / 2 - 40, vy: 0, trees: [], bananas: [], nextIn: 600, spawned: 0, score: 0, lives: 3, inv: 0, over: false, scroll: 0, pops: [] });

export function FlapEmile({ endsAt, onFinish }: MinigameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<St>(fresh());
  const [t0] = useState(() => Date.now());
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [phase, setPhase] = useState<'count' | 'run' | 'over'>('count');
  const done = useRef(false);
  const finish = () => { if (done.current) return; done.current = true; st.current.over = true; snd.current?.stop(); setPhase('over'); onFinish(st.current.score); };
  const snd = useRef<ReturnType<typeof flapSound> | null>(null);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const flap = () => { wakeAudio(); const s = st.current; if (s.over || Date.now() < t0 + COUNTDOWN) return; s.vy = FLAP; snd.current?.flap(); s.puffs.push({ x: PX - 40, y: s.y, t: Date.now() }); };

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); flap(); } };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  });

  // fin du temps : envoyé même si l'animation est suspendue
  useEffect(() => {
    const id = setInterval(() => { if (Date.now() >= endsAt - SAFETY) finishRef.current(); }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, last = 0, lastScore = -1;
    if (import.meta.env.DEV) (window as unknown as { __flap?: St }).__flap = st.current; // tests

    const au = snd.current = flapSound();
    let chimed = false;
    const sp = makeFlapSprites(dpr), plane = makePlane(dpr);
    // le matin tout de suite ; le soir et la nuit se préparent pendant le compte à rebours
    const forests: (Forest | undefined)[] = [];
    const forest = (i: number) => { let f = forests[i]; if (!f) { f = forests[i] = makeForestSprites(FOREST_CYCLE[i], dpr, W, H, GROUND); warm(ctx, f); } return f; };
    forest(0);
    const fade = (a: number, b: number) => { const sc: Scene = { a: forest(a), b: forest(b), k: 0.5 }; drawForest(ctx, sc, 0, W, H, GROUND, 0); drawFront(ctx, sc, 0, W, GROUND); }; // répétition d'un fondu, recouverte aussitôt
    const prep = [setTimeout(() => fade(0, 1), 900), setTimeout(() => fade(1, 2), 1900), setTimeout(() => fade(2, 0), 2700)];

    const hitTree = (s: St, tr: Tree) => {
      const r = 10;
      if (PX + 36 < tr.x || PX - 36 > tr.x + TREE_W) return false;
      return s.y - r < tr.gapY - tr.gap / 2 || s.y + r > tr.gapY + tr.gap / 2 + 4;
    };

    const frame = (now: number) => {
      const s = st.current;
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      const wall = Date.now();
      if (wall >= endsAt - SAFETY && !s.over) finishRef.current();
      const running = wall >= t0 + COUNTDOWN && !s.over;
      if (running) {
        setPhase((p) => (p === 'count' ? 'run' : p));
        s.t += dt;
        const speed = Math.min(0.34, 0.15 + s.t / 200000); // continue d'accélérer (sans limite de temps)
        s.scroll += speed * dt;
        s.vy += GRAVITY * dt;
        s.y += s.vy * dt;
        s.nextIn -= speed * dt;
        if (s.nextIn <= 0) {
          const gap = Math.max(104, GAP0 - s.score * 3);
          const gapY = 120 + Math.random() * (GROUND - 240);
          s.trees.push({ x: W + 10, gapY, gap, passed: false, monkey: Math.random() < 0.6, threwAt: 0, v: Math.floor(Math.random() * 60), vine: vineAt(s.spawned++) });
          s.nextIn = 210;
        }
        for (const tr of s.trees) {
          tr.x -= speed * dt;
          if (!tr.passed && tr.x + TREE_W < PX - 30) { tr.passed = true; s.score += 1; au.pass(s.score); }
          // le singe lance une banane quand l'avion approche
          if (tr.monkey && !tr.threwAt && tr.x - PX < 170 && tr.x > PX) {
            tr.threwAt = wall; au.monkey();
            const top = tr.gapY + tr.gap / 2;
            s.bananas.push({ x: tr.x + TREE_W / 2 + 8, y: top - 6, vx: -0.22 - speed, vy: -0.32, rot: 0, bounced: false });
          }
        }
        s.trees = s.trees.filter((tr) => tr.x + TREE_W > -20);
        for (const b of s.bananas) {
          b.vy += 0.0009 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += dt * 0.012;
          // inoffensive : elle rebondit sur l'avion
          if (!b.bounced && Math.abs(b.x - PX) < 34 && Math.abs(b.y - s.y) < 18) {
            b.bounced = true; b.vx = 0.25; b.vy = -0.35; au.bonk();
            s.pops.push({ text: 'Bonk !', x: PX, y: s.y - 24, t: wall });
          }
        }
        s.bananas = s.bananas.filter((b) => b.y < H + 20 && b.x > -30 && b.x < W + 40);
        // collisions : arbres, lianes, sol, plafond
        if (s.inv < wall && (s.y > GROUND - 10 || s.trees.some((tr) => hitTree(s, tr)))) {
          s.lives -= 1; au.crash(s.lives <= 0);
          s.inv = wall + 1600;
          s.y = Math.min(Math.max(s.y, 120), GROUND - 140);
          s.vy = FLAP * 0.6;
          // on dégage l'arbre touché pour repartir
          s.trees = s.trees.filter((tr) => !(tr.x < PX + 40 && tr.x + TREE_W > PX - 40));
          setLives(s.lives);
          navigator.vibrate?.(150);
          if (s.lives <= 0) finishRef.current();
        }
        if (s.y < 14) { s.y = 14; s.vy = Math.max(0, s.vy); } // plafond : on bute sans perdre de vie
        s.y = Math.min(GROUND - 8, s.y);
        if (s.score !== lastScore) { lastScore = s.score; setScore(s.score); }
      } else if (!s.over) {
        s.y = H / 2 - 40 + Math.sin(wall / 300) * 6; // flotte pendant le compte à rebours
      }
      // décor, arbres, bananes, avion
      ctx.globalAlpha = 1;
      const day = forestAt(s.t);
      // le réacteur démarre pendant le compte à rebours, monte avec la vitesse et quand on remet les gaz
      if (!chimed && wall > t0 + 300) { chimed = true; au.chime(); }
      if (!s.over) au.frame(wall, day.k > 0.5 ? day.b : day.a, running ? 0.45 + Math.min(0.55, s.t / 90000) : Math.max(0, Math.min(0.45, (wall - t0 - 1800) / 6000)), running ? Math.max(0, Math.min(1, -s.vy / 0.4)) : 0);
      const scene: Scene = { a: forest(day.a), b: day.k > 0 ? forest(day.b) : forest(day.a), k: day.k };
      drawForest(ctx, scene, s.scroll, W, H, GROUND, wall);
      for (const tr of s.trees) drawObstacle(ctx, scene, sp, { v: tr.v, vine: tr.vine, x: tr.x, w: TREE_W, gapTop: tr.gapY - tr.gap / 2, gapBottom: tr.gapY + tr.gap / 2, monkey: tr.monkey, throwing: !!tr.threwAt && wall - tr.threwAt < 450 }, GROUND, wall);
      drawFront(ctx, scene, s.scroll, W, GROUND);
      for (const b of s.bananas) drawBanana(ctx, sp, b.x, b.y, b.rot);
      // petits nuages de fumée quand on remonte
      s.puffs = s.puffs.filter((p) => wall - p.t < 500);
      for (const p of s.puffs) { const k = (wall - p.t) / 500; ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x - k * 30, p.y + 2, 4 + k * 7, 0, 7); ctx.fill(); }
      const blink = s.inv > wall && Math.floor(wall / 100) % 2 === 1;
      if (!blink) drawPlane(ctx, plane, PX, s.y, Math.max(-0.45, Math.min(0.6, s.vy * 1.1)), wall);
      if (s.inv > wall && !blink) { ctx.fillStyle = 'rgba(255,60,60,.12)'; ctx.fillRect(0, 0, W, H); }
      s.pops = s.pops.filter((p) => wall - p.t < 900);
      for (const p of s.pops) { const k = (wall - p.t) / 900; popText(ctx, p.text, p.x, p.y - k * 30, '#c47f00', 18, 1 - k); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); prep.forEach(clearTimeout); au.stop(); };
  }, [endsAt, t0]);

  const [, force] = useState(0);
  useEffect(() => { if (phase !== 'count') return; const id = setInterval(() => force((x) => x + 1), 200); return () => clearInterval(id); }, [phase]);
  const count = Math.max(0, Math.ceil((t0 + COUNTDOWN - Date.now()) / 1000));

  return (
    <div className="mg-runner">
      <div className="mg-runner-top">
        <span className="mg-lives">{'❤️'.repeat(lives)}{'🖤'.repeat(Math.max(0, 3 - lives))}</span>
        <b>🌴 {score}</b>
      </div>
      <div className="mg-runner-area" onPointerDown={(e) => { e.preventDefault(); flap(); }}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block', borderRadius: 16 }} />
        {phase === 'count' && <div className="mg-overlay"><div className="mg-count anim-pop" key={count}>{count || 'GO'}</div></div>}
        {phase === 'over' && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>{lives <= 0 ? 'Crash !' : 'Atterrissage !'}<br />🌴 {score}</div></div>}
      </div>
      <div className="small muted center">Touche l’écran pour remonter. Passe entre les arbres et les lianes. Les bananes des singes ne font pas mal !</div>
    </div>
  );
}
