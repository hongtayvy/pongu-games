import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { judge, middleValue, rainbow, type RainbowState } from './index';

let n = 0;
const c = (rank: number, suit: Suit): Card => ({ id: `${rank}${suit}${n++}`, rank, suit });
const R = (rank = 5) => c(rank, 'H');
const B = (rank = 5) => c(rank, 'S');
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];
const ok = (r: ReturnType<typeof rainbow.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof rainbow.reduce>) => ('error' in r ? r.error : 'no error');
const make = (deck: Card[], over: Partial<RainbowState> = {}): RainbowState => ({ ...rainbow.init(players, { seed: 1 }), deck, discard: [], pile: [], ...over });

describe('judging', () => {
  it('red, black, purple, rainbow, double', () => {
    expect(judge('red', [R(), R()])).toBe(true);
    expect(judge('red', [R(), B()])).toBe(false);
    expect(judge('black', [B(), B()])).toBe(true);
    expect(judge('purple', [R(), B()])).toBe(true);
    expect(judge('purple', [R(), R()])).toBe(false);
    expect(judge('rainbow', [R(), R(), B(), B()])).toBe(true);
    expect(judge('rainbow', [R(), R(), R(), B()])).toBe(false);
    expect(judge('double', [R(), R(), R(), R(), B(), B(), B(), B()])).toBe(true);
    expect(judge('double', [R(), R(), R(), B(), B(), B(), B(), B()])).toBe(false);
  });
  it('diamonds and hearts are red, clubs and spades black', () => {
    expect(judge('red', [c(2, 'D'), c(3, 'H')])).toBe(true);
    expect(judge('black', [c(2, 'C'), c(3, 'S')])).toBe(true);
  });
  it('middle values: ace 1, face 10, sideways double', () => {
    const v = (rank: number, sideways: boolean) => middleValue({ card: c(rank, 'S'), sideways, flipped: false });
    expect([v(14, false), v(12, false), v(7, false), v(7, true), v(13, true)]).toEqual([1, 10, 7, 14, 20]);
  });
});

describe('deal', () => {
  it('4 middle cards (2 sideways) and 48 in the deck', () => {
    const s = rainbow.init(players, { seed: 3 });
    expect(s.middle).toHaveLength(4);
    expect(s.middle.filter((m) => m.sideways)).toHaveLength(2);
    expect(s.deck).toHaveLength(48);
  });
  it('hides unflipped middle cards from the view', () => {
    const s = rainbow.init(players, { seed: 3 });
    const v = rainbow.view(s, 'a');
    expect(v.middle.every((m) => m.card === null)).toBe(true);
    expect(JSON.stringify(v)).not.toContain(s.middle[0]!.card.id);
  });
});

describe('guessing', () => {
  it('correct guess grows the pile and moves on', () => {
    let s = make([R(), R(), R(), B(), B(), B()]);
    s = ok(rainbow.reduce(s, { type: 'guess', guess: 'red' }, 'a'));
    expect(s.pile).toHaveLength(2);
    expect(s.players[s.turn]!.id).toBe('b');
    expect(s.players[0]!.points).toBe(0);
    s = ok(rainbow.reduce(s, { type: 'guess', guess: 'purple' }, 'b'));
    expect(s.pile).toHaveLength(4);
  });
  it('wrong guess takes the pile as points, empties it, and the next player starts at zero', () => {
    let s = make([R(), R(), B(), B(), R(), R()], { pile: [B(), B(), B()] });
    s = { ...s, turn: 1 };
    s = ok(rainbow.reduce(s, { type: 'guess', guess: 'black' }, 'b'));
    expect(s.players[1]!.points).toBe(5);
    expect(s.pile).toHaveLength(0);
    expect(s.discard).toHaveLength(5);
    expect(s.players[s.turn]!.id).toBe('c');
  });
  it('only in turn', () => {
    expect(err(rainbow.reduce(make([R(), R()]), { type: 'guess', guess: 'red' }, 'b'))).toMatch(/Not your turn/);
  });
  it('reshuffles the discard when the deck runs low', () => {
    const s = make([R()], { discard: [R(), R(), R(), R(), R(), R(), R(), R()] });
    const r = ok(rainbow.reduce(s, { type: 'guess', guess: 'red' }, 'a'));
    expect(r.discard).toHaveLength(0);
    expect(r.deck.length + r.pile.length + r.players[0]!.points).toBe(9);
  });
  it('shuffles the pile back too when even deck plus discard is too small', () => {
    const s = make([R()], { pile: [R(), R(), B(), B(), R(), R(), B(), B()] });
    const r = ok(rainbow.reduce(s, { type: 'guess', guess: 'double' }, 'a'));
    expect(r.log).toMatch(/reshuffled/);
  });
});

describe('rainbow bonus and ending', () => {
  const rainbowDeck = [R(), R(), B(), B(), R()];
  it('a correct rainbow makes you flip a middle card and give the points away', () => {
    let s = make(rainbowDeck);
    s = ok(rainbow.reduce(s, { type: 'guess', guess: 'rainbow' }, 'a'));
    expect(s.pending).toBe('a');
    expect(err(rainbow.reduce(s, { type: 'guess', guess: 'red' }, 'b'))).toMatch(/Waiting/);
    expect(err(rainbow.reduce(s, { type: 'middle', index: 0, target: 'a' }, 'a'))).toMatch(/another player/);
    expect(err(rainbow.reduce(s, { type: 'middle', index: 0, target: 'b' }, 'b'))).toMatch(/no middle/);
    const value = (i: number) => middleValue(s.middle[i]!);
    s = ok(rainbow.reduce(s, { type: 'middle', index: 2, target: 'c' }, 'a'));
    expect(s.players[2]!.points).toBe(value(2));
    expect(s.middle[2]!.flipped).toBe(true);
    expect(s.pending).toBeNull();
    expect(s.players[s.turn]!.id).toBe('b');
    expect(err(rainbow.reduce({ ...s, pending: 'a' }, { type: 'middle', index: 2, target: 'c' }, 'a'))).toMatch(/face down/);
  });
  it('the game ends when all four middle cards are flipped; fewest points win', () => {
    let s = make([R()]);
    s = { ...s, middle: s.middle.map((m, i) => ({ ...m, flipped: i < 3 })), pending: 'a', players: s.players.map((p, i) => ({ ...p, points: [5, 2, 2][i]! })) };
    s = ok(rainbow.reduce(s, { type: 'middle', index: 3, target: 'c' }, 'a'));
    expect(s.over).toBe(true);
    const v = rainbow.view(s, 'a');
    expect(v.winners).toEqual(['b']);
  });
});
