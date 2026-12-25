// Scène 3D de « Cours, Paul, cours ! » : caméra derrière Paul, trois voies vers l'horizon (façon Subway Surfers).
// Chargé à la demande (three.js est lourd) par PaulRunner.tsx. Paul reste en z = 0, c'est la rue qui défile vers lui.
import * as THREE from 'three';
import { canvasTexture, makeCop, makeModels, makePaul, pose, straighten, type Pose } from './paulModels';
import { LANE, OBS, ROLL_TIME, type Item, type Obstacle, type PaulEvent, type PaulSim } from './paulTrack';

// La route plonge doucement au loin : les objets arrivent de derrière l'horizon au lieu d'apparaître d'un coup.
const BEND = 'mvPosition = modelViewMatrix * mvPosition;';
const chunks = THREE.ShaderChunk as Record<string, string>;
if (!chunks.project_vertex.includes('0.00135')) chunks.project_vertex = chunks.project_vertex.replace(BEND, `${BEND}\n\tmvPosition.y -= 0.00135 * mvPosition.z * mvPosition.z;`);

const ROAD_W = LANE * 3 + 0.7;
const VIEW = 150; // m visibles devant
const SLOT = 11; // un immeuble tous les 11 m
const SIDE = ROAD_W / 2 + 3.6;
const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export interface PaulScene {
  /** `intro` : 0 (Paul de face) → 1 (vue de derrière, il court) ; `over` : secondes depuis la capture, -1 sinon */
  update: (dt: number, intro: number, over: number) => void;
  event: (e: PaulEvent) => void;
  dispose: () => void;
}

export function createPaulScene(host: HTMLElement, sim: PaulSim): PaulScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = canvasTexture(512, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, '#3fa2ee'); g.addColorStop(0.3, '#a5dbfb'); g.addColorStop(0.42, '#ffeccb'); g.addColorStop(1, '#ffe2b4');
    c.fillStyle = g; c.fillRect(0, 0, 512, 1024);
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (const [x, y, s] of [[90, 90, 1], [380, 150, 1.25], [240, 235, 0.7], [470, 40, 0.8]]) for (const [dx, dy, r] of [[-38, 6, 20], [-14, -6, 28], [16, -2, 24], [40, 8, 17]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, 7); c.fill(); }
  });
  scene.fog = new THREE.Fog('#ffe9c6', 55, VIEW);
  const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 260);
  scene.add(new THREE.HemisphereLight('#dcefff', '#b79c7c', 1.9));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4); sun.position.set(-5, 9, 7); scene.add(sun);
  const rim = new THREE.DirectionalLight('#ffd9a0', 1.3); rim.position.set(6, 5, -8); scene.add(rim);

  const models = makeModels();

  // ---- route et trottoirs (textures qui défilent)
  const strip = (w: number, x: number, y: number, tex: THREE.Texture, metres: number) => {
    const L = VIEW + 60;
    const geo = new THREE.PlaneGeometry(w, L, 1, 70); geo.rotateX(-Math.PI / 2);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, L / metres);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
    m.position.set(x, y, 30 - L / 2); scene.add(m);
    return (d: number) => { tex.offset.y = (d / metres) % 1; };
  };
  const road = strip(ROAD_W, 0, 0, canvasTexture(512, 512, (c) => {
    c.fillStyle = '#5b6070'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${0.03 + hash(i) * 0.05})`; c.fillRect(hash(i + 0.3) * 512, hash(i + 0.7) * 512, 3, 3); }
    const px = 512 / ROAD_W;
    c.fillStyle = '#ffffff'; for (const s of [-0.5, 0.5]) c.fillRect(256 + s * LANE * px - 5, 60, 10, 270);
    c.fillStyle = '#ffd34d'; c.fillRect(6, 0, 8, 512); c.fillRect(498, 0, 8, 512);
  }), 7);
  const pave = () => canvasTexture(256, 256, (c) => {
    c.fillStyle = '#d9cfc0'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#b9ad9b'; c.lineWidth = 4;
    for (let i = 0; i <= 2; i++) { c.strokeRect(i * 128 - 64, -4, 128, 132); c.strokeRect(i * 128 - 128, 128, 128, 132); }
  });
  const walks = [-1, 1].map((s) => strip(7, s * (ROAD_W / 2 + 3.5), 0.16, pave(), 3));
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.22, 0.2, VIEW + 60, 1, 1, 70); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#f4eee2' })); m.position.set(s * (ROAD_W / 2 + 0.06), 0.09, 30 - (VIEW + 60) / 2); scene.add(m); }

  // ---- immeubles et mobilier : une réserve de modèles replacés au fil de la route
  const N = Math.ceil((VIEW + 35) / SLOT);
  const houses = [-1, 1].flatMap((side) => Array.from({ length: N }, () => { const m = new THREE.Mesh(models.buildings[0], models.mat); m.rotation.y = side > 0 ? Math.PI : 0; m.position.x = side * SIDE; scene.add(m); return { m, side }; }));
  const props = [-1, 1].flatMap((side) => Array.from({ length: N }, () => { const m = new THREE.Mesh(models.props[0], models.mat); m.rotation.y = side > 0 ? Math.PI : 0; m.position.x = side * (ROAD_W / 2 + 1.1); scene.add(m); return { m, side }; }));
  const placeStreet = (d: number) => {
    const first = Math.floor((d - 32) / SLOT);
    houses.forEach(({ m, side }, k) => { const i = first + (k % N); m.geometry = models.buildings[Math.floor(hash(i * 2 + (side > 0 ? 0.5 : 0)) * 6)]; m.position.z = -(i * SLOT - d); });
    props.forEach(({ m, side }, k) => { const i = first + (k % N); m.geometry = models.props[[0, 1, 0, 2][(((i + (side > 0 ? 1 : 0)) % 4) + 4) % 4]]; m.position.z = -(i * SLOT + 5.5 - d); });
  };

  // ---- personnages et ombres
  const paul = makePaul(), cop = makeCop();
  scene.add(paul.root, cop.root);
  const shadowTex = canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, 'rgba(20,15,40,.55)'); g.addColorStop(1, 'rgba(20,15,40,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const shadowGeo = new THREE.PlaneGeometry(1, 1, 1, 6); shadowGeo.rotateX(-Math.PI / 2);
  const shadow = (w: number, l: number) => { const m = new THREE.Mesh(shadowGeo, shadowMat); m.scale.set(w, 1, l); m.position.y = 0.02; return m; };
  const paulSh = shadow(1.5, 1.2), copSh = shadow(1.3, 1.1); scene.add(paulSh, copSh);

  // ---- objets de la route
  const haloTex = (rgb: string) => canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, `rgba(${rgb},.85)`); g.addColorStop(0.45, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const halos = { shaker: new THREE.MeshBasicMaterial({ map: haloTex('190,90,255'), transparent: true, depthWrite: false }), spring: new THREE.MeshBasicMaterial({ map: haloTex('70,240,130'), transparent: true, depthWrite: false }), dumbbell: new THREE.MeshBasicMaterial({ map: haloTex('90,180,255'), transparent: true, depthWrite: false }), bucket: new THREE.MeshBasicMaterial({ map: haloTex('255,220,90'), transparent: true, depthWrite: false }) };
  const obsM = new Map<number, THREE.Group>(), itemM = new Map<number, THREE.Group>();
  const flying: { g: THREE.Group; v: THREE.Vector3; spin: THREE.Vector3; t: number; life: number }[] = [];
  /** Projette un obstacle : il tourne autour de son centre et s'envole devant Paul. */
  const launch = (o: Obstacle, power: number) => {
    const g = obsM.get(o.id); if (!g) return;
    obsM.delete(o.id);
    const s = OBS[o.kind], body = g.children[0], piv = new THREE.Group();
    piv.position.set(0, s.top / 2, -s.len / 2); body.position.set(0, -s.top / 2, s.len / 2);
    g.children[1].visible = false; piv.add(body); g.add(piv); g.userData.piv = piv;
    const off = o.lane * LANE - sim.x, dir = Math.abs(off) > 0.8 ? Math.sign(off) : Math.random() < 0.5 ? -1 : 1, heavy = s.len > 2;
    flying.push({ g, v: power > 1 ? new THREE.Vector3(dir * (heavy ? 7 : 10) * (0.7 + Math.random() * 0.6), heavy ? 21 : 17, -(heavy ? 26 : 22)) : new THREE.Vector3(dir * 5, 7, -16), spin: new THREE.Vector3(-(heavy ? 4.5 : 9), power > 1 ? dir * -2.5 : 0, dir * (heavy ? 3 : 6)), t: 0, life: power > 1 ? 1.9 : 1.4 });
  };
  const addObs = (o: Obstacle) => { const g = new THREE.Group(); const s = OBS[o.kind]; g.add(models.obstacle(o.kind, o.skin)); const sh = shadow(s.hw * 2.6, s.len * 1.25 + 0.5); sh.position.z = -s.len / 2; g.add(sh); g.position.x = o.lane * LANE; scene.add(g); obsM.set(o.id, g); return g; };
  const addItem = (o: Item) => {
    const g = new THREE.Group(), it = models.item(o.kind);
    it.name = 'spin'; it.position.y = 0.95; if (o.kind !== 'coin') it.scale.setScalar(1.2);
    g.add(it);
    if (o.kind !== 'coin') { const h = new THREE.Mesh(shadowGeo, halos[o.kind]); h.scale.set(2, 1, 2); h.position.y = 0.03; g.add(h); }
    else if (o.y === 0 || o.y > 3) g.add(shadow(0.8, 0.6)); // (pas d'ombre sous les pièces en arc de cercle)
    g.position.set(o.lane * LANE, o.y, 0); scene.add(g); itemM.set(o.id, g); return g;
  };

  // ---- « +100 », étincelles
  const popTex = new Map<string, THREE.SpriteMaterial>();
  const pops: { s: THREE.Sprite; t: number; x: number; y: number; big: number }[] = [];
  const pop = (text: string, color: string, big = 1) => {
    if (!popTex.has(text)) popTex.set(text, new THREE.SpriteMaterial({ depthTest: false, map: canvasTexture(384, 128, (c) => { c.font = '900 84px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#fff'; c.strokeText(text, 192, 66, 350); c.fillStyle = color; c.fillText(text, 192, 66, 350); }) }));
    const s = new THREE.Sprite(popTex.get(text)!.clone()); s.renderOrder = 9; scene.add(s); pops.push({ s, t: 0, x: sim.x, y: sim.y, big });
  };
  const sparks = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.075), new THREE.MeshBasicMaterial(), 90); sparks.frustumCulled = false; scene.add(sparks);
  const bits = Array.from({ length: 90 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9 }));
  let nextBit = 0;
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const burst = (n: number, color: string, x: number, y: number, z: number, f: number) => { for (let i = 0; i < n; i++) { const b = bits[nextBit]; b.p.set(x, y, z); b.v.set((Math.random() - 0.5) * f, Math.random() * f * 0.8, (Math.random() - 0.5) * f); b.t = 0; sparks.setColorAt(nextBit, col.set(color)); nextBit = (nextBit + 1) % 90; } if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true; };
  // éclair d'explosion, aura de Paul invincible, traits de vitesse
  const glow = canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const flash = (color: string) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); return s; };
  const booms = Array.from({ length: 4 }, () => ({ s: flash('#ff9a2e'), t: 9 }));
  booms.forEach((b) => { b.s.material.depthTest = false; });
  let nextBoom = 0;
  const aura = flash('#ffd23e');
  const paulMats = new Set<THREE.MeshStandardMaterial>(); paul.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && !m.transparent) paulMats.add(m); });
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.025, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, fog: false }), 36); streaks.frustumCulled = false; scene.add(streaks);
  const wind = Array.from({ length: 36 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (2.6 + hash(i) * 3), y: 0.6 + hash(i + 50) * 5.5, z: -hash(i + 90) * 60 }));
  burst(90, '#ffffff', 0, -9, 0, 0); bits.forEach((b) => { b.t = 9; });

  // ---- caméra
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let shake = 0, stumble = 0, tilt = 0, phase = 0, copX = 0, copZ = 6, camX = 0, time = 0, wasIntro = true;
  let copNear = 0; // le policier revient tout près juste après un choc
  let copDist = 3.4, camY = 0, squash = 0, lift = 0, bulk = 1;
  // chemin de Paul : le policier refait les mêmes sauts, roulades et rampes, un peu après
  type Step = { d: number; x: number; y: number; f: number; k: Pose; ph: number };
  let trail: Step[] = [];

  const resize = () => { const w = host.clientWidth || 360, h = host.clientHeight || 520; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(host);

  const setPose = (p: typeof paul, k: Pose, ph: number, amp = 1, st = 0) => { straighten(p); pose(p, k, ph, amp, st); };

  return {
    event(e) {
      if (e.t === 'item') {
        const g = itemM.get(e.item.id); if (g) { scene.remove(g); itemM.delete(e.item.id); }
        const k = e.item.kind;
        pop({ coin: '+100', dumbbell: '+300', bucket: '+500', spring: 'BOING !', shaker: 'PROT !' }[k], { coin: '#e39300', dumbbell: '#1f6fe0', bucket: '#d3122a', spring: '#16a34a', shaker: '#7c3aed' }[k], k === 'coin' ? 0.55 : 0.95);
        burst(k === 'coin' ? 5 : 16, { coin: '#ffd23e', dumbbell: '#7cc4ff', bucket: '#ffb347', spring: '#5df08d', shaker: '#c084fc' }[k], e.item.lane * LANE, e.item.y + 1, 0, 5);
        if (k === 'shaker') { bulk = 1.35; copNear = 0; }
      } else if (e.t === 'smash') {
        const o = e.obstacle, big = OBS[o.kind].len > 2;
        if (!obsM.has(o.id)) addObs(o);
        obsM.get(o.id)!.position.z = -(o.z - sim.dist);
        launch(o, 2);
        shake = Math.max(shake, big ? 0.7 : 0.35);
        const h = Math.min(1.5, OBS[o.kind].top * 0.6);
        burst(big ? 26 : 14, '#ffb02e', sim.x, sim.y + h, -1, big ? 13 : 9); burst(big ? 12 : 6, '#ffffff', sim.x, sim.y + h, -1, 9);
        const b = booms[nextBoom]; nextBoom = (nextBoom + 1) % 4; b.t = 0; b.s.position.set(sim.x, sim.y + h, -1.2); b.s.userData.big = big ? 7.5 : 4.5;
        pop(big ? 'BOUM !' : 'PAF !', '#ea580c', 0.75);
      } else if (e.t === 'jump') { if (e.spring) burst(10, '#5df08d', sim.x, sim.y + 0.1, 0.2, 4);
      } else if (e.t === 'land') { squash = Math.min(1, e.fall / 3); if (e.fall > 1) burst(e.fall > 2.5 ? 12 : 5, '#d9d2c4', sim.x, sim.y + 0.08, 0.1, 3 + e.fall * 0.5);
      } else if (e.t === 'hit') {
        shake = 1; stumble = 1; copNear = 1;
        pop('AÏE !', '#e02424', 0.95);
        burst(18, '#ffffff', sim.x, sim.y + 1, -0.4, 6);
        if (OBS[e.obstacle.kind].len < 2) launch(e.obstacle, 1);
      }
    },
    update(dt, intro, over) {
      time += dt;
      const d = sim.dist, running = over < 0 && intro >= 0.35;
      road(d); walks.forEach((f) => f(d)); placeStreet(d);
      const speed = over < 0 ? (intro < 1 ? 11 : sim.speed) : 0;
      phase += dt * (running ? 7.2 + speed * 0.24 : 3);

      // obstacles
      const seen = new Set<number>();
      for (const o of sim.track.obstacles) {
        if (o.z > d + VIEW) break;
        if (o.gone || (o.hit && OBS[o.kind].len < 2)) continue;
        seen.add(o.id);
        const g = obsM.get(o.id) ?? addObs(o);
        g.position.z = -(o.z - d);
        // au moment de la capture, on dégage la vue devant Paul
        g.visible = over < 0 || g.position.z < -9;
      }
      for (const [id, g] of obsM) if (!seen.has(id)) { scene.remove(g); obsM.delete(id); }
      const seenI = new Set<number>();
      for (const o of sim.track.items) {
        if (o.z > d + VIEW) break;
        if (o.got) continue;
        seenI.add(o.id);
        const g = itemM.get(o.id) ?? addItem(o);
        g.position.z = -(o.z - d);
        g.visible = over < 0 || g.position.z < -9;
        const s = g.children[0]; s.rotation.y = time * (o.kind === 'coin' ? 4 : 2) - o.z * 0.35; s.position.y = 0.95 + Math.sin(time * 4 + o.z) * 0.07;
      }
      for (const [id, g] of itemM) if (!seenI.has(id)) { scene.remove(g); itemM.delete(id); }
      for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; f.t += dt; f.v.y -= 22 * dt; f.g.position.addScaledVector(f.v, dt); const r = (f.g.userData.piv as THREE.Group).rotation; r.x += f.spin.x * dt; r.y += f.spin.y * dt; r.z += f.spin.z * dt; if (f.t > f.life) { scene.remove(f.g); flying.splice(i, 1); } }

      // Paul
      stumble = Math.max(0, stumble - dt * 1.7); shake = Math.max(0, shake - dt * 2.4);
      const dx = over >= 0 ? 0 : sim.lane * LANE - sim.x;
      tilt += (Math.max(-1, Math.min(1, dx)) - tilt) * Math.min(1, dt * 16);
      const springs = over < 0 && sim.springs, blink = sim.springUntil - sim.time < 2.5 && Math.floor(sim.time * 8) % 2 === 0;
      paul.springs.forEach((m) => { m.visible = springs && !blink; m.scale.y = sim.ground ? 0.75 + 0.25 * Math.abs(Math.cos(phase)) : 1.35; });
      lift += ((springs && !sim.rolling ? 0.17 : 0) - lift) * Math.min(1, dt * 12);
      squash = Math.max(0, squash - dt * 5);
      const py = over >= 0 ? sim.y * Math.max(0, 1 - over * 3) : sim.y;
      paul.root.position.set(sim.x, py + lift, 0);
      // shaker : Paul gonfle et brille de toutes les couleurs ; ça clignote à la fin
      const power = over < 0 && sim.powered, ending = sim.superUntil - sim.time < 1.8 && Math.floor(sim.time * 9) % 2 === 0;
      bulk += ((power ? 1.28 : 1) - bulk) * Math.min(1, dt * 7);
      paul.root.scale.set(bulk * (1 + squash * 0.1), bulk * (1 - squash * 0.16), bulk * (1 + squash * 0.1));
      for (const m of paulMats) { if (power && !ending) { m.emissive.setHSL((time * 1.1) % 1, 1, 0.5); m.emissiveIntensity = 0.13 + 0.07 * Math.sin(time * 18); } else m.emissiveIntensity = 0; }
      aura.visible = power && !ending; aura.position.set(sim.x, sim.y + 1.6, 0.1); aura.scale.setScalar(3 + Math.sin(time * 16) * 0.15); aura.material.opacity = 0.6; aura.material.color.setHSL((time * 1.1 + 0.12) % 1, 1, 0.6);
      for (const b of booms) { b.t += dt; b.s.visible = b.t < 0.32; if (b.s.visible) { const k = b.t / 0.32; b.s.scale.setScalar((b.s.userData.big as number) * (0.35 + k * 0.9)); b.s.material.opacity = 1 - k * k; } }
      // traits de vitesse : à partir de 24 m/s, de plus en plus nets
      const fast = over < 0 && intro >= 1 ? Math.max(0, Math.min(1, (speed - 22) / 26)) : 0;
      streaks.visible = fast > 0; (streaks.material as THREE.MeshBasicMaterial).opacity = 0.55 * fast;
      if (fast > 0) { wind.forEach((w, i) => { w.z += speed * 1.25 * dt; if (w.z > 5) { w.z -= 62; } dummy.position.set(w.x + camX, w.y + camY, w.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1.5 + fast * 5); dummy.updateMatrix(); streaks.setMatrixAt(i, dummy.matrix); }); streaks.instanceMatrix.needsUpdate = true; }
      paul.root.rotation.set(0, -tilt * 0.38, -tilt * 0.2);
      if (over >= 0) setPose(paul, 'caught', time * 7);
      else if (!running) setPose(paul, 'flex', time * 5);
      else {
        const k: Pose = sim.rolling ? 'roll' : sim.ground ? 'run' : 'jump';
        const ph = k === 'roll' ? 1 - (sim.rollUntil - sim.time) / ROLL_TIME : phase, amp = k === 'jump' ? Math.max(0, Math.min(1, sim.vy / 12 + 0.4)) : 1;
        setPose(paul, k, ph, amp, stumble);
        trail.push({ d, x: sim.x, y: sim.y, f: sim.floor, k, ph: k === 'jump' ? amp : ph });
        if (trail.length > 400) trail = trail.slice(200);
      }
      paul.root.visible = over >= 0 || sim.time >= sim.invUntil || Math.floor(sim.time * 11) % 2 === 0;
      paulSh.position.set(sim.x, (over >= 0 ? 0 : sim.floor) + 0.02, 0);
      const air = Math.max(0, sim.y - sim.floor); paulSh.scale.set(1.5 / (1 + air * 0.25), 1, 1.2 / (1 + air * 0.25));

      // le policier : visible au départ, tout près après un choc, il ne lâche plus quand il ne reste qu'une vie
      if (intro >= 1) copNear = Math.max(0, copNear - dt / 4.5);
      const far = sim.powered ? 8.5 : sim.lives >= 3 ? (sim.time < 3 ? 3.3 : 8.5) : sim.lives === 2 ? (copNear > 0 ? 2.75 : 3.7) : 2.75;
      const goal = over >= 0 ? 0.12 : intro < 1 ? 3.4 + (1 - ease(intro * 1.6)) * 3 : far;
      copDist += (goal - copDist) * Math.min(1, dt * (over >= 0 ? 5 : 1.8));
      copZ = copDist;
      let past: Step | undefined;
      if (over < 0) for (let i = trail.length - 1; i >= 0; i--) if (trail[i].d <= d - copZ) { past = trail[i]; break; }
      const cx = over >= 0 ? sim.x + 0.86 : past?.x ?? sim.x;
      copX += (cx - copX) * Math.min(1, dt * (over >= 0 ? 7 : 14));
      cop.root.position.set(copX, past?.y ?? 0, copZ); cop.root.rotation.y = 0;
      if (over > 0.55) setPose(cop, 'grab', time * 6); else if (past && past.k !== 'run') setPose(cop, past.k, past.ph, past.k === 'jump' ? past.ph : 1); else { setPose(cop, 'run', phase * 0.97 + 1, 0.95); if (over < 0) cop.arms[1].sh.rotation.set(2.6 + Math.sin(time * 14) * 0.25, 0, 0.35); }
      cop.root.visible = copZ < 7.2;
      copSh.position.set(copX, (past?.f ?? 0) + 0.02, copZ); copSh.visible = cop.root.visible;

      // messages et étincelles
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt * 1.25; const m = p.s.material; if (p.t > 1) { scene.remove(p.s); m.dispose(); pops.splice(i, 1); continue; } m.opacity = 1 - p.t ** 3; const s = p.big * (0.7 + Math.min(1, p.t * 6) * 0.45); p.s.scale.set(1.8 * s, 0.6 * s, 1); p.s.position.set(p.x + (p.x > 1 ? -1.15 : 1.15), p.y + 1.35 + p.t * 0.9, 0.2); }
      bits.forEach((b, i) => { if (b.t < 1) { b.t += dt * 1.6; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); b.p.z += speed * dt * 0.5; } dummy.position.copy(b.p); dummy.rotation.set(b.t * 9, b.t * 7, 0); dummy.scale.setScalar(b.t < 1 ? 1 - b.t : 0.0001); dummy.updateMatrix(); sparks.setMatrixAt(i, dummy.matrix); });
      sparks.instanceMatrix.needsUpdate = true;

      // caméra : de face au départ (on voit Paul et ses lunettes), puis derrière lui ; de face à nouveau à la capture
      camX += (sim.x * 0.72 - camX) * Math.min(1, dt * (9 + speed * 0.12));
      // la caméra monte franchement avec les toits, et seulement un peu pendant un saut
      const wantY = over >= 0 ? 0 : sim.floor * 0.92 + (sim.y - sim.floor) * (sim.springs ? 0.6 : 0.28);
      camY += (wantY - camY) * Math.min(1, dt * 7);
      const back = v1.set(camX, 4.05 + camY, 6.25), backLook = v2.set(camX * 0.92, 1.05 + camY * 0.93, -6.5);
      if (intro < 1) {
        const k = ease((intro - 0.3) / 0.7), a = Math.PI * (1 - k) + 0.32 * Math.sin(time * 0.7) * (1 - k); // tourne autour de Paul
        const r = 3.3 + (back.z - 3.3) * k, y = 1.75 + (back.y - 1.75) * k;
        eye.set(Math.sin(a) * r, y, Math.cos(a) * r);
        look.set(0, 1.2 + (backLook.y - 1.2) * k, backLook.z * k * k);
      } else if (over >= 0) {
        const k = ease(over / 1.1), a = Math.PI * k * 0.93;
        const r = back.z + (3.5 - back.z) * k;
        eye.set(sim.x + 0.4 * k + Math.sin(a) * r + (camX - sim.x) * (1 - k), back.y + (1.8 - back.y) * k, Math.cos(a) * r);
        look.set(sim.x + 0.4 * k + (backLook.x - sim.x) * (1 - k), backLook.y + (1.22 - backLook.y) * k, backLook.z * (1 - k) * (1 - k));
      } else { eye.copy(back); look.copy(backLook); }
      if (shake > 0) { eye.x += Math.sin(time * 71) * 0.14 * shake; eye.y += Math.sin(time * 93) * 0.12 * shake; }
      camera.fov = 66 + (intro >= 1 && over < 0 ? Math.min(13, (speed - 11) * 0.34) : 0); // on sent la vitesse
      camera.updateProjectionMatrix();
      camera.position.copy(eye); camera.lookAt(look);
      if (wasIntro && intro >= 1) wasIntro = false;
      renderer.render(scene, camera);
    },
    dispose() {
      ro.disconnect();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) { if (!x) continue; (x as THREE.MeshLambertMaterial).map?.dispose(); x.dispose(); } });
      (scene.background as THREE.Texture).dispose();
      popTex.forEach((m) => { m.map?.dispose(); m.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
