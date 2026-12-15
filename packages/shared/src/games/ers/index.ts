import { makeDeck, makeRng, shuffle, type Card } from '../../cards';
import type { GameModule, Options, OptionSchema, Player, ReduceResult } from '../../types';

export interface ErsOptions {
  /** Cards a bad slap puts under the pile. */
  slapPenalty: number;
  /** Slap on a sandwich (2-3-2) as well as a double. */
  sandwich: boolean;
}

export const optionSchema: OptionSchema = {
  slapPenalty: { type: 'number', label: 'Cards lost on a bad slap', default: 2, min: 0, max: 5 },
  sandwich: { type: 'boolean', label: 'Slap on sandwiches (2-3-2)', default: true },
};

export interface EPlayer {
  id: string;
  name: string;
  /** Face down; index 0 is flipped next. */
  cards: Card[];
}

export interface Challenge {
  /** Played the face card; takes the pile if the answerer fails. */
  payer: string;
  /** Flips the answerer still has to turn up a face card. */
  chances: number;
}

export interface ErsState {
  players: EPlayer[];
  /** Last element is the top. */
  pile: Card[];
  turn: number;
  challenge: Challenge | null;
  /** Bumps on every change, so a slap that lost the race is told apart from a bad slap. */
  version: number;
  lastWasSlap: boolean;
  options: ErsOptions;
  log: string;
  over: boolean;
  winner: string | null;
}

export type ErsAction = { type: 'flip' } | { type: 'slap'; seen?: number };

export interface ErsView {
  meId: string;
  version: number;
  /** Top three cards of the pile, top last. */
  top: Card[];
  pileSize: number;
  players: { id: string; name: string; count: number; out: boolean }[];
  turnId: string | null;
  challenge: (Challenge & { payerName: string }) | null;
  myCount: number;
  over: boolean;
  winner: string | null;
  log: string;
  options: ErsOptions;
}

export function parseOptions(raw: Options): ErsOptions {
  const n = raw.slapPenalty;
  return {
    slapPenalty: typeof n === 'number' ? Math.max(0, Math.min(5, Math.floor(n))) : 2,
    sandwich: typeof raw.sandwich === 'boolean' ? raw.sandwich : true,
  };
}

/** Ace pays 4, king 3, queen 2, jack 1. */
export function payFor(rank: number): number {
  return rank >= 11 && rank <= 14 ? rank - 10 : 0;
}

export function isSlap(pile: Card[], options: ErsOptions): 'double' | 'sandwich' | null {
  const n = pile.length;
  if (n >= 2 && pile[n - 1]!.rank === pile[n - 2]!.rank) return 'double';
  if (options.sandwich && n >= 3 && pile[n - 1]!.rank === pile[n - 3]!.rank) return 'sandwich';
  return null;
}

function init(players: Player[], rawOptions: Options): ErsState {
  const seed = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  // A second deck joins for 7 or 8 players so everyone gets a real stack.
  const deck = shuffle(makeDeck(players.length > 6 ? 2 : 1), makeRng(seed));
  const ep: EPlayer[] = players.map((p) => ({ id: p.id, name: p.name, cards: [] }));
  deck.forEach((c, i) => ep[i % ep.length]!.cards.push(c));
  return {
    players: ep,
    pile: [],
    turn: 0,
    challenge: null,
    version: 0,
    lastWasSlap: false,
    options: parseOptions(rawOptions),
    log: `${ep[0]!.name} flips first.`,
    over: false,
    winner: null,
  };
}

const inGame = (p: EPlayer) => p.cards.length > 0;

function nextIn(s: ErsState, from: number): number {
  for (let i = 1; i <= s.players.length; i++) {
    const j = (from + i) % s.players.length;
    if (inGame(s.players[j]!)) return j;
  }
  return from;
}

function withPlayer(s: ErsState, idx: number, cards: Card[]): EPlayer[] {
  return s.players.map((p, i) => (i === idx ? { ...p, cards } : p));
}

/** Give the whole pile to a player (under their cards) and let them lead. */
function award(s: ErsState, idx: number, log: string, slap: boolean): ErsState {
  const p = s.players[idx]!;
  return {
    ...s,
    players: withPlayer(s, idx, [...p.cards, ...s.pile]),
    pile: [],
    challenge: null,
    turn: idx,
    lastWasSlap: slap,
    log,
  };
}

function finish(s: ErsState): ErsState {
  const alive = s.players.filter(inGame);
  if (alive.length > 1) return s;
  return { ...s, over: true, winner: alive[0]?.id ?? null, log: `${alive[0]?.name ?? 'Nobody'} has the whole deck. Game over.` };
}

function reduce(s: ErsState, action: ErsAction, playerId: string): ReduceResult<ErsState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  const me = s.players[idx]!;

  if (action.type === 'slap') {
    if (!inGame(me)) return { error: 'You are out.' };
    if (s.lastWasSlap && typeof action.seen === 'number' && action.seen < s.version) {
      return { error: 'Too late: someone already slapped.' };
    }
    const kind = isSlap(s.pile, s.options);
    if (kind) {
      return { state: finish({ ...award(s, idx, `${me.name} slapped a ${kind} and takes the pile.`, true), version: s.version + 1 }) };
    }
    const lost = Math.min(s.options.slapPenalty, me.cards.length);
    const burned = me.cards.slice(0, lost);
    const next: ErsState = {
      ...s,
      players: withPlayer(s, idx, me.cards.slice(lost)),
      pile: [...burned, ...s.pile],
      version: s.version + 1,
      lastWasSlap: false,
      log: `${me.name} slapped for nothing and loses ${lost} card${lost === 1 ? '' : 's'}.`,
    };
    // If the penalty emptied them out of turn, the turn must not stay on a player with no cards.
    if (!inGame(next.players[next.turn]!)) next.turn = nextIn(next, next.turn);
    return { state: finish(next) };
  }

  if (action.type !== 'flip') return { error: 'Unknown action.' };
  if (s.turn !== idx) return { error: 'Not your turn.' };
  const card = me.cards[0]!;
  let next: ErsState = {
    ...s,
    players: withPlayer(s, idx, me.cards.slice(1)),
    pile: [...s.pile, card],
    version: s.version + 1,
    lastWasSlap: false,
  };
  const pay = payFor(card.rank);
  const meOut = next.players[idx]!.cards.length === 0;

  if (pay > 0) {
    next.challenge = { payer: playerId, chances: pay };
    next.turn = nextIn(next, idx);
    next.log = `${me.name} flips a ${label(card)}. ${next.players[next.turn]!.name} has ${pay} chance${pay === 1 ? '' : 's'}.`;
  } else if (s.challenge) {
    const chances = s.challenge.chances - 1;
    const payerIdx = next.players.findIndex((p) => p.id === s.challenge!.payer);
    if (chances <= 0 || meOut) {
      next = award(next, payerIdx, `${next.players[payerIdx]!.name} wins the pile.`, false);
      next.version = s.version + 1;
    } else {
      next.challenge = { payer: s.challenge.payer, chances };
      next.log = `${me.name} flips a ${label(card)}. ${chances} chance${chances === 1 ? '' : 's'} left.`;
    }
  } else {
    next.turn = nextIn(next, idx);
    next.log = `${me.name} flips a ${label(card)}.`;
  }
  return { state: finish(next) };
}

function label(c: Card): string {
  const r = ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[c.rank] ?? String(c.rank);
  return `${r}${{ C: '♣', D: '♦', H: '♥', S: '♠' }[c.suit]}`;
}

function view(s: ErsState, playerId: string): ErsView {
  const me = s.players.find((p) => p.id === playerId);
  return {
    meId: playerId,
    version: s.version,
    top: s.pile.slice(-3),
    pileSize: s.pile.length,
    players: s.players.map((p) => ({ id: p.id, name: p.name, count: p.cards.length, out: !inGame(p) })),
    turnId: s.over ? null : s.players[s.turn]!.id,
    challenge: s.challenge ? { ...s.challenge, payerName: s.players.find((p) => p.id === s.challenge!.payer)?.name ?? '' } : null,
    myCount: me ? me.cards.length : 0,
    over: s.over,
    winner: s.winner,
    log: s.log,
    options: s.options,
  };
}

export const ers: GameModule<ErsState, ErsAction, ErsView> = {
  id: 'ers',
  name: 'Egyptian Rat Screw',
  minPlayers: 2,
  maxPlayers: 8,
  options: optionSchema,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
  turnOf: (s) => (s.over ? null : s.players[s.turn]!.id),
  autoMove: () => ({ type: 'flip' }),
};
