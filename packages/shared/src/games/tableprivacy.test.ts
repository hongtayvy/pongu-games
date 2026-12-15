import { describe, expect, it } from 'vitest';
import type { Card } from '../cards';
import { games } from './index';

const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];

/** Cards a table screen must not see: hands, draw piles, face-down cards, face-down middle cards, unrevealed track cards. */
function hidden(id: string, s: any): Card[] {
  const out: Card[] = [];
  for (const p of s.players ?? []) out.push(...(p.hand ?? []), ...(p.cards ?? []), ...(p.draw ?? []), ...(p.down ?? []));
  if (id === 'rainbow') out.push(...s.middle.map((m: any) => m.card));
  if (id === 'horse') out.push(...s.track, ...s.deck);
  if (id === 'shampoo' || id === 'rainbow') out.push(...s.deck);
  return out;
}

describe('the table screen never sees a hidden card', () => {
  for (const id of Object.keys(games)) {
    it(id, () => {
      const g = games[id]!;
      const n = Math.max(g.minPlayers, Math.min(3, g.maxPlayers));
      const s = g.init(players.slice(0, n), { seed: 5 });
      const table = JSON.stringify(g.view(s, ''));
      for (const c of hidden(id, s)) expect(table).not.toContain(`"id":"${c.id}"`);
    });
  }
});
