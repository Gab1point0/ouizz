// Dessins et sons du rituel « Invoque le GOAST » : le GOAST, la crypte, les bougies.
// Le GOAST est un personnage original : un petit fantôme d'écolier maudit (tête chauve, nez jaune, salopette bleue, cartable, vieux doudou).
import { isSoundEnabled } from '../sfx';
import type { Strokes } from './ritualShapes';

export type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function trace(c: C, st: Strokes, k = 1, ox = 0, oy = 0) {
  c.beginPath();
  for (const s of st) s.forEach(([x, y], i) => (i ? c.lineTo(x * k + ox, y * k + oy) : c.moveTo(x * k + ox, y * k + oy)));
}
/** Trait lumineux (halo + cœur), sans shadowBlur qui rame sur les téléphones. */
export function glow(c: C, st: Strokes, halo: string, core: string, w: number, alpha = 1, k = 1, ox = 0, oy = 0) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha; c.lineCap = 'round'; c.lineJoin = 'round';
  trace(c, st, k, ox, oy);
  c.strokeStyle = halo;
  c.globalAlpha = alpha * 0.18; c.lineWidth = w * 4; c.stroke();
  c.globalAlpha = alpha * 0.35; c.lineWidth = w * 2.2; c.stroke();
  c.globalAlpha = alpha; c.strokeStyle = core; c.lineWidth = w; c.stroke();
  c.restore();
}
export function label(c: C, text: string, x: number, y: number, col: string, size: number, alpha = 1) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = Math.min(1, alpha); c.font = `900 ${size}px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(8,2,14,.9)'; c.lineWidth = size / 4; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y);
  c.restore();
}

/** Fond fixe : mur de la crypte, sol et cercle d'invocation. */
export function paintCrypt(c: C, W: number, H: number, cx: number, cy: number, R: number, wallH: number) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0d0716'); g.addColorStop(0.3, '#1b1029'); g.addColorStop(0.34, '#120a1c'); g.addColorStop(1, '#07040c');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // pierres du mur
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2;
  for (let row = 0; row * 22 < wallH; row++) {
    for (let x = row % 2 ? -22 : 0; x < W; x += 44) {
      const v = Math.abs(Math.sin(row * 12.9 + x * 0.7) * 43758) % 1;
      c.fillStyle = `rgba(${90 + v * 40},${70 + v * 30},${120 + v * 40},${0.08 + v * 0.1})`;
      c.beginPath(); c.roundRect(x + 1, row * 22 + 1, 42, 20, 4); c.fill(); c.stroke();
    }
  }
  // dalles du sol
  c.strokeStyle = 'rgba(150,110,190,.07)'; c.lineWidth = 1.5;
  for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(cx + i * 26, wallH); c.lineTo(cx + i * 74, H); c.stroke(); }
  for (let i = 0; i < 6; i++) { const y = wallH + (H - wallH) * (i / 6) ** 1.5; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  // cercle d'invocation : deux anneaux et des runes, au centre vide pour bien voir son dessin
  const red = 'rgba(190,30,60,';
  c.lineWidth = 2; c.strokeStyle = `${red}.55)`; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
  c.lineWidth = 1.2; c.strokeStyle = `${red}.4)`; c.beginPath(); c.arc(cx, cy, R - 15, 0, TAU); c.stroke();
  c.lineCap = 'round';
  const RUNES: Strokes[] = [[[[0, 0], [0, 8]], [[0, 0], [4, 3], [0, 5]]], [[[0, 8], [3, 0], [6, 8]]], [[[0, 0], [6, 8]], [[6, 0], [0, 8]]], [[[3, 0], [3, 8]], [[0, 3], [3, 0], [6, 3]]], [[[0, 0], [5, 4], [0, 8]]]];
  for (let i = 0; i < 30; i++) {
    c.save(); c.translate(cx, cy); c.rotate((i / 30) * TAU); c.translate(-3, -R + 3.5);
    c.strokeStyle = `${red}.6)`; c.lineWidth = 1.2; trace(c, RUNES[(i * 7) % RUNES.length]); c.stroke();
    c.restore();
  }
}

/** Bougie : 0 = éteinte, 1 orange, 2 verte, 3 et plus violette. */
const FLAME = [['', ''], ['#ff9a2e', '#fff0b0'], ['#38e07b', '#d8ffe4'], ['#a45cff', '#f0dcff']];
export function drawCandle(c: C, x: number, y: number, level: number, now: number, seed: number) {
  c.save(); c.translate(x, y);
  const lv = Math.min(3, level), fl = Math.sin(now / 90 + seed * 9) * 1.2 + Math.sin(now / 37 + seed * 5) * 0.7;
  if (lv > 0) {
    const g = c.createRadialGradient(0, -30, 2, 0, -30, 44 + fl * 2);
    g.addColorStop(0, `${FLAME[lv][0]}66`); g.addColorStop(1, `${FLAME[lv][0]}00`);
    c.fillStyle = g; c.fillRect(-50, -80, 100, 100);
  }
  c.fillStyle = '#d9cfbd'; c.beginPath(); c.roundRect(-6, -20, 12, 22, 2); c.fill();
  c.fillStyle = 'rgba(80,60,80,.35)'; c.fillRect(1, -20, 5, 22);
  c.fillStyle = '#efe6d4'; c.beginPath(); c.moveTo(-6, -20); c.quadraticCurveTo(-8, -12, -5, -8); c.quadraticCurveTo(-3, -12, -2, -19); c.quadraticCurveTo(1, -14, 3, -14); c.quadraticCurveTo(4, -17, 6, -20); c.fill();
  c.strokeStyle = '#1a1014'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -25); c.stroke();
  if (lv > 0) {
    for (const [i, s] of [[0, 1], [1, 0.5]] as const) {
      c.fillStyle = FLAME[lv][i];
      c.beginPath(); c.moveTo(fl * s, -24 - 17 * s); c.quadraticCurveTo(6 * s, -29, 0, -23); c.quadraticCurveTo(-6 * s, -29, fl * s, -24 - 17 * s); c.fill();
    }
  }
  c.restore();
}

/** Nappe de brume qui dérive. */
export function fog(c: C, W: number, y: number, now: number, alpha: number, col = '150,120,200') {
  for (let i = 0; i < 5; i++) {
    const x = ((i * 97 + now * (0.006 + i * 0.002)) % (W + 160)) - 80, r = 56 + (i % 3) * 14, yy = y + Math.sin(now / 1700 + i * 2) * 6;
    const g = c.createRadialGradient(x, yy, 0, x, yy, r);
    g.addColorStop(0, `rgba(${col},${alpha})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(x - r, yy - r, r * 2, r * 2);
  }
}

/** Le GOAST. (x, y) = centre de la tête ; s = échelle (tête ≈ 40 × s) ; scare 0..1 = bouche ouverte et yeux rouges. */
export function drawGoast(c: C, x: number, y: number, s: number, alpha: number, now: number, scare = 0) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y + Math.sin(now / 620) * 4 * s); c.scale(s, s); c.rotate(Math.sin(now / 900) * 0.05);
  c.globalAlpha = alpha; c.lineJoin = 'round'; c.lineCap = 'round';
  // aura
  const au = c.createRadialGradient(0, 20, 20, 0, 20, 105);
  au.addColorStop(0, 'rgba(120,255,200,.35)'); au.addColorStop(1, 'rgba(120,255,200,0)');
  c.fillStyle = au; c.fillRect(-110, -90, 220, 220);
  const LINE = '#1b2a3a';
  const wave = (i: number) => Math.sin(now / 260 + i * 1.7) * 3;
  // cartable qui dépasse dans le dos
  c.lineWidth = 2; c.strokeStyle = LINE; c.fillStyle = '#5b2333';
  c.beginPath(); c.roundRect(-45, 38, 90, 40, 10); c.fill(); c.stroke();
  // corps : drap déchiré qui s'efface vers le bas
  const bg = c.createLinearGradient(0, 25, 0, 112);
  bg.addColorStop(0, '#dff3f2'); bg.addColorStop(0.55, 'rgba(160,215,215,.85)'); bg.addColorStop(1, 'rgba(110,190,200,.12)');
  c.fillStyle = bg;
  c.beginPath(); c.moveTo(-24, 28); c.quadraticCurveTo(-40, 66, -38, 104 + wave(0));
  for (let i = 0; i < 6; i++) { const x0 = -38 + i * 12.7; c.lineTo(x0 + 6.3, (i % 2 ? 90 : 84) + wave(i)); c.lineTo(x0 + 12.7, 105 + wave(i + 1) + (i % 2) * 6); }
  c.quadraticCurveTo(40, 66, 24, 28); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(27,42,58,.45)'; c.stroke();
  // salopette bleue : bas en lambeaux, bavette, bretelles à boutons jaunes, poche
  const jean = c.createLinearGradient(0, 40, 0, 100);
  jean.addColorStop(0, '#3f7fe0'); jean.addColorStop(0.7, '#2a5fc0'); jean.addColorStop(1, 'rgba(42,95,192,.55)');
  c.strokeStyle = LINE; c.lineWidth = 2; c.fillStyle = jean;
  // deux jambes séparées, déchirées en bas
  c.beginPath(); c.moveTo(-34, 66); c.quadraticCurveTo(-39, 82, -40, 99 + wave(0));
  c.lineTo(-33, 91 + wave(1)); c.lineTo(-26, 101 + wave(2)); c.lineTo(-18, 92 + wave(3)); c.lineTo(-9, 100 + wave(1)); c.quadraticCurveTo(-7, 88, 0, 81);
  c.quadraticCurveTo(7, 88, 9, 101 + wave(2)); c.lineTo(17, 92 + wave(4)); c.lineTo(26, 100 + wave(5)); c.lineTo(32, 91 + wave(3)); c.lineTo(40, 99 + wave(4));
  c.quadraticCurveTo(39, 82, 34, 66); c.quadraticCurveTo(0, 73, -34, 66); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(0, 72); c.lineTo(0, 81); c.stroke();
  c.beginPath(); c.moveTo(-17, 50); c.lineTo(17, 50); c.lineTo(20, 70); c.quadraticCurveTo(0, 73, -20, 70); c.closePath(); c.fill(); c.stroke();
  for (const e of [-1, 1]) {
    c.strokeStyle = LINE; c.lineWidth = 8.5; c.beginPath(); c.moveTo(e * 21, 34); c.lineTo(e * 14, 52); c.stroke();
    c.strokeStyle = '#3f7fe0'; c.lineWidth = 5; c.stroke();
    c.strokeStyle = LINE; c.lineWidth = 1.2; c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(e * 13.5, 53, 3, 0, TAU); c.fill(); c.stroke();
  }
  c.strokeStyle = 'rgba(200,225,255,.7)'; c.lineWidth = 1.2; c.setLineDash([3, 2.5]);
  c.beginPath(); c.moveTo(-8, 57); c.lineTo(-7, 66); c.quadraticCurveTo(0, 69, 7, 66); c.lineTo(8, 57); c.closePath(); c.stroke(); c.setLineDash([]);
  // bras gauche levé, bras droit qui traîne le doudou
  c.fillStyle = '#cfeceb'; c.strokeStyle = LINE; c.lineWidth = 2;
  const up = scare * 26;
  c.beginPath(); c.moveTo(-27, 44); c.quadraticCurveTo(-46, 46 - up, -54, 34 - up + wave(2)); c.quadraticCurveTo(-60, 42 - up, -52, 52 - up); c.quadraticCurveTo(-42, 62 - up / 2, -30, 60); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(27, 44); c.quadraticCurveTo(44, 48, 52, 58); c.quadraticCurveTo(54, 68, 44, 68); c.quadraticCurveTo(34, 64, 30, 60); c.fill(); c.stroke();
  c.save(); c.translate(50, 66); c.rotate(Math.sin(now / 480) * 0.22);
  c.fillStyle = '#8b7f8f'; c.lineWidth = 1.6;
  c.beginPath(); c.ellipse(-4, 6, 3, 10, 0.1, 0, TAU); c.fill(); c.stroke(); // oreilles tenues dans la main
  c.beginPath(); c.ellipse(4, 6, 3, 10, -0.1, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(0, 34, 8, 11, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.arc(0, 20, 9, 0, TAU); c.fill(); c.stroke();
  c.lineWidth = 1.5; c.beginPath();
  for (const ex of [-3.5, 3.5]) { c.moveTo(ex - 2, 17); c.lineTo(ex + 2, 21); c.moveTo(ex + 2, 17); c.lineTo(ex - 2, 21); }
  c.moveTo(-3, 25); c.lineTo(3, 25); c.stroke();
  c.fillStyle = '#f0e6da'; c.beginPath(); c.arc(4, 40, 3, 0, TAU); c.fill(); // rembourrage qui sort
  c.restore();
  // grosse tête ronde, sans cheveux
  c.strokeStyle = LINE; c.lineWidth = 2;
  const hg = c.createRadialGradient(-12, -14, 6, 0, 0, 46);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.6, '#dcf1f0'); hg.addColorStop(1, '#8fc3cc');
  c.fillStyle = hg; c.beginPath(); c.ellipse(0, 0, 43, 39, 0, 0, TAU); c.fill(); c.stroke();
  // fissure sur le front
  c.lineWidth = 1.4; c.beginPath(); c.moveTo(20, -34); c.lineTo(15, -26); c.lineTo(22, -21); c.lineTo(17, -14); c.stroke();
  // yeux : orbites noires qui coulent, petite lueur qui te suit
  const look = Math.sin(now / 1100) * 3;
  const blink = scare < 0.2 && now % 3700 < 130 ? 0.12 : 1;
  for (const e of [-1, 1]) {
    c.fillStyle = '#0a0a12';
    c.beginPath(); c.ellipse(e * 16, -4, 10 + scare * 2, (13 + scare * 3) * blink, e * 0.12, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(e * 16 - 4, 4); c.quadraticCurveTo(e * 17, 26 + wave(e + 3), e * 17, 24 + wave(e + 3)); c.quadraticCurveTo(e * 17 + 1, 14, e * 16 + 4, 4); c.fill();
    if (blink === 1) {
      const r = 2.6 + scare * 2.2;
      c.fillStyle = scare > 0.3 ? 'rgba(255,40,60,.35)' : 'rgba(120,255,200,.3)'; c.beginPath(); c.arc(e * 16 + look, -4, r * 2.2, 0, TAU); c.fill();
      c.fillStyle = scare > 0.3 ? '#ff3048' : '#b6ffe2'; c.beginPath(); c.arc(e * 16 + look, -4, r, 0, TAU); c.fill();
    }
  }
  // joues d'enfant sage
  c.fillStyle = 'rgba(230,90,120,.35)'; c.beginPath(); c.ellipse(-30, 11, 6, 4, 0, 0, TAU); c.ellipse(30, 11, 6, 4, 0, 0, TAU); c.fill();
  // bouche : sourire cousu, puis gueule pleine de dents
  if (scare < 0.15) {
    c.strokeStyle = '#0a0a12'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-17, 17); c.quadraticCurveTo(0, 31, 17, 17); c.stroke();
    c.lineWidth = 1.5; c.beginPath();
    for (let i = -3; i <= 3; i++) { const px = i * 4.6, py = 24 - i * i * 0.72; c.moveTo(px, py - 3.5); c.lineTo(px, py + 3.5); }
    c.stroke();
  } else {
    const h = 5 + scare * 14;
    c.fillStyle = '#12040a'; c.beginPath(); c.ellipse(0, 20, 18, h, 0, 0, TAU); c.fill();
    c.save(); c.clip();
    c.fillStyle = '#f2ead2';
    for (let i = -4; i <= 4; i++) { const px = i * 4.6; c.beginPath(); c.moveTo(px - 2.6, 20 - h - 1); c.lineTo(px + 2.6, 20 - h - 1); c.lineTo(px, 20 - h * 0.35); c.fill(); c.beginPath(); c.moveTo(px - 2.6, 21 + h); c.lineTo(px + 2.6, 21 + h); c.lineTo(px, 20 + h * 0.45); c.fill(); }
    c.restore();
  }
  // nez rond jaune (dessiné après la bouche : il reste visible quand elle s'ouvre)
  const ny = 9 - scare * 5;
  const ng = c.createRadialGradient(-2, ny - 2.5, 1, 0, ny, 7);
  ng.addColorStop(0, '#fff3a0'); ng.addColorStop(0.45, '#ffd21f'); ng.addColorStop(1, '#e0a106');
  c.fillStyle = ng; c.strokeStyle = LINE; c.lineWidth = 1.8;
  c.beginPath(); c.arc(0, ny, 6.5, 0, TAU); c.fill(); c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- sons (tous synthétisés)
let ac: AudioContext | null = null;
let noise: AudioBuffer | null = null;
// iPhone : poser le doigt ne suffit pas à autoriser le son, il faut le relever
if (typeof window !== 'undefined') for (const e of ['pointerup', 'touchend']) window.addEventListener(e, () => { if (ac && ac.state !== 'running') void ac.resume().catch(() => {}); }, { capture: true, passive: true });
/** À appeler pendant un geste : les navigateurs bloquent le son avant. */
export function wakeAudio(): AudioContext | null {
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return ac;
  } catch { return null; }
}
export const readyAudio = () => (ac && noise && ac.state === 'running' && isSoundEnabled() ? ac : null);
export function tone(c: AudioContext, type: OscillatorType, f0: number, f1: number, vol: number, at: number, dur: number, attack = 0.01, out: AudioNode = c.destination) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
export function whoosh(c: AudioContext, f0: number, f1: number, vol: number, dur: number, at = 0, out: AudioNode = c.destination) {
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.6;
  b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.05);
}
/** Dessin accepté : flamme qui s'allume + cloche lugubre (plus aiguë si c'est précis). */
export function sndOk(precision: number) {
  const c = readyAudio(); if (!c) return;
  whoosh(c, 300, 1800, 0.25, 0.45);
  const f = precision > 0.85 ? 440 : precision > 0.65 ? 370 : 311;
  for (const [m, v] of [[1, 0.16], [1.19, 0.09], [2.02, 0.06], [2.98, 0.03]]) tone(c, 'sine', f * m, f * m * 0.995, v, 0, 1.3);
}
export function sndFail() {
  const c = readyAudio(); if (!c) return;
  tone(c, 'sawtooth', 110, 62, 0.14, 0, 0.5); tone(c, 'sawtooth', 117, 60, 0.14, 0, 0.5);
}
/** Apparition : souffle qui monte, coup de tonnerre, puis hurlement de fantôme. */
export function sndSummon(tier: number) {
  const c = readyAudio(); if (!c) return;
  whoosh(c, 150, 2400, 0.3, 0.9);
  tone(c, 'sine', 90, 28, 0.6, 0.8, 1.4);
  if (tier === 0) { tone(c, 'triangle', 620, 180, 0.15, 0.9, 1.1); return; }
  for (const [d, v] of [[1, 0.09], [1.06, 0.07], [1.5, 0.05]]) { tone(c, 'sawtooth', 420 * d, 980 * d, v, 0.8, 0.5, 0.05); tone(c, 'sawtooth', 980 * d, 240 * d, v, 1.25, 1.4, 0.05); }
  whoosh(c, 2200, 500, 0.3, 1.6, 0.85);
}
/** Ambiance : bourdon grave + boîte à musique désaccordée. Renvoie la fonction qui coupe tout. */
export function startAmbience(): () => void {
  let stopDrone: (() => void) | null = null;
  const SCALE = [440, 523.25, 587.33, 659.25, 698.46, 880]; // la mineur
  let k = 0;
  const id = setInterval(() => {
    const c = readyAudio();
    if (!c) { stopDrone?.(); stopDrone = null; return; }
    if (!stopDrone) {
      const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210;
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.11, c.currentTime + 2);
      const os = [55, 55.6, 82.2].map((f) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
      lp.connect(g).connect(c.destination);
      stopDrone = () => { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); os.forEach((o) => o.stop(c.currentTime + 0.6)); };
    }
    k++;
    if (k % 4 !== 3) { const f = SCALE[(k * 5 + (k >> 2) * 3) % SCALE.length] * (1 + Math.sin(k) * 0.008); tone(c, 'sine', f * 2, f * 2, 0.035, 0, 1.2); tone(c, 'triangle', f, f, 0.02, 0, 0.9); }
  }, 560);
  return () => { clearInterval(id); stopDrone?.(); };
}
