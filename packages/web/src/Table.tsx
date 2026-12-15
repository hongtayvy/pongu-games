import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { RoomState } from '@pongu/shared';
import { boards } from './games';
import { ErrorBoundary } from './ErrorBoundary';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? `http://${window.location.hostname}:4000`;

/** Read-only shared screen for a TV or laptop: the public table, never anyone's hand. */
export function Table({ code }: { code: string }) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [view, setView] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const socket = io(SERVER_URL);
    const watch = () =>
      socket.emit('watch-room', { code }, (res: { ok: boolean; error?: string }) => setError(res?.ok ? null : res?.error ?? 'Could not watch that room.'));
    socket.on('connect', watch);
    socket.on('room', (r: RoomState) => {
      setRoom(r);
      if (r.phase === 'lobby') setView(null);
    });
    socket.on('game-view', setView);
    return () => {
      socket.disconnect();
    };
  }, [code]);

  const Board = room?.gameId ? boards[room.gameId] : undefined;
  return (
    <main className="app table tablemode">
      <header className="bar">
        <span className="roomcode">{code}</span>
        <span className="muted">Join at this site with the code</span>
      </header>
      {error && <p className="muted">{error}</p>}
      {room && room.phase === 'lobby' && (
        <section className="stack">
          <div className="bigcode">{room.code}</div>
          <ul className="list">
            {room.players.map((p) => (
              <li key={p.id} className={p.connected ? '' : 'off'}>
                {p.name}
                {p.isHost && <span className="tag">host</span>}
              </li>
            ))}
          </ul>
          <p className="muted">Waiting for the host to start…</p>
        </section>
      )}
      {room && room.phase !== 'lobby' && Board && view && (
        <ErrorBoundary resetKey={JSON.stringify(view).length + ':' + room.gameId}>
          <Board view={view} send={() => {}} />
        </ErrorBoundary>
      )}
    </main>
  );
}
