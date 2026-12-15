import { useState } from 'react';
import { useRoom } from './room';
import { Lobby } from './Lobby';
import { boards } from './games';
import { Voice } from './Voice';
import { TurnClock } from './TurnClock';
import { ErrorBoundary } from './ErrorBoundary';

// Phase 5: these two stay separate sites; the hub only links to them.
const SUPER_FLAWED_URL = import.meta.env.VITE_SUPER_FLAWED_URL ?? 'https://superflawed.com';
const LETTER_DROP_URL = import.meta.env.VITE_LETTER_DROP_URL ?? 'https://letter-drop.com';

export function App() {
  const { session, room, connected, error, clearError } = useRoom();
  return (
    <main className="app">
      {!connected && <div className="banner">Connecting…</div>}
      {error && (
        <button className="toast" onClick={clearError}>
          {error}
        </button>
      )}
      {!session || !room ? <Home /> : room.phase === 'lobby' ? <Lobby /> : <Game />}
      {session && room?.voice && <Voice />}
    </main>
  );
}

function Home() {
  const { create, join } = useRoom();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  return (
    <section className="stack">
      <h1>pongugames</h1>
      <p className="muted">Card games on your phones. Make a room, share the code.</p>
      <input placeholder="Your name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
      <button className="primary" disabled={!name.trim()} onClick={() => void create(name)}>
        Create room
      </button>
      <div className="or">or join one</div>
      <input
        className="code"
        placeholder="CODE"
        value={code}
        maxLength={4}
        autoCapitalize="characters"
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      <button disabled={!name.trim() || code.length !== 4} onClick={() => void join(code, name)}>
        Join
      </button>
      <p className="muted">
        More games: <a href={SUPER_FLAWED_URL} target="_blank" rel="noreferrer">Super Flawed</a> ·{' '}
        <a href={LETTER_DROP_URL} target="_blank" rel="noreferrer">Letter Drop</a>
      </p>
    </section>
  );
}

function Game() {
  const { room, view, send, backToLobby, session, leave } = useRoom();
  if (!room || !room.gameId) return null;
  const Board = boards[room.gameId];
  const isHost = room.hostId === session?.playerId;
  return (
    <section className="stack">
      <header className="bar">
        <span className="roomcode">{room.code}</span>
        <button className="link" onClick={leave}>
          Leave
        </button>
      </header>
      <TurnClock />
      {Board && view ? (
        <ErrorBoundary resetKey={JSON.stringify(view).length + ':' + room.gameId}>
          <Board view={view} send={send} />
        </ErrorBoundary>
      ) : (
        <p className="muted">Waiting for the game…</p>
      )}
      {room.phase === 'over' && (
        <div className="stack">
          {isHost ? (
            <button className="primary" onClick={backToLobby}>
              Back to lobby
            </button>
          ) : (
            <p className="muted">Waiting for the host…</p>
          )}
        </div>
      )}
    </section>
  );
}
