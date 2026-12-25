// Modèles 3D de « Cours, Paul, cours ! », tous fabriqués ici (aucun fichier à télécharger) : Paul, le policier, la rue,
// les obstacles et ce qu'on ramasse. Personnages originaux. L'avant des personnages regarde vers -Z (ils courent vers l'horizon).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ItemKind, ObsKind } from './paulTrack';

// ---------------------------------------------------------------- outils
/** Surface décrite par une fonction (u tour, v hauteur), normales lisses calculées, sans couture visible. */
function surface(fn: (u: number, v: number) => [number, number, number], nu: number, nv: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const e = 1e-3;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    pos.push(...fn(u, v)); uv.push(u, v);
    const u0 = fn(u - e, v), u1 = fn(u + e, v), v0 = fn(u, Math.max(0, v - e)), v1 = fn(u, Math.min(1, v + e));
    a.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]); b.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]);
    a.cross(b).normalize();
    nor.push(a.x, a.y, a.z);
    if (i < nu && j < nv) { const p = j * (nu + 1) + i; idx.push(p, p + nu + 1, p + 1, p + 1, p + nu + 1, p + nu + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
type Profile = [number, number][];
/** Valeur d'un profil [[y, rayon]…] (y croissant), adoucie. */
function at(p: Profile, y: number) {
  if (y <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (y <= p[i][0]) { const k = (y - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k * k * (3 - 2 * k); }
  return p[p.length - 1][1];
}
/** Membre rond dont l'épaisseur suit un profil (muscles). */
const limb = (p: Profile, seg = 14, rows = 14) => {
  const y0 = p[0][0], y1 = p[p.length - 1][0];
  return surface((u, v) => { const y = y0 + (y1 - y0) * v, r = at(p, y), t = u * Math.PI * 2; return [Math.cos(t) * r, y, Math.sin(t) * r]; }, seg, rows);
};
const ball = (seg = 14) => new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.75)));
const box = () => new THREE.BoxGeometry(1, 1, 1);
const cyl = (seg = 14, top = 1) => new THREE.CylinderGeometry(top, 1, 1, seg);

/** Rassemble des morceaux colorés en une seule géométrie (= un seul dessin pour la carte graphique). */
class Bake {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, p: number[] = [0, 0, 0], s: number[] | number = 1, r: number[] = [0, 0, 0]) {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    const sc = typeof s === 'number' ? [s, s, s] : s;
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), new THREE.Vector3(sc[0], sc[1], sc[2])));
    const c = new THREE.Color(color), k = n.attributes.position.count, col = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) col.set([c.r, c.g, c.b], i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(n);
    return this;
  }
  done() { return mergeGeometries(this.parts); }
}
export const canvasTexture = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  paint(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// ---------------------------------------------------------------- personnages
export interface Person {
  root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  arms: { sh: THREE.Group; el: THREE.Group }[]; // gauche, droite
  legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[];
  /** ressorts sous les pieds (Paul seulement), cachés sans les chaussures */
  springs: THREE.Mesh[];
}
/** Ressort vertical : une pile d'anneaux et une semelle. */
function coil(b: Bake, x: number, y: number, z: number, h: number, r: number) {
  for (let i = 0; i < 5; i++) b.add(new THREE.TorusGeometry(r, r * 0.2, 7, 18), i % 2 ? '#c9d2de' : '#f4f7fb', [x, y - (h * (i + 0.5)) / 5, z], 1, [Math.PI / 2 + 0.16, 0, 0]);
  return b.add(cyl(16), '#22c55e', [x, y - h, z], [r * 1.35, 0.03, r * 1.6]);
}
const HIP_Y = 0.94;

/** Buste : silhouette en V, pectoraux, dorsaux et creux de la colonne. `strong` 0..1 = musculature. */
function torsoGeometry(strong: number, belly: number) {
  const rx: Profile = [[-0.1, 0.17], [0, 0.205], [0.14, 0.215], [0.3, 0.255 + 0.05 * strong], [0.44, 0.29 + 0.085 * strong], [0.55, 0.3 + 0.08 * strong], [0.64, 0.17 + 0.05 * strong], [0.72, 0.08 + 0.02 * strong], [0.76, 0.075 + 0.02 * strong]];
  const rz: Profile = [[-0.1, 0.13], [0, 0.145], [0.14, 0.145], [0.3, 0.17], [0.44, 0.185 + 0.02 * strong], [0.55, 0.165 + 0.02 * strong], [0.64, 0.115 + 0.02 * strong], [0.72, 0.075], [0.76, 0.07]];
  const g = (x: number, m: number, w: number) => Math.exp(-(((x - m) / w) ** 2));
  return surface((u, v) => {
    const y = -0.1 + 0.86 * v, t = u * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = 0.82;
    const x = at(rx, y) * Math.sign(c) * Math.abs(c) ** k;
    let z = at(rz, y) * Math.sign(s) * Math.abs(s) ** k;
    const ax = Math.abs(x);
    if (s > 0) { // dos
      z -= 0.034 * strong * g(x, 0, 0.035) * g(y, 0.32, 0.26);
      z += 0.03 * strong * g(ax, 0.17, 0.09) * g(y, 0.46, 0.13) * Math.min(1, s * 2);
    } else { // devant
      const f = Math.min(1, -s * 2);
      z -= 0.045 * strong * g(ax, 0.13, 0.09) * g(y, 0.47, 0.085) * f;
      z -= belly * g(x, 0, 0.16) * g(y, 0.14, 0.15) * f;
    }
    return [x, y, z];
  }, 48, 40);
}

const TORSO_W = 1024, TORSO_H = 512;
/** Habit du buste, peint sur la peau : débardeur pour Paul, chemise pour le policier. */
function torsoTexture(o: { skin: string; cloth: string; trim: string; ink: string; text: string; tank: boolean }) {
  return canvasTexture(TORSO_W, TORSO_H, (c) => {
    const Y = (y: number) => TORSO_H * (1 - (y + 0.1) / 0.86);
    c.fillStyle = o.skin; c.fillRect(0, 0, TORSO_W, TORSO_H);
    // u : 0 = côté droit, 0,25 = dos, 0,5 = côté gauche, 0,75 = devant
    const uAt = (mid: number, k: number) => TORSO_W * (mid + k * 0.25); // k de -1 à 1 = d'un côté à l'autre
    if (!o.tank) { c.fillStyle = o.cloth; c.fillRect(0, Y(0.68), TORSO_W, TORSO_H); c.fillStyle = o.trim; c.fillRect(0, Y(0.7), TORSO_W, 12); c.fillStyle = '#10141f'; c.fillRect(0, Y(0.035), TORSO_W, 34); c.fillStyle = '#e9c34a'; c.fillRect(uAt(0.75, 0) - 18, Y(0.03), 36, 24); }
    else {
      // creux des muscles, à peine foncés
      c.fillStyle = 'rgba(30,10,0,.22)';
      for (const mid of [0.25, 0.75]) { c.beginPath(); c.ellipse(uAt(mid, 0), Y(0.52), 7, 60, 0, 0, 7); c.fill(); }
      const shape = (mid: number, neckY: number, neckW: number, strapY: number) => {
        c.beginPath();
        c.moveTo(uAt(mid, -1) - 1, TORSO_H); c.lineTo(uAt(mid, -1) - 1, Y(0.37));
        c.bezierCurveTo(uAt(mid, -0.62), Y(0.38), uAt(mid, -0.52), Y(0.46), uAt(mid, -0.5), Y(strapY));
        c.lineTo(uAt(mid, -0.3), Y(strapY));
        c.bezierCurveTo(uAt(mid, -0.3), Y(neckY + 0.02), uAt(mid, -neckW), Y(neckY), uAt(mid, 0), Y(neckY));
        c.bezierCurveTo(uAt(mid, neckW), Y(neckY), uAt(mid, 0.3), Y(neckY + 0.02), uAt(mid, 0.3), Y(strapY));
        c.lineTo(uAt(mid, 0.5), Y(strapY));
        c.bezierCurveTo(uAt(mid, 0.52), Y(0.46), uAt(mid, 0.62), Y(0.38), uAt(mid, 1) + 1, Y(0.37));
        c.lineTo(uAt(mid, 1) + 1, TORSO_H); c.closePath();
      };
      for (const [mid, ny, nw] of [[0.25, 0.53, 0.2], [0.75, 0.47, 0.24]] as const) {
        shape(mid, ny, nw, 0.69);
        c.fillStyle = o.cloth; c.fill();
        c.save(); c.clip(); shape(mid, ny, nw, 0.72); c.strokeStyle = o.trim; c.lineWidth = 16; c.stroke();
        // plis et relief du dos sous le tissu
        if (mid === 0.25) { c.fillStyle = 'rgba(40,50,90,.08)'; c.beginPath(); c.ellipse(uAt(mid, 0), Y(0.28), 9, 120, 0, 0, 7); c.fill(); }
        c.restore();
      }
      c.fillStyle = o.trim; c.fillRect(0, Y(-0.02), TORSO_W, 8);
    }
    // le nom, lisible de derrière (la texture tourne dans l'autre sens : on écrit en miroir)
    for (const [mid, size] of [[0.25, o.tank ? 104 : 74]] as const) {
      c.save(); c.translate(uAt(mid, 0), Y(o.tank ? 0.33 : 0.42)); c.scale(-1, 1);
      c.font = `900 ${size}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.ink;
      c.fillText(o.text, 0, 0, 300); c.restore();
    }
  });
}

function person(o: { skin: string; dark: string; strong: number; belly: number; sleeve?: string; pants: string; pantsLong: boolean; stripe: string; shoe: string; sole: string; torso: THREE.Texture; head: (b: Bake) => void }): Person {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const k = o.strong;
  const mesh = (b: Bake, parent: THREE.Object3D) => { const m = new THREE.Mesh(b.done(), mat); parent.add(m); return m; };
  const group = (parent: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const root = new THREE.Group();
  const hips = group(root, 0, HIP_Y);
  // bassin
  // (même section que le buste, un peu plus large : la ceinture passe par-dessus le haut)
  const waist: Profile = [[-0.15, 0.5], [-0.08, 0.95], [0, 1.02], [0.065, 1]];
  mesh(new Bake().add(surface((u, v) => { const y = -0.15 + 0.215 * v, t = u * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = at(waist, y); return [0.224 * r * Math.sign(c) * Math.abs(c) ** 0.82, y, 0.164 * r * Math.sign(s) * Math.abs(s) ** 0.82]; }, 32, 10), o.pants), hips);
  const torso = group(hips, 0, 0.02);
  torso.add(new THREE.Mesh(torsoGeometry(o.strong, o.belly), new THREE.MeshStandardMaterial({ map: o.torso, roughness: 0.7 })));
  // cou et trapèzes
  const neck = new Bake().add(limb([[0.6, 0.095 + 0.02 * k], [0.7, 0.075 + 0.02 * k], [0.86, 0.07 + 0.015 * k]]), o.skin);
  if (k > 0.5) for (const s of [-1, 1]) neck.add(ball(), o.skin, [s * 0.14, 0.635, 0.02], [0.15, 0.07, 0.085], [0, 0, -s * 0.45]);
  mesh(neck, torso);

  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * (0.315 + 0.085 * k), 0.545);
    const c = o.sleeve ?? o.skin;
    const up: Profile = [[-0.33, 0.05 + 0.008 * k], [-0.24, 0.056 + 0.02 * k], [-0.15, 0.06 + 0.036 * k], [-0.05, 0.06 + 0.03 * k], [0.02, 0.045]];
    const b = new Bake().add(limb(up), c).add(ball(16), c, [s * 0.012, -0.015, 0], [0.078 + 0.036 * k, 0.09 + 0.03 * k, 0.08 + 0.032 * k]);
    if (k > 0.5) b.add(ball(), c, [0, -0.17, -0.032], [0.066, 0.1, 0.062]).add(ball(), c, [0, -0.13, 0.036], [0.062, 0.115, 0.055]); // biceps, triceps
    mesh(b, sh);
    const el = group(sh, 0, -0.32);
    const fore: Profile = [[-0.27, 0.034], [-0.2, 0.042], [-0.09, 0.05 + 0.022 * k], [0, 0.048 + 0.008 * k], [0.03, 0.03]];
    const f = new Bake().add(limb(fore), c)
      .add(ball(), o.skin, [0, -0.315, -0.005], [0.048, 0.062, 0.056]).add(ball(8), o.skin, [-s * 0.035, -0.3, -0.04], [0.02, 0.036, 0.02]);
    if (!o.sleeve) f.add(cyl(14), o.stripe, [0, -0.245, 0], [0.045, 0.05, 0.045]); // bracelet éponge
    mesh(f, el);
    return { sh, el };
  });

  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * 0.112, -0.04);
    const b = new Bake();
    if (o.pantsLong) b.add(limb([[-0.44, 0.066], [-0.2, 0.092], [0.04, 0.108]]), o.pants);
    else b.add(limb([[-0.45, 0.058], [-0.36, 0.07 + 0.012 * k], [-0.2, 0.09 + 0.02 * k], [0, 0.1]]), o.skin)
      .add(limb([[-0.285, 0.128 + 0.008 * k], [-0.12, 0.126], [0.04, 0.112]], 18), o.pants)
      .add(box(), o.stripe, [s * 0.128, -0.13, 0], [0.014, 0.29, 0.05], [0, 0, s * 0.02]);
    mesh(b, hip);
    const knee = group(hip, 0, -0.43);
    const c = o.pantsLong ? o.pants : o.skin;
    const l = new Bake().add(limb([[-0.4, 0.04], [-0.3, 0.046], [-0.15, 0.062 + 0.016 * k], [-0.04, 0.056], [0.03, 0.05]]), c);
    if (!o.pantsLong) l.add(ball(), c, [0, -0.14, 0.03], [0.055, 0.1, 0.055]).add(cyl(14), '#ffffff', [0, -0.35, 0], [0.052, 0.09, 0.052]); // mollet, chaussette
    mesh(l, knee);
    const foot = group(knee, 0, -0.41);
    mesh(new Bake().add(ball(14), o.shoe, [0, -0.012, -0.045], [0.062, 0.058, 0.135]).add(ball(12), o.shoe, [0, 0.01, 0.03], [0.056, 0.062, 0.062])
      .add(box(), o.sole, [0, -0.052, -0.04], [0.1, 0.024, 0.22]).add(box(), o.stripe, [0, 0.022, 0.088], [0.03, 0.06, 0.02]), foot);
    return { hip, knee, foot };
  });

  const head = group(torso, 0, 0.755);
  const hb = new Bake();
  // crâne, mâchoire, oreilles, nez
  hb.add(ball(26), o.skin, [0, 0.17, 0], [0.142, 0.168, 0.155]).add(ball(20), o.skin, [0, 0.085, -0.035], [0.104, 0.085, 0.108]);
  for (const s of [-1, 1]) hb.add(ball(10), o.skin, [s * 0.142, 0.15, 0.008], [0.022, 0.04, 0.03]);
  hb.add(ball(12), o.skin, [0, 0.135, -0.155], [0.024, 0.026, 0.026]);
  // yeux, sourcils, sourire
  for (const s of [-1, 1]) hb.add(ball(12), '#ffffff', [s * 0.053, 0.182, -0.128], [0.025, 0.021, 0.016]).add(ball(10), '#1c120c', [s * 0.051, 0.182, -0.143], [0.011, 0.012, 0.006])
    .add(box(), o.dark, [s * 0.055, 0.228, -0.138], [0.05, 0.011, 0.014], [0, s * -0.3, s * -0.1]);
  o.head(hb);
  mesh(hb, head);
  return { root, hips, torso, head, arms, legs, springs: [] };
}

/** Paul : peau noire, cheveux crépus, lunettes, très musclé, short et débardeur. */
export function makePaul(): Person {
  const skin = '#7a4a2e', hair = '#1d1512';
  const p = person({
    skin, dark: hair, strong: 1, belly: 0, pants: '#d8262c', pantsLong: false, stripe: '#ffffff', shoe: '#f7f7f7', sole: '#d8262c',
    torso: torsoTexture({ skin, cloth: '#fbfbf7', trim: '#d8262c', ink: '#d8262c', text: 'PAUL', tank: true }),
    head: (b) => {
      // cheveux crépus : une calotte + plein de petites boucles serrées
      b.add(ball(22), hair, [0, 0.215, 0.022], [0.156, 0.148, 0.156]);
      const N = 190;
      for (let i = 0; i < N; i++) {
        const y = 1 - (i / N) * 1.42, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.39996;
        const x = Math.cos(t) * r, z = Math.sin(t) * r;
        // ligne des cheveux : haute sur le front, basse sur la nuque, on dégage les oreilles
        if (z < -0.2 && y < 0.42) continue;
        if (y < -0.02 - Math.max(0, z) * 0.42) continue;
        const j = 0.9 + ((i * 37) % 10) / 45;
        b.add(new THREE.IcosahedronGeometry(1, 1), i % 3 ? hair : '#2a1f1a', [x * 0.158, 0.21 + y * 0.158, 0.02 + z * 0.16], 0.03 * j);
      }
      // sourire
      b.add(new THREE.TorusGeometry(0.036, 0.008, 8, 16, Math.PI * 0.8), '#5a2c1c', [0, 0.098, -0.133], 1, [0.25, 0, Math.PI * 1.1]);
      b.add(ball(12), '#ffffff', [0, 0.076, -0.134], [0.027, 0.009, 0.01]);
      // lunettes noires à verres clairs
      for (const s of [-1, 1]) {
        b.add(new THREE.TorusGeometry(0.043, 0.0075, 10, 26), '#0c0c0f', [s * 0.054, 0.18, -0.162], 1, [0, s * -0.16, 0]);
        b.add(box(), '#0c0c0f', [s * 0.124, 0.19, -0.075], [0.011, 0.014, 0.17], [0, s * -0.28, 0]);
      }
      b.add(box(), '#0c0c0f', [0, 0.186, -0.168], [0.03, 0.01, 0.01]);
    },
  });
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2 });
  p.springs = p.legs.map((l) => { const m = new THREE.Mesh(coil(new Bake(), 0, -0.06, -0.03, 0.2, 0.062).done(), steel); m.visible = false; l.foot.add(m); return m; });
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.22, roughness: 0.05 });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.042, 22), glass); m.position.set(s * 0.054, 0.18, -0.164); m.rotation.y = Math.PI + s * -0.16; p.head.add(m); }
  return p;
}

/** Le policier : uniforme bleu marine, casquette, moustache, un peu de ventre. */
export function makeCop(): Person {
  const skin = '#eab590', navy = '#24386f', dark = '#1a2850';
  const p = person({
    skin, dark: '#6b4526', strong: 0.25, belly: 0.09, sleeve: navy, pants: dark, pantsLong: true, stripe: '#2f4a92', shoe: '#15151a', sole: '#000000',
    torso: torsoTexture({ skin, cloth: navy, trim: '#16224a', ink: '#ffffff', text: 'POLICE', tank: false }),
    head: (b) => {
      b.add(ball(18), '#6b4526', [0, 0.185, 0.03], [0.148, 0.13, 0.145]);
      for (const s of [-1, 1]) b.add(ball(10), '#6b4526', [s * 0.032, 0.108, -0.142], [0.04, 0.017, 0.02], [0, 0, s * -0.25]);
      b.add(cyl(26), dark, [0, 0.272, 0.005], [0.158, 0.07, 0.165]).add(cyl(26, 1.12), navy, [0, 0.335, 0.012], [0.168, 0.075, 0.175]).add(ball(22), navy, [0, 0.368, 0.012], [0.186, 0.028, 0.193]);
      b.add(cyl(22), '#0d0d12', [0, 0.25, -0.13], [0.115, 0.014, 0.1], [0.2, 0, 0]).add(ball(10), '#f0c64a', [0, 0.325, -0.182], [0.026, 0.03, 0.012]);
    },
  });
  p.root.scale.setScalar(0.98);
  return p;
}

export type Pose = 'run' | 'jump' | 'roll' | 'flex' | 'caught' | 'grab';
/** Place les membres. `ph` = avancée de la foulée (radians) ou de la roulade (0..1), `stumble` 0..1 = trébuche. */
export function pose(p: Person, kind: Pose, ph: number, amp = 1, stumble = 0) {
  const s = Math.sin(ph), c = Math.cos(ph);
  p.hips.rotation.set(0, 0, 0); p.torso.rotation.set(0, 0, 0); p.head.rotation.set(0, 0, 0);
  p.hips.position.z = 0;
  if (kind === 'jump') { // un genou haut, les bras lancés ; `amp` 1 en montant → 0 en retombant
    p.legs.forEach((l, i) => { l.hip.rotation.set(i ? 1.45 - amp * 0.2 : -0.15 - amp * 0.35, 0, 0); l.knee.rotation.x = i ? -1.5 : -0.75 - amp * 0.4; l.foot.rotation.x = -0.35; });
    p.arms.forEach((a, i) => { const k = i ? 1 : -1; a.sh.rotation.set(0.5 + amp * 1.7, 0, k * (0.75 - amp * 0.25)); a.el.rotation.x = 0.7; });
    p.hips.position.y = HIP_Y; p.torso.rotation.set(-0.16, 0, 0); p.head.rotation.set(0.08, 0, 0);
    return;
  }
  if (kind === 'roll') { // roulade avant, groupé, autour du centre du corps
    const t = -ph * Math.PI * 2, cy = 0.13, cz = -0.2;
    p.hips.rotation.x = t;
    p.hips.position.y = 0.46 - (cy * Math.cos(t) - cz * Math.sin(t)); p.hips.position.z = -(cy * Math.sin(t) + cz * Math.cos(t));
    p.legs.forEach((l) => { l.hip.rotation.set(2.25, 0, 0); l.knee.rotation.x = -2.35; l.foot.rotation.x = -0.3; });
    p.arms.forEach((a, i) => { a.sh.rotation.set(1.25, 0, (i ? 1 : -1) * 0.12); a.el.rotation.x = 1.5; });
    p.torso.rotation.set(-1.0, 0, 0); p.head.rotation.set(-0.75, 0, 0);
    return;
  }
  if (kind === 'run') {
    p.legs.forEach((l, i) => {
      const k = i ? 1 : -1, sn = s * k, cs = c * k;
      l.hip.rotation.set(0.18 + sn * 0.92 * amp, 0, 0);
      l.knee.rotation.x = -(0.22 + 1.5 * Math.max(0, cs * 0.95 + 0.18) * amp);
      l.foot.rotation.x = 0.1 - 0.45 * Math.max(0, -sn);
    });
    p.arms.forEach((a, i) => { const k = i ? 1 : -1; a.sh.rotation.set(-0.1 - s * k * 0.85 * amp - stumble * 1.6, 0, k * (0.26 + stumble * 0.9)); a.el.rotation.x = 1.5 - s * k * 0.35 - stumble; });
    p.hips.position.y = HIP_Y - 0.03 + Math.abs(c) * 0.075 * amp;
    p.hips.rotation.y = s * 0.13;
    p.torso.rotation.set(-0.15 - stumble * 0.4, -s * 0.26, 0);
    p.head.rotation.set(0.1, s * 0.1, 0);
    return;
  }
  const br = Math.sin(ph) * 0.5 + 0.5; // respiration
  p.legs.forEach((l, i) => { l.hip.rotation.set(0, 0, (i ? 1 : -1) * 0.13); l.knee.rotation.x = -0.04; l.foot.rotation.x = 0; });
  p.hips.position.y = HIP_Y - 0.012;
  if (kind === 'flex') { // double biceps
    p.arms.forEach((a, i) => { const k = i ? 1 : -1; a.sh.rotation.set(0, 0, k * (1.62 + br * 0.05)); a.el.rotation.set(0, 0, k * (1.85 + br * 0.22)); });
    p.torso.rotation.set(0.03, 0, 0); p.head.rotation.set(0, Math.sin(ph * 0.4) * 0.3, 0);
  } else if (kind === 'caught') { // essoufflé, les mains en l'air
    p.arms.forEach((a, i) => { const k = i ? 1 : -1; a.sh.rotation.set(0, 0, k * (2.45 + br * 0.08)); a.el.rotation.set(0, 0, k * 0.55); });
    p.torso.rotation.set(-0.04 - br * 0.06, 0, 0); p.head.rotation.set(-0.12, 0.15, 0.06);
  } else { // le policier : une main sur l'épaule de Paul, l'autre sur la hanche
    p.arms[0].sh.rotation.set(0.25, 0, -1.4); p.arms[0].el.rotation.set(0, 0, 0.12);
    p.arms[1].sh.rotation.set(-0.35, 0, 0.75); p.arms[1].el.rotation.set(0.6, 0, -1.35);
    p.torso.rotation.set(-0.04 - br * 0.05, 0, 0); p.head.rotation.set(0, 0.35, 0);
  }
}
/** Remet les coudes droits quand on repasse à la course (la pose « biceps » les tourne autrement). */
export const straighten = (p: Person) => p.arms.forEach((a) => a.el.rotation.set(0, 0, 0));

// ---------------------------------------------------------------- obstacles
const CAR_COLORS = ['#2f7de1', '#f2b01e', '#2fae66', '#e8e8ec', '#8b46c9', '#ef6a35'];
function wheels(b: Bake, w: number, zs: number[], r: number) { for (const z of zs) for (const s of [-1, 1]) b.add(cyl(16), '#17171b', [s * w, r, z], [r, 0.22, r], [0, 0, Math.PI / 2]).add(cyl(12), '#a9adb8', [s * (w + 0.02), r, z], [r * 0.5, 0.22, r * 0.5], [0, 0, Math.PI / 2]); }

/** L'arrière de l'obstacle (côté Paul) est en z = 0, il s'étend vers -Z. */
function obstacleGeometry(kind: ObsKind, skin: number): THREE.BufferGeometry {
  const b = new Bake();
  if (kind === 'barrier') {
    for (const s of [-1, 1]) b.add(box(), '#3b3f49', [s * 0.82, 0.5, -0.3], [0.09, 1, 0.09]).add(box(), '#3b3f49', [s * 0.82, 0.04, -0.3], [0.14, 0.08, 0.62]).add(cyl(12), '#ff9d1c', [s * 0.82, 1.13, -0.3], [0.1, 0.2, 0.1]);
    for (const [y, o] of [[0.86, 0], [0.45, 1]]) for (let i = 0; i < 7; i++) b.add(box(), (i + o) % 2 ? '#ffffff' : '#e02424', [-0.9 + i * 0.3, y, -0.24], [0.3, 0.27, 0.06]);
  } else if (kind === 'bins') {
    ['#2e8b57', '#e7b416'].forEach((c, i) => {
      const x = i ? 0.47 : -0.47;
      b.add(cyl(4, 1.16), '#3d434d', [x, 0.55, -0.45], [0.5, 0.95, 0.5], [0, Math.PI / 4, 0]).add(box(), c, [x, 1.08, -0.45], [0.88, 0.12, 0.9]).add(box(), c, [x, 1.06, 0.02], [0.6, 0.06, 0.08]);
      for (const s of [-1, 1]) b.add(cyl(12), '#17171b', [x + s * 0.3, 0.13, -0.1], [0.13, 0.1, 0.13], [0, 0, Math.PI / 2]);
    });
  } else if (kind === 'car') {
    const c = CAR_COLORS[skin % CAR_COLORS.length];
    wheels(b, 0.8, [-0.85, -3.35], 0.33);
    b.add(box(), c, [0, 0.62, -2.1], [1.82, 0.56, 4.1]).add(ball(18), c, [0, 0.84, -3.35], [0.9, 0.18, 0.8]).add(ball(18), c, [0, 0.86, -0.62], [0.9, 0.14, 0.6]);
    b.add(cyl(4, 0.78), '#1d2836', [0, 1.13, -1.95], [1.17, 0.52, 1.62], [0, Math.PI / 4, 0]).add(box(), c, [0, 1.4, -1.95], [1.3, 0.07, 1.8]);
    b.add(box(), '#2a2d35', [0, 0.42, -0.02], [1.8, 0.2, 0.12]).add(box(), '#f4f4f4', [0, 0.62, -0.03], [0.5, 0.13, 0.04]);
    for (const s of [-1, 1]) b.add(box(), '#ff2b2b', [s * 0.72, 0.76, -0.035], [0.3, 0.15, 0.05]).add(box(), '#ffb13d', [s * 0.5, 0.76, -0.035], [0.12, 0.15, 0.05]);
  } else if (kind === 'van') {
    const c = ['#f5f5f5', '#ffd23e', '#6cc3ef'][skin % 3];
    wheels(b, 0.84, [-0.95, -4.4], 0.36);
    b.add(box(), c, [0, 1.28, -2.2], [1.94, 1.85, 4.3]).add(box(), c, [0, 0.85, -4.85], [1.88, 0.95, 1.05]).add(cyl(4, 0.8), '#1d2836', [0, 1.62, -4.45], [1.28, 0.85, 1], [0, Math.PI / 4, 0]);
    b.add(box(), '#1d2836', [-0.44, 1.72, -0.04], [0.72, 0.55, 0.04]).add(box(), '#1d2836', [0.44, 1.72, -0.04], [0.72, 0.55, 0.04]).add(box(), '#9a9da6', [0, 1.25, -0.035], [0.03, 1.7, 0.04]);
    b.add(box(), '#2a2d35', [0, 0.36, -0.02], [1.94, 0.22, 0.14]).add(box(), '#f4f4f4', [0.45, 0.66, -0.03], [0.5, 0.13, 0.05]);
    for (const s of [-1, 1]) b.add(box(), '#ff2b2b', [s * 0.86, 1, -0.03], [0.15, 0.42, 0.06]);
  } else if (kind === 'beam') {
    // portique de chantier : on passe dessous en roulant (flèches vers le bas)
    for (const s of [-1, 1]) b.add(box(), '#3b3f49', [s * 1.14, 1.2, -0.25], [0.1, 2.4, 0.14]).add(box(), '#3b3f49', [s * 1.14, 0.05, -0.25], [0.2, 0.1, 0.7]).add(cyl(12), '#ff4d2e', [s * 1.14, 2.47, -0.25], [0.09, 0.16, 0.09]);
    b.add(box(), '#1d2430', [0, 1.74, -0.25], [2.2, 1.14, 0.1]).add(box(), '#ffcf1f', [0, 1.74, -0.19], [2.06, 1, 0.04]);
    for (const x of [-0.62, 0, 0.62]) b.add(cyl(3), '#1d2430', [x, 1.56, -0.165], [0.27, 0.03, 0.2], [Math.PI / 2, 0, 0]).add(box(), '#1d2430', [x, 1.9, -0.165], [0.17, 0.36, 0.03]);
    for (let i = 0; i < 9; i++) b.add(box(), i % 2 ? '#1d2430' : '#ffcf1f', [-0.98 + i * 0.245, 1.21, -0.17], [0.245, 0.1, 0.05]);
  } else if (kind === 'ramp') {
    // rampe jaune qui monte jusqu'au toit du tram
    const L = 6, H = 3.3, w = 2.2, tilt = Math.atan2(H, L);
    const side = new THREE.Shape(); side.moveTo(0, 0); side.lineTo(L, 0); side.lineTo(L, H); side.closePath();
    b.add(new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false }), '#c98a12', [-w / 2, 0, 0], 1, [0, Math.PI / 2, 0]);
    const on = (t: number, x: number, sx: number, len: number, c: string, up: number) => b.add(box(), c, [x, H * t + up * Math.cos(tilt), -L * t + up * Math.sin(tilt)], [sx, 0.05, len], [tilt, 0, 0]);
    on(0.5, 0, w, 6.8, '#ffc928', 0);
    for (const s of [-1, 1]) on(0.5, s * 1.03, 0.14, 6.8, '#e02424', 0.03);
    for (const t of [0.14, 0.38, 0.62, 0.86]) for (const s of [-1, 1]) b.add(box(), '#ffffff', [s * 0.3, H * t + 0.045, -L * t], [0.85, 0.05, 0.24], [tilt, -s * 0.6, 0]); // chevrons « monte ! »
  } else if (kind === 'tram') {
    const c = ['#0f9f8f', '#7c3fd1', '#e23b5a'][skin % 3];
    b.add(box(), '#23262e', [0, 0.28, -6], [1.9, 0.42, 11]).add(box(), '#fbfbf8', [0, 1.75, -6], [2.24, 2.6, 11.86]).add(box(), c, [0, 0.86, -6], [2.27, 0.75, 11.9]);
    b.add(box(), '#cfd4dc', [0, 3.17, -6], [2.2, 0.26, 12]).add(box(), '#aeb5c1', [0, 3.31, -6], [1.2, 0.02, 12]);
    for (const s of [-1, 1]) {
      b.add(box(), c, [s * 1.07, 3.31, -6], [0.12, 0.04, 12]);
      for (let i = 0; i < 6; i++) b.add(box(), '#1d2836', [s * 1.11, 2.05, -1.35 - i * 1.86], [0.06, 1.05, 1.55]);
      b.add(box(), '#ff2b2b', [s * 0.85, 1, -0.03], [0.24, 0.16, 0.06]);
    }
    b.add(box(), '#1d2836', [0, 2.1, -0.05], [1.9, 1.1, 0.06]).add(box(), '#ffa726', [0, 2.86, -0.05], [0.9, 0.16, 0.06]);
  } else {
    const c = ['#20a884', '#e4572e', '#3f6fe0'][skin % 3];
    wheels(b, 0.94, [-2.3, -3.4, -10.4], 0.45);
    b.add(box(), '#f3f3ef', [0, 1.72, -6.5], [2.2, 2.75, 13]).add(box(), c, [0, 0.75, -6.5], [2.23, 0.85, 13.03]).add(box(), c, [0, 3.12, -6.5], [2.1, 0.12, 12.8]);
    b.add(box(), '#1d2836', [0, 2.12, -0.02], [1.85, 0.95, 0.08]).add(box(), '#15171c', [0, 2.82, -0.02], [1.5, 0.3, 0.08]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) b.add(box(), '#1d2836', [s * 1.09, 2.08, -1.25 - i * 1.75], [0.06, 1.05, 1.5]);
      b.add(box(), '#ff2b2b', [s * 0.92, 1.35, -0.01], [0.17, 0.4, 0.07]);
    }
    // numéro de ligne : 67, en barrettes orange
    const seg = (x: number, y: number, w: number, h: number) => b.add(box(), '#ffa726', [x, y, 0.03], [w, h, 0.02]);
    seg(-0.14, 2.92, 0.13, 0.03); seg(-0.19, 2.82, 0.03, 0.22); seg(-0.14, 2.82, 0.13, 0.03); seg(-0.09, 2.77, 0.03, 0.1); seg(-0.14, 2.72, 0.13, 0.03);
    seg(0.12, 2.92, 0.14, 0.03); seg(0.17, 2.82, 0.03, 0.22);
  }
  return b.done();
}

// ---------------------------------------------------------------- objets à ramasser
function itemGroup(kind: ItemKind, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'coin') {
    const b = new Bake().add(cyl(28), '#ffc21a', [0, 0, 0], [0.36, 0.085, 0.36], [Math.PI / 2, 0, 0]).add(new THREE.TorusGeometry(0.34, 0.05, 10, 30), '#ffde5c');
    for (const s of [-1, 1]) b.add(box(), '#e08f00', [-0.07, 0, s * 0.045], [0.07, 0.34, 0.02]).add(new THREE.TorusGeometry(0.085, 0.032, 6, 16), '#e08f00', [0.02, 0.075, s * 0.045]); // un « P »
    g.add(new THREE.Mesh(b.done(), mat));
  } else if (kind === 'dumbbell') {
    const b = new Bake().add(cyl(14), '#dfe4ec', [0, 0, 0], [0.055, 0.95, 0.055], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) b.add(cyl(6), '#2b3340', [s * 0.33, 0, 0], [0.31, 0.17, 0.31], [0, 0, Math.PI / 2]).add(cyl(6), '#3d8bff', [s * 0.33, 0, 0], [0.24, 0.185, 0.24], [0, 0, Math.PI / 2]).add(cyl(6), '#2b3340', [s * 0.48, 0, 0], [0.23, 0.12, 0.23], [0, 0, Math.PI / 2]);
    const m = new THREE.Mesh(b.done(), mat); m.rotation.z = 0.35; g.add(m);
  } else if (kind === 'spring') {
    // chaussures à ressort vertes
    const b = new Bake();
    for (const s of [-1, 1]) {
      const x = s * 0.23;
      coil(b, x, -0.08, 0, 0.34, 0.13);
      b.add(ball(16), '#22c55e', [x, 0.04, -0.1], [0.15, 0.13, 0.27]).add(ball(14), '#22c55e', [x, 0.15, 0.1], [0.13, 0.19, 0.14]).add(cyl(14), '#ffffff', [x, 0.31, 0.1], [0.115, 0.06, 0.12]).add(box(), '#ffffff', [x, -0.06, -0.05], [0.28, 0.06, 0.5]);
      for (const z of [-0.18, -0.1, -0.02]) b.add(box(), '#ffffff', [x, 0.165 + (z + 0.1) * 0.25, z], [0.16, 0.025, 0.035]);
    }
    g.add(new THREE.Mesh(b.done(), mat));
  } else if (kind === 'shaker') {
    // shaker de protéines : gobelet clair, dose de poudre au chocolat visible, couvercle violet à clapet
    const tex = canvasTexture(1024, 384, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, '#f3f0fb'); g.addColorStop(0.24, '#f3f0fb'); g.addColorStop(0.27, '#b07a4c'); g.addColorStop(1, '#8a5630');
      c.fillStyle = g; c.fillRect(0, 0, 1024, 384);
      c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 40; i++) c.fillRect((i * 1024) / 40, 330 - (i % 5) * 55, 12, 5);
      for (let i = 0; i < 2; i++) {
        const x = 256 + i * 512;
        c.fillStyle = '#7c3aed'; c.beginPath(); c.roundRect(x - 176, 120, 352, 190, 30); c.fill();
        c.fillStyle = '#fff'; c.font = '900 104px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PROT', x, 192, 320); c.font = '900 58px "Arial Black", Arial, sans-serif'; c.fillText('× 100', x, 272, 300);
      }
    });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.22, 0.72, 28, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 })));
    const b = new Bake().add(cyl(28), '#7c3aed', [0, 0.41, 0], [0.31, 0.13, 0.31]).add(cyl(28, 0.86), '#5b21b6', [0, 0.51, 0], [0.29, 0.08, 0.29]).add(cyl(16), '#facc15', [0.1, 0.6, 0], [0.09, 0.12, 0.09]).add(box(), '#facc15', [-0.08, 0.57, 0], [0.26, 0.05, 0.12]).add(cyl(24), '#6f4526', [0, -0.35, 0], [0.22, 0.03, 0.22]);
    b.add(new THREE.TorusGeometry(0.12, 0.022, 8, 20, Math.PI), '#5b21b6', [0, 0.55, 0.05]);
    const m = new THREE.Group(); m.add(new THREE.Mesh(b.done(), mat)); g.add(m);
  } else {
    // bucket de poulet : rayures rouges et blanches, pilons qui dépassent
    const tex = canvasTexture(1024, 256, (c) => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256);
      c.fillStyle = '#d3122a'; for (let i = 0; i < 16; i++) c.fillRect(i * 64, 0, 32, 256);
      for (let i = 0; i < 3; i++) {
        const x = 170 + i * 341;
        c.fillStyle = '#fff'; c.fillRect(x - 112, 62, 224, 132); c.fillStyle = '#d3122a'; c.fillRect(x - 104, 70, 208, 116);
        c.fillStyle = '#fff'; c.font = '900 92px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KFC', x, 132, 190);
      }
    });
    const side = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.31, 0.62, 28, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }));
    const b = new Bake().add(new THREE.TorusGeometry(0.42, 0.028, 8, 30), '#ffffff', [0, 0.31, 0], 1, [Math.PI / 2, 0, 0]).add(cyl(24), '#8a4a16', [0, 0.27, 0], [0.4, 0.04, 0.4]);
    for (let i = 0; i < 6; i++) {
      const t = i * 1.05, r = i ? 0.22 : 0;
      b.add(ball(12), i % 2 ? '#c9761f' : '#dd8f2f', [Math.cos(t) * r, 0.38, Math.sin(t) * r], [0.15, 0.17, 0.14], [Math.sin(t) * 0.4, 0, -Math.cos(t) * 0.4]);
      if (i % 2) b.add(cyl(8), '#fff3dc', [Math.cos(t) * 0.33, 0.57, Math.sin(t) * 0.33], [0.032, 0.2, 0.032], [Math.sin(t) * 0.5, 0, -Math.cos(t) * 0.5]).add(ball(8), '#fff3dc', [Math.cos(t) * 0.385, 0.67, Math.sin(t) * 0.385], 0.052);
    }
    g.add(side, new THREE.Mesh(b.done(), mat));
  }
  return g;
}

// ---------------------------------------------------------------- la rue
function buildingGeometry(i: number): THREE.BufferGeometry {
  const b = new Bake();
  const wall = ['#f0dfc0', '#e8b79a', '#f3ead8', '#c9d6df', '#e9c987', '#d98f77'][i], floors = [4, 3, 5, 6, 3, 4][i], H = 3.6 + floors * 2.7, W = 10.8, D = 8;
  // façade en x = 0 (côté rue, vers +X), profondeur vers -X
  b.add(box(), wall, [-D / 2, H / 2, 0], [D, H, W]);
  b.add(box(), '#fff8ea', [0.08, 3.5, 0], [0.3, 0.2, W]).add(box(), '#fff8ea', [0.1, H - 0.1, 0], [0.45, 0.3, W]);
  if (i !== 3) b.add(cyl(4, 0.8), '#59657a', [-D / 2, H + 0.9, 0], [Math.SQRT1_2, 1.8, Math.SQRT1_2], [0, Math.PI / 4, 0]);
  else b.add(box(), '#8d99a8', [-D / 2, H + 0.4, 0], [D * 0.5, 0.8, W * 0.5]);
  for (let f = 0; f < floors; f++) for (let k = 0; k < 4; k++) {
    const z = -W / 2 + W * (k + 0.5) / 4, y = 5 + f * 2.7;
    b.add(box(), '#fffaf0', [0.02, y, z], [0.1, 1.75, 1.2]).add(box(), (f * 3 + k * 5 + i) % 7 === 0 ? '#ffe9a3' : '#4f7391', [0.05, y, z], [0.1, 1.5, 0.95]).add(box(), '#fffaf0', [0.09, y, z], [0.06, 1.5, 0.07]);
    if (i % 2 === 0) b.add(box(), '#2f3440', [0.25, y - 0.62, z], [0.05, 0.5, 1.35]).add(box(), '#cfc4ae', [0.18, y - 0.9, z], [0.32, 0.08, 1.4]);
    else for (const s of [-1, 1]) b.add(box(), ['', '#3f7f6b', '', '#53678a', '', '#a64b3a'][i], [0.06, y, z + s * 0.8], [0.08, 1.6, 0.42]);
  }
  // boutiques au rez-de-chaussée
  const shop = ['#c8372d', '#1f7a5c', '#e09a1b', '#2f5fb3', '#7b3fa0', '#c8372d'][i];
  b.add(box(), '#39424f', [0.03, 1.55, 0], [0.12, 2.7, W * 0.9]).add(box(), '#a9d3e6', [0.07, 1.5, -1.6], [0.1, 2, 4.6]).add(box(), '#6b4a30', [0.08, 1.25, 3.2], [0.1, 2.4, 1.4]).add(box(), shop, [0.12, 3, 0], [0.2, 0.6, W * 0.9]);
  for (let k = 0; k < 8; k++) b.add(box(), k % 2 ? '#ffffff' : shop, [0.75, 2.55, -W * 0.45 + W * 0.9 * (k + 0.5) / 8], [1.35, 0.08, W * 0.9 / 8], [0, 0, -0.32]);
  return b.done();
}
function propGeometry(i: number): THREE.BufferGeometry {
  const b = new Bake();
  if (i === 0) { // arbre
    b.add(cyl(8, 0.7), '#7a5434', [0, 1.3, 0], [0.16, 2.6, 0.16]).add(box(), '#5d4a3a', [0, 0.05, 0], [1.1, 0.1, 1.1]);
    for (const [x, y, z, r, c] of [[0, 3.6, 0, 1.25, '#4fae4b'], [0.6, 3.1, 0.3, 0.85, '#3f9a41'], [-0.6, 3.2, -0.3, 0.9, '#5fc05a'], [0, 4.5, 0.1, 0.8, '#6fd067']] as const) b.add(new THREE.IcosahedronGeometry(1, 2), c, [x, y, z], r);
  } else if (i === 1) { // lampadaire
    b.add(cyl(8), '#2c4a43', [0, 2.3, 0], [0.07, 4.6, 0.07]).add(cyl(10, 0.6), '#2c4a43', [0, 0.25, 0], [0.18, 0.5, 0.18]).add(cyl(6, 1.5), '#fff2c0', [0, 4.85, 0], [0.17, 0.5, 0.17]).add(cyl(6, 0.2), '#2c4a43', [0, 5.2, 0], [0.32, 0.25, 0.32]);
  } else { // banc et bac à fleurs
    b.add(box(), '#9a6a3c', [0, 0.5, 0], [0.55, 0.09, 1.7]).add(box(), '#9a6a3c', [-0.26, 0.85, 0], [0.07, 0.4, 1.7]).add(box(), '#8f8a80', [0, 0.32, 1.9], [0.8, 0.64, 0.8]);
    for (let k = 0; k < 7; k++) b.add(ball(8), ['#ff6f91', '#ffd23e', '#ffffff'][k % 3], [Math.cos(k) * 0.25, 0.8 + (k % 2) * 0.12, 1.9 + Math.sin(k * 2) * 0.25], 0.13).add(ball(8), '#4fae4b', [Math.cos(k + 2) * 0.27, 0.68, 1.9 + Math.sin(k + 1) * 0.27], 0.15);
    for (const s of [-0.7, 0.7]) b.add(box(), '#2c2f36', [0, 0.24, s], [0.5, 0.48, 0.07]);
  }
  return b.done();
}

/** Bibliothèque : chaque modèle est fabriqué une fois puis partagé. */
export function makeModels() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15, emissive: '#ffffff', emissiveIntensity: 0 });
  const obs = new Map<string, THREE.BufferGeometry>();
  const items: Partial<Record<ItemKind, THREE.Group>> = {};
  return {
    mat,
    obstacle(kind: ObsKind, skin: number) {
      const s = kind === 'car' ? skin % 6 : kind === 'van' || kind === 'bus' || kind === 'tram' ? skin % 3 : 0;
      const key = kind + s;
      if (!obs.has(key)) obs.set(key, obstacleGeometry(kind, s));
      return new THREE.Mesh(obs.get(key)!, mat);
    },
    item(kind: ItemKind) { return (items[kind] ??= itemGroup(kind, shiny)).clone(); },
    buildings: Array.from({ length: 6 }, (_, i) => buildingGeometry(i)),
    props: Array.from({ length: 3 }, (_, i) => propGeometry(i)),
  };
}
