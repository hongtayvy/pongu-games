import { makeDeck, makeRng, shuffle, type Card } from '../../cards';
import type { GameModule, Options, Player, ReduceResult } from '../../types';

export type Guess = 'red' | 'black' | 'purple' | 'rainbow' | 'double';

export const FLIPS: Record<Guess, number> = { red: 2, black: 2, purple: 2, rainbow: 4, double: 8 };

export interface MiddleCard {
  card: Card;
  sideways: boolean;
  flipped: boolean;
}

export interface RainbowState {
  players: { id: string; name: string; points: number }[];
  seed: number;
  shuffles: number;
  deck: Card[];
  discard: Card[];
  pile: Card[];
  lastFlip: Card[];
  middle: MiddleCard[];
  turn: number;
  /** A correct rainbow was made: this player flips a middle card and gains its points. */
  pending: string | null;
  log: string;
  over: boolean;
}

export type RainbowAction = { type: 'guess'; guess: Guess } | { type: 'middle'; index: number };

export interface RainbowView {
  meId: string;
  players: { id: string; name: string; points: number }[];
  pileSize: number;
  lastFlip: Card[];
  deckSize: number;
  discardSize: number;
  middle: { sideways: boolean; card: Card | null }[];
  turnId: string | null;
  pending: string | null;
  winners: string[];
  over: boolean;
  log: string;
}

export const isRed = (c: Card): boolean => c.suit === 'D' || c.suit === 'H';

export function judge(guess: Guess, cards: Card[]): boolean {
  const reds = cards.filter(isRed).length;
  const blacks = cards.length - reds;
  switch (guess) {
    case 'red': return blacks === 0;
    case 'black': return reds === 0;
    case 'purple': return reds === 1 && blacks === 1;
    case 'rainbow': return reds === 2 && blacks === 2;
    case 'double': return reds === 4 && blacks === 4;
  }
}

/** Face value: ace 1, face cards 10. Sideways cards count double. */
export function middleValue(m: MiddleCard): number {
  const base = m.card.rank === 14 ? 1 : Math.min(10, m.card.rank);
  return m.sideways ? base * 2 : base;
}

function init(players: Player[], rawOptions: Options): RainbowState {
  const seedOpt = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const seed = Math.floor(makeRng(seedOpt)() * 2 ** 30);
  const deck = shuffle(makeDeck(), makeRng(seed));
  const mid = deck.splice(0, 4);
  const sideways = shuffle([true, true, false, false], makeRng(seed + 17));
  return {
    players: players.map((p) => ({ id: p.id, name: p.name, points: 0 })),
    seed,
    shuffles: 0,
    deck,
    discard: [],
    pile: [],
    lastFlip: [],
    middle: mid.map((card, i) => ({ card, sideways: sideways[i]!, flipped: false })),
    turn: 0,
    pending: null,
    log: `${players[0]!.name} guesses first.`,
    over: false,
  };
}

function reduce(s: RainbowState, action: RainbowAction, playerId: string): ReduceResult<RainbowState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  const me = s.players[idx]!;
  const nextTurn = (idx + 1) % s.players.length;

  if (action.type === 'middle') {
    if (s.pending !== playerId) return { error: 'You have no middle card to flip.' };
    const m = s.middle[action.index];
    if (!m || m.flipped) return { error: 'Pick a middle card that is still face down.' };
    const value = middleValue(m);
    const middle = s.middle.map((x, i) => (i === action.index ? { ...x, flipped: true } : x));
    const players = s.players.map((p) => (p.id === playerId ? { ...p, points: p.points + value } : p));
    const over = middle.every((x) => x.flipped);
    return {
      state: { ...s, middle, players, pending: null, turn: nextTurn, over, log: `${me.name} flips a middle card worth ${value} and gains it.${over ? ' That was the last one. Game over.' : ''}` },
    };
  }

  if (action.type !== 'guess') return { error: 'Unknown action.' };
  if (s.pending) return { error: 'Waiting for a middle card to be flipped.' };
  if (s.turn !== idx) return { error: 'Not your turn.' };
  const need = FLIPS[action.guess];
  if (!need) return { error: 'Unknown guess.' };

  let deck = s.deck.slice();
  let discard = s.discard.slice();
  let pile = s.pile.slice();
  let shuffles = s.shuffles;
  let note = '';
  if (deck.length < need) {
    deck = shuffle([...deck, ...discard], makeRng(s.seed + 101 * ++shuffles));
    discard = [];
  }
  if (deck.length < need) {
    // Not enough even then: the pile goes back too.
    deck = shuffle([...deck, ...pile], makeRng(s.seed + 101 * ++shuffles));
    pile = [];
    note = ' The pile was reshuffled into the deck.';
  }
  const flipped = deck.splice(0, need);
  const right = judge(action.guess, flipped);
  if (right) {
    const base: RainbowState = { ...s, deck, discard, pile: [...pile, ...flipped], lastFlip: flipped, shuffles };
    if (action.guess === 'rainbow' || action.guess === 'double') {
      return { state: { ...base, pending: playerId, log: `${me.name} guessed ${action.guess} and was right! Flip a middle card to gain its points.${note}` } };
    }
    return { state: { ...base, turn: nextTurn, log: `${me.name} guessed ${action.guess} and was right. The pile moves on.${note}` } };
  }
  const lost = pile.length + flipped.length;
  return {
    state: {
      ...s,
      deck,
      discard: [...discard, ...pile, ...flipped],
      pile: [],
      lastFlip: flipped,
      shuffles,
      players: s.players.map((p, i) => (i === idx ? { ...p, points: p.points - lost } : p)),
      turn: nextTurn,
      log: `${me.name} guessed ${action.guess} and was wrong: loses ${lost} point${lost === 1 ? '' : 's'}. ${s.players[nextTurn]!.name} starts at zero.${note}`,
    },
  };
}

function view(s: RainbowState, playerId: string): RainbowView {
  const high = Math.max(...s.players.map((p) => p.points));
  return {
    meId: playerId,
    players: s.players,
    pileSize: s.pile.length,
    lastFlip: s.lastFlip,
    deckSize: s.deck.length,
    discardSize: s.discard.length,
    middle: s.middle.map((m) => ({ sideways: m.sideways, card: m.flipped ? m.card : null })),
    turnId: s.over ? null : s.pending ?? s.players[s.turn]!.id,
    pending: s.pending,
    winners: s.over ? s.players.filter((p) => p.points === high).map((p) => p.id) : [],
    over: s.over,
    log: s.log,
  };
}

export const rainbow: GameModule<RainbowState, RainbowAction, RainbowView> = {
  id: 'rainbow',
  name: 'Rainbow',
  minPlayers: 2,
  maxPlayers: 8,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
  turnOf: (s) => (s.over ? null : s.pending ?? s.players[s.turn]!.id),
  autoMove: (s) => {
    if (s.pending) {
      const index = s.middle.findIndex((m) => !m.flipped);
      return index >= 0 ? { type: 'middle', index } : null;
    }
    return { type: 'guess', guess: 'red' };
  },
};
