import { makeRng, shuffle } from '../../cards';
import type { GameModule, Options, Player, ReduceResult } from '../../types';

export type Throw = 'rock' | 'paper' | 'scissors';
export const THROWS: Throw[] = ['rock', 'paper', 'scissors'];
const BEATS: Record<Throw, Throw> = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

export interface TeamRpsState {
  /** Player names by id. */
  names: Record<string, string>;
  /** Two teams of player ids still in. The first id in each queue is the current thrower. */
  queue: [string[], string[]];
  /** Players knocked out, per team. */
  out: [string[], string[]];
  /** Locked throws this round (hidden until both are in). */
  throws: [Throw | null, Throw | null];
  round: number;
  last: { a: Throw; b: Throw; winner: 0 | 1 | null; aId: string; bId: string } | null;
  log: string;
  over: boolean;
  winnerTeam: 0 | 1 | null;
}

export type TeamRpsAction = { type: 'throw'; choice: Throw };

export interface TeamRpsView {
  meId: string;
  myTeam: 0 | 1 | null;
  teams: { name: string; members: { id: string; name: string; out: boolean; up: boolean }[] }[];
  imUp: boolean;
  myThrow: Throw | null;
  locked: [boolean, boolean];
  last: TeamRpsState['last'];
  round: number;
  over: boolean;
  winnerTeam: 0 | 1 | null;
  log: string;
}

function init(players: Player[], rawOptions: Options): TeamRpsState {
  const seedOpt = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const order = shuffle(players, makeRng(seedOpt));
  const half = Math.ceil(order.length / 2);
  return {
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    queue: [order.slice(0, half).map((p) => p.id), order.slice(half).map((p) => p.id)],
    out: [[], []],
    throws: [null, null],
    round: 1,
    last: null,
    log: 'Team 1 against Team 2. The first player on each side throws!',
    over: false,
    winnerTeam: null,
  };
}

const teamOf = (s: TeamRpsState, id: string): 0 | 1 | null => {
  for (const t of [0, 1] as const) if (s.queue[t].includes(id) || s.out[t].includes(id)) return t;
  return null;
};

function reduce(s: TeamRpsState, action: TeamRpsAction, playerId: string): ReduceResult<TeamRpsState> {
  if (s.over) return { error: 'Game is over.' };
  if (action.type !== 'throw' || !THROWS.includes(action.choice)) return { error: 'Throw rock, paper or scissors.' };
  const team = teamOf(s, playerId);
  if (team === null) return { error: 'You are not in this game.' };
  if (s.queue[team][0] !== playerId) return { error: 'You are not up. Cheer on your teammate!' };
  if (s.throws[team]) return { error: 'You already threw.' };

  const throws: [Throw | null, Throw | null] = team === 0 ? [action.choice, s.throws[1]] : [s.throws[0], action.choice];
  if (!throws[0] || !throws[1]) {
    return { state: { ...s, throws, log: `${s.names[playerId]} has thrown. Waiting for the other side.` } };
  }

  const [a, b] = throws as [Throw, Throw];
  const aId = s.queue[0][0]!;
  const bId = s.queue[1][0]!;
  if (a === b) {
    return {
      state: { ...s, throws: [null, null], round: s.round + 1, last: { a, b, winner: null, aId, bId }, log: `Both threw ${a}. Throw again!` },
    };
  }
  const winner: 0 | 1 = BEATS[a] === b ? 0 : 1;
  const loser = (1 - winner) as 0 | 1;
  const loserId = loser === 0 ? aId : bId;
  const queue: [string[], string[]] = [s.queue[0].slice(), s.queue[1].slice()];
  queue[loser].shift();
  const out: [string[], string[]] = [s.out[0].slice(), s.out[1].slice()];
  out[loser].push(loserId);
  const winnerId = winner === 0 ? aId : bId;
  const base: TeamRpsState = {
    ...s,
    queue,
    out,
    throws: [null, null],
    round: s.round + 1,
    last: { a, b, winner, aId, bId },
    log: `${s.names[winnerId]}'s ${winner === 0 ? a : b} beats ${s.names[loserId]}'s ${loser === 0 ? a : b}.`,
  };
  if (queue[loser].length === 0) {
    return { state: { ...base, over: true, winnerTeam: winner, log: `${base.log} Team ${winner + 1} wins!` } };
  }
  return { state: { ...base, log: `${base.log} ${s.names[queue[loser][0]!]} is up next for Team ${loser + 1}.` } };
}

function view(s: TeamRpsState, playerId: string): TeamRpsView {
  const myTeam = teamOf(s, playerId);
  const up = new Set(s.over ? [] : [s.queue[0][0], s.queue[1][0]]);
  return {
    meId: playerId,
    myTeam,
    teams: ([0, 1] as const).map((t) => ({
      name: `Team ${t + 1}`,
      members: [...s.queue[t].map((id) => ({ id, out: false })), ...s.out[t].map((id) => ({ id, out: true }))].map((m) => ({
        id: m.id,
        name: s.names[m.id] ?? '',
        out: m.out,
        up: up.has(m.id),
      })),
    })),
    imUp: myTeam !== null && up.has(playerId),
    // Only your own pending throw is visible; the other side's stays hidden until both are in.
    myThrow: myTeam === null ? null : s.throws[myTeam],
    locked: [s.throws[0] !== null, s.throws[1] !== null],
    last: s.last,
    round: s.round,
    over: s.over,
    winnerTeam: s.winnerTeam,
    log: s.log,
  };
}

export const teamrps: GameModule<TeamRpsState, TeamRpsAction, TeamRpsView> = {
  id: 'teamrps',
  name: 'Team Rock Paper Scissors',
  minPlayers: 2,
  maxPlayers: 8,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
};
