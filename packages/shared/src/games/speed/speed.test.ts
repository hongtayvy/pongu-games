import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { adjacent, speed, superSpeed, type SpeedState } from './index';

let n = 0;
const c = (rank: number, suit: Suit = 'C'): Card => ({ id: `${rank}${suit}${n++}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
];

function make(a: { hand: Card[]; draw?: Card[] }, b: { hand: Card[]; draw?: Card[] }, piles: Card[][], over: Partial<SpeedState> = {}): SpeedState {
  const s = speed.init(players, { seed: 1 });
  return {
    ...s,
    players: [
      { ...s.players[0]!, hand: a.hand, draw: a.draw ?? [] },
      { ...s.players[1]!, hand: b.hand, draw: b.draw ?? [] },
    ],
    piles,
    stuck: {},
    ...over,
  };
}
const ok = (r: ReturnType<typeof speed.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof speed.reduce>) => ('error' in r ? r.error : 'no error');

describe('adjacent', () => {
  it('one rank apart, ace wraps both ways', () => {
    expect(adjacent(7, 8)).toBe(true);
    expect(adjacent(8, 7)).toBe(true);
    expect(adjacent(7, 9)).toBe(false);
    expect(adjacent(14, 13)).toBe(true);
    expect(adjacent(14, 2)).toBe(true);
    expect(adjacent(13, 2)).toBe(false);
    expect(adjacent(5, 5)).toBe(false);
  });
});

describe('deal', () => {
  it('Speed: 5 in hand, rest draw, 2 center piles, all 52 cards', () => {
    const s = speed.init(players, { seed: 3 });
    expect(s.piles).toHaveLength(2);
    for (const p of s.players) expect([p.hand.length, p.draw.length]).toEqual([5, 20]);
    const all = [...s.piles.flat(), ...s.players.flatMap((p) => [...p.hand, ...p.draw])];
    expect(new Set(all.map((x) => x.id)).size).toBe(52);
  });
  it('Super Speed: 4 center piles', () => {
    const s = superSpeed.init(players, { seed: 3 });
    expect(s.piles.map((p) => p.length)).toEqual([1, 1, 1, 1]);
    for (const p of s.players) expect([p.hand.length, p.draw.length]).toEqual([5, 19]);
  });
  it('is deterministic for a seed', () => {
    expect(speed.init(players, { seed: 8 })).toEqual(speed.init(players, { seed: 8 }));
  });
});

describe('playing', () => {
  it('plays a card one rank off and draws back up', () => {
    const s = make({ hand: [c(8), c(2)], draw: [c(5), c(6)] }, { hand: [c(3)] }, [[c(7)], [c(12)]]);
    const id = s.players[0]!.hand[0]!.id;
    const r = ok(speed.reduce(s, { type: 'play', cardId: id, pile: 0 }, 'a'));
    expect(r.piles[0]!.slice(-1)[0]!.rank).toBe(8);
    expect(r.players[0]!.hand).toHaveLength(2);
    expect(r.players[0]!.draw).toHaveLength(1);
  });
  it('both players can play with no turn order', () => {
    let s = make({ hand: [c(8), c(2)] }, { hand: [c(11), c(2)] }, [[c(7)], [c(12)]]);
    s = ok(speed.reduce(s, { type: 'play', cardId: s.players[1]!.hand[0]!.id, pile: 1 }, 'b'));
    s = ok(speed.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id, pile: 0 }, 'a'));
    expect(s.piles[0]!.slice(-1)[0]!.rank).toBe(8);
  });
  it('rejects bad card, bad pile, non-adjacent', () => {
    const s = make({ hand: [c(9)] }, { hand: [c(3)] }, [[c(7)], [c(12)]]);
    const id = s.players[0]!.hand[0]!.id;
    expect(err(speed.reduce(s, { type: 'play', cardId: id, pile: 0 }, 'a'))).toMatch(/fit/);
    expect(err(speed.reduce(s, { type: 'play', cardId: id, pile: 5 }, 'a'))).toMatch(/pile/);
    expect(err(speed.reduce(s, { type: 'play', cardId: 'nope', pile: 0 }, 'a'))).toMatch(/hold/);
    expect(err(speed.reduce(s, { type: 'play', cardId: s.players[1]!.hand[0]!.id, pile: 0 }, 'a'))).toMatch(/hold/);
  });
  it('first to finish every card wins', () => {
    const s = make({ hand: [c(8)] }, { hand: [c(3), c(4)] }, [[c(7)], [c(12)]]);
    const r = ok(speed.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id, pile: 0 }, 'a'));
    expect(r.over).toBe(true);
    expect(r.winner).toBe('a');
    expect(err(speed.reduce(r, { type: 'stuck' }, 'b'))).toMatch(/over/);
  });
  it('Super Speed: first down to 4 cards wins', () => {
    const s = make({ hand: [c(8), c(3), c(4), c(5), c(6)] }, { hand: [c(2), c(2), c(2), c(2), c(2)] }, [[c(7)], [c(12)], [c(1 + 1)], [c(10)]]);
    const sup: SpeedState = { ...s, config: { center: 4, target: 4 } };
    const r = ok(speed.reduce(sup, { type: 'play', cardId: sup.players[0]!.hand[0]!.id, pile: 0 }, 'a'));
    expect(r.over).toBe(true);
    expect(r.winner).toBe('a');
  });
});

describe('stuck', () => {
  it('cannot declare stuck while you have a play', () => {
    const s = make({ hand: [c(8)] }, { hand: [c(3)] }, [[c(7)], [c(12)]]);
    expect(err(speed.reduce(s, { type: 'stuck' }, 'a'))).toMatch(/still have a play/);
  });
  it('one stuck waits; both stuck flips a card each onto the middle', () => {
    let s = make({ hand: [c(3)], draw: [c(9), c(10)] }, { hand: [c(4)], draw: [c(6), c(7)] }, [[c(12)], [c(12, 'D')]]);
    s = ok(speed.reduce(s, { type: 'stuck' }, 'a'));
    expect(s.stuck.a).toBe(true);
    expect(s.piles[0]).toHaveLength(1);
    s = ok(speed.reduce(s, { type: 'stuck' }, 'b'));
    expect(s.piles[0]!.slice(-1)[0]!.rank).toBe(9);
    expect(s.piles[1]!.slice(-1)[0]!.rank).toBe(6);
    expect(s.stuck).toEqual({});
    expect(s.players[0]!.draw).toHaveLength(1);
  });
  it('a play clears the opponent stuck flag', () => {
    let s = make({ hand: [c(3), c(8)] }, { hand: [c(4)] }, [[c(12)], [c(12, 'D')]]);
    s = ok(speed.reduce(s, { type: 'stuck' }, 'b'));
    s = make({ hand: [c(11), c(2)] }, { hand: [c(4)] }, [[c(12)], [c(12, 'D')]], { stuck: { b: true } });
    s = ok(speed.reduce(s, { type: 'play', cardId: s.players[0]!.hand[0]!.id, pile: 0 }, 'a'));
    expect(s.stuck).toEqual({});
  });
  it('flips from hand when the draw pile is empty', () => {
    let s = make({ hand: [c(3), c(5)] }, { hand: [c(4)], draw: [c(9)] }, [[c(12)], [c(12, 'D')]]);
    s = ok(speed.reduce(s, { type: 'stuck' }, 'a'));
    s = ok(speed.reduce(s, { type: 'stuck' }, 'b'));
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.piles[0]!.slice(-1)[0]!.rank).toBe(3);
  });
  it('Super Speed flips two each onto their piles', () => {
    const base = make({ hand: [c(3)], draw: [c(9), c(10), c(11)] }, { hand: [c(4)], draw: [c(6), c(7), c(8)] }, [[c(12)], [c(12, 'D')], [c(12, 'H')], [c(12, 'S')]]);
    let s: SpeedState = { ...base, config: { center: 4, target: 4 } };
    s = ok(speed.reduce(s, { type: 'stuck' }, 'a'));
    s = ok(speed.reduce(s, { type: 'stuck' }, 'b'));
    expect(s.piles.map((p) => p.length)).toEqual([2, 2, 2, 2]);
    expect(s.piles[0]!.slice(-1)[0]!.rank).toBe(9);
    expect(s.piles[2]!.slice(-1)[0]!.rank).toBe(10);
    expect(s.piles[1]!.slice(-1)[0]!.rank).toBe(6);
  });
});

describe('view', () => {
  it('shows only counts for the opponent and flags noPlay', () => {
    const s = make({ hand: [c(3)] }, { hand: [c(4), c(5)], draw: [c(9)] }, [[c(12)], [c(12, 'D')]]);
    const v = speed.view(s, 'a');
    expect(v.opponent).toMatchObject({ handCount: 2, drawCount: 1 });
    expect(v.noPlay).toBe(true);
    expect(JSON.stringify(v)).not.toContain(s.players[1]!.hand[0]!.id);
  });
});
