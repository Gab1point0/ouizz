// Incidents de soirée : déconnexions, changement de téléphone, écran rechargé, réseau coupé.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newQuestion } from '../qtypes';
import type { Msg, ToHost } from '../net/protocol';
import type { NetStatus, Transport } from '../net/transport';
import { DEFAULT_SETTINGS, type Quiz } from '../types';
import { HostGame, type HostSnapshot } from './host';

class Net implements Transport {
  out: Msg[] = [];
  cb: (m: Msg) => void = () => {};
  st: (s: NetStatus) => void = () => {};
  send(m: Msg) { this.out.push(JSON.parse(JSON.stringify(m)) as Msg); }
  onMessage(cb: (m: Msg) => void) { this.cb = cb; }
  onStatus(cb: (s: NetStatus) => void) { this.st = cb; }
  close() { /* rien */ }
  from(m: ToHost) { this.cb(m as Msg); }
}

const quiz = (): Quiz => {
  const mk = (id: string, x: object) => ({ ...newQuestion('choice'), id, title: id, ...x });
  return { id: 'z', title: 'Z', theme: 'craie', createdAt: 0, updatedAt: 0, questions: [mk('q1', { time: 60 }), mk('q2', { time: 60 })] } as unknown as Quiz;
};
const settings = { ...DEFAULT_SETTINGS, readTime: 0, autoReveal: true, leaderboard: false };

let net: Net, g: HostGame, silent: Set<string>, pings: ReturnType<typeof setInterval>;
const hello = (pid: string, name: string) => net.from({ t: 'hello', pid, name, avatar: '🐸' });
const answer = (pid: string, qid = 'q1') => net.from({ t: 'answer', pid, qid, a: ['x'] });
const open = (resume?: HostSnapshot) => {
  net = new Net();
  g = new HostGame(quiz(), settings, net, { pin: '123456', local: true, resume });
  net.st('online');
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  silent = new Set();
  open();
  for (const n of ['a', 'b', 'c']) hello(n, n.toUpperCase());
  pings = setInterval(() => { for (const p of Object.keys(g.s.players)) if (!silent.has(p)) net.from({ t: 'ping', pid: p }); }, 4000);
});
afterEach(() => { clearInterval(pings); g.destroy(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('incidents de soirée', () => {
  it('le dernier joueur attendu quitte la partie : le résultat arrive tout seul', () => {
    g.start();
    answer('a'); answer('b');
    silent.add('c');
    vi.advanceTimersByTime(6000);
    expect(g.s.phase).toBe('question');
    vi.advanceTimersByTime(12000);
    expect(g.s.phase).toBe('reveal');
  });

  it('change de téléphone tout de suite : il reprend sa place, pas de « A 2 »', () => {
    silent.add('a');
    vi.advanceTimersByTime(1000);
    hello('neuf', 'a');
    vi.advanceTimersByTime(9000);
    expect(Object.keys(g.s.players)).toHaveLength(3);
    expect(net.out).toContainEqual({ from: 'host', t: 'rejoin', pid: 'neuf', as: 'a' });
  });

  it('deux personnes avec le même pseudo : la seconde devient « A 2 » en moins de 5 s', () => {
    hello('neuf', 'A');
    vi.advanceTimersByTime(5000);
    expect(g.s.players.neuf?.name).toBe('A 2');
    expect(net.out.some((m) => m.t === 'rejoin')).toBe(false);
  });

  it('écran rechargé pendant 30 s : on attend encore ceux qui n’ont pas répondu', () => {
    g.start();
    answer('a');
    vi.advanceTimersByTime(1000);
    const s = JSON.parse(JSON.stringify(g.s)) as HostSnapshot;
    g.destroy();
    clearInterval(pings);
    vi.advanceTimersByTime(30000);
    open(s);
    net.from({ t: 'ping', pid: 'a' });
    vi.advanceTimersByTime(3000);
    expect(g.s.phase).toBe('question');
    answer('b'); answer('c');
    vi.advanceTimersByTime(1500);
    expect(g.s.phase).toBe('reveal');
  });

  it('réseau de l’écran coupé 30 s : même chose', () => {
    g.start();
    net.st('online');
    answer('a');
    net.st('connecting');
    clearInterval(pings);
    vi.advanceTimersByTime(20000);
    expect(g.s.phase).toBe('question');
    net.st('online');
    net.from({ t: 'ping', pid: 'a' });
    vi.advanceTimersByTime(3000);
    expect(g.s.phase).toBe('question');
  });
});
