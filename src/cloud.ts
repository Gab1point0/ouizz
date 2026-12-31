// Sauvegarde en ligne des quiz (Supabase, fonctions ouizz_* : voir supabase/ouizz-cloud.sql).
// Le navigateur reste la copie de travail ; chaque modification est envoyée en ligne quelques secondes après,
// et on récupère ce qui a changé ailleurs à l'ouverture de « Mes quiz », d'un quiz, ou quand on revient sur l'onglet.
//
// RÈGLE (31/12/2026, un vieux quiz ouvert sur le Steam Deck avait écrasé celui du PC) : on ne compare JAMAIS les dates
// pour décider qui gagne. Chaque appareil retient de quelle version en ligne il est parti (« base ») :
//   - pas touché ici, changé en ligne  -> on prend la version en ligne ;
//   - touché ici, pas changé en ligne  -> on envoie ;
//   - les deux                         -> la version en ligne reste, celle d'ici devient une copie à part. Rien n'est perdu.
// Le serveur vérifie la même règle (ouizz_save) et garde les anciennes versions (ouizz_history).
// L'accès se fait avec un « code de sauvegarde » secret gardé dans ce navigateur.
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeClient } from './net/transport';
import { getQuizRaw, listQuizzesRaw, swapQuizRaw } from './storage';
import type { Quiz } from './types';
import { sameQuiz, uid } from './util';

const KEY = 'ouizz.cloudKey';

export type CloudStatus = 'off' | 'syncing' | 'ok' | 'error';
interface State { status: CloudStatus; error?: string; lastSync?: number }
let state: State = { status: getCloudKey() ? 'ok' : 'off' };
const listeners = new Set<() => void>();
const setState = (s: Partial<State>) => { state = { ...state, ...s }; listeners.forEach((f) => f()); };
export const cloudState = () => state;
export function onCloudChange(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }

export function getCloudKey(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
function setCloudKey(k: string | null) {
  try {
    if (!k) { localStorage.removeItem(KEY); return; }
    // autre code que le dernier utilisé = autres quiz en ligne : les « bases » connues ne valent plus rien
    if (k !== localStorage.getItem(LAST_KEY)) {
      mem.clear();
      for (const x of Object.keys(localStorage)) if (x.startsWith(BASE) || x.startsWith(SENT)) localStorage.removeItem(x);
    }
    localStorage.setItem(LAST_KEY, k);
    localStorage.setItem(KEY, k);
  } catch { /* ignore */ }
}

// ---------- version en ligne dont part la copie de ce navigateur ----------
const LAST_KEY = 'ouizz.cloudKeyLast';
const BASE = 'ouizz.base.';
/** version envoyée dont on n'a pas (encore) eu la réponse : si le serveur l'a, c'était nous */
const SENT = 'ouizz.sent.';
const mem = new Map<string, number>(); // secours si localStorage est plein
const readNum = (k: string): number | null => {
  try { const v = Number(localStorage.getItem(k)); if (v) return v; } catch { /* ignore */ }
  return mem.get(k) ?? null;
};
const writeNum = (k: string, v: number | null) => {
  mem.delete(k);
  try { localStorage.removeItem(k); if (v) localStorage.setItem(k, String(v)); } catch { if (v) mem.set(k, v); }
};
const getBase = (id: string) => readNum(BASE + id);
const setBase = (id: string, v: number | null) => writeNum(BASE + id, v);

/** Nom de l'appareil, affiché dans l'historique */
export function deviceName(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  if (/iPhone|iPad/.test(ua)) return 'iPhone / iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'PC Windows';
  if (/Mac OS/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Steam Deck / Linux';
  return 'autre appareil';
}

// ---------- « ce quiz vient de changer sous tes pieds » (éditeur, liste) ----------
/** copyId : la version d'ici a été mise de côté dans cette copie */
export interface QuizChange { id: string; copyId?: string }
const changeListeners = new Set<(c: QuizChange) => void>();
export function onQuizChange(f: (c: QuizChange) => void) { changeListeners.add(f); return () => { changeListeners.delete(f); }; }
// les autres onglets de ce navigateur sont prévenus aussi
const tabs = typeof document !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ouizz-quiz') : null;
if (tabs) tabs.onmessage = (e) => changeListeners.forEach((f) => f({ id: String(e.data) }));
/** Prévient seulement les autres onglets (l'appelant sait déjà) */
export const tellTabs = (id: string) => { tabs?.postMessage(id); };
const emitChange = (c: QuizChange) => { changeListeners.forEach((f) => f(c)); tellTabs(c.id); };

export const copyTitle = (title: string, device: string, at = Date.now()) =>
  `${title || 'Sans titre'} (version ${device} du ${new Date(at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' à')})`;

// un seul onglet à la fois touche à la synchro
function locked<T>(f: () => Promise<T>): Promise<T> {
  const l = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return l ? l.request('ouizz-synchro', f) as Promise<T> : f();
}

/** Code lisible : ouizz-xxxx-xxxx-xxxx-xxxx-xxxx (≈ 120 bits de hasard) */
export function newCloudKey(): string {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(20));
  let s = '';
  for (let i = 0; i < 20; i++) { s += a[r[i] % a.length]; if (i % 4 === 3 && i < 19) s += '-'; }
  return `ouizz-${s}`;
}
export const normalizeKey = (k: string) => k.trim().toLowerCase().replace(/\s+/g, '');

let client: SupabaseClient | null = null;
const sb = () => (client ??= makeClient());

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  // jamais d'attente sans fin (veille, wifi perdu) : la synchro resterait bloquée
  const { data, error } = await sb().rpc(fn, args).abortSignal(AbortSignal.timeout(90000));
  if (error) throw new Error(error.message);
  return data as T;
}

// ---------- envoi des modifications (regroupées) ----------
// (on retient quoi envoyer, pas le contenu : c'est la version de ce navigateur au moment de l'envoi qui part)
type Pending = { keep: boolean } | { deletedAt: number };
const pending = new Map<string, Pending>();
let timer = 0;

/** keep : garder à coup sûr la version en ligne actuelle dans l'historique (restauration) */
export function queuePut(q: Quiz, keep = false) {
  if (!getCloudKey()) return;
  const p = pending.get(q.id);
  pending.set(q.id, { keep: keep || (!!p && 'keep' in p && p.keep) });
  schedule();
}
export function queueDelete(id: string) {
  if (!getCloudKey()) return;
  pending.set(id, { deletedAt: Date.now() });
  schedule();
}
function schedule() {
  clearTimeout(timer);
  setState({ status: 'syncing' });
  timer = window.setTimeout(() => { void flush(); }, 2500);
}

interface SaveResult { ok: boolean; version: number; deleted?: boolean }

async function push(key: string, id: string, keep: boolean): Promise<void> {
  const quiz = await getQuizRaw(id);
  if (!quiz) return;
  const send = () => rpc<SaveResult>('ouizz_save', { secret: key, quiz, base: getBase(id), device: deviceName(), keep });
  const before = readNum(SENT + id);
  let r: SaveResult;
  if (before && before !== quiz.updatedAt) {
    // un envoi précédent est resté sans réponse : était-il arrivé ?
    r = await send();
    if (!r.ok && !r.deleted && r.version === before) { setBase(id, before); writeNum(SENT + id, quiz.updatedAt); r = await send(); }
  } else {
    writeNum(SENT + id, quiz.updatedAt);
    r = await send();
  }
  writeNum(SENT + id, null);
  if (!r.ok) return settleConflict(key, quiz.id, r.version, !!r.deleted);
  setBase(quiz.id, r.version);
  // même contenu déjà en ligne sous un autre numéro : on prend ce numéro
  if (r.version !== quiz.updatedAt && await swapQuizRaw(quiz.id, quiz.updatedAt, { ...quiz, updatedAt: r.version })) emitChange({ id });
}

/** La version en ligne n'est pas celle dont on est parti : elle reste, celle d'ici est mise de côté. */
async function settleConflict(key: string, id: string, version: number, deleted: boolean): Promise<void> {
  if (deleted) {
    // supprimé ailleurs alors qu'on l'a modifié ici : on garde le travail
    setBase(id, version);
    const local = await getQuizRaw(id);
    if (local) queuePut(local);
    return;
  }
  const [remote] = await rpc<Quiz[]>('ouizz_get', { secret: key, ids: [id] });
  if (!remote) throw new Error('Version en ligne introuvable.');
  for (;;) {
    const local = await getQuizRaw(id);
    let copy: Quiz | undefined;
    if (local && !sameQuiz(local, remote, true)) {
      copy = { ...structuredClone(local), id: uid(), title: copyTitle(local.title, deviceName(), local.updatedAt), createdAt: Date.now() };
      await swapQuizRaw(copy.id, undefined, copy);
    }
    // remplacé seulement si rien n'a changé ici entre-temps, sinon on recommence
    if (!await swapQuizRaw(id, local?.updatedAt, remote)) { if (copy) await swapQuizRaw(copy.id, copy.updatedAt, undefined); continue; }
    setBase(id, remote.updatedAt);
    pending.delete(id);
    if (copy) queuePut(copy);
    emitChange({ id, copyId: copy?.id });
    return;
  }
}

let flushing: Promise<void> | null = null;
export async function flush(): Promise<void> {
  clearTimeout(timer);
  const key = getCloudKey();
  if (!key || !pending.size) { if (key && state.status === 'syncing' && !flushing) setState({ status: 'ok' }); return; }
  if (flushing) { await flushing; return flush(); }
  flushing = (async () => {
    setState({ status: 'syncing' });
    const items = [...pending.entries()];
    pending.clear();
    try {
      await locked(async () => {
        while (items.length) {
          const [id, v] = items[0];
          if ('deletedAt' in v) {
            await rpc('ouizz_remove', { secret: key, quiz_id: id, at: v.deletedAt, base: getBase(id) });
            setBase(id, null);
          } else await push(key, id, v.keep);
          items.shift();
        }
      });
      setState({ status: pending.size ? 'syncing' : 'ok', error: undefined, lastSync: Date.now() });
    } catch (e) {
      // on remet en attente ce qui n'est pas parti (sans écraser une version plus récente)
      for (const [id, v] of items) if (!pending.has(id)) pending.set(id, v);
      setState({ status: 'error', error: frenchError(e) });
      clearTimeout(timer);
      timer = window.setTimeout(() => { void flush(); }, 30000);
    }
  })();
  try { await flushing; } finally { flushing = null; }
}

function frenchError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/fetch|network|Failed|abort|timed? ?out/i.test(m)) return 'Pas de connexion Internet : nouvel essai dans 30 s.';
  return m;
}

// ---------- récupération ----------
/** Met ce navigateur à jour depuis la sauvegarde en ligne, et envoie ce qui manque en ligne. Renvoie le nombre de quiz modifiés ici. */
export async function pull(): Promise<number> {
  const key = getCloudKey();
  if (!key) return 0;
  if (pulling) return pulling;
  pulling = doPull(key);
  try { return await pulling; } finally { pulling = null; }
}

let pulling: Promise<number> | null = null;
let lastPull = 0;

/** Inutile de revérifier en ligne avant d'ouvrir ce quiz ? */
export const isFresh = (id: string) =>
  !getCloudKey() || !navigator.onLine || pending.has(id) || (!pulling && Date.now() - lastPull < 15000);

async function doPull(key: string): Promise<number> {
  await flush();
  setState({ status: 'syncing' });
  try {
    const changed = await locked(async () => {
      const remote = await rpc<{ id: string; title: string; updated_at: number; deleted: boolean }[]>('ouizz_list', { secret: key });
      const known = new Set(remote.map((r) => r.id));
      let n = 0;
      for (const r of remote) {
        // une modification attend déjà de partir : c'est l'envoi qui tranchera
        if (pending.has(r.id)) continue;
        const local = await getQuizRaw(r.id);
        if (r.updated_at === readNum(SENT + r.id) && !r.deleted) setBase(r.id, r.updated_at);
        const base = getBase(r.id);
        if (local && local.updatedAt === r.updated_at && !r.deleted) { setBase(r.id, r.updated_at); continue; }
        // base inconnue (premier passage avec cette synchro) : plus récent ici = touché ; plus vieux = probablement pas,
        // mais on ne peut pas le savoir -> gardé dans l'historique avant d'être remplacé (aside)
        const touched = !!local && (base === null ? local.updatedAt > r.updated_at : local.updatedAt !== base);
        const aside = !!local && base === null && !touched;
        if (touched) {
          if (r.updated_at === base) queuePut(local);
          else await settleConflict(key, r.id, r.updated_at, r.deleted);
          n++;
        } else if (r.deleted) {
          if (aside) await rpc('ouizz_aside', { secret: key, quiz: local, device: deviceName() });
          if (local && await swapQuizRaw(r.id, local.updatedAt, undefined)) { n++; emitChange({ id: r.id }); }
          setBase(r.id, r.updated_at);
        } else {
          const [q] = await rpc<Quiz[]>('ouizz_get', { secret: key, ids: [r.id] });
          if (q && aside && !sameQuiz(q, local!, true)) await rpc('ouizz_aside', { secret: key, quiz: local, device: deviceName() });
          // modifié ici pendant le téléchargement : on n'y touche pas, le prochain passage s'en occupe
          if (q && await swapQuizRaw(r.id, local?.updatedAt, q)) { setBase(r.id, q.updatedAt); n++; emitChange({ id: r.id }); }
        }
      }
      // quiz présents ici mais inconnus en ligne -> on les envoie
      for (const q of await listQuizzesRaw()) if (!known.has(q.id) && !pending.has(q.id)) { setBase(q.id, null); queuePut(q); }
      return n;
    });
    if (pending.size) await flush();
    lastPull = Date.now();
    if (state.status !== 'error') setState({ status: pending.size ? 'syncing' : 'ok', error: undefined, lastSync: Date.now() });
    return changed;
  } catch (e) {
    setState({ status: 'error', error: frenchError(e) });
    return 0;
  }
}

// ---------- historique ----------
export interface OldVersion { id: string; version: number; title: string; questions: number; device: string; reason: 'remplacee' | 'supprimee' | 'ecartee'; saved_at: string }
/** Anciennes versions gardées en ligne (d'un quiz, ou de tous) */
export const listVersions = (quizId?: string) => rpc<OldVersion[]>('ouizz_history', { secret: getCloudKey(), quiz_id: quizId ?? null });
export const getVersion = (v: OldVersion) => rpc<Quiz | null>('ouizz_history_get', { secret: getCloudKey(), quiz_id: v.id, ver: v.version });

/** Active la sauvegarde avec un code (nouveau ou existant) puis synchronise. */
export async function enableCloud(key: string): Promise<number> {
  const k = normalizeKey(key);
  if (k.length < 20) throw new Error('Ce code est trop court.');
  // vérifie que le code est accepté avant de l'enregistrer
  await rpc('ouizz_list', { secret: k });
  setCloudKey(k);
  setState({ status: 'ok', error: undefined });
  return pull();
}

export function disableCloud() {
  clearTimeout(timer);
  pending.clear();
  setCloudKey(null);
  setState({ status: 'off', error: undefined });
}

if (typeof document !== 'undefined') {
  // retour sur l'onglet, réveil de l'appareil, wifi revenu : quelque chose a pu changer ailleurs
  const back = () => { if (document.visibilityState === 'visible' && getCloudKey() && Date.now() - lastPull > 5000) void pull(); };
  document.addEventListener('visibilitychange', () => {
    // on essaie d'envoyer avant que l'onglet ne soit fermé ou mis en arrière-plan
    if (document.visibilityState === 'hidden') void flush(); else back();
  });
  window.addEventListener('focus', back);
  window.addEventListener('online', back);
}
