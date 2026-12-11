import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { canPlay, eights, type EightsRow, type EightsState } from './index';

let n = 0;
const c = (rank: number, suit: Suit = 'C'): Card => ({ id: `${rank}${suit}${n++}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
];
const ok = (r: ReturnType<typeof eights.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof eights.reduce>) => ('error' in r ? r.error : 'no error');
const make = (hands: Card[][], rows: (EightsRow | null)[] = [null, null, null, null], turn = 0): EightsState => ({
  players: players.map((p, i) => ({ ...p, hand: hands[i] ?? [] })),
  rows,
  turn,
  finished: [],
  log: '',
  over: false,
});

describe('connecting', () => {
  it('only an 8 starts a suit; others build out by one', () => {
    expect(canPlay(c(8, 'D'), [null, null, null, null])).toBe(true);
    expect(canPlay(c(9, 'D'), [null, null, null, null])).toBe(false);
    const rows = [null, { low: 7, high: 9 }, null, null];
    expect(canPlay(c(10, 'D'), rows)).toBe(true);
    expect(canPlay(c(6, 'D'), rows)).toBe(true);
    expect(canPlay(c(11, 'D'), rows)).toBe(false);
    expect(canPlay(c(10, 'C'), rows)).toBe(false);
  });
  it('ace is low, so it goes on a 2 and nothing goes below it', () => {
    expect(canPlay(c(14, 'D'), [null, { low: 2, high: 8 }, null, null])).toBe(true);
    expect(canPlay(c(14, 'D'), [null, { low: 3, high: 8 }, null, null])).toBe(false);
  });
});

describe('deal', () => {
  it('deals the whole deck and the first player can always play or is skipped', () => {
    const s = eights.init([...players, { id: 'c', name: 'Cy' }], { seed: 2 });
    expect(s.players.flatMap((p) => p.hand)).toHaveLength(52);
    expect(s.players[s.turn]!.hand.some((x) => canPlay(x, s.rows))).toBe(true);
  });
});

describe('turns', () => {
  it('rejects out of turn, unknown and non-connecting cards', () => {
    const s = make([[c(8), c(10)], [c(8, 'D')]]);
    expect(err(eights.reduce(s, { type: 'play', cardId: s.players[1]!.hand[0]!.id }, 'b'))).toMatch(/Not your turn/);
    expect(err(eights.reduce(s, { type: 'play', cardId: 'zz' }, 'a'))).toMatch(/hold/);
    expect(err(eights.reduce(s, { type: 'play', cardId: s.players[0]!.hand[1]!.id }, 'a'))).toMatch(/connect/);
  });
  it('a player with no play loses the turn automatically', () => {
    const s = make([[c(8), c(9)], [c(10, 'D')]]);
    const r = ok(eights.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id }, 'a'));
    expect(r.players[r.turn]!.id).toBe('a');
    expect(r.log).toMatch(/Bo has no play/);
  });
  it('passes the turn to the next player who can play', () => {
    const s = make([[c(8), c(9)], [c(8, 'D')]]);
    const r = ok(eights.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id }, 'a'));
    expect(r.players[r.turn]!.id).toBe('b');
  });
});

describe('ending', () => {
  it('records who empties their hand and ends when the last card is played', () => {
    let s = make([[c(8)], [c(8, 'D')]]);
    s = ok(eights.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id }, 'a'));
    expect(s.finished).toEqual(['a']);
    expect(s.over).toBe(false);
    s = ok(eights.reduce(s, { type: 'play', cardId: s.players[1]!.hand[0]!.id }, 'b'));
    expect(s.over).toBe(true);
    expect(s.finished).toEqual(['a', 'b']);
    expect(eights.isOver(s)).toBe(true);
  });
  it('a full automatic game always finishes', () => {
    let s = eights.init([...players, { id: 'c', name: 'Cy' }, { id: 'd', name: 'Di' }], { seed: 11 });
    let guard = 0;
    while (!s.over && guard++ < 200) {
      const p = s.players[s.turn]!;
      const card = p.hand.find((x) => canPlay(x, s.rows))!;
      s = ok(eights.reduce(s, { type: 'play', cardId: card.id }, p.id));
    }
    expect(s.over).toBe(true);
    expect(guard).toBe(52);
  });
});
