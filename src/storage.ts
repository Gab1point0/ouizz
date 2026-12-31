// Quiz enregistrés dans ce navigateur (IndexedDB : beaucoup de place, images comprises).
import { isKahoot, kahootToQuiz } from './kahoot';
import { createStore, del, get, keys, set } from 'idb-keyval';
import { copyTitle, deviceName, queueDelete, queuePut, tellTabs } from './cloud';
import type { Quiz } from './types';
import { sameQuiz, uid } from './util';

const quizStore = createStore('ouizz', 'quizzes');
const reportStore = createStore('ouizz-reports', 'reports');

// --- accès bruts (sans sauvegarde en ligne), utilisés par cloud.ts ---
export async function listQuizzesRaw(): Promise<Quiz[]> {
  const ks = await keys(quizStore);
  const all = await Promise.all(ks.map((k) => get<Quiz>(k, quizStore)));
  return all.filter(Boolean) as Quiz[];
}
export const getQuizRaw = (id: string) => get<Quiz>(id, quizStore);

/** Lecture + écriture d'un quiz en une seule opération (rien ne peut s'intercaler). f renvoie undefined pour ne rien écrire, null pour supprimer. */
function change(id: string, f: (cur: Quiz | undefined) => Quiz | null | undefined): Promise<void> {
  return quizStore('readwrite', (store) => new Promise<void>((resolve, reject) => {
    const r = store.get(id);
    r.onsuccess = () => {
      try {
        const n = f(r.result as Quiz | undefined);
        if (n === null) store.delete(id);
        else if (n) store.put(n, id);
      } catch (e) { reject(e); }
    };
    store.transaction.oncomplete = () => resolve();
    store.transaction.onabort = store.transaction.onerror = () => reject(store.transaction.error);
  }));
}

/** Remplace (ou supprime si next est absent) seulement si la version ici est bien `seen` (undefined = pas de quiz). */
export async function swapQuizRaw(id: string, seen: number | undefined, next: Quiz | undefined): Promise<boolean> {
  let done = false;
  await change(id, (cur) => {
    if (cur?.updatedAt !== seen) return undefined;
    done = true;
    return next ?? null;
  });
  return done;
}

// --- accès normaux : chaque modification part aussi dans la sauvegarde en ligne (si activée) ---
export async function listQuizzes(): Promise<Quiz[]> {
  return (await listQuizzesRaw()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export const getQuiz = getQuizRaw;

/**
 * Enregistre un quiz et renvoie ce qui a été enregistré.
 * - rien de changé -> rien n'est écrit ni envoyé (rouvrir un vieux quiz ne le fait pas passer pour le plus récent) ;
 * - from = version (`updatedAt`) dont partait l'éditeur : si elle a été remplacée entre-temps (autre appareil, autre onglet),
 *   on ne l'écrase pas, le travail part dans une copie (autre `id` dans le résultat).
 */
export async function saveQuiz(q: Quiz, from?: number, keep = false): Promise<Quiz> {
  let saved = q;
  let write = true;
  let moved = false;
  await change(q.id, (cur) => {
    if (cur && sameQuiz(cur, q)) { saved = cur; write = false; return undefined; }
    if (cur && from !== undefined && cur.updatedAt !== from) { moved = true; return undefined; }
    return (saved = { ...q, updatedAt: Math.max(Date.now(), (cur?.updatedAt ?? 0) + 1) });
  });
  if (moved) return saveQuiz({ ...q, id: uid(), title: copyTitle(q.title, deviceName()), createdAt: Date.now() });
  if (write) { queuePut(saved, keep); tellTabs(saved.id); }
  return saved;
}

/**
 * Retient les réglages de la partie. Ce n'est pas une modification du quiz : la version ne change pas et rien n'est envoyé
 * (sinon lancer une partie sur un appareil ferait un faux conflit avec l'éditeur ouvert sur l'autre).
 */
export const saveSettings = (id: string, settings: Quiz['settings']) => change(id, (cur) => (cur ? { ...cur, settings } : undefined));

export async function deleteQuiz(id: string) {
  await del(id, quizStore);
  queueDelete(id);
}

export async function duplicateQuiz(q: Quiz): Promise<Quiz> {
  const copy: Quiz = { ...structuredClone(q), id: uid(), title: `${q.title} (copie)`, createdAt: Date.now(), updatedAt: Date.now() };
  return saveQuiz(copy);
}

/** Fichier .ouizz.json : un quiz ou une liste de quiz */
export function exportQuizzes(qs: Quiz[]): string {
  return JSON.stringify({ app: 'ouizz', version: 1, quizzes: qs }, null, 1);
}

export async function importQuizzes(text: string): Promise<Quiz[]> {
  const data = JSON.parse(text);
  if (isKahoot(data)) {
    const { quiz } = kahootToQuiz(data);
    await saveQuiz(quiz);
    return [quiz];
  }
  const list: Quiz[] = Array.isArray(data) ? data : data.quizzes ?? (data.questions ? [data] : []);
  const out: Quiz[] = [];
  for (const q of list) {
    if (!q || !Array.isArray(q.questions)) continue;
    const exists = await getQuiz(q.id);
    const quiz: Quiz = { ...q, id: exists ? uid() : q.id || uid(), theme: q.theme || 'craie', createdAt: q.createdAt || Date.now(), updatedAt: Date.now() };
    await saveQuiz(quiz);
    out.push(quiz);
  }
  return out;
}

// ---------- Rapports de parties ----------
export interface Report {
  id: string;
  quizId: string;
  quizTitle: string;
  date: number;
  players: { name: string; avatar: string; score: number; correct: number; team?: number }[];
  questions: { title: string; type: string; scored: boolean; successRate: number | null; answers: number }[];
  table: { name: string; perQ: (number | null)[] }[];
}

export const saveReport = (r: Report) => set(r.id, r, reportStore);
export async function listReports(): Promise<Report[]> {
  const ks = await keys(reportStore);
  const all = await Promise.all(ks.map((k) => get<Report>(k, reportStore)));
  return (all.filter(Boolean) as Report[]).sort((a, b) => b.date - a.date);
}
export const deleteReport = (id: string) => del(id, reportStore);
