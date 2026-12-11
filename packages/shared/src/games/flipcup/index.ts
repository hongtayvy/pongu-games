import { makeRng } from '../../cards';
import type { GameModule, Options, OptionSchema, Player, ReduceResult } from '../../types';

export interface FlipCupOptions {
  rounds: number;
}

export const optionSchema: OptionSchema = {
  rounds: { type: 'number', label: 'Rounds', default: 3, min: 1, max: 9 },
};

export type Landing = 'upright' | 'short' | 'over';

export interface FlipCupState {
  players: { id: string; name: string; wins: number; flicks: number; last: Landing | null }[];
  phase: 'flick' | 'done';
  round: number;
  rounds: number;
  seed: number;
  /** Total flicks this round, so each flick draws its own random number. */
  count: number;
  roundWinner: string | null;
  log: string;
  over: boolean;
}

export type FlipCupAction = { type: 'flick'; power: number } | { type: 'next' };

export interface FlipCupView {
  meId: string;
  phase: FlipCupState['phase'];
  round: number;
  rounds: number;
  players: { id: string; name: string; wins: number; flicks: number; last: Landing | null }[];
  roundWinner: string | null;
  winners: string[];
  over: boolean;
  log: string;
}

/** The sweet spot for this round (0.3 to 0.7), fixed per round and hidden from players. */
export function sweetSpot(seed: number, round: number): number {
  return 0.3 + 0.4 * makeRng(seed + round * 7919)();
}

/** Chance to land upright for a flick of this power. */
export function uprightChance(power: number, sweet: number): number {
  return Math.max(0.05, 0.6 - 2 * Math.abs(power - sweet));
}

function init(players: Player[], rawOptions: Options): FlipCupState {
  const r = rawOptions.rounds;
  const rounds = typeof r === 'number' ? Math.max(1, Math.min(9, Math.floor(r))) : 3;
  const seedOpt = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const seed = Math.floor(makeRng(seedOpt)() * 2 ** 30);
  return {
    players: players.map((p) => ({ id: p.id, name: p.name, wins: 0, flicks: 0, last: null })),
    phase: 'flick',
    round: 1,
    rounds,
    seed,
    count: 0,
    roundWinner: null,
    log: 'Flick the cup until it lands upright!',
    over: false,
  };
}

function reduce(s: FlipCupState, action: FlipCupAction, playerId: string): ReduceResult<FlipCupState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  const me = s.players[idx]!;

  if (action.type === 'flick') {
    if (s.phase !== 'flick') return { error: 'The round is over.' };
    if (typeof action.power !== 'number' || Number.isNaN(action.power)) return { error: 'Flick harder or softer.' };
    const power = Math.max(0, Math.min(1, action.power));
    const sweet = sweetSpot(s.seed, s.round);
    const roll = makeRng(s.seed + s.round * 104729 + (s.count + 1) * 31)();
    let landing: Landing;
    if (roll < uprightChance(power, sweet)) landing = 'upright';
    else landing = power < sweet ? 'short' : 'over';
    const players = s.players.map((p, i) => (i === idx ? { ...p, flicks: p.flicks + 1, last: landing } : p));
    const base: FlipCupState = { ...s, players, count: s.count + 1 };
    if (landing !== 'upright') {
      return { state: { ...base, log: `${me.name}: ${landing === 'short' ? 'too soft' : 'too hard'}.` } };
    }
    const wins = players.map((p, i) => (i === idx ? { ...p, wins: p.wins + 1 } : p));
    return {
      state: { ...base, players: wins, phase: 'done', roundWinner: playerId, over: s.round >= s.rounds, log: `${me.name} lands it upright!` },
    };
  }

  if (action.type === 'next') {
    if (s.phase !== 'done') return { error: 'The round is not finished.' };
    const round = s.round + 1;
    return {
      state: {
        ...s,
        round,
        phase: 'flick',
        count: 0,
        roundWinner: null,
        players: s.players.map((p) => ({ ...p, flicks: 0, last: null })),
        log: 'Flick the cup until it lands upright!',
      },
    };
  }
  return { error: 'Unknown action.' };
}

function view(s: FlipCupState, playerId: string): FlipCupView {
  const top = Math.max(...s.players.map((p) => p.wins));
  return {
    meId: playerId,
    phase: s.phase,
    round: s.round,
    rounds: s.rounds,
    players: s.players,
    roundWinner: s.roundWinner,
    winners: s.over ? s.players.filter((p) => p.wins === top).map((p) => p.id) : [],
    over: s.over,
    log: s.log,
  };
}

export const flipcup: GameModule<FlipCupState, FlipCupAction, FlipCupView> = {
  id: 'flipcup',
  name: 'Flip Cup',
  minPlayers: 2,
  maxPlayers: 8,
  options: optionSchema,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
};
