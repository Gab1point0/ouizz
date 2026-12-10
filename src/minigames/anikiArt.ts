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

/** Aniki allongé sur le dos, en train de dormir (vue de côté, tête à gauche, pieds à droite).
 *  squash 0..1 = le ventre s'écrase au rebond ; belly = rayon actuel du ventre (respiration). */
export function drawAniki(c: C, squash: number, t: number, belly = BELLY.r) {
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const G = GROUND;
  const line = (w = 2.2) => { c.strokeStyle = OUT; c.lineWidth = w; c.stroke(); };
  const skinGrad = (y0: number, y1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#f8d6b0'); g.addColorStop(1, SKIN_D); return g; };
  const breath = (belly - BELLY.r) / 9; // -1..1 : la poitrine bouge un peu avec la respiration

  // ombre portée
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(196, G + 3, 140, 6, 0, 0, 7); c.fill();

  // ---- longue queue de cheval (cheveux très longs attachés), posée au sol derrière la tête
  const hx = HEAD.x + 2, hy = G - 13; // hy : niveau de l'attache de la queue de cheval
  c.beginPath();
  c.moveTo(hx - 13, hy - 10);
  c.bezierCurveTo(hx - 24, hy - 14, hx - 30, G - 22, hx - 28, G - 9);          // descend derrière la tête
  c.bezierCurveTo(hx - 34, G - 2, hx - 48, G - 9, hx - 58, G - 5);            // ondule au sol
  c.bezierCurveTo(hx - 66, G - 2, hx - 72, G - 3, hx - 78, G - 6);
  c.quadraticCurveTo(hx - 84, G - 9, hx - 80, G - 11);                          // pointe qui rebique
  c.quadraticCurveTo(hx - 74, G - 8, hx - 66, G - 9);
  c.bezierCurveTo(hx - 54, G - 14, hx - 42, G - 13, hx - 32, G - 14);
  c.bezierCurveTo(hx - 22, G - 16, hx - 22, hy - 4, hx - 12, hy - 2);
  c.closePath();
  const hairG = c.createLinearGradient(hx - 84, 0, hx - 10, 0); hairG.addColorStop(0, '#0b0806'); hairG.addColorStop(1, '#2c2119');
  c.fillStyle = hairG; c.fill(); line(1.8);
  c.strokeStyle = 'rgba(160,145,200,.4)'; c.lineWidth = 1.2;
  for (let k2 = 0; k2 < 3; k2++) { c.beginPath(); c.moveTo(hx - 15 - k2, hy - 7 + k2 * 2); c.bezierCurveTo(hx - 26 - k2, hy - 2, hx - 30, G - 12 + k2, hx - 44 - k2 * 4, G - 9 + k2); c.bezierCurveTo(hx - 56, G - 7 + k2, hx - 64, G - 6, hx - 74 + k2 * 3, G - 7); c.stroke(); }
  // élastique
  c.beginPath(); c.ellipse(hx - 17, hy - 3, 3.4, 4.6, -0.3, 0, 7); c.fillStyle = '#c1121f'; c.fill(); line(1.2);
  // ---- jambes en jean (allongées), ceinture, coutures, poche, pli du genou
  c.beginPath();
  c.moveTo(194, G - 23); c.quadraticCurveTo(240, G - 25, 262, G - 19); c.lineTo(290, G - 16);
  c.quadraticCurveTo(296, G - 9, 290, G - 1); c.lineTo(194, G - 1); c.closePath();
  const jean = c.createLinearGradient(0, G - 25, 0, G); jean.addColorStop(0, '#5b8bd6'); jean.addColorStop(0.55, '#3c68b0'); jean.addColorStop(1, '#2a4c86');
  c.fillStyle = jean; c.fill(); line();
  c.save(); c.clip();
  c.strokeStyle = 'rgba(255,214,120,.8)'; c.lineWidth = 1; c.setLineDash([2.5, 2.5]);
  c.beginPath(); c.moveTo(200, G - 11); c.quadraticCurveTo(245, G - 13, 288, G - 8); c.stroke(); // couture
  c.beginPath(); c.moveTo(214, G - 21); c.quadraticCurveTo(222, G - 13, 234, G - 21); c.stroke(); // poche
  c.setLineDash([]);
  c.strokeStyle = 'rgba(20,40,80,.5)'; c.lineWidth = 1.4;
  for (const x of [252, 256, 260]) { c.beginPath(); c.moveTo(x, G - 20); c.quadraticCurveTo(x + 2, G - 14, x - 1, G - 9); c.stroke(); } // pli du genou
  c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(194, G - 23, 100, 5);
  c.restore();
  // ceinture + boucle
  c.beginPath(); c.rect(192, G - 24, 9, 23); c.fillStyle = '#6b3f1f'; c.fill(); line(1.6);
  c.beginPath(); c.rect(190, G - 17, 13, 8); c.fillStyle = '#d4b04a'; c.fill(); line(1.4);
  // pied nu, orteils vers le ciel
  c.beginPath();
  c.moveTo(289, G - 15); c.quadraticCurveTo(296, G - 36, 305, G - 34);
  c.quadraticCurveTo(311, G - 30, 309, G - 22); c.quadraticCurveTo(306, G - 8, 296, G - 1); c.lineTo(289, G - 1); c.closePath();
  c.fillStyle = skinGrad(G - 36, G); c.fill(); line(2);
  c.fillStyle = SKIN; c.strokeStyle = OUT; c.lineWidth = 1.3;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(300 + i * 2.4, G - 36 + i * 1.2, 2.4, 2, 0.3, 0, 7); c.fill(); c.stroke(); }

  // ---- torse nu (poitrine qui bouge un peu)
  const chest = G - 27 - breath * 1.5;
  c.beginPath();
  c.moveTo(hx + 14, G - 12);
  c.quadraticCurveTo(110, G - 26, 124, chest);
  c.quadraticCurveTo(136, chest - 3, 146, G - 24);
  c.lineTo(198, G - 24); c.lineTo(198, G - 1); c.lineTo(hx + 12, G - 1); c.closePath();
  c.fillStyle = skinGrad(chest, G); c.fill(); line();
  c.strokeStyle = 'rgba(150,90,60,.45)'; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(122, chest + 4); c.quadraticCurveTo(132, chest + 8, 140, chest + 3); c.stroke(); // pectoral
  c.fillStyle = '#c47a5a'; c.beginPath(); c.ellipse(131, chest + 1.5, 2.2, 1.4, 0, 0, 7); c.fill(); // téton

  // ---- JUNIOR : le gros ventre (dôme qui respire) avec le smiley au feutre
  const k = 1 - squash * 0.16;
  c.save();
  c.translate(BELLY.x, BELLY.y); c.scale(1 + squash * 0.08, k);
  const g0 = belly / BELLY.r;
  c.scale(g0, g0);
  const R = BELLY.r;
  c.beginPath(); c.arc(0, 0, R, Math.PI, 0); c.closePath();
  const bg = c.createRadialGradient(-14, -30, 3, 0, -6, R + 8);
  bg.addColorStop(0, '#ffe7cd'); bg.addColorStop(0.55, '#f6cda4'); bg.addColorStop(1, '#d9a27a');
  c.fillStyle = bg; c.fill(); line(2.6);
  // ombre de la base et reflet brillant
  c.save(); c.beginPath(); c.arc(0, 0, R, Math.PI, 0); c.closePath(); c.clip();
  c.fillStyle = 'rgba(140,80,50,.18)'; c.fillRect(-R, -8, R * 2, 8);
  c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-18, -31, 11, 5, -0.55, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(-6, -38, 4, 2, -0.3, 0, 7); c.fill();
  c.restore();
  // smiley au feutre noir (trait un peu irrégulier)
  c.strokeStyle = '#141414'; c.fillStyle = '#141414'; c.lineCap = 'round';
  c.beginPath(); c.ellipse(-12, -25, 3.2, 5, -0.1, 0, 7); c.fill();
  c.beginPath(); c.ellipse(12, -25, 3.2, 5, 0.1, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(-11, -27, 1, 0, 7); c.fill(); c.beginPath(); c.arc(13, -27, 1, 0, 7); c.fill();
  c.lineWidth = 3;
  c.beginPath(); c.moveTo(-17, -16); c.bezierCurveTo(-10, -5, 10, -5, 17, -16); c.stroke();
  c.lineWidth = 2; c.beginPath(); c.moveTo(-19, -18); c.lineTo(-15, -15); c.stroke(); c.beginPath(); c.moveTo(19, -18); c.lineTo(15, -15); c.stroke();
  c.restore();

  // ---- bras de devant, posé le long du corps, main ouverte au sol
  c.beginPath(); c.moveTo(116, G - 16); c.quadraticCurveTo(150, G - 6, 186, G - 9);
  c.lineWidth = 12; c.strokeStyle = OUT; c.stroke(); c.lineWidth = 9; c.strokeStyle = SKIN; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(124, G - 18); c.quadraticCurveTo(150, G - 10, 178, G - 12); c.stroke();
  c.beginPath(); c.ellipse(191, G - 8, 7, 5, 0.1, 0, 7); c.fillStyle = SKIN; c.fill(); line(1.8); // main
  c.strokeStyle = OUT; c.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(194 + i * 1.8, G - 12); c.lineTo(196 + i * 1.8, G - 6); c.stroke(); }

  // ---- tête de profil (il est sur le dos) : nez vers le ciel, un seul œil, fermé et bridé
  {
    const x = hx, y = G - 18; // centre du crâne (posé au sol)
    c.beginPath();
    c.moveTo(x - 16, G - 1);                                         // arrière du crâne, au sol
    c.bezierCurveTo(x - 22, y - 4, x - 18, y - 16, x - 7, y - 18);  // crâne → front
    c.quadraticCurveTo(x - 1, y - 20, x + 3, y - 19);                // front
    c.quadraticCurveTo(x + 5, y - 18.5, x + 6, y - 20);              // racine du nez
    c.quadraticCurveTo(x + 8, y - 27, x + 11, y - 27);               // arête du nez (vers le haut)
    c.quadraticCurveTo(x + 13, y - 26, x + 12.5, y - 21.5);          // bout du nez
    c.quadraticCurveTo(x + 13, y - 20, x + 15, y - 19.5);            // dessous du nez → lèvre du haut
    c.quadraticCurveTo(x + 16.5, y - 19, x + 16, y - 17.2);          // lèvre du haut
    c.quadraticCurveTo(x + 17.5, y - 16.5, x + 17, y - 15);          // lèvre du bas
    c.quadraticCurveTo(x + 21, y - 13, x + 20, y - 8);               // menton
    c.quadraticCurveTo(x + 17, y - 3, x + 14, y - 2);                // mâchoire
    c.quadraticCurveTo(x + 20, y - 1, x + 24, G - 14);               // cou → torse
    c.lineTo(x + 24, G - 1);
    c.closePath();
    c.fillStyle = skinGrad(y - 27, G); c.fill(); line(2.2);
    // cheveux plaqués en arrière vers la queue de cheval (côté sol / arrière du crâne)
    c.beginPath();
    c.moveTo(x - 16, G - 1);
    c.bezierCurveTo(x - 22, y - 4, x - 18, y - 16, x - 7, y - 18);
    c.quadraticCurveTo(x - 3, y - 19, x - 1, y - 18.6);              // racine des cheveux au front
    c.bezierCurveTo(x - 9, y - 12, x - 10, y - 2, x - 6, G - 1);     // ligne des cheveux qui descend derrière l'oreille
    c.closePath();
    c.fillStyle = '#120d0a'; c.fill(); line(1.6);
    c.strokeStyle = 'rgba(160,145,200,.45)'; c.lineWidth = 1.1;
    for (const k of [0, 1, 2]) { c.beginPath(); c.moveTo(x - 3 - k * 3, y - 17 + k); c.quadraticCurveTo(x - 14 - k, y - 12 + k * 2, x - 16 + k, y - 1 + k); c.stroke(); }
    // oreille
    c.beginPath(); c.ellipse(x - 2, y - 2, 3.6, 5.4, 0.25, 0, 7); c.fillStyle = SKIN_D; c.fill(); line(1.4);
    c.strokeStyle = 'rgba(120,70,40,.6)'; c.lineWidth = 1; c.beginPath(); c.arc(x - 1.5, y - 2, 2, 0.6, 3.6); c.stroke();
    // sourcil
    c.strokeStyle = '#120d0a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x + 0.5, y - 15.5); c.quadraticCurveTo(x + 4, y - 17, x + 7, y - 16); c.stroke();
    // œil fermé et bridé : une fente qui remonte vers l'extérieur, avec des cils
    c.strokeStyle = OUT; c.lineWidth = 1.9;
    c.beginPath(); c.moveTo(x + 2, y - 11.5); c.quadraticCurveTo(x + 5, y - 10, x + 8.5, y - 12.5); c.stroke();
    c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + 3.5 + i * 2, y - 10.6 - i * 0.4); c.lineTo(x + 3 + i * 2, y - 8.8 - i * 0.4); c.stroke(); }
    // joue rosée, narine
    c.fillStyle = 'rgba(255,120,110,.32)'; c.beginPath(); c.ellipse(x + 9, y - 7, 4.2, 2.6, 0.3, 0, 7); c.fill();
    c.fillStyle = 'rgba(90,40,20,.6)'; c.beginPath(); c.ellipse(x + 11.8, y - 22.5, 1, 0.75, 0, 0, 7); c.fill();
    // bulle de sieste à la bouche, qui gonfle avec la respiration
    const bub = 2.5 + Math.max(0, breath) * 3.5;
    c.beginPath(); c.arc(x + 18.5 + bub * 0.6, y - 18 - bub * 0.6, bub, 0, 7); c.fillStyle = 'rgba(200,235,255,.55)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1; c.stroke();
  }

  // ---- « Z z z » animés : il dort profondément
  for (let i = 0; i < 3; i++) {
    const kz = ((t / 1600) + i / 3) % 1;
    const size = 11 + kz * 14;
    c.save();
    c.globalAlpha = Math.sin(kz * Math.PI);
    c.translate(hx + 10 + kz * 34 + Math.sin(kz * 6 + i) * 4, hy - 30 - kz * 70);
    c.rotate(-0.2 + Math.sin(kz * 4) * 0.15);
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
