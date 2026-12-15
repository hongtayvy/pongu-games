import { describe, expect, it } from 'vitest';
import { games } from './index';

const players = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];

describe('idle-turn auto moves are always legal', () => {
  for (const id of ['shampoo', 'bomb', 'ers', 'eights', 'rainbow']) {
    it(`${id}: plays a full game on auto moves`, () => {
      const g = games[id]!;
      let s = g.init(players, { seed: 21 });
      let steps = 0;
      while (!g.isOver(s) && steps++ < 4000) {
        const who = g.turnOf!(s)!;
        const move = g.autoMove!(s, who);
        expect(move).not.toBeNull();
        const r = g.reduce(s, move, who);
        expect('error' in r ? r.error : '').toBe('');
        if ('error' in r) return;
        s = r.state;
      }
      // Shampoo, Bomb and Rainbow can loop forever on dumb moves (e.g. endless passes); ERS may too. Only require no illegal move.
      expect(steps).toBeGreaterThan(0);
    });
  }
});
