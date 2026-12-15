import { makeDeck, makeRng, shuffle, type Card } from '../../cards';
import type { GameModule, Options, Player, ReduceResult } from '../../types';

const HAND_SIZE = 5;

export interface SpeedConfig {
  /** Center piles: 2 for Speed, 4 for Super Speed. */
  center: number;
  /** A player wins when this many cards or fewer are left (hand plus draw pile). */
  target: number;
}

export interface SPlayer {
  id: string;
  name: string;
  hand: Card[];
  draw: Card[];
}

export interface SpeedState {
  players: SPlayer[];
  /** Last element of each pile is its top. */
  piles: Card[][];
  stuck: Record<string, boolean>;
  config: SpeedConfig;
  version: number;
  log: string;
  over: boolean;
  winner: string | null;
}

export type SpeedAction = { type: 'play'; cardId: string; pile: number } | { type: 'stuck' };

export interface SpeedView {
  meId: string;
  meName: string;
  hand: Card[];
  drawCount: number;
  /** Top card and size of each center pile. */
  piles: { top: Card | null; size: number }[];
  opponent: { id: string; name: string; handCount: number; drawCount: number; stuck: boolean };
  left: { me: number; opponent: number };
  target: number;
  meStuck: boolean;
  /** True when you have no legal play. */
  noPlay: boolean;
  over: boolean;
  winner: string | null;
  log: string;
}

/** Ranks one apart, with the ace next to both the king and the 2. */
export function adjacent(a: number, b: number): boolean {
  return Math.abs(a - b) === 1 || (a === 14 && b === 2) || (a === 2 && b === 14);
}

export function legalPlays(hand: Card[], piles: Card[][]): { cardId: string; pile: number }[] {
  const out: { cardId: string; pile: number }[] = [];
  for (const c of hand) {
    piles.forEach((p, i) => {
      const top = p[p.length - 1];
      if (top && adjacent(c.rank, top.rank)) out.push({ cardId: c.id, pile: i });
    });
  }
  return out;
}

const left = (p: SPlayer) => p.hand.length + p.draw.length;

function init(config: SpeedConfig, players: Player[], rawOptions: Options): SpeedState {
  const seed = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const deck = shuffle(makeDeck(), makeRng(seed));
  const per = config.center / 2;
  const piles: Card[][] = Array.from({ length: config.center }, () => []);
  const sp: SPlayer[] = players.map((p) => ({ id: p.id, name: p.name, hand: [], draw: [] }));
  // Each player's first cards open the center: pile i comes from player i % 2.
  sp.forEach((p, pi) => {
    const half = deck.splice(0, 26);
    for (let k = 0; k < per; k++) piles[pi + 2 * k]!.push(half.shift()!);
    p.hand = half.splice(0, HAND_SIZE);
    p.draw = half;
  });
  return {
    players: sp,
    piles,
    stuck: {},
    config,
    version: 0,
    log: 'Go!',
    over: false,
    winner: null,
  };
}

function reduce(s: SpeedState, action: SpeedAction, playerId: string): ReduceResult<SpeedState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  const me = s.players[idx]!;

  if (action.type === 'play') {
    const card = me.hand.find((c) => c.id === action.cardId);
    if (!card) return { error: 'You do not hold that card.' };
    const top = s.piles[action.pile]?.slice(-1)[0];
    if (!top) return { error: 'No such pile.' };
    if (!adjacent(card.rank, top.rank)) return { error: 'That card does not fit (one rank up or down).' };
    const hand = me.hand.filter((c) => c.id !== card.id);
    const draw = me.draw.slice();
    if (draw.length) hand.push(draw.shift()!);
    const players = s.players.map((p, i) => (i === idx ? { ...p, hand, draw } : p));
    const piles = s.piles.map((p, i) => (i === action.pile ? [...p, card] : p));
    let next: SpeedState = { ...s, players, piles, stuck: {}, version: s.version + 1, log: `${me.name} played.` };
    if (left(players[idx]!) <= s.config.target) {
      next = { ...next, over: true, winner: playerId, log: `${me.name} wins!` };
    }
    return { state: next };
  }

  if (action.type !== 'stuck') return { error: 'Unknown action.' };
  if (legalPlays(me.hand, s.piles).length > 0) return { error: 'You still have a play.' };
  const stuck = { ...s.stuck, [playerId]: true };
  if (!s.players.every((p) => stuck[p.id])) {
    return { state: { ...s, stuck, version: s.version + 1, log: `${me.name} is stuck.` } };
  }
  // Both stuck: each flips a card onto their share of the center piles (draw pile first, then hand).
  const per = s.config.center / 2;
  const piles = s.piles.map((p) => p.slice());
  const players = s.players.map((p, pi) => {
    const draw = p.draw.slice();
    const hand = p.hand.slice();
    for (let k = 0; k < per; k++) {
      const c = draw.length ? draw.shift() : hand.shift();
      if (c) piles[pi + 2 * k]!.push(c);
    }
    return { ...p, draw, hand };
  });
  let next: SpeedState = { ...s, players, piles, stuck: {}, version: s.version + 1, log: 'Both stuck: new cards in the middle.' };
  const done = players.filter((p) => left(p) <= s.config.target);
  if (done.length) {
    const w = done.sort((a, b) => left(a) - left(b))[0]!;
    next = { ...next, over: true, winner: w.id, log: `${w.name} wins!` };
  }
  return { state: next };
}

function view(s: SpeedState, playerId: string): SpeedView {
  const found = s.players.findIndex((p) => p.id === playerId);
  const meIdx = Math.max(0, found);
  const me = s.players[meIdx]!;
  const opp = s.players[1 - meIdx]!;
  return {
    meId: playerId,
    meName: me.name,
    hand: found < 0 ? [] : me.hand,
    drawCount: me.draw.length,
    piles: s.piles.map((p) => ({ top: p[p.length - 1] ?? null, size: p.length })),
    opponent: { id: opp.id, name: opp.name, handCount: opp.hand.length, drawCount: opp.draw.length, stuck: !!s.stuck[opp.id] },
    left: { me: left(me), opponent: left(opp) },
    target: s.config.target,
    meStuck: !!s.stuck[playerId],
    noPlay: legalPlays(me.hand, s.piles).length === 0,
    over: s.over,
    winner: s.winner,
    log: s.log,
  };
}

function makeSpeed(id: string, name: string, config: SpeedConfig): GameModule<SpeedState, SpeedAction, SpeedView> {
  return {
    id,
    name,
    minPlayers: 2,
    maxPlayers: 2,
    init: (players, options) => init(config, players, options),
    reduce,
    view,
    isOver: (s) => s.over,
  };
}

export const speed = makeSpeed('speed', 'Speed', { center: 2, target: 0 });
export const superSpeed = makeSpeed('superspeed', 'Super Speed', { center: 4, target: 4 });
