export { FINISH, rankLabel } from '@pongu/shared';
export type { HorseView, EightsView, RainbowView, FlipCupView, Guess, Suit, Card } from '@pongu/shared';

export const SUITS_UI = [
  { suit: 'C', symbol: '♣', red: false },
  { suit: 'D', symbol: '♦', red: true },
  { suit: 'H', symbol: '♥', red: true },
  { suit: 'S', symbol: '♠', red: false },
] as const;
