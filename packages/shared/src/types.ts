export interface Player {
  id: string;
  name: string;
}

export type OptionValue = boolean | number | string;
export type Options = Record<string, OptionValue>;

export type OptionDef =
  | { type: 'boolean'; label: string; default: boolean }
  | { type: 'number'; label: string; default: number; min: number; max: number };

export type OptionSchema = Record<string, OptionDef>;

export type ReduceResult<S> = { state: S } | { error: string };

/** Every game is a pure module. The server calls reduce, then sends each player only their own view. */
export interface GameModule<S = unknown, A = unknown, V = unknown> {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  options?: OptionSchema;
  init(players: Player[], options: Options): S;
  reduce(state: S, action: A, playerId: string): ReduceResult<S>;
  view(state: S, playerId: string): V;
  isOver(state: S): boolean;
}

export interface GameInfo {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  options: OptionSchema;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
}

/** Public room state, same for everyone. */
export interface RoomState {
  code: string;
  players: LobbyPlayer[];
  hostId: string;
  phase: 'lobby' | 'playing' | 'over';
  gameId: string | null;
  options: Options;
}

export interface Session {
  code: string;
  playerId: string;
  token: string;
}

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };
