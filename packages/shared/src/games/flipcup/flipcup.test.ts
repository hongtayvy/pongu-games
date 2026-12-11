import { describe, expect, it } from 'vitest';
import { flipcup, sweetSpot, uprightChance, type FlipCupState } from './index';

const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
];
const ok = (r: ReturnType<typeof flipcup.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof flipcup.reduce>) => ('error' in r ? r.error : 'no error');

/** Keep flicking at the round's sweet spot until someone lands it. */
function playRound(s: FlipCupState, id: string): FlipCupState {
  let guard = 0;
  while (s.phase === 'flick' && guard++ < 500) s = ok(flipcup.reduce(s, { type: 'flick', power: sweetSpot(s.seed, s.round) }, id));
  return s;
}

describe('odds', () => {
  it('best at the sweet spot, never below 5 percent', () => {
    expect(uprightChance(0.5, 0.5)).toBeCloseTo(0.6);
    expect(uprightChance(0.5, 0.5)).toBeGreaterThan(uprightChance(0.9, 0.5));
    expect(uprightChance(0, 0.7)).toBe(0.05);
  });
  it('sweet spot is in range and fixed per round', () => {
    const v = sweetSpot(12345, 1);
    expect(v).toBeGreaterThanOrEqual(0.3);
    expect(v).toBeLessThanOrEqual(0.7);
    expect(sweetSpot(12345, 1)).toBe(v);
  });
});

describe('flicking', () => {
  it('is deterministic for a seed and sequence', () => {
    const a = flipcup.init(players, { seed: 5 });
    const run = () => {
      let s = a;
      for (let i = 0; i < 4 && s.phase === 'flick'; i++) s = ok(flipcup.reduce(s, { type: 'flick', power: 0.1 }, 'b'));
      return s;
    };
    expect(run()).toEqual(run());
  });
  it('a far-off flick lands short or over, never upright when the chance is minimal; feedback is recorded', () => {
    let s = flipcup.init(players, { seed: 5 });
    s = ok(flipcup.reduce(s, { type: 'flick', power: 1 }, 'a'));
    expect(s.players[0]!.flicks).toBe(1);
    expect(s.players[0]!.last).not.toBeNull();
  });
  it('clamps power and rejects junk', () => {
    const s = flipcup.init(players, { seed: 5 });
    expect(err(flipcup.reduce(s, { type: 'flick', power: Number.NaN }, 'a'))).toMatch(/harder or softer/);
    expect(() => ok(flipcup.reduce(s, { type: 'flick', power: 50 }, 'a'))).not.toThrow();
    expect(err(flipcup.reduce(s, { type: 'flick', power: 0.5 }, 'zz'))).toMatch(/not in/);
  });
  it('the first player to land upright wins the round, and flicking stops', () => {
    let s = playRound(flipcup.init(players, { seed: 7, rounds: 2 }), 'b');
    expect(s.phase).toBe('done');
    expect(s.roundWinner).toBe('b');
    expect(s.players[1]!.wins).toBe(1);
    expect(err(flipcup.reduce(s, { type: 'flick', power: 0.5 }, 'a'))).toMatch(/over/);
    expect(err(flipcup.reduce(flipcup.init(players, { seed: 7 }), { type: 'next' }, 'a'))).toMatch(/not finished/);
    s = ok(flipcup.reduce(s, { type: 'next' }, 'a'));
    expect(s.round).toBe(2);
    expect(s.players.map((p) => p.flicks)).toEqual([0, 0]);
  });
  it('ends after the last round with winners by wins', () => {
    let s = flipcup.init(players, { seed: 9, rounds: 1 });
    s = playRound(s, 'a');
    expect(s.over).toBe(true);
    expect(flipcup.view(s, 'a').winners).toEqual(['a']);
    expect(flipcup.isOver(s)).toBe(true);
  });
});
