// « Cours, Paul, cours ! » : parcours, règles et points (aucun dessin ici, tout est testé par paulTrack.test.ts).
// Trois voies (-1 gauche, 0 milieu, 1 droite), distances en mètres. Le parcours est tiré d'une graine : même route pour tous.

export const LANE = 2.5; // largeur d'une voie
export const LIVES = 3;
/** 1 point par mètre ; ce que Paul ramasse. */
export const POINTS = { coin: 100, dumbbell: 300, bucket: 500 } as const;
export type ItemKind = keyof typeof POINTS;
export type ObsKind = 'barrier' | 'bins' | 'car' | 'van' | 'bus';
/** longueur (m) et demi-largeur (m) de chaque obstacle ; `z` = son avant, côté Paul. */
export const OBS: Record<ObsKind, { len: number; hw: number }> = {
  barrier: { len: 0.6, hw: 1.05 }, bins: { len: 0.9, hw: 0.95 }, car: { len: 4.2, hw: 0.95 }, van: { len: 5.4, hw: 1 }, bus: { len: 13, hw: 1.1 },
};
export interface Obstacle { id: number; kind: ObsKind; lane: number; z: number; skin: number; hit?: boolean }
export interface Item { id: number; kind: ItemKind; lane: number; z: number; got?: boolean }

export const LANE_TIME = 0.17; // s pour changer de voie
const HALF = 0.34; // demi-largeur de Paul
const DEPTH = 0.3;
const FIRST = 32; // premiers obstacles

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Même route pour tous les joueurs d'une soirée, une nouvelle chaque jour (change à midi UTC). */
export const seedOfDay = (now = Date.now()) => Math.floor((now + 43200000) / 86400000) * 7919;

/** Vitesse de Paul (m/s) selon la distance : accélère toujours, de moins en moins vite. */
export const speedAt = (d: number) => 11.5 + 24 * (d / (d + 1600));
/** Temps (s) entre deux rangées d'obstacles : la difficulté ne s'arrête jamais de monter. */
export const gapTime = (d: number) => 0.42 + 0.95 * Math.exp(-d / 1700);

/** Fabrique la route au fur et à mesure. Il reste toujours une voie libre, joignable depuis la précédente. */
export class Track {
  obstacles: Obstacle[] = [];
  items: Item[] = [];
  /** voie libre de chaque rangée (sert aux tests) */
  safe: { z: number; end: number; lane: number }[] = [];
  private r: () => number;
  private z = FIRST;
  private lane = 0;
  private id = 1;
  constructor(seed: number) { this.r = rng(seed); this.line(0, 12, 4); }

  private line(lane: number, z: number, n: number, step = 2.4) { for (let i = 0; i < n; i++) this.items.push({ id: this.id++, kind: 'coin', lane, z: z + i * step }); }

  extend(to: number) { while (this.z < to) this.row(); }

  private row() {
    const { r, z } = this;
    const hard = Math.min(1, z / 1500);
    const prev = this.lane;
    // voie libre : une voie d'écart au plus, deux seulement quand il y a largement le temps
    const far = gapTime(z) > 0.75 ? 2 : 1;
    const options = [-1, 0, 1].filter((l) => Math.abs(l - prev) <= far);
    const lane = options[Math.floor(r() * options.length)];
    const others = [-1, 0, 1].filter((l) => l !== lane);
    // une ou deux voies bouchées (la voie où l'on se trouve l'est souvent : il faut bouger)
    const two = r() < 0.35 + 0.45 * hard;
    const blocked = two ? others : [others.includes(prev) && r() < 0.75 ? prev : others[Math.floor(r() * others.length)]];
    let end = z;
    for (const l of blocked) {
      const k = r();
      const kind: ObsKind = k < 0.3 ? 'barrier' : k < 0.48 ? 'bins' : k < 0.76 ? 'car' : k < 0.88 || z < 90 ? 'van' : 'bus';
      this.obstacles.push({ id: this.id++, kind, lane: l, z, skin: Math.floor(r() * 12) });
      end = Math.max(end, z + OBS[kind].len);
    }
    // le long d'un bus : des pièces dans une voie libre
    if (end - z > 8) this.line(lane, z + 1.5, 4, 2.6);
    this.safe.push({ z, end, lane });
    const gap = speedAt(end) * gapTime(end);
    // entre deux rangées : pièces, haltère (plus rare) ou bucket (encore plus rare)
    const a = end + gap * 0.3, room = gap * 0.45;
    const k = r();
    const any = Math.floor(r() * 3) - 1;
    if (k < 0.14) this.items.push({ id: this.id++, kind: 'bucket', lane: any, z: a + room * 0.4 });
    else if (k < 0.36) this.items.push({ id: this.id++, kind: 'dumbbell', lane: any, z: a + room * 0.4 });
    else if (k < 0.86) this.line(any, a, Math.max(2, Math.min(4, Math.floor(room / 2.4) + 1)), Math.min(2.4, room / 2));
    this.lane = lane;
    this.z = end + gap;
  }

  /** Oublie ce qui est loin derrière. */
  trim(before: number) {
    if (this.obstacles.length && this.obstacles[0].z + 20 < before) this.obstacles = this.obstacles.filter((o) => o.z + OBS[o.kind].len > before);
    if (this.items.length && this.items[0].z + 5 < before) this.items = this.items.filter((o) => o.z > before);
  }
}

export type PaulEvent = { t: 'item'; item: Item } | { t: 'hit'; obstacle: Obstacle; side: boolean } | { t: 'move'; dir: number } | { t: 'caught' };

export class PaulSim {
  track: Track;
  time = 0;
  dist = 0;
  lane = 0;
  from = 0; // voie quittée (pour rebondir si on se cogne de côté)
  x = 0; // position réelle, en mètres
  lives = LIVES;
  /** fin de l'invulnérabilité après un choc (temps du jeu) */
  invUntil = 0;
  hitAt = -99;
  bonus = 0;
  got: Record<ItemKind, number> = { coin: 0, dumbbell: 0, bucket: 0 };
  over = false;
  events: PaulEvent[] = [];
  constructor(seed: number) { this.track = new Track(seed); this.track.extend(200); }

  get meters() { return Math.floor(this.dist); }
  get score() { return this.meters + this.bonus; }
  /** Vitesse réelle : cassée juste après un choc, elle revient en une seconde et demie. */
  get speed() { const k = Math.min(1, (this.time - this.hitAt) / 1.5); return speedAt(this.dist) * (0.45 + 0.55 * k); }

  move(dir: -1 | 1) {
    if (this.over) return;
    const to = this.lane + dir;
    if (to < -1 || to > 1) return;
    this.from = this.lane; this.lane = to;
    this.events.push({ t: 'move', dir });
  }

  private freeAt(lane: number, z: number) { return !this.track.obstacles.some((o) => !o.hit && o.lane === lane && z + 1.5 > o.z && z - 1 < o.z + OBS[o.kind].len); }

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    this.dist += this.speed * dt;
    const goal = this.lane * LANE, v = (LANE / LANE_TIME) * dt;
    this.x = Math.abs(goal - this.x) <= v ? goal : this.x + Math.sign(goal - this.x) * v;
    const { track: t, dist: d } = this;
    t.extend(d + 200);
    t.trim(d - 25);
    for (const it of t.items) {
      if (it.z > d + 1.2) break;
      if (!it.got && Math.abs(it.z - d) < 1.1 && Math.abs(it.lane * LANE - this.x) < 1.15) {
        it.got = true; this.got[it.kind]++; this.bonus += POINTS[it.kind];
        this.events.push({ t: 'item', item: it });
      }
    }
    if (this.time < this.invUntil) return;
    for (const o of t.obstacles) {
      const s = OBS[o.kind];
      if (o.z > d + 2) break;
      if (o.hit || d + DEPTH < o.z || d - DEPTH > o.z + s.len || Math.abs(o.lane * LANE - this.x) > s.hw + HALF) continue;
      // de côté : Paul était déjà le long de l'obstacle et s'est rabattu dessus → il rebondit
      const side = this.lane === o.lane && this.from !== o.lane && Math.abs(this.x - goal) > 0.3 && d - o.z > 0.9;
      this.lives--;
      this.hitAt = this.time;
      this.invUntil = this.time + 1.6;
      this.events.push({ t: 'hit', obstacle: o, side });
      if (side) this.lane = this.from;
      else if (s.len < 2) o.hit = true; // barrière ou poubelles : elles volent
      else {
        // voiture, camionnette, bus : Paul est repoussé vers une voie libre
        const free = [o.lane - 1, o.lane + 1, o.lane - 2, o.lane + 2].filter((l) => l >= -1 && l <= 1).find((l) => this.freeAt(l, d));
        if (free !== undefined) { this.from = free; this.lane = free; }
        o.hit = true;
      }
      if (this.lives <= 0) { this.over = true; this.events.push({ t: 'caught' }); }
      return;
    }
  }
}
