import { describe, expect, it } from 'vitest';
import { bbFractions, readLines, readResume } from './blindbuzz';

const l = (pid: string, rang: number, score?: number) => ({ pid, rang, score });

describe('bbFractions', () => {
  it('le gagnant prend tout, les ex æquo aussi', () => {
    expect(bbFractions([l('a', 1, 30), l('b', 2, 20)], 'premier')).toEqual({ a: 1, b: 0 });
    expect(bbFractions([l('a', 1, 30), l('b', 1, 30), l('c', 3, 5)], 'premier')).toEqual({ a: 1, b: 1, c: 0 });
  });
  it('personne ne gagne si personne n’a marqué', () => {
    for (const s of ['premier', 'podium', 'prorata'] as const) expect(bbFractions([l('a', 1, 0), l('b', 1, 0)], s)).toEqual({ a: 0, b: 0 });
  });
  it('top 3', () => {
    expect(bbFractions([l('a', 1, 9), l('b', 2, 8), l('c', 3, 7), l('d', 4, 6)], 'podium')).toEqual({ a: 1, b: 0.6, c: 0.3, d: 0 });
  });
  it('selon le score, ou selon la place s’il n’y a pas de score (tournoi, choix à la main)', () => {
    expect(bbFractions([l('a', 1, 200), l('b', 2, 50), l('c', 3, -10)], 'prorata')).toEqual({ a: 1, b: 0.25, c: 0 });
    expect(bbFractions([l('a', 1), l('b', 2), l('c', 3), l('d', 4)], 'prorata')).toEqual({ a: 1, b: 0.6, c: 0.3, d: 0 });
  });
  it('sans aucune ligne', () => expect(bbFractions([], 'prorata')).toEqual({}));
});

describe('messages reçus', () => {
  it('ne garde que des lignes bien formées, une par joueur', () => {
    expect(readLines('x')).toEqual([]);
    expect(readLines([{ pid: 'a', rang: 1, score: 3 }, { pid: 'a', rang: 2 }, { pid: '', rang: 1 }, { pid: 'b', rang: 0 }, null, { pid: 'c', rang: 2, score: 'x' }]))
      .toEqual([{ pid: 'a', rang: 1, score: 3 }, { pid: 'c', rang: 2, score: undefined }]);
  });
  it('résumé du jeu', () => {
    expect(readResume({})).toBeNull();
    expect(readResume({ jeu: 'BlindBuzz', emoji: '🎵', titre: 'Années 80', details: ['10 musiques', 3], min: 1, auto: true })).toEqual({ jeu: 'BlindBuzz', emoji: '🎵', titre: 'Années 80', details: ['10 musiques'], min: 1, auto: true });
  });
});
