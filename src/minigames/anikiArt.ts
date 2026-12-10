// Dessins de « NBA Aniki Junior Challenge » (vue de côté, image fixe) : terrain de basket en plein air au coucher du soleil,
// Aniki allongé sur le dos (cheveux longs, traits asiatiques, torse nu, jean) avec « Junior » (son gros ventre au smiley),
// lance-pierre, panier et ballon.
import { BALL_R, BELLY, BOARD, GROUND, H, HEAD, RIM, SLING, W } from './anikiPhysics';

type C = CanvasRenderingContext2D;
const OUT = '#2a1a10';
const SKIN = '#f1c9a0';
const SKIN_D = '#dcae82';
const rnd = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** Décor fixe, dessiné une fois. */
export function makeCourt(dpr: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  const sky = c.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#3a2f6b'); sky.addColorStop(0.45, '#c8577a'); sky.addColorStop(0.8, '#ffb36b'); sky.addColorStop(1, '#ffd89a');
  c.fillStyle = sky; c.fillRect(0, 0, W, GROUND);
  // soleil couchant
  const sun = c.createRadialGradient(120, 250, 4, 120, 250, 70); sun.addColorStop(0, 'rgba(255,240,180,1)'); sun.addColorStop(0.35, 'rgba(255,200,120,.8)'); sun.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = sun; c.fillRect(40, 170, 160, 160);
  // immeubles
  for (let i = 0; i < 12; i++) {
    const x = i * 32 - 6, h = 60 + rnd(i) * 90;
    c.fillStyle = i % 2 ? '#2b2350' : '#3a2f63'; c.fillRect(x, 300 - h, 30, h + 10);
    c.fillStyle = 'rgba(255,214,140,.55)';
    for (let y = 300 - h + 8; y < 300; y += 12) for (let k = 0; k < 2; k++) if (rnd(i * 31 + y + k) > 0.5) c.fillRect(x + 6 + k * 12, y, 5, 6);
  }
  // grillage
  c.fillStyle = 'rgba(40,30,60,.35)'; c.fillRect(0, 300, W, GROUND - 300);
  c.strokeStyle = 'rgba(200,210,230,.35)'; c.lineWidth = 1;
  for (let x = -100; x < W + 100; x += 12) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x + 84, GROUND); c.stroke(); c.beginPath(); c.moveTo(x + 84, 300); c.lineTo(x, GROUND); c.stroke(); }
  c.fillStyle = '#6b6f78'; for (let x = 6; x < W; x += 88) c.fillRect(x, 292, 4, GROUND - 292); c.fillRect(0, 296, W, 4);
  // terrain
  const fl = c.createLinearGradient(0, GROUND, 0, H); fl.addColorStop(0, '#d9733a'); fl.addColorStop(1, '#a9512a');
  c.fillStyle = fl; c.fillRect(0, GROUND, W, H - GROUND);
  c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(0, GROUND + 10, W, 3);
  c.fillStyle = 'rgba(0,0,0,.12)'; for (let x = 0; x < W; x += 24) c.fillRect(x, GROUND, 1, H - GROUND);
  // poteau du panier
  c.fillStyle = '#4b5563'; c.strokeStyle = OUT; c.lineWidth = 2;
  c.beginPath(); c.rect(348, BOARD.top + 30, 8, GROUND - BOARD.top - 30); c.fill(); c.stroke();
  c.beginPath(); c.rect(BOARD.x + 4, BOARD.top + 34, 16, 6); c.fill(); c.stroke();
  c.fillStyle = '#374151'; c.beginPath(); c.rect(340, GROUND - 6, 24, 8); c.fill(); c.stroke();
  // panneau (vu de côté : une planche fine)
  c.fillStyle = '#f5f7fa'; c.beginPath(); c.rect(BOARD.x, BOARD.top, 6, BOARD.bottom - BOARD.top); c.fill(); c.stroke();
  c.fillStyle = '#e63946'; c.fillRect(BOARD.x + 1, BOARD.bottom - 40, 4, 26);
  // lance-pierre (Y en bois)
  c.lineCap = 'round';
  const wood = (x1: number, y1: number, x2: number, y2: number, w: number) => { c.strokeStyle = OUT; c.lineWidth = w + 3; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = '#8a5a2b'; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  wood(SLING.x, GROUND, SLING.x, SLING.y + 34, 8);
  wood(SLING.x, SLING.y + 36, SLING.x - 12, SLING.y - 6, 6);
  wood(SLING.x, SLING.y + 36, SLING.x + 12, SLING.y - 6, 6);
  return cv;
}

/** Arceau + filet (devant la balle pour le côté droit du filet). squash 0..1 = filet qui s'étire après un panier. */
export function drawHoop(c: C, swish: number) {
  const { left, right, y } = RIM;
  const stretch = 1 + swish * 0.35;
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.4;
  const depth = 34 * stretch, inset = 10;
  for (let k = 0; k <= 6; k++) { const t = k / 6; c.beginPath(); c.moveTo(left + (right - left) * t, y); c.lineTo(left + inset + (right - left - 2 * inset) * t + (t - 0.5) * 4, y + depth); c.stroke(); }
  for (let r = 1; r <= 3; r++) { const yy = y + (depth * r) / 3, ins = (inset * r) / 3; c.beginPath(); c.moveTo(left + ins, yy); c.lineTo(right - ins, yy); c.stroke(); }
  // arceau (vu de côté : ellipse très plate)
  c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.ellipse((left + right) / 2, y, (right - left) / 2, 3, 0, 0, 7); c.stroke();
  c.strokeStyle = '#f97316'; c.lineWidth = 3.4; c.beginPath(); c.ellipse((left + right) / 2, y, (right - left) / 2, 3, 0, 0, 7); c.stroke();
  c.restore();
}

/** Aniki allongé sur le dos. squash 0..1 = le ventre s'écrase au rebond. */
export function drawAniki(c: C, squash: number, t: number, belly = BELLY.r) {
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const stroke = (lw = 2.2) => { c.strokeStyle = OUT; c.lineWidth = lw; c.stroke(); };
  // ombre
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(190, GROUND + 3, 130, 6, 0, 0, 7); c.fill();
  // cheveux longs étalés au sol (derrière la tête)
  c.beginPath(); c.moveTo(HEAD.x + 4, HEAD.y - 16);
  c.bezierCurveTo(HEAD.x - 24, HEAD.y - 22, HEAD.x - 36, HEAD.y - 6, HEAD.x - 38, GROUND - 2);
  c.lineTo(HEAD.x - 6, GROUND - 1); c.closePath();
  c.fillStyle = '#17120f'; c.fill(); stroke(1.8);
  c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1.2;
  for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(HEAD.x - 4 - k * 6, HEAD.y - 14 + k * 2); c.quadraticCurveTo(HEAD.x - 22 - k * 3, HEAD.y - 8, HEAD.x - 30 - k * 2, GROUND - 4); c.stroke(); }
  // jambes en jean (allongées vers la droite) + pieds nus
  c.beginPath(); c.moveTo(196, GROUND - 22); c.lineTo(292, GROUND - 19); c.quadraticCurveTo(300, GROUND - 10, 292, GROUND - 1); c.lineTo(196, GROUND - 1); c.closePath();
  const jean = c.createLinearGradient(0, GROUND - 22, 0, GROUND); jean.addColorStop(0, '#4a78c2'); jean.addColorStop(1, '#2c4f8f');
  c.fillStyle = jean; c.fill(); stroke();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(200, GROUND - 12); c.lineTo(288, GROUND - 11); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#7a4a26'; c.fillRect(196, GROUND - 22, 6, 21); // ceinture
  c.beginPath(); c.moveTo(292, GROUND - 18); c.quadraticCurveTo(300, GROUND - 34, 306, GROUND - 30); c.quadraticCurveTo(312, GROUND - 20, 300, GROUND - 4); c.closePath();
  c.fillStyle = SKIN; c.fill(); stroke(1.8); // pied (orteils vers le haut)
  // torse nu
  c.beginPath(); c.moveTo(HEAD.x + 12, GROUND - 14); c.quadraticCurveTo(118, GROUND - 26, 140, GROUND - 26); c.lineTo(200, GROUND - 24); c.lineTo(200, GROUND - 1); c.lineTo(HEAD.x + 10, GROUND - 1); c.closePath();
  c.fillStyle = SKIN; c.fill(); stroke();
  // JUNIOR : le gros ventre (dôme) avec le smiley au feutre
  const k = 1 - squash * 0.16;
  c.save();
  c.translate(BELLY.x, BELLY.y); c.scale(1 + squash * 0.08, k);
  const g0 = belly / BELLY.r; // respiration : tout le ventre (et le smiley) gonfle et dégonfle
  c.scale(g0, g0);
  c.beginPath(); c.arc(0, 0, BELLY.r, Math.PI, 0); c.closePath();
  const bg = c.createRadialGradient(-12, -30, 4, 0, -10, BELLY.r + 6); bg.addColorStop(0, '#ffe2c4'); bg.addColorStop(0.6, SKIN); bg.addColorStop(1, SKIN_D);
  c.fillStyle = bg; c.fill(); stroke(2.4);
  // smiley dessiné au feutre
  c.strokeStyle = '#111'; c.fillStyle = '#111'; c.lineWidth = 2.6;
  c.beginPath(); c.ellipse(-12, -24, 3, 4.5, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(12, -24, 3, 4.5, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(0, -16, 15, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
  c.fillStyle = '#c98a5f'; c.beginPath(); c.ellipse(0, -9, 2.2, 1.6, 0, 0, 7); c.fill(); // nombril
  c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-20, -30, 7, 4, -0.6, 0, 7); c.fill();
  c.restore();
  // bras le long du corps
  c.beginPath(); c.moveTo(112, GROUND - 16); c.quadraticCurveTo(150, GROUND - 10, 196, GROUND - 12); c.lineWidth = 9; c.strokeStyle = OUT; c.stroke(); c.lineWidth = 6; c.strokeStyle = SKIN; c.stroke();
  c.beginPath(); c.arc(198, GROUND - 12, 5, 0, 7); c.fillStyle = SKIN; c.fill(); stroke(1.6);
  // tête de profil, visage vers le ciel
  c.beginPath(); c.arc(HEAD.x, HEAD.y - 2, HEAD.r, 0, 7); c.fillStyle = SKIN; c.fill(); stroke(2.2);
  // frange / cheveux sur le haut du crâne
  c.beginPath(); c.arc(HEAD.x, HEAD.y - 2, HEAD.r + 1, Math.PI * 0.95, Math.PI * 1.6); c.lineTo(HEAD.x - 2, HEAD.y - 4); c.closePath(); c.fillStyle = '#17120f'; c.fill();
  // nez (vers le haut), œil bridé fermé et souriant, sourcil, bouche
  c.beginPath(); c.moveTo(HEAD.x + 4, HEAD.y - 18); c.quadraticCurveTo(HEAD.x + 8, HEAD.y - 26, HEAD.x + 11, HEAD.y - 17); c.fillStyle = SKIN; c.fill(); stroke(1.8);
  c.strokeStyle = OUT; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(HEAD.x - 6, HEAD.y - 13); c.quadraticCurveTo(HEAD.x - 1, HEAD.y - 16, HEAD.x + 3, HEAD.y - 13); c.stroke(); // œil (fente)
  c.beginPath(); c.moveTo(HEAD.x - 7, HEAD.y - 18); c.lineTo(HEAD.x + 2, HEAD.y - 19); c.stroke(); // sourcil
  c.beginPath(); c.moveTo(HEAD.x + 13, HEAD.y - 10); c.quadraticCurveTo(HEAD.x + 15, HEAD.y - 5, HEAD.x + 12, HEAD.y - 2); c.stroke(); // bouche
  c.fillStyle = 'rgba(255,120,120,.35)'; c.beginPath(); c.ellipse(HEAD.x + 4, HEAD.y - 7, 4, 2.5, 0, 0, 7); c.fill();
  // « Z z z » animés : il dort profondément
  for (let i = 0; i < 3; i++) {
    const k = ((t / 1600) + i / 3) % 1;
    const size = 11 + k * 14;
    c.save();
    c.globalAlpha = Math.sin(k * Math.PI);
    c.translate(HEAD.x + 10 + k * 34 + Math.sin(k * 6 + i) * 4, HEAD.y - 30 - k * 70);
    c.rotate(-0.2 + Math.sin(k * 4) * 0.15);
    c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = '#3a2f6b'; c.lineWidth = 4; c.strokeText('Z', 0, 0);
    c.fillStyle = '#ffffff'; c.fillText('Z', 0, 0);
    c.restore();
  }
  c.restore();
}

export function drawBall(c: C, x: number, y: number, rot: number) {
  c.save(); c.translate(x, y); c.rotate(rot);
  const g = c.createRadialGradient(-3, -4, 1, 0, 0, BALL_R + 2); g.addColorStop(0, '#ffb060'); g.addColorStop(1, '#d9601a');
  c.beginPath(); c.arc(0, 0, BALL_R, 0, 7); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke();
  c.strokeStyle = '#2a1a10'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-BALL_R, 0); c.lineTo(BALL_R, 0); c.stroke();
  c.beginPath(); c.moveTo(0, -BALL_R); c.lineTo(0, BALL_R); c.stroke();
  c.beginPath(); c.arc(-BALL_R * 1.25, 0, BALL_R * 0.9, -0.9, 0.9); c.stroke();
  c.beginPath(); c.arc(BALL_R * 1.25, 0, BALL_R * 0.9, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
  c.restore();
}

/** Élastiques du lance-pierre (derrière / devant la balle). */
export function drawBand(c: C, bx: number, by: number, front: boolean) {
  const px = front ? SLING.x + 12 : SLING.x - 12;
  c.strokeStyle = '#5a2d0c'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(px, SLING.y - 4); c.lineTo(bx, by); c.stroke();
}

export function popText(c: C, text: string, x: number, y: number, col: string, size: number, alpha: number) {
  c.save(); c.globalAlpha = alpha; c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y); c.restore();
}
