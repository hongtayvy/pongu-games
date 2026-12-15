import { decksFor, makeDeck, makeRng, shuffle, type Card } from '../../cards';
import type { GameModule, Options, OptionSchema, Player, ReduceResult } from '../../types';

export interface ShampooOptions {
  /** 3 face-up cards on top of the face-downs (else 6 in hand). */
  faceUp: boolean;
  /** Can't play: take the whole pile (else only the top card). */
  pickUpPile: boolean;
  /** Draw back up to 3 cards in hand while the deck lasts. */
  drawPile: boolean;
}

export const optionSchema: OptionSchema = {
  faceUp: { type: 'boolean', label: '3 face-up cards (off: 6 in hand)', default: true },
  pickUpPile: { type: 'boolean', label: 'Pick up the whole pile when stuck (off: top card only)', default: true },
  drawPile: { type: 'boolean', label: 'Draw back up to 3 cards', default: true },
};

export interface SPlayer {
  id: string;
  name: string;
  hand: Card[];
  up: Card[];
  down: Card[];
}

export interface ShampooState {
  players: SPlayer[];
  deck: Card[];
  pile: Card[];
  burned: Card[];
  turn: number;
  finished: string[];
  options: ShampooOptions;
  log: string;
  over: boolean;
  loser: string | null;
}

export type ShampooAction =
  | { type: 'play'; cardIds: string[] }
  | { type: 'playDown'; index: number }
  | { type: 'pickUp' };

export type Zone = 'hand' | 'up' | 'down';

export interface ShampooView {
  meId: string;
  zone: Zone | null;
  hand: Card[];
  up: Card[];
  downCount: number;
  players: { id: string; name: string; handCount: number; up: Card[]; downCount: number; finished: boolean }[];
  top: Card | null;
  pileSize: number;
  deckSize: number;
  burnedCount: number;
  turnId: string | null;
  finished: string[];
  loser: string | null;
  over: boolean;
  log: string;
  options: ShampooOptions;
}

const HAND_SIZE = 3;

export function parseOptions(raw: Options): ShampooOptions {
  const pick = (k: keyof ShampooOptions) => (typeof raw[k] === 'boolean' ? (raw[k] as boolean) : (optionSchema[k] as { default: boolean }).default);
  return { faceUp: pick('faceUp'), pickUpPile: pick('pickUpPile'), drawPile: pick('drawPile') };
}

/** 2 resets and 10 burns: both can always be played. Otherwise equal or higher; a 2 on top accepts anything. */
export function canPlayRank(rank: number, pile: Card[]): boolean {
  const top = pile[pile.length - 1];
  if (!top) return true;
  if (rank === 2 || rank === 10) return true;
  if (top.rank === 2) return true;
  return rank >= top.rank;
}

export function zoneOf(p: SPlayer): Zone | null {
  if (p.hand.length > 0) return 'hand';
  if (p.up.length > 0) return 'up';
  if (p.down.length > 0) return 'down';
  return null;
}

function hasLegalPlay(p: SPlayer, pile: Card[]): boolean {
  const zone = zoneOf(p);
  if (zone === 'down') return true;
  if (zone === null) return false;
  return p[zone].some((c) => canPlayRank(c.rank, pile));
}

function init(players: Player[], rawOptions: Options): ShampooState {
  const options = parseOptions(rawOptions);
  const seed = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  // 9 cards each; a second deck joins when one deck cannot cover everyone (6+ players).
  const deck = shuffle(makeDeck(decksFor(players.length, 9)), makeRng(seed));
  const sp: SPlayer[] = players.map((p) => ({ id: p.id, name: p.name, hand: [], up: [], down: [] }));
  for (const p of sp) p.down = deck.splice(0, 3);
  for (const p of sp) {
    if (options.faceUp) {
      p.up = deck.splice(0, 3);
      p.hand = deck.splice(0, 3);
    } else {
      p.hand = deck.splice(0, 6);
    }
  }
  return {
    players: sp,
    deck,
    pile: [],
    burned: [],
    turn: 0,
    finished: [],
    options,
    log: 'Game on.',
    over: false,
    loser: null,
  };
}

function clone(s: ShampooState): ShampooState {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, hand: [...p.hand], up: [...p.up], down: [...p.down] })),
    deck: [...s.deck],
    pile: [...s.pile],
    burned: [...s.burned],
    finished: [...s.finished],
  };
}

function nextActive(s: ShampooState, from: number): number {
  const n = s.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (!s.finished.includes(s.players[i]!.id)) return i;
  }
  return from;
}

function endTurn(s: ShampooState, again: boolean): void {
  const me = s.players[s.turn]!;
  if (zoneOf(me) === null && !s.finished.includes(me.id)) s.finished.push(me.id);
  const active = s.players.filter((p) => !s.finished.includes(p.id));
  if (active.length <= 1) {
    s.over = true;
    s.loser = active[0]?.id ?? null;
    return;
  }
  s.turn = again && !s.finished.includes(me.id) ? s.turn : nextActive(s, s.turn);
}

function pickUp(s: ShampooState, p: SPlayer): void {
  if (s.options.pickUpPile) {
    p.hand.push(...s.pile);
    s.pile = [];
  } else {
    const top = s.pile.pop();
    if (top) p.hand.push(top);
  }
}

/** Put cards on the pile and apply 2 / 10. Returns true if the same player goes again. */
function land(s: ShampooState, p: SPlayer, cards: Card[]): boolean {
  s.pile.push(...cards);
  const rank = cards[0]!.rank;
  if (rank === 10) {
    s.burned.push(...s.pile);
    s.pile = [];
    s.log = `${p.name} burned the pile.`;
    return true;
  }
  s.log = rank === 2 ? `${p.name} reset the pile.` : `${p.name} played.`;
  return rank === 2;
}

function reduce(state: ShampooState, action: ShampooAction, playerId: string): ReduceResult<ShampooState> {
  if (state.over) return { error: 'Game is over.' };
  const cur = state.players[state.turn]!;
  if (cur.id !== playerId) return { error: 'Not your turn.' };
  const s = clone(state);
  const p = s.players[s.turn]!;
  const zone = zoneOf(p);
  if (!zone) return { error: 'No cards left.' };

  if (action.type === 'pickUp') {
    if (zone === 'down') return { error: 'Flip a face-down card.' };
    if (s.pile.length === 0) return { error: 'Nothing to pick up.' };
    if (hasLegalPlay(p, s.pile)) return { error: 'You have a legal play.' };
    pickUp(s, p);
    s.log = `${p.name} picked up.`;
    endTurn(s, false);
    return { state: s };
  }

  if (action.type === 'playDown') {
    if (zone !== 'down') return { error: 'Play your other cards first.' };
    const card = p.down[action.index];
    if (!card) return { error: 'No such card.' };
    p.down.splice(action.index, 1);
    if (canPlayRank(card.rank, s.pile)) {
      const again = land(s, p, [card]);
      endTurn(s, again);
    } else {
      s.pile.push(card);
      pickUp(s, p);
      s.log = `${p.name} flipped a card that did not fit and picked up.`;
      endTurn(s, false);
    }
    return { state: s };
  }

  if (action.type !== 'play') return { error: 'Unknown action.' };
  if (zone === 'down') return { error: 'Flip a face-down card.' };
  const ids = action.cardIds;
  if (!Array.isArray(ids) || ids.length === 0 || new Set(ids).size !== ids.length) return { error: 'Pick cards to play.' };
  const cards: Card[] = [];
  for (const id of ids) {
    const c = p[zone].find((x) => x.id === id);
    if (!c) return { error: 'Card not available.' };
    cards.push(c);
  }
  if (cards.some((c) => c.rank !== cards[0]!.rank)) return { error: 'Play cards of one rank.' };
  if (!canPlayRank(cards[0]!.rank, s.pile)) return { error: 'Too low.' };

  p[zone] = p[zone].filter((c) => !ids.includes(c.id));
  const again = land(s, p, cards);
  if (zone === 'hand' && s.options.drawPile) {
    while (p.hand.length < HAND_SIZE && s.deck.length > 0) p.hand.push(s.deck.pop()!);
  }
  endTurn(s, again);
  return { state: s };
}

function view(s: ShampooState, playerId: string): ShampooView {
  const me = s.players.find((p) => p.id === playerId);
  return {
    meId: playerId,
    zone: me ? zoneOf(me) : null,
    hand: me ? me.hand : [],
    up: me ? me.up : [],
    downCount: me ? me.down.length : 0,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      up: p.up,
      downCount: p.down.length,
      finished: s.finished.includes(p.id),
    })),
    top: s.pile[s.pile.length - 1] ?? null,
    pileSize: s.pile.length,
    deckSize: s.deck.length,
    burnedCount: s.burned.length,
    turnId: s.over ? null : s.players[s.turn]!.id,
    finished: s.finished,
    loser: s.loser,
    over: s.over,
    log: s.log,
    options: s.options,
  };
}

export const shampoo: GameModule<ShampooState, ShampooAction, ShampooView> = {
  id: 'shampoo',
  name: 'Shampoo',
  minPlayers: 2,
  maxPlayers: 8,
  options: optionSchema,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
  turnOf: (s) => (s.over ? null : s.players[s.turn]!.id),
  autoMove: (s, id) => {
    const p = s.players.find((x) => x.id === id);
    const zone = p ? zoneOf(p) : null;
    if (!p || !zone) return null;
    if (zone === 'down') return { type: 'playDown', index: 0 };
    const play = p[zone].filter((c) => canPlayRank(c.rank, s.pile)).sort((a, b) => a.rank - b.rank)[0];
    if (play) return { type: 'play', cardIds: [play.id] };
    return s.pile.length > 0 ? { type: 'pickUp' } : null;
  },
};
