// Dessins de « Flap Emile » (canvas, style cartoon : contour sombre, dégradés, reflets) — même esprit que runnerArt.
// Avion « Emile Airlines », singes et bananes dessinés à la main. La forêt (fond, arbres, lianes) est dans flapForest.ts.

type C = CanvasRenderingContext2D;
export interface Sprite { cv: HTMLCanvasElement; w: number; h: number }

const OUT = '#1f2d1a';
const PLANE_OUT = '#1d2a44';

export function sprite(w: number, h: number, dpr: number, draw: (c: C) => void): Sprite {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr); c.lineJoin = 'round'; c.lineCap = 'round';
  draw(c);
  return { cv, w, h };
}
function blob(c: C, x: number, y: number, r: number, fill: string | CanvasGradient, stroke = OUT, lw = 2.2) {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

// ---------------------------------------------------------------- sprites
function monkey(throwing: boolean) {
  return (c: C) => {
    const brown = '#7a4a26', face = '#f2c9a0';
    // queue
    c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath(); c.moveTo(10, 32); c.bezierCurveTo(-2, 32, 0, 14, 8, 16); c.stroke();
    c.strokeStyle = brown; c.lineWidth = 3; c.beginPath(); c.moveTo(10, 32); c.bezierCurveTo(-2, 32, 0, 14, 8, 16); c.stroke();
    // corps
    c.beginPath(); c.ellipse(20, 30, 10, 11, 0, 0, 7); c.fillStyle = brown; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.ellipse(21, 32, 6, 7, 0, 0, 7); c.fillStyle = face; c.fill();
    // bras qui lance
    c.strokeStyle = OUT; c.lineWidth = 6;
    const ax = throwing ? 34 : 30, ay = throwing ? 6 : 34;
    c.beginPath(); c.moveTo(26, 24); c.lineTo(ax, ay); c.stroke();
    c.strokeStyle = brown; c.lineWidth = 3.5; c.beginPath(); c.moveTo(26, 24); c.lineTo(ax, ay); c.stroke();
    if (throwing) { c.save(); c.translate(ax + 2, ay - 2); c.rotate(-0.6); bananaShape(c, 0.7); c.restore(); }
    // tête
    blob(c, 9, 12, 4.5, brown, OUT, 1.8); blob(c, 31, 12, 4.5, brown, OUT, 1.8);
    blob(c, 9, 12, 2.2, face, face, 0); blob(c, 31, 12, 2.2, face, face, 0);
    blob(c, 20, 13, 10, brown, OUT, 2);
    c.beginPath(); c.moveTo(20, 9); c.bezierCurveTo(11, 3, 9, 16, 13, 19); c.quadraticCurveTo(20, 24, 27, 19); c.bezierCurveTo(31, 16, 29, 3, 20, 9); c.fillStyle = face; c.fill();
    c.fillStyle = '#1b1b1b'; for (const x of [16.5, 23.5]) { c.beginPath(); c.arc(x, 12, 1.7, 0, 7); c.fill(); }
    c.fillStyle = '#fff'; for (const x of [17, 24]) { c.beginPath(); c.arc(x, 11.4, 0.6, 0, 7); c.fill(); }
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath(); c.arc(20, 16.5, 3.4, 0.15, Math.PI - 0.15); c.stroke();
  };
}
function bananaShape(c: C, k = 1) {
  c.save(); c.scale(k, k);
  c.beginPath(); c.moveTo(-10, -2); c.quadraticCurveTo(0, 12, 11, -3); c.quadraticCurveTo(0, 5, -10, -2); c.closePath();
  const g = c.createLinearGradient(0, -3, 0, 8); g.addColorStop(0, '#fff07a'); g.addColorStop(1, '#f2c21b');
  c.fillStyle = g; c.fill(); c.strokeStyle = '#5a4210'; c.lineWidth = 1.6; c.stroke();
  c.fillStyle = '#5a4210'; c.beginPath(); c.arc(-10, -2, 1.4, 0, 7); c.fill(); c.beginPath(); c.arc(11, -3, 1.2, 0, 7); c.fill();
  c.restore();
}

export interface FlapSprites { monkey: Sprite; monkeyThrow: Sprite; banana: Sprite }
export function makeFlapSprites(dpr: number): FlapSprites {
  return {
    monkey: sprite(40, 44, dpr, monkey(false)),
    monkeyThrow: sprite(40, 44, dpr, monkey(true)),
    banana: sprite(26, 16, dpr, (c) => { c.translate(13, 6); bananaShape(c); }),
  };
}

export function drawBanana(c: C, sp: FlapSprites, x: number, y: number, rot: number) {
  c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(sp.banana.cv, -sp.banana.w / 2, -sp.banana.h / 2, sp.banana.w, sp.banana.h); c.restore();
}

// ---------------------------------------------------------------- avion
export function drawPlane(c: C, x: number, y: number, angle: number, t: number) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const stroke = (lw = 2) => { c.strokeStyle = PLANE_OUT; c.lineWidth = lw; c.stroke(); };
  // aile arrière (côté opposé, derrière le fuselage)
  c.beginPath(); c.moveTo(2, -2); c.lineTo(-10, -18); c.lineTo(-2, -18); c.lineTo(14, -2); c.closePath(); c.fillStyle = '#b8c6d8'; c.fill(); stroke(1.8);
  // dérive bleue avec le « E »
  c.beginPath(); c.moveTo(-28, -6); c.lineTo(-42, -26); c.quadraticCurveTo(-44, -29, -40, -29); c.lineTo(-32, -29); c.lineTo(-18, -8); c.closePath();
  const fin = c.createLinearGradient(-42, -29, -20, -6); fin.addColorStop(0, '#2f7bf0'); fin.addColorStop(1, '#1650b8');
  c.fillStyle = fin; c.fill(); stroke();
  c.fillStyle = '#fff'; c.font = '900 10px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(-33, -19); c.rotate(-0.25); c.fillText('E', 0, 0); c.restore();
  // stabilisateur
  c.beginPath(); c.moveTo(-30, 0); c.lineTo(-44, -4); c.lineTo(-44, 2); c.lineTo(-30, 4); c.closePath(); c.fillStyle = '#d7e0ec'; c.fill(); stroke(1.6);
  // fuselage
  c.beginPath();
  c.moveTo(-40, -3); c.quadraticCurveTo(-36, -11, -20, -11); c.lineTo(24, -11); c.quadraticCurveTo(42, -10, 44, 0); c.quadraticCurveTo(42, 10, 24, 11); c.lineTo(-20, 11); c.quadraticCurveTo(-36, 9, -40, 3); c.closePath();
  const body = c.createLinearGradient(0, -11, 0, 11); body.addColorStop(0, '#ffffff'); body.addColorStop(0.6, '#eef2f8'); body.addColorStop(1, '#c9d3e2');
  c.fillStyle = body; c.fill();
  c.save(); c.clip();
  c.fillStyle = '#1d5fd1'; c.fillRect(-44, 4, 90, 4); // bande bleue
  c.fillStyle = '#ffb703'; c.fillRect(-44, 8, 90, 1.6);
  c.restore();
  stroke(2.2);
  // hublots
  c.fillStyle = '#8fd3ff'; c.strokeStyle = PLANE_OUT; c.lineWidth = 1;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.roundRect(-22 + i * 7.5, -8, 4.2, 4.6, 2); c.fill(); c.stroke(); }
  // cockpit
  c.beginPath(); c.moveTo(27, -9); c.quadraticCurveTo(37, -9, 40, -3); c.lineTo(29, -3); c.closePath();
  c.fillStyle = '#244a7a'; c.fill(); stroke(1.4);
  c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.moveTo(30, -8); c.lineTo(34, -8); c.lineTo(31, -4); c.closePath(); c.fill();
  // inscription
  c.fillStyle = '#163f8f'; c.font = '900 6.4px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('EMILE AIRLINES', 2, 1);
  // aile avant
  c.beginPath(); c.moveTo(-2, 4); c.lineTo(-16, 22); c.quadraticCurveTo(-16, 25, -12, 25); c.lineTo(-4, 25); c.lineTo(16, 5); c.closePath();
  const wing = c.createLinearGradient(0, 4, 0, 25); wing.addColorStop(0, '#e9eef6'); wing.addColorStop(1, '#a9b8cc');
  c.fillStyle = wing; c.fill(); stroke(2);
  c.fillStyle = '#e63946'; c.beginPath(); c.arc(-12, 23, 1.6, 0, 7); c.fill(); // feu de position
  // hélice
  c.beginPath(); c.ellipse(46, 0, 3.5, 4.5, 0, 0, 7); c.fillStyle = '#e63946'; c.fill(); stroke(1.4);
  c.save(); c.globalAlpha = 0.25; c.fillStyle = '#9aa7b8'; c.beginPath(); c.ellipse(48, 0, 2.5, 15, 0, 0, 7); c.fill(); c.restore();
  const k = Math.cos(t / 22);
  c.fillStyle = '#3a4250'; c.beginPath(); c.ellipse(48.5, 0, 1.6, Math.abs(k) * 14 + 1.5, 0, 0, 7); c.fill();
  c.restore();
}

/** Texte cartoon avec contour blanc. */
export function popText(c: C, text: string, x: number, y: number, col: string, size = 18, alpha = 1) {
  c.save(); c.globalAlpha = alpha;
  c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeText(text, x, y);
  c.fillStyle = col; c.fillText(text, x, y);
  c.restore();
}
