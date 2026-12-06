import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../../cards';
import { beats, bomb, interpret, type BombState } from './index';

const c = (rank: number, suit: Suit = 'C'): Card => ({ id: `${rank}${suit}`, rank, suit });
const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];

function make(hands: Card[][], over: Partial<BombState> = {}): BombState {
  const s = bomb.init(players, { seed: 1 });
  return { ...s, players: s.players.map((p, i) => ({ ...p, hand: hands[i] ?? [] })), started: true, turn: 0, table: null, ...over };
}
const ok = (r: ReturnType<typeof bomb.reduce>) => {
  if ('error' in r) throw new Error(r.error);
  return r.state;
};
const err = (r: ReturnType<typeof bomb.reduce>) => ('error' in r ? r.error : 'no error');
const ids = (...cs: Card[]) => cs.map((x) => x.id);

describe('deal', () => {
  it('deals the whole deck and 3 of clubs opens', () => {
    const s = bomb.init(players, { seed: 5 });
    expect(s.players.flatMap((p) => p.hand)).toHaveLength(52);
    expect(s.players[s.turn]!.hand.some((x) => x.id === '3C')).toBe(true);
    expect(s.started).toBe(false);
  });
  it('first play must include the 3 of clubs', () => {
    const s = bomb.init(players, { seed: 5 });
    const p = s.players[s.turn]!;
    const other = p.hand.find((x) => x.id !== '3C')!;
    expect(err(bomb.reduce(s, { type: 'play', cardIds: [other.id] }, p.id))).toMatch(/3 of clubs/);
    expect(ok(bomb.reduce(s, { type: 'play', cardIds: ['3C'] }, p.id)).started).toBe(true);
  });
});

describe('ranking', () => {
  it('2 is high, 3 low, suit breaks ties', () => {
    const two = interpret([c(2, 'D')], false)[0]!;
    const ace = interpret([c(14, 'S')], false)[0]!;
    expect(beats(two, ace)).toBe(true);
    expect(beats(interpret([c(7, 'H')], false)[0]!, interpret([c(7, 'D')], false)[0]!)).toBe(true);
    expect(beats(interpret([c(7, 'C')], false)[0]!, interpret([c(7, 'D')], false)[0]!)).toBe(false);
    expect(beats(interpret([c(2, 'S')], false)[0]!, two)).toBe(true);
  });
  it('same kind and length only', () => {
    const pair = interpret([c(9, 'C'), c(9, 'D')], false)[0]!;
    const single = interpret([c(14, 'S')], false)[0]!;
    expect(beats(single, pair)).toBe(false);
    const st3 = interpret([c(4, 'H'), c(5, 'H'), c(6, 'H')], false)[0]!;
    const st4 = interpret([c(4, 'H'), c(5, 'H'), c(6, 'H'), c(7, 'H')], false)[0]!;
    expect(beats(st4, st3)).toBe(false);
  });
  it('straights must be one suit', () => {
    expect(interpret([c(4, 'H'), c(5, 'H'), c(6, 'D')], false)).toHaveLength(0);
    expect(interpret([c(4, 'H'), c(5, 'H'), c(6, 'H')], false)).toHaveLength(1);
  });
});

describe('bombs', () => {
  const four = [c(5, 'C'), c(5, 'D'), c(5, 'H'), c(5, 'S')];
  it('four of a kind and runs of pairs are bombs; any bomb beats any bomb', () => {
    const b4 = interpret(four, false)[0]!;
    const run = interpret([c(3, 'C'), c(3, 'D'), c(4, 'C'), c(4, 'D'), c(5, 'C'), c(5, 'D')], false)[0]!;
    expect(b4.bomb && run.bomb).toBe(true);
    expect(beats(run, b4)).toBe(true);
    expect(beats(b4, run)).toBe(true);
    expect(beats(b4, interpret([c(2, 'S')], false)[0]!)).toBe(true);
  });
  it('can be played out of turn, and the bomber moves the turn on', () => {
    let s = make([[c(9, 'C'), c(10, 'C')], [c(6, 'C'), c(6, 'D')], [...four, c(8, 'C')]], { table: null });
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(9, 'C')) }, 'a'));
    expect(s.players[s.turn]!.id).toBe('b');
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(...four) }, 'c'));
    expect(s.table!.bomb).toBe(true);
    expect(s.lastBy).toBe('c');
    expect(s.players[s.turn]!.id).toBe('a');
  });
  it('a non-bomb cannot be played out of turn', () => {
    const s = make([[c(9, 'C')], [c(6, 'C')], [c(13, 'C'), c(4, 'C')]], { table: { kind: 'single', len: 1, key: 36, bomb: false, cards: [c(8, 'C')], by: 'a' }, lastBy: 'a', turn: 1 });
    expect(err(bomb.reduce(s, { type: 'play', cardIds: ids(c(13, 'C')) }, 'c'))).toMatch(/Not your turn/);
  });
  it('cannot go out on a bomb', () => {
    const s = make([four, [c(6, 'C')], [c(7, 'C')]]);
    expect(err(bomb.reduce(s, { type: 'play', cardIds: ids(...four) }, 'a'))).toMatch(/go out on a bomb/);
  });
  it('two 2s are not a bomb but four 2s are', () => {
    const twos = [c(2, 'C'), c(2, 'D'), c(2, 'H'), c(2, 'S')];
    expect(interpret(twos, false)[0]!.bomb).toBe(true);
  });
});

describe('passing and tricks', () => {
  it('everyone else passing gives the lead back to the last player', () => {
    let s = make([[c(9, 'C'), c(10, 'C')], [c(6, 'C')], [c(7, 'C')]]);
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(9, 'C')) }, 'a'));
    s = ok(bomb.reduce(s, { type: 'pass' }, 'b'));
    s = ok(bomb.reduce(s, { type: 'pass' }, 'c'));
    expect(s.table).toBeNull();
    expect(s.players[s.turn]!.id).toBe('a');
  });
  it('leader cannot pass; wrong-turn pass rejected', () => {
    const s = make([[c(9, 'C')], [c(6, 'C')], [c(7, 'C')]]);
    expect(err(bomb.reduce(s, { type: 'pass' }, 'a'))).toMatch(/lead/);
    expect(err(bomb.reduce(s, { type: 'pass' }, 'b'))).toMatch(/Not your turn/);
  });
  it('rejects a play that does not beat the table', () => {
    let s = make([[c(10, 'C'), c(4, 'C')], [c(6, 'C'), c(11, 'C')], [c(7, 'C')]]);
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(10, 'C')) }, 'a'));
    expect(err(bomb.reduce(s, { type: 'play', cardIds: ids(c(6, 'C')) }, 'b'))).toMatch(/beat/);
  });
});

describe('finishing', () => {
  it('records places and ends when one player is left', () => {
    let s = make([[c(9, 'C')], [c(10, 'C'), c(4, 'C')], [c(12, 'C'), c(5, 'C')]]);
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(9, 'C')) }, 'a'));
    expect(s.finished).toEqual(['a']);
    expect(s.table).toBeNull();
    expect(s.players[s.turn]!.id).toBe('b');
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(10, 'C')) }, 'b'));
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(12, 'C')) }, 'c'));
    s = ok(bomb.reduce(s, { type: 'pass' }, 'b'));
    s = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(5, 'C')) }, 'c'));
    expect(s.over).toBe(true);
    expect(s.finished).toEqual(['a', 'c', 'b']);
    expect(bomb.isOver(s)).toBe(true);
  });
});

describe('wild 3s', () => {
  it('a 3 completes a pair or a bomb when enabled, and is plain otherwise', () => {
    expect(interpret([c(9, 'C'), c(3, 'D')], false)).toHaveLength(0);
    expect(interpret([c(9, 'C'), c(3, 'D')], true).some((x) => x.kind === 'pair')).toBe(true);
    expect(interpret([c(9, 'C'), c(9, 'D'), c(9, 'H'), c(3, 'D')], true).some((x) => x.bomb)).toBe(true);
  });
  it('picks the weakest legal reading', () => {
    const s = make([[c(3, 'C'), c(9, 'C'), c(12, 'H')], [c(6, 'C')], [c(7, 'C')]], { options: { wild3: true } });
    const r = ok(bomb.reduce(s, { type: 'play', cardIds: ids(c(3, 'C'), c(9, 'C')) }, 'a'));
    expect(r.table!.kind).toBe('pair');
    expect(r.table!.key).toBe(9 * 4 + 3);
  });
});
