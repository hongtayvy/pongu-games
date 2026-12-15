export type Suit = 'C' | 'D' | 'H' | 'S';

export interface Card {
  /** Unique within a deck, e.g. "14S". */
  id: string;
  /** 2..14, ace = 14. */
  rank: number;
  suit: Suit;
}

export const SUITS: Suit[] = ['C', 'D', 'H', 'S'];

/** One deck, or several: copies after the first get an id suffix so ids stay unique. */
export function makeDeck(decks = 1): Card[] {
  const deck: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (let rank = 2; rank <= 14; rank++) deck.push({ id: d === 0 ? `${rank}${suit}` : `${rank}${suit}-${d + 1}`, rank, suit });
    }
  }
  return deck;
}

/** Decks needed to deal `perPlayer` cards to each of `players` (always at least one). */
export function decksFor(players: number, perPlayer: number): number {
  return Math.max(1, Math.ceil((players * perPlayer) / 52));
}

export type Rng = () => number;

/** Small seedable PRNG (mulberry32). */
export function makeRng(seed?: number): Rng {
  if (seed === undefined) return Math.random;
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function rankLabel(rank: number): string {
  return ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[rank] ?? String(rank);
}
