// « Flap Emile » : les sons, tous synthétisés. Réacteur qui suit l'avion, carillon d'embarquement, notes qui montent à chaque arbre,
// singes, bananes, chocs, et une jungle qui change avec l'heure : oiseaux le matin, cigales et toucans le soir, grillons et hibou la nuit.
import { readyAudio, tone, wakeAudio, whoosh } from './goastArt';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const GAMME = [0, 2, 4, 7, 9, 12, 14, 16]; // une note plus haute par arbre, puis petite fanfare au 8e (les lianes changent)

export function flapSound() {
  let bus: GainNode | null = null, engine: { rev: (k: number, climb: number) => void; off: () => void } | null = null;
  let setAt = 0, birdAt = 0, farAt = 3000, dead = false;

  /** Sortie du jeu ; créée dès que le navigateur autorise le son. */
  const out = (): [AudioContext, GainNode] | null => {
    const c = readyAudio();
    if (!c || dead) { if (bus && !dead) bus.gain.value = 0; return null; }
    if (!bus) { const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; bus = c.createGain(); bus.connect(lim).connect(c.destination); }
    if (!document.hidden) bus.gain.value = 1;
    return [c, bus];
  };
  const hide = () => { if (bus) bus.gain.value = document.hidden ? 0 : 1; }; // l'image s'arrête en arrière-plan, le réacteur aussi
  document.addEventListener('visibilitychange', hide);

  /** Réacteur : grondement + souffle + sifflement de turbine. */
  const start = (c: AudioContext, to: GainNode) => {
    const g = c.createGain(), lp = c.createBiquadFilter(), t = c.currentTime; g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(g).connect(to);
    const osc = (type: OscillatorType, f: number, v: number, dst: AudioNode) => { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.value = f; q.gain.value = v; o.connect(q).connect(dst); o.start(t); return o; };
    const a = osc('sawtooth', 110, 0.5, lp), b = osc('sawtooth', 111.7, 0.5, lp), w = osc('sine', 880, 0.05, g);
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain(), buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = buf; n.loop = true; bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.7; ng.gain.value = 0.5; n.connect(bp).connect(ng).connect(g); n.start(t);
    return {
      rev: (k: number, climb: number) => {
        const now = c.currentTime, f = 78 + k * 60 + climb * 34, set = (p: AudioParam, v: number, s: number) => p.setTargetAtTime(v, now, s);
        set(a.frequency, f, 0.05); set(b.frequency, f * 1.015, 0.05); set(w.frequency, f * 8, 0.09); set(lp.frequency, 380 + k * 420 + climb * 700, 0.05); set(bp.frequency, 500 + k * 500 + climb * 900, 0.06);
        set(g.gain, Math.min(1, k * 2.2) * (0.055 + climb * 0.04), 0.08);
      },
      off: () => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.07); for (const o of [a, b, w, n]) o.stop(now + 0.6); },
    };
  };

  // ---------------------------------------------------------------- jungle
  const chirp = (c: AudioContext, o: GainNode) => {
    const f = rnd(2300, 3900), v = rnd(0.012, 0.03), kind = Math.random();
    if (kind < 0.4) for (let i = 0, n = 2 + Math.floor(rnd(0, 4)); i < n; i++) tone(c, 'sine', f, f * 1.28, v, i * 0.11, 0.075, 0.012, o); // tit tit tit
    else if (kind < 0.75) { tone(c, 'sine', f * 1.2, f * 0.82, v, 0, 0.17, 0.03, o); tone(c, 'sine', f * 0.9, f * 1.15, v, 0.21, 0.2, 0.03, o); } // siffle
    else for (let i = 0; i < 8; i++) tone(c, 'sine', f * (i % 2 ? 1.1 : 1), f * (i % 2 ? 1.04 : 1.07), v * 0.8, i * 0.052, 0.045, 0.01, o); // trille
  };
  const cricket = (c: AudioContext, o: GainNode) => { const f = rnd(3900, 4500), v = rnd(0.01, 0.018); for (let i = 0; i < 3; i++) tone(c, 'sine', f, f * 0.99, v, i * 0.055, 0.04, 0.008, o); };
  const cicada = (c: AudioContext, o: GainNode) => whoosh(c, rnd(4800, 6200), rnd(5200, 6400), 0.035, rnd(0.5, 1.1), 0, o);
  const toucan = (c: AudioContext, o: GainNode) => { for (let i = 0; i < 3; i++) { tone(c, 'sawtooth', 620, 480, 0.012, i * 0.24, 0.13, 0.02, o); tone(c, 'square', 1240, 930, 0.006, i * 0.24, 0.13, 0.02, o); } };
  const owl = (c: AudioContext, o: GainNode) => { for (const [at, d, f] of [[0, 0.3, 415], [0.5, 0.18, 400], [0.72, 0.5, 415]]) { tone(c, 'sine', f, f * 0.93, 0.07, at, d, 0.07, o); tone(c, 'sine', f * 2, f * 1.86, 0.012, at, d, 0.07, o); } };

  wakeAudio();
  return {
    /** À chaque image. `ms` = horloge, `day` = 0 matin, 1 soir, 2 nuit, `k` = régime du réacteur (0 à 1), `climb` = on remonte (0 à 1). */
    frame(ms: number, day: number, k: number, climb: number) {
      const q = out(); if (!q) return;
      const [c, o] = q;
      if (ms - setAt > 40) { setAt = ms; engine ??= start(c, o); engine.rev(k, climb); }
      if (ms > birdAt) { birdAt = ms + (day === 0 ? rnd(350, 1500) : day === 1 ? rnd(500, 1300) : rnd(280, 700)); (day === 0 ? chirp : day === 1 ? (Math.random() < 0.7 ? cicada : chirp) : cricket)(c, o); }
      if (ms > farAt) { if (farAt > 3000) { if (day === 1) toucan(c, o); if (day === 2) owl(c, o); } farAt = ms + rnd(4500, 8000); }
    },
    /** Carillon de cabine : embarquement. */
    chime() { const q = out(); if (q) for (const [f, at] of [[740, 0], [587, 0.42]]) { tone(q[0], 'sine', f, f, 0.16, at, 0.9, 0.012, q[1]); tone(q[0], 'sine', f * 2, f * 2, 0.04, at, 0.5, 0.012, q[1]); } },
    flap() { const q = out(); if (!q) return; whoosh(q[0], 380, 1500, 0.3, 0.2, 0, q[1]); tone(q[0], 'triangle', 210, 400, 0.13, 0, 0.13, 0.01, q[1]); },
    /** Arbre passé (n = combien). */
    pass(n: number) {
      const q = out(); if (!q) return;
      const f = (d: number) => 523.25 * 2 ** (d / 12), ding = (d: number, at: number, v = 0.15) => { tone(q[0], 'triangle', f(d), f(d), v, at, 0.22, 0.006, q[1]); tone(q[0], 'sine', f(d) * 2, f(d) * 2, v * 0.4, at, 0.3, 0.006, q[1]); };
      if (n % 8) ding(GAMME[(n % 8) - 1], 0); else [0, 4, 7, 12, 16].forEach((d, i) => ding(d, i * 0.075, 0.13));
    },
    /** Le singe crie et lance sa banane. */
    monkey() { const q = out(); if (!q) return; const p = rnd(0.9, 1.15); for (const [at, a, b, d] of [[0, 330, 520, 0.12], [0.15, 350, 560, 0.12], [0.32, 720, 980, 0.09], [0.43, 760, 1050, 0.1]]) { tone(q[0], 'triangle', a * p, b * p, 0.13, at, d, 0.02, q[1]); tone(q[0], 'sawtooth', a * p, b * p, 0.018, at, d, 0.02, q[1]); } whoosh(q[0], 1500, 600, 0.1, 0.3, 0.1, q[1]); },
    bonk() { const q = out(); if (!q) return; tone(q[0], 'sine', 900, 420, 0.32, 0, 0.09, 0.003, q[1]); tone(q[0], 'triangle', 240, 560, 0.2, 0.05, 0.22, 0.01, q[1]); },
    /** Choc dans un arbre ou au sol : feuilles froissées, coup sourd, alarme ; au dernier, l'avion pique et s'écrase. */
    crash(last: boolean) {
      const q = out(); if (!q) return;
      const [c, o] = q;
      whoosh(c, 3200, 900, 0.5, 0.28, 0, o); whoosh(c, 1700, 2600, 0.25, 0.2, 0.12, o); tone(c, 'sine', 190, 55, 0.5, 0, 0.24, 0.004, o); tone(c, 'square', 150, 60, 0.07, 0, 0.12, 0.004, o);
      if (!last) { for (const at of [0.3, 0.52]) tone(c, 'square', 880, 880, 0.035, at, 0.12, 0.006, o); return; }
      tone(c, 'triangle', 980, 170, 0.2, 0.18, 0.75, 0.03, o); whoosh(c, 900, 160, 0.7, 0.8, 0.86, o); tone(c, 'sine', 120, 36, 0.55, 0.92, 0.5, 0.005, o); tone(c, 'sawtooth', 84, 40, 0.1, 0.92, 0.45, 0.005, o);
    },
    /** Coupe le réacteur ; le dernier bruit a le temps de finir. */
    stop() {
      if (dead) return; dead = true; engine?.off(); document.removeEventListener('visibilitychange', hide);
      const b = bus; if (b) window.setTimeout(() => b.disconnect(), 2200);
    },
  };
}
