import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { FINISH, horse, type HorseState } from './index';

let n = 0;
const c = (rank: number, suit: Suit): Card => ({ id: `${rank}${suit}${n++}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
];
const ok = (r: ReturnType<typeof horse.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof horse.reduce>) => ('error' in r ? r.error : 'no error');

function racing(over: Partial<HorseState> = {}): HorseState {
  const s = horse.init(players, { seed: 1 });
  return { ...s, phase: 'race', bets: { a: { suit: 'H', text: 'loser does dishes' }, b: { suit: 'S', text: '' } }, ...over };
}

describe('setup', () => {
  it('removes the kings: 5 track cards and 43 in the deck', () => {
    const s = horse.init(players, { seed: 2 });
    expect(s.track).toHaveLength(5);
    expect(s.deck).toHaveLength(43);
    expect([...s.track, ...s.deck].some((x) => x.rank === 13)).toBe(false);
  });
  it('is deterministic for a seed', () => {
    expect(horse.init(players, { seed: 4 })).toEqual(horse.init(players, { seed: 4 }));
  });
});

describe('betting', () => {
  it('one bet per player; race starts when all are in; text is trimmed and capped', () => {
    let s = horse.init(players, { seed: 1 });
    s = ok(horse.reduce(s, { type: 'bet', suit: 'H', text: `  ${'x'.repeat(200)}  ` }, 'a'));
    expect(s.bets.a!.text).toHaveLength(80);
    expect(s.phase).toBe('bet');
    expect(err(horse.reduce(s, { type: 'bet', suit: 'S' }, 'a'))).toMatch(/already/);
    expect(err(horse.reduce(s, { type: 'flip' }, 'a'))).toMatch(/not started/);
    s = ok(horse.reduce(s, { type: 'bet', suit: 'H' }, 'b'));
    expect(s.phase).toBe('race');
  });
  it('hides other players bets until betting closes', () => {
    let s = horse.init(players, { seed: 1 });
    s = ok(horse.reduce(s, { type: 'bet', suit: 'H', text: 'secret' }, 'a'));
    expect(JSON.stringify(horse.view(s, 'b').bets)).not.toContain('secret');
    expect(horse.view(s, 'a').bets.a!.text).toBe('secret');
    expect(horse.view(s, 'b').players.find((p) => p.id === 'a')!.hasBet).toBe(true);
  });
});

describe('racing', () => {
  it('a card moves its suit up one', () => {
    const s = racing({ deck: [c(5, 'D'), c(6, 'C')], track: [c(2, 'S'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(6, 'S')] });
    const r = ok(horse.reduce(s, { type: 'flip' }, 'b'));
    expect(r.pos).toEqual([0, 1, 0, 0]);
  });
  it('first king past the last track card wins and bets score', () => {
    const s = racing({ pos: [0, 0, FINISH - 1, 0], deck: [c(5, 'H')] });
    const r = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(r.winnerSuit).toBe('H');
    expect(r.phase).toBe('done');
    expect(r.winners).toEqual(['a']);
    expect(r.players.find((p) => p.id === 'a')!.score).toBe(1);
  });
  it('a track row turns over when all horses pass it and that suit steps back', () => {
    const s = racing({ pos: [1, 0, 1, 1], deck: [c(5, 'D')], track: [c(2, 'H'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(6, 'S')] });
    const r = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(r.revealed).toBe(1);
    expect(r.pos).toEqual([1, 1, 0, 1]);
  });
  it('stepping back puts the horse one behind the pack', () => {
    const s = racing({ pos: [1, 0, 1, 1], deck: [c(5, 'D')], track: [c(2, 'D'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(6, 'S')] });
    const r = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(r.pos).toEqual([1, 0, 1, 1]);
  });
  it('multiple races, then the game ends with scores', () => {
    let s = racing({ races: 2, pos: [0, 0, FINISH - 1, 0], deck: [c(5, 'H')] });
    s = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(s.over).toBe(false);
    s = ok(horse.reduce(s, { type: 'next' }, 'a'));
    expect(s.race).toBe(2);
    expect(s.phase).toBe('bet');
    expect(s.pos).toEqual([0, 0, 0, 0]);
    expect(s.bets).toEqual({});
    s = { ...s, phase: 'race', bets: { a: { suit: 'S', text: '' }, b: { suit: 'S', text: '' } }, pos: [0, 0, 0, FINISH - 1], deck: [c(5, 'S')] };
    s = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(s.over).toBe(true);
    expect(s.players.map((p) => p.score)).toEqual([2, 1]);
  });

  it('reshuffles the flipped cards when the deck runs out and keeps racing', () => {
    let s = racing({ deck: [c(5, 'D')], discard: [c(6, 'C'), c(7, 'C')], track: [c(2, 'S'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(6, 'S')] });
    s = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(s.deck).toHaveLength(0);
    s = ok(horse.reduce(s, { type: 'flip' }, 'a'));
    expect(s.reshuffles).toBe(1);
    expect(s.log).toMatch(/reshuffled/);
    expect(s.deck).toHaveLength(2);
    expect(s.phase).toBe('race');
  });
});
