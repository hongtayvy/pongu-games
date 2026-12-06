import type { GameInfo, GameModule } from '../types';
import { shampoo } from './shampoo';
import { bomb } from './bomb';
import { ers } from './ers';
import { speed, superSpeed } from './speed';

// Adding a game: new folder under games/, then one line here.
const modules: GameModule<any, any, any>[] = [shampoo, bomb, ers, speed, superSpeed];

export const games: Record<string, GameModule<any, any, any>> = Object.fromEntries(modules.map((m) => [m.id, m]));

export function gameInfos(): GameInfo[] {
  return modules.map((m) => ({
    id: m.id,
    name: m.name,
    minPlayers: m.minPlayers,
    maxPlayers: m.maxPlayers,
    options: m.options ?? {},
  }));
}
