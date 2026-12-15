import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { GameInfo, Options, RoomState, Session } from '@pongu/shared';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? `http://${window.location.hostname}:4000`;
const KEY = 'pongu.session';

const loadSession = (): Session | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};

export interface RoomSettings {
  turnSeconds: number;
  voice: boolean;
}

interface Ctx {
  socket: Socket | null;
  connected: boolean;
  session: Session | null;
  room: RoomState | null;
  view: any;
  games: GameInfo[];
  error: string | null;
  clearError: () => void;
  create: (name: string) => Promise<void>;
  join: (code: string, name: string) => Promise<void>;
  selectGame: (gameId: string, options: Options, settings?: Partial<RoomSettings>) => void;
  start: () => void;
  send: (action: unknown) => void;
  backToLobby: () => void;
  leave: () => void;
}

const RoomCtx = createContext<Ctx | null>(null);
export const useRoom = () => useContext(RoomCtx)!;

export function RoomProvider({ children }: { children: ReactNode }) {
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [session, setSessionState] = useState<Session | null>(loadSession);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [view, setView] = useState<any>(null);
  const [games, setGames] = useState<GameInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const setSession = useCallback((s: Session | null) => {
    setSessionState(s);
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  }, []);

  useEffect(() => {
    const socket = io(SERVER_URL);
    socketRef.current = socket;
    setSocket(socket);
    socket.on('connect', () => {
      setConnected(true);
      const s = loadSession();
      if (s) {
        socket.emit('rejoin', { code: s.code, token: s.token }, (res: any) => {
          if (!res.ok) {
            setSession(null);
            setRoom(null);
            setView(null);
          }
        });
      }
    });
    socket.on('disconnect', () => setConnected(false));
    // The previous game's view must not outlive it: clear it in the lobby, and drop views that belong to another game.
    socket.on('room', (r: RoomState) => {
      setRoom(r);
      if (r.phase === 'lobby') setView(null);
    });
    socket.on('game-view', setView);
    socket.on('games', setGames);
    return () => {
      socket.disconnect();
    };
  }, [setSession]);

  const call = useCallback((event: string, payload: unknown) => {
    return new Promise<any>((resolve) => {
      socketRef.current?.emit(event, payload, (res: any) => {
        if (!res?.ok) setError(res?.error ?? 'Something went wrong.');
        resolve(res);
      });
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      socket,
      connected,
      session,
      room,
      view,
      games,
      error,
      clearError: () => setError(null),
      create: async (name) => {
        const res = await call('create-room', { name });
        if (res.ok) setSession(res.session);
      },
      join: async (code, name) => {
        const res = await call('join-room', { code, name });
        if (res.ok) setSession(res.session);
      },
      selectGame: (gameId, options, settings) => void call('select-game', { gameId, options, ...settings }),
      start: () => void call('start-game', {}),
      send: (action) => void call('action', { action }),
      backToLobby: () => void call('back-to-lobby', {}),
      leave: () => {
        void call('leave-room', {});
        setSession(null);
        setRoom(null);
        setView(null);
      },
    }),
    [socket, connected, session, room, view, games, error, call, setSession],
  );

  return <RoomCtx.Provider value={value}>{children}</RoomCtx.Provider>;
}
