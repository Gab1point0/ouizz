// Jeux de JigglyBuzz (notre autre site, dossier « BlindTest ») joués dans une diapo d'Ouizz.
// Aucun jeu n'est recopié ici : le site s'affiche dans un cadre (éditeur, grand écran, téléphones) et on se parle par messages.
// Contrat commun : BlindTest/src/integre/protocole.ts — à changer des deux côtés ensemble.
//   #/integre/choix  : on choisit le jeu et ses réglages -> « choix » (config opaque + résumé à afficher)
//   #/integre/partie : la partie sur le grand écran -> « fin » (classement) puis « suite » (bouton « Continuer le quiz »)
//   #/integre/tel    : le téléphone, qui entre tout seul avec le pseudo d'Ouizz

/** Nom et adresse du site, écrits seulement ici (et dans README.md, CLAUDE.md) : Gabin peut encore les changer.
 *  Ne jamais renommer le type de diapo 'blindbuzz', le champ `q.blindbuzz` ni `app: 'blindbuzz'` des messages : les diaporamas déjà faits en dépendent.
 *  « BlindBuzz » reste aussi le nom du jeu de musique du site. */
export const BB_SITE = 'JigglyBuzz';
const BB_ADRESSE = 'https://jigglybuzz.github.io/';

/** Qui gagne des points à la fin : le premier, le top 3, ou tout le monde selon son score */
export type BBScore = 'premier' | 'podium' | 'prorata';
export const BB_SCORES: { id: BBScore; label: string; help: string }[] = [
  { id: 'premier', label: '👑 Le gagnant seulement', help: 'Celui qui a le plus de points au jeu prend tout. En cas d’égalité, chaque gagnant a tout.' },
  { id: 'podium', label: '🥇🥈🥉 Le top 3', help: 'Tous les points au 1er, 60 % au 2e, 30 % au 3e.' },
  { id: 'prorata', label: '📊 Tout le monde, selon le score', help: 'Tous les points au 1er, les autres en proportion de leur score (top 3 si le jeu n’a pas de score).' },
];

export interface BBResume { jeu: string; emoji: string; titre: string; details: string[]; min: number; /** faux : le jeu ne compte pas les points, l'animateur choisit le gagnant */ auto: boolean }
export interface BBSlide { score: BBScore; /** gardé tel quel et rendu au site au moment de jouer */ config?: unknown; resume?: BBResume }
export interface BBPlayer { pid: string; name: string; emoji: string; on?: boolean }
export interface BBLine { pid: string; rang: number; score?: number }
/** Une partie du site dans le quiz : sa salle, son identifiant (reprise après rechargement), son classement */
export interface BBGame { pin: string; cle: string; lignes?: BBLine[]; /** classement choisi à la main */ main?: boolean }

export type BBRole = 'choix' | 'partie' | 'tel';
export type FromBB = { t: 'pret'; role: BBRole } | { t: 'choix'; config: unknown; resume: BBResume } | { t: 'fin'; cle: string; lignes: BBLine[] } | { t: 'suite'; cle: string };
export type ToBB =
  | { t: 'init'; role: 'choix'; config?: unknown }
  | { t: 'init'; role: 'partie'; config: unknown; pin: string; local: boolean; cle: string; joueurs: BBPlayer[]; muet?: boolean }
  | { t: 'init'; role: 'tel'; pin: string; local: boolean; moi: BBPlayer }
  | { t: 'joueurs'; joueurs: BBPlayer[] }
  | { t: 'son'; coupe: boolean };

/** En développement : le serveur local du site (entrée « buzzik » du launch.json) */
export const bbUrl = () => (import.meta.env.DEV ? `http://${location.hostname}:5230/` : BB_ADRESSE);

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const txt = (x: unknown, n: number) => (typeof x === 'string' ? x.slice(0, n) : '');

export function readResume(x: unknown): BBResume | null {
  if (!obj(x) || !txt(x.titre, 1)) return null;
  return {
    jeu: txt(x.jeu, 40), emoji: txt(x.emoji, 12) || '🎵', titre: txt(x.titre, 100),
    details: (Array.isArray(x.details) ? x.details : []).map((d) => txt(d, 80)).filter(Boolean).slice(0, 8),
    min: typeof x.min === 'number' && x.min > 0 ? Math.min(15, Math.round(x.min)) : 1, auto: x.auto !== false,
  };
}

export function readLines(x: unknown): BBLine[] {
  if (!Array.isArray(x)) return [];
  const seen = new Set<string>();
  return x.filter(obj).flatMap((l) => {
    const pid = txt(l.pid, 60), rang = Number(l.rang);
    if (!pid || seen.has(pid) || !Number.isFinite(rang) || rang < 1) return [];
    seen.add(pid);
    return [{ pid, rang: Math.round(rang), score: typeof l.score === 'number' && Number.isFinite(l.score) ? l.score : undefined }];
  });
}

const PODIUM = [1, 0.6, 0.3];
/** Part des points de chacun (0..1). Personne ne gagne sans avoir marqué au moins un point au jeu. */
export function bbFractions(lines: BBLine[], score: BBScore): Record<string, number> {
  const best = Math.max(0, ...lines.map((l) => l.score ?? 0));
  return Object.fromEntries(lines.map((l) => {
    if (l.score !== undefined && l.score <= 0) return [l.pid, 0];
    if (score === 'premier') return [l.pid, l.rang === 1 ? 1 : 0];
    if (score === 'prorata' && l.score !== undefined) return [l.pid, l.rang === 1 ? 1 : Math.min(1, l.score / best)];
    return [l.pid, PODIUM[l.rang - 1] ?? 0];
  }));
}
