import { makeDeck, makeRng, shuffle, SUITS, type Card, type Suit } from '../../cards';
import type { GameModule, Options, OptionSchema, Player, ReduceResult } from '../../types';

export interface BombOptions {
  /** 3s are wild (stand in for any card in a combo). */
  wild3: boolean;
}

export const optionSchema: OptionSchema = {
  wild3: { type: 'boolean', label: '3s are wild', default: false },
};

export type ComboKind = 'single' | 'pair' | 'triple' | 'straight' | 'four' | 'pairRun';

export interface Combo {
  kind: ComboKind;
  len: number;
  /** Strength of the highest card: rank order times 4 plus suit order. */
  key: number;
  bomb: boolean;
}

export interface TablePlay extends Combo {
  cards: Card[];
  by: string;
}

export interface BPlayer {
  id: string;
  name: string;
  hand: Card[];
}

export interface BombState {
  players: BPlayer[];
  table: TablePlay | null;
  /** Who made the play on the table (they lead again if everyone else passes). */
  lastBy: string | null;
  passes: number;
  turn: number;
  /** False until the 3 of clubs has been played. */
  started: boolean;
  finished: string[];
  options: BombOptions;
  log: string;
  over: boolean;
}

export type BombAction = { type: 'play'; cardIds: string[] } | { type: 'pass' };

export interface BombView {
  meId: string;
  hand: Card[];
  players: { id: string; name: string; handCount: number; finished: boolean }[];
  table: TablePlay | null;
  turnId: string | null;
  finished: string[];
  over: boolean;
  /** The opening play must include the 3 of clubs. */
  mustOpen: boolean;
  canPass: boolean;
  log: string;
  options: BombOptions;
}

export function parseOptions(raw: Options): BombOptions {
  return { wild3: typeof raw.wild3 === 'boolean' ? raw.wild3 : false };
}

/** 3 low ... ace, then 2 highest. */
export const order = (rank: number): number => (rank === 2 ? 15 : rank);
const suitIdx = (s: Suit): number => SUITS.indexOf(s);
export const cardStrength = (c: Card): number => order(c.rank) * 4 + suitIdx(c.suit);

const ALL_RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 2];

/** Highest suit index among the fixed suits plus the `extra` best unused suits (wilds take the best free suits). */
function topSuit(fixed: Suit[], extra: number): number {
  const free = SUITS.map(suitIdx).filter((i) => !fixed.some((s) => suitIdx(s) === i)).sort((a, b) => b - a);
  return Math.max(-1, ...fixed.map(suitIdx), ...free.slice(0, extra));
}

/** Every way these cards can be read as one combo. Without wild 3s there is at most one. */
export function interpret(cards: Card[], wild3: boolean): Combo[] {
  const n = cards.length;
  const wilds = wild3 ? cards.filter((c) => c.rank === 3) : [];
  const fixed = wild3 ? cards.filter((c) => c.rank !== 3) : cards;
  const k = wilds.length;
  const out: Combo[] = [];

  if (n >= 1 && n <= 4 && new Set(fixed.map((c) => c.rank)).size <= 1) {
    const kind: ComboKind = (['single', 'pair', 'triple', 'four'] as const)[n - 1]!;
    const ranks = fixed.length ? [fixed[0]!.rank] : ALL_RANKS;
    for (const r of ranks) {
      out.push({ kind, len: n, key: order(r) * 4 + topSuit(fixed.map((c) => c.suit), k), bomb: n === 4 });
    }
  }

  if (n >= 3) {
    for (const s of SUITS) {
      for (let start = 3; start + n - 1 <= 14; start++) {
        const end = start + n - 1;
        if (fixed.every((c) => c.suit === s && c.rank >= start && c.rank <= end)) {
          out.push({ kind: 'straight', len: n, key: end * 4 + suitIdx(s), bomb: false });
        }
      }
    }
  }

  if (n >= 6 && n % 2 === 0) {
    const m = n / 2;
    for (let start = 3; start + m - 1 <= 14; start++) {
      const end = start + m - 1;
      const inRange = fixed.every((c) => c.rank >= start && c.rank <= end);
      const perRank = (r: number) => fixed.filter((c) => c.rank === r);
      if (inRange && Array.from({ length: m }, (_, i) => perRank(start + i).length).every((x) => x <= 2)) {
        const top = perRank(end);
        out.push({ kind: 'pairRun', len: n, key: end * 4 + topSuit(top.map((c) => c.suit), 2 - top.length), bomb: true });
      }
    }
  }
  return out;
}

/** Any bomb beats anything, including another bomb. Otherwise same kind and length, higher top card. */
export function beats(play: Combo, table: Combo | null): boolean {
  if (play.bomb) return true;
  if (!table) return true;
  if (table.bomb) return false;
  return play.kind === table.kind && play.len === table.len && play.key > table.key;
}

function init(players: Player[], rawOptions: Options): BombState {
  const options = parseOptions(rawOptions);
  const seed = typeof rawOptions.seed === 'number' ? rawOptions.seed : undefined;
  const deck = shuffle(makeDeck(), makeRng(seed));
  const bp: BPlayer[] = players.map((p) => ({ id: p.id, name: p.name, hand: [] }));
  deck.forEach((c, i) => bp[i % bp.length]!.hand.push(c));
  for (const p of bp) p.hand.sort((a, b) => cardStrength(a) - cardStrength(b));
  const first = Math.max(0, bp.findIndex((p) => p.hand.some((c) => c.id === '3C')));
  return {
    players: bp,
    table: null,
    lastBy: null,
    passes: 0,
    turn: first,
    started: false,
    finished: [],
    options,
    log: `${bp[first]!.name} has the 3 of clubs and opens.`,
    over: false,
  };
}

const active = (s: BombState) => s.players.filter((p) => !s.finished.includes(p.id));

function nextActive(s: BombState, from: number): number {
  for (let i = 1; i <= s.players.length; i++) {
    const j = (from + i) % s.players.length;
    if (!s.finished.includes(s.players[j]!.id)) return j;
  }
  return from;
}

function describe(c: Combo): string {
  switch (c.kind) {
    case 'single': return 'a single';
    case 'pair': return 'a pair';
    case 'triple': return 'a triple';
    case 'straight': return `a straight of ${c.len}`;
    case 'four': return 'a BOMB (four of a kind)';
    case 'pairRun': return `a BOMB (${c.len / 2} pairs in a row)`;
  }
}

function reduce(s: BombState, action: BombAction, playerId: string): ReduceResult<BombState> {
  if (s.over) return { error: 'Game is over.' };
  const idx = s.players.findIndex((p) => p.id === playerId);
  if (idx < 0) return { error: 'You are not in this game.' };
  const me = s.players[idx]!;
  if (s.finished.includes(playerId)) return { error: 'You are already out.' };
  const myTurn = s.turn === idx;

  if (action.type === 'pass') {
    if (!myTurn) return { error: 'Not your turn.' };
    if (!s.table) return { error: 'You lead, so you cannot pass.' };
    const passes = s.passes + 1;
    const next: BombState = { ...s, passes, log: `${me.name} passed.` };
    const others = active(s).filter((p) => p.id !== s.lastBy).length;
    if (passes >= others) {
      const lead = s.players.findIndex((p) => p.id === s.lastBy);
      return { state: { ...next, table: null, passes: 0, turn: lead, log: `${me.name} passed. ${s.players[lead]!.name} leads.` } };
    }
    return { state: { ...next, turn: nextActive(s, idx) } };
  }

  if (action.type !== 'play') return { error: 'Unknown action.' };
  const ids = action.cardIds;
  if (!Array.isArray(ids) || ids.length === 0 || new Set(ids).size !== ids.length) return { error: 'Pick some cards.' };
  const cards = ids.map((id) => me.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) return { error: 'You do not hold those cards.' };
  const played = cards as Card[];

  if (!s.started) {
    if (!myTurn) return { error: 'Not your turn.' };
    if (!ids.includes('3C')) return { error: 'The first play must include the 3 of clubs.' };
  }

  const goesOut = played.length === me.hand.length;
  const legal = interpret(played, s.options.wild3).filter((c) => beats(c, s.table));
  if (legal.length === 0) return { error: s.table ? 'That does not beat the table.' : 'That is not a valid combination.' };
  if (!myTurn && !legal.some((c) => c.bomb)) return { error: 'Not your turn. Only a bomb can be played out of turn.' };
  const usable = legal.filter((c) => (myTurn || c.bomb) && !(goesOut && c.bomb));
  if (usable.length === 0) return { error: "You can't go out on a bomb." };
  // Prefer a non-bomb reading, then the weakest.
  const combo = usable.sort((a, b) => Number(a.bomb) - Number(b.bomb) || a.key - b.key)[0]!;

  const players = s.players.map((p, i) => (i === idx ? { ...p, hand: p.hand.filter((c) => !ids.includes(c.id)) } : p));
  let next: BombState = {
    ...s,
    players,
    table: { ...combo, cards: played.slice().sort((a, b) => cardStrength(a) - cardStrength(b)), by: playerId },
    lastBy: playerId,
    passes: 0,
    started: true,
    log: `${me.name} played ${describe(combo)}${combo.bomb && !myTurn ? ' out of turn' : ''}.`,
  };

  if (goesOut) {
    next = { ...next, finished: [...s.finished, playerId], table: null, lastBy: null };
    next.turn = nextActive(next, idx);
    next.log = `${me.name} is out (place ${next.finished.length}).`;
  } else {
    next.turn = nextActive(next, idx);
  }

  if (active(next).length <= 1) {
    const rest = active(next).map((p) => p.id);
    next = { ...next, finished: [...next.finished, ...rest], table: null, over: true, log: next.log + ' Game over.' };
  }
  return { state: next };
}

function view(s: BombState, playerId: string): BombView {
  const me = s.players.find((p) => p.id === playerId);
  const turnId = s.over ? null : s.players[s.turn]!.id;
  return {
    meId: playerId,
    hand: me ? me.hand : [],
    players: s.players.map((p) => ({ id: p.id, name: p.name, handCount: p.hand.length, finished: s.finished.includes(p.id) })),
    table: s.table,
    turnId,
    finished: s.finished,
    over: s.over,
    mustOpen: !s.started,
    canPass: turnId === playerId && s.table !== null,
    log: s.log,
    options: s.options,
  };
}

export const bomb: GameModule<BombState, BombAction, BombView> = {
  id: 'bomb',
  name: 'Bomb',
  minPlayers: 2,
  maxPlayers: 5,
  options: optionSchema,
  init,
  reduce,
  view,
  isOver: (s) => s.over,
  turnOf: (s) => (s.over ? null : s.players[s.turn]!.id),
  autoMove: (s, id) => {
    if (s.table) return { type: 'pass' };
    const me = s.players.find((p) => p.id === id);
    if (!me || me.hand.length === 0) return null;
    // Leading: play the lowest single (the 3 of clubs if the game has not started).
    return { type: 'play', cardIds: [s.started ? me.hand[0]!.id : '3C'] };
  },
};
