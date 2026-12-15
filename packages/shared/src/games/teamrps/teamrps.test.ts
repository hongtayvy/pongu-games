import { describe, expect, it } from 'vitest';
import { teamrps, type TeamRpsState, type Throw } from './index';

const ids = ['a', 'b', 'c', 'd', 'e'];
const players = ids.map((id) => ({ id, name: id.toUpperCase() }));
const ok = (r: ReturnType<typeof teamrps.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof teamrps.reduce>) => ('error' in r ? r.error : 'no error');

function duel(s: TeamRpsState, a: Throw, b: Throw): TeamRpsState {
  s = ok(teamrps.reduce(s, { type: 'throw', choice: a }, s.queue[0][0]!));
  return ok(teamrps.reduce(s, { type: 'throw', choice: b }, s.queue[1][0]!));
}

describe('teams', () => {
  it('splits the room into two sides that differ by at most one', () => {
    const s = teamrps.init(players, { seed: 4 });
    expect(s.queue[0]).toHaveLength(3);
    expect(s.queue[1]).toHaveLength(2);
    expect(new Set([...s.queue[0], ...s.queue[1]]).size).toBe(5);
  });
  it('is deterministic for a seed', () => {
    expect(teamrps.init(players, { seed: 4 })).toEqual(teamrps.init(players, { seed: 4 }));
  });
});

describe('throwing', () => {
  const s0 = teamrps.init(players, { seed: 2 });
  it('only the two players who are up can throw, once each', () => {
    const benched = s0.queue[0][1]!;
    expect(err(teamrps.reduce(s0, { type: 'throw', choice: 'rock' }, benched))).toMatch(/not up/);
    const s1 = ok(teamrps.reduce(s0, { type: 'throw', choice: 'rock' }, s0.queue[0][0]!));
    expect(err(teamrps.reduce(s1, { type: 'throw', choice: 'paper' }, s0.queue[0][0]!))).toMatch(/already/);
    expect(err(teamrps.reduce(s0, { type: 'throw', choice: 'lizard' as Throw }, s0.queue[0][0]!))).toMatch(/rock, paper/);
    expect(err(teamrps.reduce(s0, { type: 'throw', choice: 'rock' }, 'zz'))).toMatch(/not in/);
  });
  it('hides the other side until both are in', () => {
    const first = s0.queue[0][0]!;
    const second = s0.queue[1][0]!;
    const s1 = ok(teamrps.reduce(s0, { type: 'throw', choice: 'rock' }, first));
    expect(teamrps.view(s1, first).myThrow).toBe('rock');
    expect(teamrps.view(s1, second).myThrow).toBeNull();
    expect(teamrps.view(s1, second).locked).toEqual([true, false]);
  });
  it('a tie throws again and costs nobody', () => {
    const s = duel(s0, 'rock', 'rock');
    expect(s.queue[0]).toHaveLength(3);
    expect(s.queue[1]).toHaveLength(2);
    expect(s.throws).toEqual([null, null]);
    expect(s.last!.winner).toBeNull();
  });
});

describe('winner stays on', () => {
  it('the loser is out and the next teammate comes up; the winner stays', () => {
    const s0 = teamrps.init(players, { seed: 2 });
    const winnerId = s0.queue[0][0]!;
    const s = duel(s0, 'rock', 'scissors');
    expect(s.queue[0][0]).toBe(winnerId);
    expect(s.queue[1]).toHaveLength(1);
    expect(s.out[1]).toEqual([s0.queue[1][0]]);
    expect(teamrps.view(s, s.queue[1][0]!).imUp).toBe(true);
    expect(teamrps.view(s, s.out[1][0]!).imUp).toBe(false);
  });
  it('the game ends when a team has nobody left', () => {
    let s = teamrps.init(players, { seed: 2 });
    s = duel(s, 'rock', 'scissors');
    s = duel(s, 'rock', 'scissors');
    expect(s.over).toBe(true);
    expect(s.winnerTeam).toBe(0);
    expect(err(teamrps.reduce(s, { type: 'throw', choice: 'rock' }, 'a'))).toMatch(/over/);
    expect(teamrps.isOver(s)).toBe(true);
  });
  it('all three matchups resolve correctly', () => {
    const s0 = teamrps.init(players, { seed: 2 });
    expect(duel(s0, 'paper', 'rock').last!.winner).toBe(0);
    expect(duel(s0, 'scissors', 'paper').last!.winner).toBe(0);
    expect(duel(s0, 'rock', 'paper').last!.winner).toBe(1);
  });
});
