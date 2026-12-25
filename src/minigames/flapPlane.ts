// « Flap Emile » : l'avion « Emile Airlines ». Nez à droite, centré sur (0, 0), environ 92 px de long.
import { sprite, type Sprite } from './flapArt';

type C = CanvasRenderingContext2D;

const OUT = '#17213a';
type Stop = [number, string];
const lin = (c: C, x0: number, y0: number, x1: number, y1: number, ...s: Stop[]) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [o, k] of s) g.addColorStop(o, k); return g; };
/** Forme fermée écrite comme un chemin SVG, remplie puis cernée. */
function shape(c: C, d: string, fill: string | CanvasGradient, lw = 2, out = OUT) { const p = new Path2D(d); c.fillStyle = fill; c.fill(p); if (lw) { c.strokeStyle = out; c.lineWidth = lw; c.stroke(p); } return p; }
function inside(c: C, p: Path2D, draw: () => void, lw = 2) { c.save(); c.clip(p); draw(); c.restore(); c.strokeStyle = OUT; c.lineWidth = lw; c.stroke(p); }
function line(c: C, d: string, col: string, lw: number) { c.strokeStyle = col; c.lineWidth = lw; c.stroke(new Path2D(d)); }
function dot(c: C, x: number, y: number, r: number, fill: string | CanvasGradient, lw = 0) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = OUT; c.lineWidth = lw; c.stroke(); } }
function text(c: C, s: string, x: number, y: number, size: number, col: string) {
  c.save(); c.translate(x, y); c.font = `italic 900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = col; c.fillText(s, 0, 0); c.restore();
}
/** Avion de ligne tout rond, avec son réacteur (choisi par Gabin parmi cinq). */
function plane(c: C) {
  shape(c, 'M4 -8L-8 -23Q-9 -25 -6 -25L-1 -25L17 -9Z', lin(c, 0, -25, 0, -8, [0, '#c9d6e8'], [1, '#8fa3bf']), 1.8); // aile du fond
  const fin = shape(c, 'M-43 -6L-49 -31Q-49 -34 -46 -34L-38 -34Q-36 -34 -34 -31L-20 -9Z', lin(c, -48, -34, -24, -6, [0, '#3f94ff'], [1, '#1348b0']));
  inside(c, fin, () => { c.fillStyle = '#ffc629'; c.fill(new Path2D('M-50 -14L-20 -24L-20 -18L-50 -8Z')); }); text(c, 'E', -40.6, -25.5, 9.4, '#fff');
  const b = shape(c, 'M-46 -7C-36 -15 -20 -16 4 -16C28 -16 46 -11 47 0C47 11 30 15 8 15C-16 15 -36 7 -46 -7Z', lin(c, 0, -16, 0, 15, [0, '#fff'], [0.55, '#f1f6fd'], [1, '#c5d3e6']));
  inside(c, b, () => {
    c.fillStyle = lin(c, 0, 5, 0, 15, [0, '#2f80f5'], [1, '#1546a8']); c.fill(new Path2D('M-50 -5C-26 8 6 11 50 7L50 20L-50 20Z'));
    line(c, 'M-50 -6.6C-26 6.4 6 9.4 50 5.4', '#ffc629', 2); line(c, 'M-30 -12.4Q0 -15 27 -12.8', '#fff', 2.4);
  }, 2.3);
  for (let i = 0; i < 6; i++) { c.beginPath(); c.roundRect(-25 + i * 7.8, -10.6, 5, 6, 2.4); c.fillStyle = lin(c, 0, -11, 0, -4, [0, '#2b6cb8'], [1, '#8fd8ff']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.1; c.stroke(); }
  shape(c, 'M30 -11.2Q38 -10.2 42.6 -4.6Q37 -2.8 30.4 -3.6Z', lin(c, 27, -12, 40, -3, [0, '#1d4f8f'], [1, '#7ed0ff']), 1.6); line(c, 'M36 -9.8L35.2 -3.4', OUT, 1.2); line(c, 'M32.2 -9.2L33.4 -9', '#fff', 1.6);
  text(c, 'EMILE AIRLINES', -0.5, -0.4, 5.9, '#143f94'); // s'arrête avant le cockpit
  shape(c, 'M-34 -4L-49 -9Q-51 -9.6 -50.4 -7.6L-49 -4L-31 1Z', lin(c, 0, -9, 0, 1, [0, '#fff'], [1, '#a9bbd3']), 1.7);
  // réacteur puis aile
  shape(c, 'M-6 12Q-4 9.4 2 9.4L14 9.4Q18 13.6 14 18.6L2 18.6Q-4 18 -6 12Z', lin(c, 0, 9, 0, 19, [0, '#fff'], [0.5, '#d4deec'], [1, '#8ea2bd']), 1.8);
  c.beginPath(); c.ellipse(14, 14, 2.8, 4.7, 0, 0, 7); c.fillStyle = '#24344f'; c.fill(); c.strokeStyle = '#ffc629'; c.lineWidth = 1.6; c.stroke();
  shape(c, 'M12 4.4L-14 24Q-17 26.6 -21 26.4L-24 26.2Q-26 26 -24.6 24L-10 4Z', lin(c, 0, 4, -8, 27, [0, '#fff'], [0.55, '#dbe5f2'], [1, '#93a8c5']), 2);
  shape(c, 'M-15.4 25L-21 21.6L-24.6 24Q-26 26 -24 26.2L-21 26.4Q-17.6 26.5 -15.4 25Z', '#2f80f5', 1.5);
}
const PW = 112, PH = 76; // image de l'avion, centrée sur lui
/** Dessiné une fois, un peu plus fin que l'écran pour rester net quand il s'incline. */
export const makePlane = (dpr: number) => sprite(PW, PH, dpr * 1.5, (c) => { c.translate(PW / 2, PH / 2); plane(c); });
export function drawPlane(c: C, img: Sprite, x: number, y: number, angle: number, t: number) {
  c.save(); c.translate(x, y); c.rotate(angle); c.lineCap = 'round';
  c.drawImage(img.cv, -PW / 2, -PH / 2, PW, PH);
  const a = t / 60; c.strokeStyle = '#c8d6ea'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(14, 14); c.lineTo(14 + Math.cos(a) * 1.6, 14 + Math.sin(a) * 3.6); c.stroke();
  if (t % 900 < 160) dot(c, -23, 24, 2.6, '#ff5148');
  c.restore();
}
