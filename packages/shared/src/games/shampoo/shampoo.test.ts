import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { canPlayRank, shampoo, type ShampooState } from './index';

const c = (rank: number, suit: Suit = 'C'): Card => ({ id: `${rank}${suit}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];

function make(over: Partial<ShampooState> = {}): ShampooState {
  const s = shampoo.init(players, { seed: 1 });
  return { ...s, deck: [], pile: [], ...over };
}
const setPlayer = (s: ShampooState, i: number, patch: Partial<ShampooState['players'][number]>) => {
  s.players = s.players.map((p, j) => (j === i ? { ...p, ...patch } : p));
  return s;
};
const ok = (r: ReturnType<typeof shampoo.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};

describe('deal', () => {
  it('deals 3 down, 3 up, 3 hand by default and uses all 52 cards', () => {
    const s = shampoo.init(players, { seed: 7 });
    for (const p of s.players) expect([p.down.length, p.up.length, p.hand.length]).toEqual([3, 3, 3]);
    const all = [...s.deck, ...s.players.flatMap((p) => [...p.down, ...p.up, ...p.hand])];
    expect(new Set(all.map((x) => x.id)).size).toBe(52);
  });
  it('deals 6 in hand when faceUp is off', () => {
    const s = shampoo.init(players, { seed: 7, faceUp: false });
    for (const p of s.players) expect([p.down.length, p.up.length, p.hand.length]).toEqual([3, 0, 6]);
  });
  it('is deterministic for a seed', () => {
    expect(shampoo.init(players, { seed: 3 })).toEqual(shampoo.init(players, { seed: 3 }));
  });
});

describe('canPlayRank', () => {
  it('equal or higher; ace high, 3 low', () => {
    expect(canPlayRank(5, [c(5)])).toBe(true);
    expect(canPlayRank(4, [c(5)])).toBe(false);
    expect(canPlayRank(14, [c(13)])).toBe(true);
    expect(canPlayRank(3, [c(14)])).toBe(false);
  });
  it('2 and 10 always playable, anything plays on a 2', () => {
    expect(canPlayRank(2, [c(14)])).toBe(true);
    expect(canPlayRank(10, [c(14)])).toBe(true);
    expect(canPlayRank(3, [c(2)])).toBe(true);
  });
});

describe('reduce', () => {
  it('rejects a play out of turn', () => {
    const s = make();
    expect('error' in shampoo.reduce(s, { type: 'play', cardIds: [] }, 'b')).toBe(true);
  });
  it('rejects a card that is too low and cards of mixed rank', () => {
    let s = make({ pile: [c(9, 'D')] });
    s = setPlayer(s, 0, { hand: [c(4), c(5), c(9)] });
    expect('error' in shampoo.reduce(s, { type: 'play', cardIds: ['4C'] }, 'a')).toBe(true);
    expect('error' in shampoo.reduce(s, { type: 'play', cardIds: ['9C', '5C'] }, 'a')).toBe(true);
  });
  it('plays several cards of one rank and moves to the next player', () => {
    let s = make();
    s = setPlayer(s, 0, { hand: [c(7, 'C'), c(7, 'D'), c(3)] });
    const n = ok(shampoo.reduce(s, { type: 'play', cardIds: ['7C', '7D'] }, 'a'));
    expect(n.pile.length).toBe(2);
    expect(n.players[0]!.hand.length).toBe(1);
    expect(n.turn).toBe(1);
  });
  it('a 2 resets and the player goes again', () => {
    let s = make({ pile: [c(13)] });
    s = setPlayer(s, 0, { hand: [c(2), c(4)] });
    const n = ok(shampoo.reduce(s, { type: 'play', cardIds: ['2C'] }, 'a'));
    expect(n.turn).toBe(0);
    expect(ok(shampoo.reduce(n, { type: 'play', cardIds: ['4C'] }, 'a')).pile.length).toBe(3);
  });
  it('a 10 burns the pile and the player goes again', () => {
    let s = make({ pile: [c(13), c(14)] });
    s = setPlayer(s, 0, { hand: [c(10), c(4)] });
    const n = ok(shampoo.reduce(s, { type: 'play', cardIds: ['10C'] }, 'a'));
    expect(n.pile).toEqual([]);
    expect(n.burned.length).toBe(3);
    expect(n.turn).toBe(0);
  });
  it('draws back up to 3 while the deck lasts, not when drawPile is off', () => {
    let s = make({ deck: [c(3, 'H'), c(4, 'H'), c(5, 'H')] });
    s = setPlayer(s, 0, { hand: [c(8), c(9), c(11)] });
    const n = ok(shampoo.reduce(s, { type: 'play', cardIds: ['9C'] }, 'a'));
    expect(n.players[0]!.hand.length).toBe(3);
    expect(n.deck.length).toBe(2);
    let t = make({ deck: [c(3, 'H')], options: { faceUp: true, pickUpPile: true, drawPile: false } });
    t = setPlayer(t, 0, { hand: [c(8), c(9)] });
    expect(ok(shampoo.reduce(t, { type: 'play', cardIds: ['9C'] }, 'a')).players[0]!.hand.length).toBe(1);
  });
  it('pick up only when stuck; takes the whole pile by default', () => {
    let s = make({ pile: [c(12), c(13)] });
    s = setPlayer(s, 0, { hand: [c(4), c(5)] });
    const n = ok(shampoo.reduce(s, { type: 'pickUp' }, 'a'));
    expect(n.players[0]!.hand.length).toBe(4);
    expect(n.pile).toEqual([]);
    expect(n.turn).toBe(1);
    const legal = setPlayer(make({ pile: [c(5)] }), 0, { hand: [c(9)] });
    expect('error' in shampoo.reduce(legal, { type: 'pickUp' }, 'a')).toBe(true);
  });
  it('pickUpPile off takes only the top card', () => {
    let s = make({ pile: [c(12), c(13)], options: { faceUp: true, pickUpPile: false, drawPile: true } });
    s = setPlayer(s, 0, { hand: [c(4)] });
    const n = ok(shampoo.reduce(s, { type: 'pickUp' }, 'a'));
    expect(n.pile.length).toBe(1);
    expect(n.players[0]!.hand.length).toBe(2);
  });
  it('plays face-up only after the hand is empty, then face-down', () => {
    let s = make();
    s = setPlayer(s, 0, { hand: [c(5)], up: [c(8)], down: [c(9)] });
    expect('error' in shampoo.reduce(s, { type: 'play', cardIds: ['8C'] }, 'a')).toBe(true);
    const n = ok(shampoo.reduce(s, { type: 'play', cardIds: ['5C'] }, 'a'));
    expect(n.players[0]!.hand.length).toBe(0);
  });
  it('a face-down card that fits is played; one that does not forces a pick-up', () => {
    let s = make({ pile: [c(12)] });
    s = setPlayer(s, 0, { hand: [], up: [], down: [c(14), c(3)] });
    const good = ok(shampoo.reduce(s, { type: 'playDown', index: 0 }, 'a'));
    expect(good.pile.length).toBe(2);
    expect(good.turn).toBe(1);
    const bad = ok(shampoo.reduce(s, { type: 'playDown', index: 1 }, 'a'));
    expect(bad.pile).toEqual([]);
    expect(bad.players[0]!.hand.length).toBe(2);
  });
  it('playing the last card finishes a player; the last one left loses', () => {
    let s = make();
    s = setPlayer(s, 0, { hand: [c(9)], up: [], down: [] });
    s = setPlayer(s, 1, { hand: [c(3)], up: [], down: [] });
    s = setPlayer(s, 2, { hand: [c(3, 'D')], up: [], down: [] });
    const a = ok(shampoo.reduce(s, { type: 'play', cardIds: ['9C'] }, 'a'));
    expect(a.finished).toEqual(['a']);
    expect(a.turn).toBe(1);
    expect(a.over).toBe(false);
    const b = ok(shampoo.reduce({ ...a, pile: [] }, { type: 'play', cardIds: ['3C'] }, 'b'));
    expect(b.over).toBe(true);
    expect(b.loser).toBe('c');
    expect(shampoo.isOver(b)).toBe(true);
    expect('error' in shampoo.reduce(b, { type: 'pickUp' }, 'c')).toBe(true);
  });
});

describe('view', () => {
  it('hides other hands and all face-down cards', () => {
    const s = shampoo.init(players, { seed: 5 });
    const v = shampoo.view(s, 'a');
    expect(v.hand).toEqual(s.players[0]!.hand);
    expect(v.downCount).toBe(3);
    const json = JSON.stringify(v);
    for (const card of [...s.players[1]!.hand, ...s.players.flatMap((p) => p.down)]) {
      expect(json.includes(`"${card.id}"`)).toBe(false);
    }
    expect(v.players[1]).not.toHaveProperty('hand');
  });
});

describe('second deck', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  it('5 players fit one deck, 6 or more bring a second one with unique ids', () => {
    const five = shampoo.init(many(5), { seed: 2 });
    expect(five.deck.length + five.players.flatMap((p) => [...p.down, ...p.up, ...p.hand]).length).toBe(52);
    const eight = shampoo.init(many(8), { seed: 2 });
    const all = [...eight.deck, ...eight.players.flatMap((p) => [...p.down, ...p.up, ...p.hand])];
    expect(all).toHaveLength(104);
    expect(new Set(all.map((x) => x.id)).size).toBe(104);
    for (const p of eight.players) expect([p.down.length, p.up.length, p.hand.length]).toEqual([3, 3, 3]);
  });
});
