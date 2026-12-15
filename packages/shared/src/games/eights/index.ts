import { makeDeck, makeRng, shuffle, SUITS, type Card } from '../../cards';
import type { GameModule, Options, Player, ReduceResult } from '../../types';

export interface EightsRow {
  low: number;
  high: number;
}

export interface EightsState {
  players: { id: string; name: string; hand: Card[] }[];
  /** One row per suit in SUITS order; null until that suit's 8 is down. */
  rows: (EightsRow | null)[];
  turn: number;
  /** Players in the order they emptied their hands. */
  finished: string[];
  log: string;
  over: boolean;
}

export type EightsAction = { type: 'play'; cardId: string };

export interface EightsView {
  meId: string;
  hand: Card[];
  rows: (EightsRow | null)[];
  players: { id: string; name: string; handCount: number }[];
  turnId: string | null;
  playable: string[];
  finished: string[];
  over: boolean;
  log: string;
}

/** Ace is low (1), king high (13). */
export const lowRank = (c: Card): number => (c.rank === 14 ? 1 : c.rank);

export function canPlay(card: Card, rows: (EightsRow | null)[]): boolean {
  const r = lowRank(card);
  const row = rows[SUITS.indexOf(card.suit)];
  if (!row) return r === 8;
  return r === row.low - 1 || r === row.high + 1;
}

function init(players: Player[], rawOptions: Options): EightsState {
  const seed = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const deck = shuffle(makeDeck(), makeRng(seed));
  const ep = players.map((p) => ({ id: p.id, name: p.name, hand: [] as Card[] }));
  deck.forEach((c, i) => ep[i % ep.length]!.hand.push(c));
  for (const p of ep) p.hand.sort((a, b) => SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit) || lowRank(a) - lowRank(b));
  const s: EightsState = { players: ep, rows: [null, null, null, null], turn: 0, finished: [], log: `${ep[0]!.name} starts.`, over: false };
  return settle(s, -1, []);
}

/** Move to the next player who can play. Players with no play lose the turn ("you just gain nothing"). */
function settle(s: EightsState, from: number, skippedLog: string[]): EightsState {
  const n = s.players.length;
  const skipped = skippedLog.slice();
  for (let i = 1; i <= n; i++) {
    const j = (from + i + n) % n;
    const p = s.players[j]!;
    if (p.hand.length === 0) continue;
    if (p.hand.some((c) => canPlay(c, s.rows))) {
      return { ...s, turn: j, log: [s.log, ...skipped].filter(Boolean).join(' ') };
    }
    skipped.push(`${p.name} has no play.`);
  }
  return { ...s, turn: Math.max(0, from) };
}

function reduce(s: EightsState, action: EightsAction, playerId: string): ReduceResult<EightsState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  if (action.type !== 'play') return { error: 'Unknown action.' };
  if (s.turn !== idx) return { error: 'Not your turn.' };
  const me = s.players[idx]!;
  const card = me.hand.find((c) => c.id === action.cardId);
  if (!card) return { error: 'You do not hold that card.' };
  if (!canPlay(card, s.rows)) return { error: 'That card does not connect.' };

  const r = lowRank(card);
  const si = SUITS.indexOf(card.suit);
  const rows = s.rows.map((row, i) => {
    if (i !== si) return row;
    return row ? { low: Math.min(row.low, r), high: Math.max(row.high, r) } : { low: r, high: r };
  });
  const players = s.players.map((p, i) => (i === idx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : p));
  const emptied = players[idx]!.hand.length === 0;
  const finished = emptied ? [...s.finished, playerId] : s.finished;
  const next: EightsState = { ...s, players, rows, finished, log: `${me.name} played ${card.id}.` };
  if (players.every((p) => p.hand.length === 0)) {
    return { state: { ...next, over: true, log: 'The last card is down. Game over.' } };
  }
  return { state: settle(next, idx, []) };
}

function view(s: EightsState, playerId: string): EightsView {
  const me = s.players.find((p) => p.id === playerId);
  const turnId = s.over ? null : s.players[s.turn]!.id;
  return {
    meId: playerId,
    hand: me ? me.hand : [],
    rows: s.rows,
    players: s.players.map((p) => ({ id: p.id, name: p.name, handCount: p.hand.length })),
    turnId,
    playable: me && turnId === playerId ? me.hand.filter((c) => canPlay(c, s.rows)).map((c) => c.id) : [],
    finished: s.finished,
    over: s.over,
    log: s.log,
  };
}

export const eights: GameModule<EightsState, EightsAction, EightsView> = {
  id: 'eights',
  name: 'Eights',
  minPlayers: 2,
  maxPlayers: 8,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
  turnOf: (s) => (s.over ? null : s.players[s.turn]!.id),
  autoMove: (s, id) => {
    const card = s.players.find((p) => p.id === id)?.hand.find((c) => canPlay(c, s.rows));
    return card ? { type: 'play', cardId: card.id } : null;
  },
};
