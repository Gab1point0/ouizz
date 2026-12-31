// La synchro entre deux appareils, avec un faux serveur qui suit les mêmes règles que supabase/ouizz-versions.sql.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Quiz } from './types';
import { sameJson, sameQuiz } from './util';

interface Row { data: Quiz; updated_at: number; deleted: boolean }
const server = new Map<string, Row>();
const aside: string[] = [];
let loseAnswer = false;
const answer = (fn: string, a: Record<string, any>) => {
  const ok = (data: unknown) => ({ data: structuredClone(data), error: null });
  if (fn === 'ouizz_list') return ok([...server].map(([id, r]) => ({ id, title: r.data.title, updated_at: r.updated_at, deleted: r.deleted })));
  if (fn === 'ouizz_get') return ok(a.ids.map((i: string) => server.get(i)).filter((r?: Row) => r && !r.deleted).map((r: Row) => r.data));
  if (fn === 'ouizz_save') {
    const q = a.quiz as Quiz;
    const cur = server.get(q.id);
    if (cur && cur.updated_at === q.updatedAt && !cur.deleted) return ok({ ok: true, version: q.updatedAt });
    if (cur && cur.updated_at !== a.base) {
      if (!cur.deleted && sameQuiz(cur.data, q)) return ok({ ok: true, version: cur.updated_at });
      return ok({ ok: false, version: cur.updated_at, deleted: cur.deleted });
    }
    server.set(q.id, { data: structuredClone(q), updated_at: q.updatedAt, deleted: false });
    return ok({ ok: true, version: q.updatedAt });
  }
  if (fn === 'ouizz_remove') {
    const cur = server.get(a.quiz_id);
    if (!cur || cur.deleted) return ok({ ok: true });
    if (cur.updated_at !== a.base) return ok({ ok: false, version: cur.updated_at });
    server.set(a.quiz_id, { ...cur, deleted: true, updated_at: cur.updated_at + 1 });
    return ok({ ok: true });
  }
  if (fn === 'ouizz_aside') { aside.push(a.quiz.title); return ok(null); }
  throw new Error(fn);
};
const rpc = (fn: string, a: Record<string, any>) => ({
  abortSignal: async () => {
    const r = answer(fn, a);
    if (fn === 'ouizz_save' && loseAnswer) { loseAnswer = false; throw new Error('Failed to fetch'); }
    return r;
  },
});

/** Un appareil = son propre code chargé, son stockage et sa mémoire. */
async function device() {
  const ls = new Map<string, string>([['ouizz.cloudKey', 'ouizz-test-test-test-test-test']]);
  const db = new Map<string, Quiz>();
  const use = () => {
    // Object.keys(localStorage) n'est utilisé qu'au changement de code
    vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => ls.set(k, v), removeItem: (k: string) => ls.delete(k) });
  };
  use();
  vi.resetModules();
  vi.doMock('./net/transport', () => ({ makeClient: () => ({ rpc }) }));
  vi.doMock('./storage', () => ({
    getQuizRaw: async (id: string) => structuredClone(db.get(id)),
    listQuizzesRaw: async () => structuredClone([...db.values()]),
    swapQuizRaw: async (id: string, seen: number | undefined, next?: Quiz) => {
      if (db.get(id)?.updatedAt !== seen) return false;
      if (next) db.set(id, structuredClone(next)); else db.delete(id);
      return true;
    },
  }));
  const cloud = await import('./cloud');
  return {
    db,
    sync: async () => { use(); await cloud.pull(); await cloud.flush(); },
    flush: async () => { use(); await cloud.flush(); },
    edit: (id: string, patch: Partial<Quiz>, at: number) => { use(); const q = { ...db.get(id)!, ...patch, updatedAt: at }; db.set(id, q); cloud.queuePut(q); },
    add: (q: Quiz) => { use(); db.set(q.id, q); cloud.queuePut(q); },
    remove: (id: string) => { use(); db.delete(id); cloud.queueDelete(id); },
    forget: () => { for (const k of [...ls.keys()]) if (k.startsWith('ouizz.base.')) ls.delete(k); },
    titles: () => [...db.values()].map((q) => q.title).sort(),
  };
}
const quiz = (title: string, updatedAt = 1000) => ({ id: 'q', title, theme: 'craie', questions: [], createdAt: 1, updatedAt }) as Quiz;

describe('synchro entre deux appareils', () => {
  beforeEach(() => {
    server.clear();
    aside.length = 0;
    vi.stubGlobal('window', { setTimeout: () => 0 });
  });

  it('une vieille copie non modifiée ne remplace jamais la bonne version', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('v1')); await pc.sync(); await deck.sync();
    pc.edit('q', { title: 'v2' }, 2000); await pc.sync();
    await deck.sync(); await pc.sync();
    expect([pc.titles(), deck.titles(), server.get('q')!.data.title]).toEqual([['v2'], ['v2'], 'v2']);
  });

  it('modifié des deux côtés : les deux versions restent, même si la vieille est enregistrée après', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('v1')); await pc.sync(); await deck.sync();
    pc.edit('q', { title: 'PC' }, 2000); await pc.sync();
    deck.edit('q', { title: 'Deck' }, 9000); await deck.sync(); await pc.sync();
    expect(server.get('q')!.data.title).toBe('PC');
    expect(pc.titles()).toEqual(deck.titles());
    expect(pc.titles()).toHaveLength(2);
    expect(pc.titles()[0]).toMatch(/^Deck \(version /);
  });

  it('seulement les réglages de partie qui diffèrent : pas de copie inutile', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('v1')); await pc.sync(); await deck.sync();
    pc.edit('q', { title: 'v2' }, 2000); await pc.sync();
    deck.db.set('q', { ...quiz('v2', 1500), settings: { readTime: 5 } as Quiz['settings'] }); await deck.sync();
    expect(deck.titles()).toEqual(['v2']);
  });

  it('supprimé d’un côté, modifié de l’autre : le travail est gardé', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('v1')); await pc.sync(); await deck.sync();
    pc.remove('q'); await pc.sync();
    deck.edit('q', { title: 'v2' }, 3000); await deck.sync(); await pc.sync();
    expect([pc.titles(), deck.titles()]).toEqual([['v2'], ['v2']]);
  });

  it('suppression simple : disparaît partout ; suppression d’une version dépassée : refusée', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('v1')); await pc.sync(); await deck.sync();
    pc.edit('q', { title: 'v2' }, 2000); await pc.sync();
    deck.remove('q'); await deck.sync();
    expect([server.get('q')!.deleted, deck.titles()]).toEqual([false, ['v2']]);
    deck.remove('q'); await deck.sync(); await pc.sync();
    expect([pc.titles(), deck.titles()]).toEqual([[], []]);
  });

  it('réponse perdue puis nouvelle modification : pas de conflit avec soi-même', async () => {
    const pc = await device();
    pc.add(quiz('v1')); await pc.sync();
    loseAnswer = true;
    pc.edit('q', { title: 'v2' }, 2000); await pc.flush();
    pc.edit('q', { title: 'v3' }, 3000); await pc.sync();
    expect([pc.titles(), server.get('q')!.data.title]).toEqual([['v3'], 'v3']);
  });

  it('passage de l’ancienne synchro : plus vieux ici = gardé dans l’historique puis mis à jour, plus récent et différent = mis de côté', async () => {
    const pc = await device(); const deck = await device();
    pc.add(quiz('bonne', 5000)); await pc.sync();
    deck.db.set('q', quiz('vieille', 4000)); deck.forget(); await deck.sync();
    expect([deck.titles(), aside]).toEqual([['bonne'], ['vieille']]);
    deck.db.set('q', quiz('vieille', 6000)); deck.forget(); await deck.sync();
    expect(deck.db.get('q')!.title).toBe('bonne');
    expect(deck.titles()).toHaveLength(2);
  });
});

describe('comparaison de quiz', () => {
  it('ignore l’ordre des champs, les champs vides et la date', () => {
    expect(sameJson({ a: 1, b: undefined, c: [1, { d: 2 }] }, { c: [1, { d: 2 }], a: 1 })).toBe(true);
    expect(sameJson({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameJson({ a: null }, { a: 0 })).toBe(false);
    expect(sameQuiz(quiz('x', 1), quiz('x', 2))).toBe(true);
    expect(sameQuiz(quiz('x', 1), quiz('y', 1))).toBe(false);
  });
});
