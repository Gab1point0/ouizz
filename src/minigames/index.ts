// Mini-jeux joués sur le téléphone pendant une question de type « minigame ».
// Chaque joueur fait un score ; à la révélation, le meilleur score gagne tous les points, les autres au prorata.
// Ajouter un mini-jeu = un composant (props MinigameProps) + une entrée dans MINIGAMES. Rien d'autre à toucher.
import { EXTRA_READ_S } from './countdown';
import type { ComponentType } from 'react';
import { SixSeven } from './SixSeven';
import { MaximeRunner } from './MaximeRunner';
import { DatingSim } from './DatingSim';
import { FlapEmile } from './FlapEmile';
import { CalculMental } from './CalculMental';
import { BelosSpiders } from './BelosSpiders';
import { AnikiJunior } from './AnikiJunior';
import { AnikiVolley } from './AnikiVolley';
import { RocketBuilder } from './RocketBuilder';
import { RollGame } from './RollGame';
import { GranitGame } from './GranitGame';
import { RitualGame } from './RitualGame';
import { PaulRunner, loadPaul } from './PaulRunner';
import { PaillouGame } from './PaillouGame';

export interface MinigameProps {
  /** heure (Date.now) de fin de la question : le jeu s'arrête juste avant et envoie le score */
  endsAt: number;
  /** à appeler une seule fois avec le score final (fin du temps ou partie perdue) */
  onFinish: (score: number) => void;
}

export interface MinigameDef {
  id: string;
  name: string;
  icon: string;
  /** une phrase pour l'éditeur et le grand écran */
  pitch: string;
  /** titre « qui rétrécit » : chaque morceau s'affiche plus petit que le précédent (nom = morceaux réunis) */
  titleParts?: string[];
  /** comment jouer (grand écran pendant la partie) */
  howTo: string;
  /** unité du score (« 67 », « m »…) */
  unit: string;
  /** durée conseillée (s), compte à rebours compris ; 0 = sans limite */
  time: number;
  /** jeu de survie : pas de limite de temps, la manche s'arrête quand tout le monde a perdu ses vies */
  endless?: boolean;
  /** charge d'avance ce qui est lourd (3D), dès que la question est annoncée sur le téléphone */
  preload?: () => Promise<unknown>;
  Component: ComponentType<MinigameProps>;
}

export const MINIGAMES: MinigameDef[] = [
  {
    id: '67', name: '67 Challenge', icon: '🫲🫱', unit: '67', time: 20, Component: SixSeven,
    pitch: 'Tape main gauche, main droite, gauche, droite… le plus vite possible. Chaque « 6-7 » rapporte.',
    howTo: 'Alternez main gauche (6) et main droite (7) le plus vite possible !',
  },
  {
    id: 'maxime', name: 'Maxime pendant l’ellipse', icon: '🏃', unit: 'm', time: 0, endless: true, Component: MaximeRunner,
    pitch: 'Course sans fin : saute les burgers, double-saute les tacos, baisse-toi sous les enseignes. Plus tu cours, plus Maxime maigrit. 3 vies.',
    howTo: 'Sautez par-dessus la malbouffe, double saut pour les tacos, baissez-vous sous les enseignes. 3 vies !',
  },
  {
    id: 'dating', name: 'Clint’s Dating Sim', icon: '💘', unit: '💘', time: 63, Component: DatingSim,
    pitch: 'Des gens apparaissent partout à l’écran : touche uniquement les petits (casquette ou robe/jupe), pas les grands ni les personnes âgées. 1 minute.',
    howTo: 'Touchez seulement les petits (casquette ou robe/jupe) ! Grands et papis-mamies = −1.',
  },
  {
    id: 'flap', name: 'Flap Emile', icon: '✈️', unit: '🌴', time: 0, endless: true, Component: FlapEmile,
    pitch: 'Pilote l’avion Emile Airlines dans la jungle amazonienne : touche pour remonter, passe entre les arbres et les lianes. Les singes lancent des bananes (sans danger). 3 vies.',
    howTo: 'Touchez l’écran pour remonter et passez entre les arbres ! 3 vies.',
  },
  {
    id: 'calcul', name: 'Calcul mental extrêmement sérieux, attention vraiment ça va être difficile, ne prenez pas cela à la légère', icon: '🧮', unit: 'pts', time: 60, Component: CalculMental,
    titleParts: ['Calcul mental', 'extrêmement sérieux,', 'attention vraiment ça va être difficile,', 'ne prenez pas cela à la légère'],
    pitch: '10 calculs de plus en plus « difficiles » à résoudre le plus vite possible. Le secret (chut) : ils font TOUS 67, du simple 60 + 7 jusqu’au code ASCII de « C ». 100 pts par calcul + bonus de vitesse.',
    howTo: '10 calculs, de plus en plus difficiles. Répondez le plus vite possible !',
  },
  {
    id: 'belos', name: 'Belos vs Spiders', icon: '🕷️', unit: 'pts', time: 0, endless: true, Component: BelosSpiders,
    pitch: 'Belos le spartiate doit survivre dans une grotte : joystick pour esquiver les araignées (petites = rapides), les toiles ralentissent, le verre des potions rouges fait perdre 5 % de vitesse en y entrant puis à chaque seconde dedans, jusqu’à la fin. 3 vies, 10 pts par seconde.',
    howTo: 'Esquivez les araignées au joystick ! Toiles = ralenti, verre rouge = −5 % de vitesse par passage et par seconde dedans. 3 vies.',
  },
  {
    id: 'aniki', name: 'NBA Aniki Junior Challenge', icon: '🏀', unit: '🏀', time: 45, Component: AnikiJunior,
    pitch: 'Au lance-pierre, tire le ballon pour qu’il rebondisse sur Junior (le gros ventre au smiley d’Aniki, allongé par terre) puis rentre dans le panier. 1 point par panier.',
    howTo: 'Tirez en arrière, lâchez : rebond sur Junior puis panier ! Sans Junior, ça compte pas.',
  },
  {
    id: 'volley', name: 'Junior : le roi de la récep', icon: '🏐', unit: 'pts', time: 63, Component: AnikiVolley,
    pitch: 'Au service, envoie la balle de l’autre côté du filet pour qu’elle rebondisse sur Junior (le gros ventre d’Aniki, qui dort sur le terrain) et fasse une passe à l’attaquant. Passe haute et près du filet = gros smash dans nos 3 mètres (3 points), sinon fond de terrain (1 point) ou dehors (0). 1 minute.',
    howTo: 'Tirez en arrière, lâchez : la balle doit rebondir sur Junior et arriver haut, près du filet, pour l’attaquant ! 3 mètres = 3 pts, fond de terrain = 1 pt, dehors = 0.',
  },
  {
    id: 'rocket', name: 'Evan Rocket Builder', icon: '🚀', unit: 'étages', time: 0, endless: true, Component: RocketBuilder,
    pitch: 'Façon Stack : touche au bon moment pour empiler les tronçons du missile. Ce qui dépasse est coupé ; un raté et le missile est lancé. Le plus grand nombre d’étages gagne.',
    howTo: 'Touchez au bon moment pour empiler les étages ! Un raté et le missile est lancé.',
  },
  {
    id: 'roulade', name: 'La roulade de Rondoudou', icon: '🎈', unit: 'm', time: 70, Component: RollGame,
    pitch: 'Façon Tiny Wings : Rondoudou plane déjà, la première pression lance la minute. Garde le doigt appuyé dans les descentes pour prendre de la vitesse, lâche pour t’envoler des sommets. Le plus loin gagne.',
    howTo: 'Appuyez pour plonger et lancer la minute, lâchez pour vous envoler : le plus loin possible !',
  },
  {
    id: 'granit', name: 'Creuse un granit', icon: '💎', unit: 'pts', time: 90, Component: GranitGame,
    pitch: 'Une roche de granit en 3D : fais-la tourner au doigt et tape dessus pour la casser couche par couche jusqu’au cœur, un diamant bleu clair. Taper sur le diamant = −1 vie (3 vies). Le premier à dégager entièrement son diamant gagne.',
    howTo: 'Tapez la roche pour la creuser, glissez pour la tourner. Ne touchez pas le diamant bleu (3 vies) ! Le premier à tout dégager gagne.',
  },
  {
    id: 'goast', name: 'Invoque le GOAST', icon: '👻', unit: 'pts', time: 67, Component: RitualGame,
    pitch: 'Un rituel dans une crypte : recopie au doigt les symboles maudits qui apparaissent un par un sur le parchemin. Plus c’est précis, plus ça rapporte ; plus tu vas vite, plus tu en fais. À la fin, le GOAST surgit… 1 minute.',
    howTo: 'Recopiez le symbole du parchemin dans le cercle, puis « Invoquer ! ». Soyez précis ET rapides : le GOAST arrive…',
  },
  {
    id: 'paul', name: 'Cours, Paul, cours !', icon: '💪', unit: 'pts', time: 0, endless: true, Component: PaulRunner, preload: loadPaul,
    pitch: 'Course sans fin en 3D, vue de derrière : Paul, tout en muscles, fuit la police. Change de voie, saute, baisse-toi sous les portiques, prends les rampes pour courir sur les trams. Pièces (100), haltères (300), buckets de poulet (500), des chaussures à ressort pour sauter par-dessus tout et un shaker de protéines qui rend invincible. De plus en plus vite : comptez 1 min 30 à 2 min. Chaque mètre rapporte 1 point et ça accélère. 3 chocs et la police le rattrape.',
    howTo: 'Glissez ⬅ ➡ pour changer de voie, ⬆ pour sauter, ⬇ pour vous baisser. Rampe jaune = toit du tram, chaussures vertes = sauts géants, shaker violet = invincible ! 1 m = 1 pt, pièce 100, haltère 300, bucket 500. Au 3e choc, la police rattrape Paul.',
  },
  {
    id: 'paillou', name: 'Cul sec, Paillou !', icon: '🍺', unit: 'pts', time: 67, Component: PaillouGame,
    pitch: 'Paillou, petit, blond, bouclé et fier de son bide, vide un maximum de verres en 1 minute. Glisse le doigt vers le haut pour pencher le verre : plus il se vide, plus il faut pencher, mais trop vite et ça déborde. Les gaz montent : rote le plus tard possible… mais pas trop tard ! Demi, pinte, chope, botte, litre, puis le fût.',
    howTo: 'Glissez vers le haut pour pencher le verre et restez dans la zone verte. Finir sans s’arrêter ni renverser = cul sec, bonus ! La jauge du bouton monte : plus on rote tard, plus ça rapporte, mais si elle déborde, Paillou recrache tout (−100).',
  },
];

export const minigameOf = (id?: string): MinigameDef => MINIGAMES.find((m) => m.id === id) ?? MINIGAMES[0];

/** Temps réel d'une question (s) : 0 pour un mini-jeu de survie, quel que soit le réglage. */
/** Temps réel de la question : sans limite pour les jeux de survie ; + EXTRA_READ_S pour les autres mini-jeux (compte à rebours de 5 s). */
export const questionTime = (q: { type: string; time: number; minigame?: string }): number => {
  if (q.type !== 'minigame') return q.time;
  if (minigameOf(q.minigame).endless) return 0;
  return q.time > 0 ? q.time + EXTRA_READ_S : q.time;
};

/** Part des points de chacun : meilleur score = 1, les autres au prorata (0 si personne n'a marqué). */
export function minigameFractions(scores: Record<string, number>): Record<string, number> {
  const best = Math.max(0, ...Object.values(scores).map((v) => (Number.isFinite(v) ? v : 0)));
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(scores)) out[k] = best > 0 ? Math.max(0, Math.min(1, (Number(v) || 0) / best)) : 0;
  return out;
}
