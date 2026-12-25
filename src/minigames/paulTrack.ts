// « Cours, Paul, cours ! » : parcours, règles et points (aucun dessin ici, tout est testé par paulTrack.test.ts).
// Trois voies (-1 gauche, 0 milieu, 1 droite), distances en mètres. Le parcours est tiré d'une graine : même route pour tous.
// Paul change de voie, saute (barrières, poubelles, voitures), roule sous les portiques, monte sur les trams par les rampes ;
// les chaussures à ressort le font sauter plus haut que tout, le shaker de protéines le rend invincible (tout s'envole).

export const LANE = 2.5; // largeur d'une voie
export const LIVES = 3;
/** 1 point par mètre ; ce que Paul ramasse (ressorts et shaker donnent un pouvoir, pas de points). */
export const POINTS = { coin: 100, dumbbell: 300, bucket: 500, spring: 0, shaker: 0 } as const;
export type ItemKind = keyof typeof POINTS;
export type ObsKind = 'barrier' | 'bins' | 'car' | 'van' | 'bus' | 'tram' | 'beam' | 'ramp';
/** longueur, demi-largeur, hauteur (m) ; `under` = on passe dessous à cette hauteur ; `z` = son avant, côté Paul. */
export const OBS: Record<ObsKind, { len: number; hw: number; top: number; under?: number }> = {
  barrier: { len: 0.6, hw: 1.05, top: 1.02 }, bins: { len: 0.9, hw: 0.95, top: 1.15 }, car: { len: 4.2, hw: 0.95, top: 1.42 },
  van: { len: 5.4, hw: 1, top: 2.2 }, bus: { len: 13, hw: 1.1, top: 3.18 }, tram: { len: 12, hw: 1.12, top: 3.3 },
  beam: { len: 0.5, hw: 1.15, top: 2.35, under: 1.15 }, ramp: { len: 6, hw: 1.1, top: 3.3 },
};
export interface Obstacle { id: number; kind: ObsKind; lane: number; z: number; skin: number; hit?: boolean; /** envoyé dans les airs par Paul invincible */ gone?: boolean }
/** `y` = hauteur du sol sous l'objet (0 = route, 3,3 = toit d'un tram). */
export interface Item { id: number; kind: ItemKind; lane: number; z: number; y: number; got?: boolean }

export const LANE_TIME = 0.17; // s pour changer de voie, au départ
const HALF = 0.34; // demi-largeur de Paul
const DEPTH = 0.3;
const FIRST = 32; // premiers obstacles
const G = 36, SPRING_G = 50; // avec les ressorts : plus haut mais plus vif, pour retomber avant l'obstacle suivant
/** hauteur d'un saut normal (au-dessus d'une voiture, pas d'une camionnette) et avec les ressorts (plus haut qu'un tram) */
export const JUMP = 1.85, SPRING_JUMP = 4.8;
export const SPRING_TIME = 12; // s
export const SHAKER_TIME = 7; // s
export const ROLL_TIME = 0.6; // s
/** Plus Paul va vite, plus ses gestes sont vifs (sinon un saut durerait plus longtemps que l'écart entre deux obstacles). */
const quick = (v: number) => 1 + Math.max(0, v - 12) / 40;
/** durée d'un saut normal à la vitesse v */
export const jumpTime = (v: number) => 2 * Math.sqrt((2 * JUMP) / (G * quick(v)));
const STEP_UP = 0.35; // petite marge : on se rattrape sur un toit frôlé
const TALL = 1.75, SMALL = 0.9;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Même route pour tous les joueurs d'une soirée, une nouvelle chaque jour (change à midi UTC). */
export const seedOfDay = (now = Date.now()) => Math.floor((now + 43200000) / 86400000) * 7919;

/** Vitesse de Paul (m/s) selon la distance. En temps, elle double toutes les 55 s environ :
 *  12 au départ, 17 à 30 s, 25 à 1 min, 37 à 1 min 30, 54 à 2 min (partie visée : 1 min 30 à 2 min). */
export const speedAt = (d: number) => Math.min(80, 12 + d / 80);
/** Temps (s) entre deux rangées d'obstacles : la difficulté ne s'arrête jamais de monter. */
export const gapTime = (d: number) => 0.4 + 1.04 * Math.exp(-d / 1400);

export type Act = 'run' | 'jump' | 'duck' | 'ramp';
/** Fabrique la route au fur et à mesure. Chaque rangée garde toujours un passage : voie libre, saut, roulade ou rampe. */
export class Track {
  obstacles: Obstacle[] = [];
  items: Item[] = [];
  /** passage prévu pour chaque rangée (sert aux tests) */
  safe: { z: number; end: number; lane: number; act: Act }[] = [];
  private r: () => number;
  private z = FIRST;
  private lane = 0;
  private id = 1;
  private spring = 170;
  private shaker = 330;
  constructor(seed: number) { this.r = rng(seed); this.line(0, 12, 4); }

  private item(kind: ItemKind, lane: number, z: number, y = 0) { this.items.push({ id: this.id++, kind, lane, z, y }); }
  private line(lane: number, z: number, n: number, step = 2.4, y = 0) { for (let i = 0; i < n; i++) this.item('coin', lane, z + i * step, y); }
  /** Pose un obstacle, renvoie où il finit. */
  private put(kind: ObsKind, lane: number, z: number) { this.obstacles.push({ id: this.id++, kind, lane, z, skin: Math.floor(this.r() * 12) }); return z + OBS[kind].len; }
  private wagons(lane: number, z: number, n: number) { for (let i = 0; i < n; i++) z = this.put('tram', lane, z); return z; }
  /** N'importe quoi pour boucher une voie. */
  private wall(lane: number, z: number) {
    const k = this.r();
    if (k < 0.13 && z > 120) return this.wagons(lane, z, 1);
    return this.put(k < 0.3 ? 'barrier' : k < 0.42 ? 'bins' : k < 0.56 && z > 60 ? 'beam' : k < 0.76 ? 'car' : k < 0.88 || z < 90 ? 'van' : 'bus', lane, z);
  }

  extend(to: number) { while (this.z < to) this.row(); }

  private row() {
    const { r, z } = this;
    const hard = Math.min(1, z / 1500);
    const prev = this.lane;
    // passage : une voie d'écart au plus, deux seulement quand il y a largement le temps
    const far = gapTime(z) > 0.8 ? 2 : 1;
    const options = [-1, 0, 1].filter((l) => Math.abs(l - prev) <= far);
    const lane = options[Math.floor(r() * options.length)];
    const others = [-1, 0, 1].filter((l) => l !== lane);
    const a0 = r();
    const act: Act = a0 < 0.2 ? 'jump' : a0 < 0.36 && z > 60 ? 'duck' : a0 < 0.5 && z > 110 ? 'ramp' : 'run';
    let end = z;
    const see = (e: number) => { end = Math.max(end, e); };
    if (act === 'run') {
      // une ou deux voies bouchées (celle où l'on se trouve l'est souvent : il faut bouger)
      const two = r() < 0.35 + 0.45 * hard;
      const blocked = two ? others : [others.includes(prev) && r() < 0.75 ? prev : others[Math.floor(r() * others.length)]];
      for (const l of blocked) see(this.wall(l, z));
      if (end - z > 8) this.line(lane, z + 1.5, 4, 2.6); // des pièces le long d'un bus ou d'un tram
    } else if (act === 'ramp') {
      const n = 1 + Math.floor(r() * 2.6), base = this.put('ramp', lane, z), top = OBS.tram.top;
      see(this.wagons(lane, base, n));
      const gift = r();
      this.line(lane, base + 2, 3 + n * 2, 2.4, top);
      if (gift < 0.3) this.item(gift < 0.12 ? 'bucket' : 'dumbbell', lane, base + 2 + (3 + n * 2) * 2.4, top);
      for (const l of others) {
        const k = r();
        // un tram voisin sans rampe : on saute de toit en toit pour ce qu'il porte
        if (k < 0.3 && Math.abs(l - lane) === 1) { see(this.wagons(l, base, n)); this.item(r() < 0.35 ? 'bucket' : 'dumbbell', l, base + n * 6, top); }
        else if (k < 0.75) see(this.wall(l, z));
      }
    } else {
      const kind: ObsKind = act === 'duck' ? 'beam' : r() < 0.6 ? 'barrier' : 'bins';
      const all = r() < 0.3; // les trois voies pareilles : impossible de contourner
      see(this.put(kind, lane, z));
      for (const l of others) if (all) see(this.put(kind, l, z)); else if (r() < 0.75) see(this.wall(l, z));
      if (r() < 0.6) {
        if (act === 'duck') this.line(lane, z - 2.2, 3);
        // pièces en arc de cercle au-dessus de l'obstacle
        else for (const t of [-0.6, 0, 0.6]) this.item('coin', lane, z + 0.35 + t * (jumpTime(speedAt(z)) / 2) * speedAt(z), JUMP * (1 - t * t) * 0.85);
      }
    }
    this.safe.push({ z, end, lane, act });
    // après un toit de tram, le temps de retomber sur la route
    const gap = speedAt(end) * (gapTime(end) + (act === 'ramp' ? 0.5 : 0));
    // entre deux rangées : pièces, haltère (plus rare), bucket (encore plus rare), et de temps en temps les ressorts
    const a = end + gap * (act === 'ramp' ? 0.5 : 0.36), room = gap * 0.3;
    const k = r();
    const any = Math.floor(r() * 3) - 1;
    if (z > this.spring) { this.item('spring', lane, a + room * 0.4); this.spring = z + 420 + z * 0.3 + r() * 260; }
    else if (z > this.shaker) { this.item('shaker', lane, a + room * 0.4); this.shaker = z + 560 + z * 0.3 + r() * 260; }
    else if (k < 0.13) this.item('bucket', any, a + room * 0.4);
    else if (k < 0.34) this.item('dumbbell', any, a + room * 0.4);
    else if (k < 0.8) this.line(any, a, Math.max(2, Math.min(4, Math.floor(room / 2.4) + 1)), Math.min(2.4, room / 2));
    this.lane = lane;
    this.z = end + gap;
    const byZ = (p: { z: number }, q: { z: number }) => p.z - q.z;
    this.obstacles.sort(byZ); this.items.sort(byZ);
  }

  /** Oublie ce qui est loin derrière. */
  trim(before: number) {
    if (this.obstacles.length && this.obstacles[0].z + 20 < before) this.obstacles = this.obstacles.filter((o) => o.z + OBS[o.kind].len > before);
    if (this.items.length && this.items[0].z + 5 < before) this.items = this.items.filter((o) => o.z > before);
    if (this.safe.length && this.safe[0].end + 40 < before) this.safe = this.safe.filter((o) => o.end > before);
  }
}

export type PaulEvent = { t: 'item'; item: Item } | { t: 'hit'; obstacle: Obstacle; side: boolean } | { t: 'move'; dir: number }
  | { t: 'jump'; spring: boolean } | { t: 'roll' } | { t: 'land'; fall: number } | { t: 'smash'; obstacle: Obstacle } | { t: 'unspring' } | { t: 'unsuper' } | { t: 'caught' };

export class PaulSim {
  track: Track;
  time = 0;
  dist = 0;
  lane = 0;
  from = 0; // voie quittée (pour rebondir si on se cogne de côté)
  x = 0; // position réelle, en mètres
  /** hauteur des pieds, vitesse verticale, hauteur de ce qui est sous Paul (route, rampe, toit) */
  y = 0;
  vy = 0;
  floor = 0;
  ground = true;
  rollUntil = -1;
  springUntil = -1;
  /** shaker de protéines : invincible jusque-là */
  superUntil = -1;
  lives = LIVES;
  /** fin de l'invulnérabilité après un choc (temps du jeu) */
  invUntil = 0;
  hitAt = -99;
  bonus = 0;
  got: Record<ItemKind, number> = { coin: 0, dumbbell: 0, bucket: 0, spring: 0, shaker: 0 };
  over = false;
  events: PaulEvent[] = [];
  private g = G;
  private leftAt = -1; // quand Paul a quitté le sol
  private peak = 0;
  private wantJump = -1; // geste fait un peu trop tôt : gardé un court instant
  private wantRoll = false;
  constructor(seed: number) { this.track = new Track(seed); this.track.extend(200); }

  get meters() { return Math.floor(this.dist); }
  get score() { return this.meters + this.bonus; }
  get rolling() { return this.time < this.rollUntil; }
  get powered() { return this.time < this.superUntil; }
  get springs() { return this.time < this.springUntil; }
  /** Vitesse réelle : cassée juste après un choc, elle revient en une seconde et demie. */
  get speed() { const k = Math.min(1, (this.time - this.hitAt) / 1.5); return speedAt(this.dist) * (this.powered ? 1.15 : 0.45 + 0.55 * k); }

  move(dir: -1 | 1) {
    if (this.over) return;
    const to = this.lane + dir;
    if (to < -1 || to > 1) return;
    this.from = this.lane; this.lane = to;
    this.events.push({ t: 'move', dir });
  }
  jump() {
    if (this.over) return;
    if (!this.ground && (this.vy > 0 || this.time - this.leftAt > 0.09)) { this.wantJump = this.time + 0.17; return; }
    this.g = (this.springs ? SPRING_G : G) * quick(this.speed);
    this.vy = Math.sqrt(2 * this.g * (this.springs ? SPRING_JUMP : JUMP));
    this.ground = false; this.leftAt = -1; this.peak = this.y; this.rollUntil = -1; this.wantJump = -1; this.wantRoll = false;
    this.events.push({ t: 'jump', spring: this.springs });
  }
  /** Se baisser : roulade au sol ; en l'air, Paul plonge et roule en touchant le sol. */
  roll() {
    if (this.over) return;
    this.wantJump = -1;
    if (!this.ground) { this.vy = Math.min(this.vy, -21 * quick(this.speed)); this.wantRoll = true; return; }
    this.rollUntil = this.time + ROLL_TIME;
    this.events.push({ t: 'roll' });
  }

  private topOf(o: Obstacle) { const s = OBS[o.kind]; return o.kind === 'ramp' ? s.top * Math.max(0, Math.min(1, (this.dist - o.z) / s.len)) : s.top; }
  private support() {
    let f = 0;
    for (const o of this.track.obstacles) {
      if (o.z > this.dist + 1) break;
      const s = OBS[o.kind];
      if (o.hit || this.dist < o.z - 0.2 || this.dist > o.z + s.len + 0.2 || Math.abs(o.lane * LANE - this.x) > s.hw + 0.1) continue;
      const h = this.topOf(o);
      if (h > f && h <= this.y + (o.kind === 'ramp' ? 0.9 : STEP_UP)) f = h;
    }
    return f;
  }
  private freeAt(lane: number, z: number) { return !this.track.obstacles.some((o) => !o.hit && o.lane === lane && z + 1.5 > o.z && z - 1 < o.z + OBS[o.kind].len); }

  step(dt: number) {
    if (this.over) return;
    const sprung = this.springs, strong = this.powered;
    this.time += dt;
    if (sprung && !this.springs) this.events.push({ t: 'unspring' });
    // fin du shaker : un court répit pour se replacer
    if (strong && !this.powered) { this.invUntil = Math.max(this.invUntil, this.time + 0.9); this.events.push({ t: 'unsuper' }); }
    this.dist += this.speed * dt;
    const goal = this.lane * LANE, v = (LANE / LANE_TIME) * Math.sqrt(quick(this.speed)) * dt;
    this.x = Math.abs(goal - this.x) <= v ? goal : this.x + Math.sign(goal - this.x) * v;
    const { track: t, dist: d } = this;
    t.extend(d + 200);
    t.trim(d - 25);
    // hauteur : saut, chute, rampe, toits
    this.floor = this.support();
    if (this.ground) {
      if (this.floor < this.y - 0.1) { this.ground = false; this.vy = 0; this.g = G * quick(this.speed); this.leftAt = this.time; this.peak = this.y; }
      else this.y = this.floor;
    }
    if (!this.ground) {
      this.vy -= this.g * dt; this.y += this.vy * dt; this.peak = Math.max(this.peak, this.y);
      if (this.y <= this.floor && this.vy <= 0) {
        this.y = this.floor; this.vy = 0; this.ground = true;
        this.events.push({ t: 'land', fall: this.peak - this.y });
        if (this.wantRoll) { this.wantRoll = false; this.roll(); }
        else if (this.time < this.wantJump) this.jump();
      }
    }
    for (const it of t.items) {
      if (it.z > d + 1.2) break;
      if (!it.got && Math.abs(it.z - d) < 1.1 && Math.abs(it.lane * LANE - this.x) < 1.15 && Math.abs(it.y - this.y) < 1.25) {
        it.got = true; this.got[it.kind]++; this.bonus += POINTS[it.kind];
        if (it.kind === 'spring') this.springUntil = this.time + SPRING_TIME;
        if (it.kind === 'shaker') this.superUntil = this.time + SHAKER_TIME;
        this.events.push({ t: 'item', item: it });
      }
    }
    if (this.time < this.invUntil && !this.powered) return;
    const reach = this.powered ? 0.9 : DEPTH; // invincible : l'obstacle s'envole au moment où il le touche
    for (const o of t.obstacles) {
      const s = OBS[o.kind];
      if (o.z > d + 2) break;
      if (o.hit || d + reach < o.z || d - DEPTH > o.z + s.len || Math.abs(o.lane * LANE - this.x) > s.hw + HALF) continue;
      // au-dessus (ou dessous) : ça passe
      if (o.kind === 'ramp' ? this.topOf(o) - this.y <= 0.9 : this.y >= s.top - STEP_UP) continue;
      if (s.under && this.y + (this.rolling ? SMALL : TALL) < s.under) continue;
      // invincible sur une rampe : on finit de monter, sans faire exploser le tram juste avant d'arriver sur son toit
      if (this.powered && this.ground && this.floor > 0 && o.z > d) continue;
      if (this.powered) { o.hit = o.gone = true; this.events.push({ t: 'smash', obstacle: o }); continue; }
      // de côté : Paul était déjà le long de l'obstacle et s'est rabattu dessus → il rebondit
      const side = this.lane === o.lane && this.from !== o.lane && Math.abs(this.x - goal) > 0.3 && d - o.z > 0.9;
      this.lives--;
      this.hitAt = this.time;
      this.invUntil = this.time + 1.6;
      this.events.push({ t: 'hit', obstacle: o, side });
      if (side) this.lane = this.from;
      else if (s.len < 2) o.hit = true; // barrière, poubelles, portique : ça vole
      else {
        // voiture, camionnette, bus, tram : Paul est repoussé vers une voie libre
        const free = [o.lane - 1, o.lane + 1, o.lane - 2, o.lane + 2].filter((l) => l >= -1 && l <= 1).find((l) => this.freeAt(l, d));
        if (free !== undefined) { this.from = free; this.lane = free; }
        o.hit = true;
      }
      if (this.lives <= 0) { this.over = true; this.events.push({ t: 'caught' }); }
      return;
    }
  }
}
