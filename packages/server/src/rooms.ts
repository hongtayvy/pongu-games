import { randomUUID } from 'node:crypto';
import { games, type GameModule, type LobbyPlayer, type Options, type RoomState, type Session } from '@pongu/shared';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const IDLE_MS = 2 * 60 * 60 * 1000;

interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  connected: boolean;
}

interface Room {
  code: string;
  players: RoomPlayer[];
  hostId: string;
  phase: 'lobby' | 'playing' | 'over';
  gameId: string | null;
  options: Options;
  state: unknown;
  lastActivity: number;
  turnSeconds: number;
  voice: boolean;
  /** Who the running turn clock is for, and when it runs out. */
  clockFor: string | null;
  deadline: number;
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const cleanName = (name: unknown) => String(name ?? '').trim().slice(0, 20);
export const normalizeCode = (code: unknown) => String(code ?? '').trim().toUpperCase();

export class RoomManager {
  private rooms = new Map<string, Room>();

  constructor(private now: () => number = Date.now, private rand: () => number = Math.random) {}

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += CODE_ALPHABET[Math.floor(this.rand() * CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  private touch(r: Room) {
    r.lastActivity = this.now();
  }

  create(name: unknown): Result<{ session: Session }> {
    const n = cleanName(name);
    if (!n) return fail('Enter a name.');
    const code = this.newCode();
    const host: RoomPlayer = { id: randomUUID(), token: randomUUID(), name: n, connected: true };
    const room: Room = {
      code,
      players: [host],
      hostId: host.id,
      phase: 'lobby',
      gameId: null,
      options: {},
      state: null,
      lastActivity: this.now(),
      turnSeconds: 0,
      voice: false,
      clockFor: null,
      deadline: 0,
    };
    this.rooms.set(code, room);
    return { ok: true, session: { code, playerId: host.id, token: host.token } };
  }

  /** First join (name) or rejoin (token of a known player). */
  join(codeIn: unknown, name: unknown, token?: unknown): Result<{ session: Session }> {
    const room = this.rooms.get(normalizeCode(codeIn));
    if (!room) return fail('No room with that code.');
    if (typeof token === 'string' && token) {
      const p = room.players.find((x) => x.token === token);
      if (p) {
        p.connected = true;
        this.touch(room);
        return { ok: true, session: { code: room.code, playerId: p.id, token: p.token } };
      }
    }
    if (room.phase !== 'lobby') return fail('Game already started.');
    const n = cleanName(name);
    if (!n) return fail('Enter a name.');
    if (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) return fail('That name is taken.');
    const max = room.gameId ? games[room.gameId]!.maxPlayers : 8;
    if (room.players.length >= max) return fail('Room is full.');
    const p: RoomPlayer = { id: randomUUID(), token: randomUUID(), name: n, connected: true };
    room.players.push(p);
    this.touch(room);
    return { ok: true, session: { code: room.code, playerId: p.id, token: p.token } };
  }

  /** Validate a token for a socket that wants to (re)attach. */
  authenticate(code: string, token: string): { room: Room; player: RoomPlayer } | null {
    const room = this.rooms.get(normalizeCode(code));
    const player = room?.players.find((p) => p.token === token);
    return room && player ? { room, player } : null;
  }

  disconnect(code: string, playerId: string): void {
    const room = this.rooms.get(code);
    const p = room?.players.find((x) => x.id === playerId);
    if (!room || !p) return;
    p.connected = false;
    if (room.hostId === p.id) {
      const next = room.players.find((x) => x.connected);
      if (next) room.hostId = next.id;
    }
    this.touch(room);
  }

  leave(code: string, playerId: string): void {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'lobby') return this.disconnect(code, playerId);
    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) return void this.rooms.delete(code);
    if (room.hostId === playerId) room.hostId = (room.players.find((p) => p.connected) ?? room.players[0]!).id;
  }

  private hostRoom(code: string, playerId: string): Room | string {
    const room = this.rooms.get(code);
    if (!room) return 'No such room.';
    if (room.hostId !== playerId) return 'Only the host can do that.';
    return room;
  }

  selectGame(code: string, playerId: string, gameId: string, options: Options = {}, settings: { turnSeconds?: unknown; voice?: unknown } = {}): Result {
    const r = this.hostRoom(code, playerId);
    if (typeof r === 'string') return fail(r);
    if (r.phase !== 'lobby') return fail('Game already started.');
    const g = games[gameId];
    if (!g) return fail('Unknown game.');
    r.gameId = gameId;
    r.options = sanitizeOptions(g, options);
    const ts = Number(settings.turnSeconds);
    r.turnSeconds = Number.isFinite(ts) ? Math.min(300, Math.max(0, Math.round(ts))) : r.turnSeconds;
    if (typeof settings.voice === 'boolean') r.voice = settings.voice;
    this.touch(r);
    return { ok: true };
  }

  start(code: string, playerId: string): Result {
    const r = this.hostRoom(code, playerId);
    if (typeof r === 'string') return fail(r);
    if (r.phase !== 'lobby') return fail('Game already started.');
    const g = r.gameId ? games[r.gameId] : undefined;
    if (!g) return fail('Pick a game first.');
    if (r.players.length < g.minPlayers) return fail(`${g.name} needs at least ${g.minPlayers} players.`);
    if (r.players.length > g.maxPlayers) return fail(`${g.name} allows at most ${g.maxPlayers} players.`);
    r.state = g.init(r.players.map((p) => ({ id: p.id, name: p.name })), r.options);
    r.phase = g.isOver(r.state) ? 'over' : 'playing';
    r.clockFor = null;
    this.touch(r);
    return { ok: true };
  }

  action(code: string, playerId: string, action: unknown): Result {
    const r = this.rooms.get(code);
    if (!r || r.phase !== 'playing' || !r.gameId) return fail('No game in progress.');
    const g = games[r.gameId]!;
    const res = g.reduce(r.state, action, playerId);
    if ('error' in res) return fail(res.error);
    r.state = res.state;
    if (g.isOver(r.state)) r.phase = 'over';
    this.touch(r);
    return { ok: true };
  }

  /** Back to the lobby after a game. */
  backToLobby(code: string, playerId: string): Result {
    const r = this.hostRoom(code, playerId);
    if (typeof r === 'string') return fail(r);
    if (r.phase === 'playing') return fail('Game in progress.');
    r.phase = 'lobby';
    r.state = null;
    r.clockFor = null;
    this.touch(r);
    return { ok: true };
  }

  roomState(code: string): RoomState | null {
    const r = this.rooms.get(code);
    if (!r) return null;
    const players: LobbyPlayer[] = r.players.map((p) => ({
      id: p.id,
      name: p.name,
      connected: p.connected,
      isHost: p.id === r.hostId,
    }));
    this.syncClock(r);
    return {
      code: r.code,
      players,
      hostId: r.hostId,
      phase: r.phase,
      gameId: r.gameId,
      options: r.options,
      turnSeconds: r.turnSeconds,
      turnMsLeft: r.clockFor ? Math.max(0, r.deadline - this.now()) : null,
      voice: r.voice,
    };
  }

  /** Start or reset the turn clock whenever the player on turn changes. */
  private syncClock(r: Room): void {
    const g = r.gameId ? games[r.gameId] : undefined;
    const cur = r.phase === 'playing' && r.turnSeconds > 0 && g?.turnOf ? g.turnOf(r.state) : null;
    if (!cur) {
      r.clockFor = null;
    } else if (cur !== r.clockFor) {
      r.clockFor = cur;
      r.deadline = this.now() + r.turnSeconds * 1000;
    }
  }

  /** Make a move for any player who ran out the clock. Returns the rooms that changed. */
  tick(): string[] {
    const changed: string[] = [];
    for (const r of this.rooms.values()) {
      this.syncClock(r);
      if (!r.clockFor || this.now() < r.deadline) continue;
      const g = games[r.gameId!]!;
      const move = g.autoMove?.(r.state, r.clockFor);
      const res = move ? g.reduce(r.state, move, r.clockFor) : null;
      if (res && !('error' in res)) {
        r.state = res.state;
        if (g.isOver(r.state)) r.phase = 'over';
      }
      r.clockFor = null; // a fresh clock starts for whoever is up next (or the same player again)
      this.syncClock(r);
      changed.push(r.code);
    }
    return changed;
  }

  /** What the shared table screen sees: the view of someone who is not in the game. */
  tableView(code: string): unknown {
    const r = this.rooms.get(code);
    if (!r || !r.gameId || r.state === null) return null;
    return games[r.gameId]!.view(r.state, '');
  }

  exists(code: string): boolean {
    return this.rooms.has(code);
  }

  /** Each player's own view of the running game, keyed by player id. */
  views(code: string): Map<string, unknown> | null {
    const r = this.rooms.get(code);
    if (!r || !r.gameId || r.state === null) return null;
    const g = games[r.gameId]!;
    return new Map(r.players.map((p) => [p.id, g.view(r.state, p.id)]));
  }

  /** Drop rooms idle past IDLE_MS. Returns the codes removed. */
  sweep(): string[] {
    const removed: string[] = [];
    for (const [code, r] of this.rooms) {
      if (this.now() - r.lastActivity > IDLE_MS) {
        this.rooms.delete(code);
        removed.push(code);
      }
    }
    return removed;
  }

  size(): number {
    return this.rooms.size;
  }
}

function sanitizeOptions(g: GameModule<any, any, any>, input: Options): Options {
  const out: Options = {};
  for (const [key, def] of Object.entries(g.options ?? {})) {
    const v = input?.[key];
    if (def.type === 'boolean') out[key] = typeof v === 'boolean' ? v : def.default;
    else out[key] = typeof v === 'number' ? Math.min(def.max, Math.max(def.min, Math.round(v))) : def.default;
  }
  return out;
}
