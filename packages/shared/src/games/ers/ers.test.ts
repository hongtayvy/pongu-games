import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { ers, isSlap, payFor, type ErsState } from './index';

let n = 0;
const c = (rank: number, suit: Suit = 'C'): Card => ({ id: `${rank}${suit}${n++}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];
const filler = (k: number) => Array.from({ length: k }, () => c(5));

function make(hands: Card[][], over: Partial<ErsState> = {}): ErsState {
  const s = ers.init(players, { seed: 1 });
  return { ...s, players: s.players.map((p, i) => ({ ...p, cards: hands[i] ?? [] })), pile: [], turn: 0, challenge: null, ...over };
}
const ok = (r: ReturnType<typeof ers.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof ers.reduce>) => ('error' in r ? r.error : 'no error');
const flip = (s: ErsState, id: string) => ok(ers.reduce(s, { type: 'flip' }, id));
const slap = (s: ErsState, id: string, seen?: number) => ers.reduce(s, { type: 'slap', seen }, id);
const turnId = (s: ErsState) => s.players[s.turn]!.id;
const count = (s: ErsState, id: string) => s.players.find((p) => p.id === id)!.cards.length;

describe('deal', () => {
  it('deals the whole deck round-robin', () => {
    const s = ers.init(players, { seed: 4 });
    expect(s.players.map((p) => p.cards.length)).toEqual([18, 17, 17]);
    expect(new Set(s.players.flatMap((p) => p.cards.map((x) => x.id))).size).toBe(52);
  });
  it('is deterministic for a seed', () => {
    expect(ers.init(players, { seed: 9 })).toEqual(ers.init(players, { seed: 9 }));
  });
});

describe('slap detection', () => {
  const opts = { slapPenalty: 2, sandwich: true };
  it('doubles and sandwiches', () => {
    expect(isSlap([c(7), c(7, 'D')], opts)).toBe('double');
    expect(isSlap([c(2), c(3), c(2, 'D')], opts)).toBe('sandwich');
    expect(isSlap([c(2), c(3), c(4)], opts)).toBeNull();
    expect(isSlap([c(7)], opts)).toBeNull();
  });
  it('sandwich can be turned off', () => {
    expect(isSlap([c(2), c(3), c(2, 'D')], { ...opts, sandwich: false })).toBeNull();
  });
  it('pay values', () => {
    expect([14, 13, 12, 11, 10, 2].map(payFor)).toEqual([4, 3, 2, 1, 0, 0]);
  });
});

describe('flipping', () => {
  it('flips in turn order and rejects out of turn', () => {
    let s = make([[c(5), ...filler(2)], filler(3), filler(3)]);
    expect(err(ers.reduce(s, { type: 'flip' }, 'b'))).toMatch(/Not your turn/);
    s = flip(s, 'a');
    expect(s.pile).toHaveLength(1);
    expect(turnId(s)).toBe('b');
  });
});

describe('face cards', () => {
  it('answerer gets chances; failing hands the pile to the payer', () => {
    let s = make([[c(11), ...filler(3)], [c(4), c(6), ...filler(3)], filler(3)]);
    s = flip(s, 'a'); // jack: 1 chance for Bo
    expect(s.challenge).toEqual({ payer: 'a', chances: 1 });
    expect(turnId(s)).toBe('b');
    s = flip(s, 'b'); // no face card
    expect(s.pile).toHaveLength(0);
    expect(count(s, 'a')).toBe(3 + 2);
    expect(turnId(s)).toBe('a');
    expect(s.challenge).toBeNull();
  });
  it('ace gives 4 chances and Bo keeps flipping on the same turn', () => {
    let s = make([[c(14), ...filler(3)], [c(4), c(6), c(8), c(9), c(3), ...filler(3)], filler(3)]);
    s = flip(s, 'a');
    s = flip(s, 'b');
    expect(turnId(s)).toBe('b');
    expect(s.challenge!.chances).toBe(3);
  });
  it('answering with a face card passes the challenge on', () => {
    let s = make([[c(11), ...filler(3)], [c(12), ...filler(3)], filler(3)]);
    s = flip(s, 'a');
    s = flip(s, 'b'); // queen: Cy has 2
    expect(s.challenge).toEqual({ payer: 'b', chances: 2 });
    expect(turnId(s)).toBe('c');
  });
});

describe('slapping', () => {
  it('good slap on a double takes the pile and leads', () => {
    const s = make([filler(3), filler(3), filler(3)], { pile: [c(9), c(9, 'D')] });
    const r = ok(slap(s, 'c'));
    expect(count(r, 'c')).toBe(5);
    expect(r.pile).toHaveLength(0);
    expect(turnId(r)).toBe('c');
  });
  it('a slap cancels a pending challenge', () => {
    const s = make([filler(3), filler(3), filler(3)], { pile: [c(9), c(9, 'D')], challenge: { payer: 'a', chances: 3 } });
    expect(ok(slap(s, 'b')).challenge).toBeNull();
  });
  it('bad slap puts penalty cards under the pile', () => {
    const s = make([filler(5), filler(3), filler(3)], { pile: [c(9), c(10)] });
    const r = ok(slap(s, 'a'));
    expect(count(r, 'a')).toBe(3);
    expect(r.pile).toHaveLength(4);
    expect(r.pile[r.pile.length - 1]!.rank).toBe(10);
  });
  it('penalty is configurable and capped by the cards held', () => {
    const s = make([[c(5)], filler(3), filler(3)], { pile: [c(9), c(10)], options: { slapPenalty: 4, sandwich: true } });
    expect(ok(slap(s, 'a')).pile).toHaveLength(3);
  });
  it('a slap that loses the race is told so and costs nothing', () => {
    let s = make([filler(3), filler(3), filler(3)], { pile: [c(9), c(9, 'D')] });
    const seen = s.version;
    s = ok(slap(s, 'b', seen));
    expect(err(slap(s, 'c', seen))).toMatch(/Too late/);
    expect(count(s, 'c')).toBe(3);
  });
});

describe('finishing', () => {
  it('a player with no cards is out and turns skip them', () => {
    let s = make([[c(5)], filler(2), filler(2)]);
    s = flip(s, 'a');
    expect(count(s, 'a')).toBe(0);
    s = flip(s, 'b');
    s = flip(s, 'c');
    expect(turnId(s)).toBe('b');
  });
  it('ends when one player holds every card', () => {
    const s = make([filler(2), [], [c(6)]], { pile: [c(9), c(9, 'D')] });
    const r = ok(slap(s, 'a'));
    expect(r.over).toBe(false);
    const done = make([filler(2), [], []], { pile: [c(9), c(9, 'D')] });
    expect(ok(slap(done, 'a')).over).toBe(true);
    const lone = make([filler(2), [c(7)], []], { pile: [] });
    const r2 = flip(flip(lone, 'a'), 'b');
    expect(r2.over).toBe(true);
    expect(r2.winner).toBe('a');
  });
  it('an out player cannot slap', () => {
    const s = make([filler(2), filler(2), []], { pile: [c(9), c(9, 'D')] });
    expect(err(slap(s, 'c'))).toMatch(/out/);
  });
  it('answerer running out of cards loses the challenge', () => {
    let s = make([[c(13), ...filler(3)], [c(4)], filler(3)]);
    s = flip(s, 'a');
    s = flip(s, 'b');
    expect(s.pile).toHaveLength(0);
    expect(count(s, 'a')).toBe(3 + 2);
  });
});

describe('second deck', () => {
  it('7 or 8 players use two decks with unique ids', () => {
    const eight = ers.init(Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })), { seed: 3 });
    const all = eight.players.flatMap((p) => p.cards);
    expect(all).toHaveLength(104);
    expect(new Set(all.map((x) => x.id)).size).toBe(104);
  });
});
