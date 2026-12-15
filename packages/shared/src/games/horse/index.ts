import { makeDeck, makeRng, shuffle, SUITS, type Card, type Suit } from '../../cards';
import type { GameModule, Options, OptionSchema, Player, ReduceResult } from '../../types';

export const TRACK_LEN = 5;
/** A king wins when it is past the last track card. */
export const FINISH = TRACK_LEN + 1;

export interface HorseOptions {
  races: number;
}

export const optionSchema: OptionSchema = {
  races: { type: 'number', label: 'Races', default: 3, min: 1, max: 10 },
};

export interface Bet {
  suit: Suit;
  text: string;
}

export interface HorseState {
  players: { id: string; name: string; score: number }[];
  phase: 'bet' | 'race' | 'done';
  race: number;
  races: number;
  seed: number;
  deck: Card[];
  /** Flipped cards, reshuffled into the deck when it runs out. */
  discard: Card[];
  /** Number of reshuffles so far (seeds each one). */
  reshuffles: number;
  track: Card[];
  revealed: number;
  /** Position per suit, in SUITS order. */
  pos: number[];
  bets: Record<string, Bet>;
  winnerSuit: Suit | null;
  /** Players whose bet won the race that just ended. */
  winners: string[];
  log: string;
  over: boolean;
}

export type HorseAction = { type: 'bet'; suit: Suit; text?: string } | { type: 'flip' } | { type: 'next' };

export interface HorseView {
  meId: string;
  phase: HorseState['phase'];
  race: number;
  races: number;
  pos: number[];
  track: (Card | null)[];
  deckSize: number;
  players: { id: string; name: string; score: number; hasBet: boolean }[];
  /** Everyone's bet once betting closes; only your own before that. */
  bets: Record<string, Bet>;
  winnerSuit: Suit | null;
  winners: string[];
  over: boolean;
  log: string;
}

const MAX_TEXT = 80;

function setup(seed: number, race: number): Pick<HorseState, 'deck' | 'discard' | 'reshuffles' | 'track' | 'revealed' | 'pos'> {
  const rng = makeRng(seed + race * 1000003);
  const cards = shuffle(makeDeck().filter((c) => c.rank !== 13), rng);
  return { track: cards.splice(0, TRACK_LEN), deck: cards, discard: [], reshuffles: 0, revealed: 0, pos: [0, 0, 0, 0] };
}

function init(players: Player[], rawOptions: Options): HorseState {
  const raceOpt = rawOptions.races;
  const races = typeof raceOpt === 'number' ? Math.max(1, Math.min(10, Math.floor(raceOpt))) : 3;
  const seedOpt = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const seed = Math.floor(makeRng(seedOpt)() * 2 ** 30);
  return {
    players: players.map((p) => ({ id: p.id, name: p.name, score: 0 })),
    phase: 'bet',
    race: 1,
    races,
    seed,
    ...setup(seed, 1),
    bets: {},
    winnerSuit: null,
    winners: [],
    log: 'Place your bets.',
    over: false,
  };
}

function reduce(s: HorseState, action: HorseAction, playerId: string): ReduceResult<HorseState> {
  if (s.over) return { error: 'Game is over.' };
  const me = s.players.find((p) => p.id === playerId);
  if (!me) return { error: 'You are not in this game.' };

  if (action.type === 'bet') {
    if (s.phase !== 'bet') return { error: 'Betting is closed.' };
    if (s.bets[playerId]) return { error: 'You already bet this race.' };
    if (!SUITS.includes(action.suit)) return { error: 'Pick a suit.' };
    const text = (typeof action.text === 'string' ? action.text : '').trim().slice(0, MAX_TEXT);
    const bets = { ...s.bets, [playerId]: { suit: action.suit, text } };
    const all = s.players.every((p) => bets[p.id]);
    return { state: { ...s, bets, phase: all ? 'race' : 'bet', log: all ? 'All bets are in. Flip the first card!' : `${me.name} has bet.` } };
  }

  if (action.type === 'flip') {
    if (s.phase !== 'race') return { error: 'The race has not started.' };
    let deck = s.deck.slice();
    let discard = s.discard.slice();
    let reshuffles = s.reshuffles;
    let note = '';
    if (deck.length === 0 && discard.length > 0) {
      deck = shuffle(discard, makeRng(s.seed + s.race * 1000003 + 977 * ++reshuffles));
      discard = [];
      note = ' The deck was reshuffled.';
    }
    const card = deck.shift();
    if (card) discard.push(card);
    let winner: Suit | null = null;
    const pos = s.pos.slice();
    let revealed = s.revealed;
    let log: string;
    if (!card) {
      // Only possible if the deck and discard are both empty, which a 43-card deck cannot reach.
      const best = Math.max(...pos);
      winner = SUITS[pos.indexOf(best)]!;
      log = 'No cards left. The leader wins.';
    } else {
      const i = SUITS.indexOf(card.suit);
      pos[i] = pos[i]! + 1;
      log = `${card.suit} moves up.`;
      if (pos[i]! >= FINISH) {
        winner = card.suit;
        log = `${card.suit} crosses the line!`;
      } else {
        // A track row turns over once every horse has reached it; that suit steps back.
        while (revealed < TRACK_LEN && Math.min(...pos) >= revealed + 1) {
          const t = s.track[revealed]!;
          revealed++;
          const j = SUITS.indexOf(t.suit);
          pos[j] = Math.max(0, pos[j]! - 1);
          log += ` Track card ${revealed} is a ${t.suit}: that horse steps back.`;
        }
      }
    }
    let next: HorseState = { ...s, deck, discard, reshuffles, pos, revealed, log: log + note };
    if (winner) {
      const winners = s.players.filter((p) => s.bets[p.id]?.suit === winner).map((p) => p.id);
      next = {
        ...next,
        phase: 'done',
        winnerSuit: winner,
        winners,
        players: s.players.map((p) => (winners.includes(p.id) ? { ...p, score: p.score + 1 } : p)),
        over: s.race >= s.races,
      };
    }
    return { state: next };
  }

  if (action.type === 'next') {
    if (s.phase !== 'done') return { error: 'The race is not finished.' };
    const race = s.race + 1;
    return { state: { ...s, ...setup(s.seed, race), race, phase: 'bet', bets: {}, winnerSuit: null, winners: [], log: 'Place your bets.' } };
  }
  return { error: 'Unknown action.' };
}

function view(s: HorseState, playerId: string): HorseView {
  const open = s.phase !== 'bet';
  return {
    meId: playerId,
    phase: s.phase,
    race: s.race,
    races: s.races,
    pos: s.pos,
    track: s.track.map((c, i) => (i < s.revealed ? c : null)),
    deckSize: s.deck.length,
    players: s.players.map((p) => ({ id: p.id, name: p.name, score: p.score, hasBet: !!s.bets[p.id] })),
    bets: open ? s.bets : s.bets[playerId] ? { [playerId]: s.bets[playerId]! } : {},
    winnerSuit: s.winnerSuit,
    winners: s.winners,
    over: s.over,
    log: s.log,
  };
}

export const horse: GameModule<HorseState, HorseAction, HorseView> = {
  id: 'horse',
  name: 'Horse Race',
  minPlayers: 2,
  maxPlayers: 8,
  options: optionSchema,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
};
