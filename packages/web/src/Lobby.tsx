import { useEffect, useState } from 'react';
import type { Options } from '@pongu/shared';
import { useRoom } from './room';

export function Lobby() {
  const { room, games, session, selectGame, start, leave } = useRoom();
  const isHost = !!room && room.hostId === session?.playerId;
  const [opts, setOpts] = useState<Options>({});
  const game = games.find((g) => g.id === room?.gameId);

  // Host edits go to the server; everyone else sees the stored options.
  const shown = { ...(game ? Object.fromEntries(Object.entries(game.options).map(([k, d]) => [k, d.default])) : {}), ...room?.options, ...opts };
  useEffect(() => setOpts({}), [room?.gameId]);

  if (!room) return null;
  const pick = (gameId: string) => selectGame(gameId, {}, { turnSeconds: room?.turnSeconds ?? 0, voice: room?.voice ?? false });
  const toggle = (key: string, value: boolean | number) => {
    const next = { ...shown, [key]: value };
    setOpts(next);
    if (game) selectGame(game.id, next, { turnSeconds: room?.turnSeconds ?? 0, voice: room?.voice ?? false });
  };
  const setting = (patch: { turnSeconds?: number; voice?: boolean }) => game && selectGame(game.id, shown, patch);
  const tableUrl = `${window.location.origin}${window.location.pathname}?table=${room.code}`;

  return (
    <section className="stack">
      <header className="bar">
        <span className="muted">Room code</span>
        <button className="link" onClick={leave}>
          Leave
        </button>
      </header>
      <div className="bigcode">{room.code}</div>

      <h2>Players ({room.players.length})</h2>
      <ul className="list">
        {room.players.map((p) => (
          <li key={p.id} className={p.connected ? '' : 'off'}>
            {p.name}
            {p.isHost && <span className="tag">host</span>}
            {p.id === session?.playerId && <span className="tag">you</span>}
            {!p.connected && <span className="tag">away</span>}
          </li>
        ))}
      </ul>

      <h2>Game</h2>
      <div className="choices">
        {games.map((g) => (
          <button
            key={g.id}
            className={g.id === room.gameId ? 'chosen' : ''}
            disabled={!isHost}
            onClick={() => pick(g.id)}
          >
            {g.name}
            <small>
              {g.minPlayers}-{g.maxPlayers} players
            </small>
          </button>
        ))}
      </div>

      {game && Object.keys(game.options).length > 0 && (
        <div className="stack">
          <h2>Rules</h2>
          {Object.entries(game.options).map(([key, def]) =>
            def.type === 'boolean' ? (
              <label key={key} className="toggle">
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={!!shown[key]}
                  onChange={(e) => toggle(key, e.target.checked)}
                />
                {def.label}
              </label>
            ) : (
              <label key={key} className="toggle">
                {def.label}
                <input
                  type="number"
                  disabled={!isHost}
                  min={def.min}
                  max={def.max}
                  value={Number(shown[key])}
                  onChange={(e) => toggle(key, Number(e.target.value))}
                />
              </label>
            ),
          )}
        </div>
      )}

      {game && (
        <div className="stack">
          <h2>Room</h2>
          <label className="toggle">
            Turn timer
            <select disabled={!isHost} value={room.turnSeconds} onChange={(e) => setting({ turnSeconds: Number(e.target.value) })}>
              <option value={0}>Off</option>
              <option value={30}>30 s</option>
              <option value={60}>60 s</option>
              <option value={90}>90 s</option>
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" disabled={!isHost} checked={room.voice} onChange={(e) => setting({ voice: e.target.checked })} />
            Voice chat
          </label>
        </div>
      )}
      <p className="muted">
        Table screen for a TV or laptop: open <a href={tableUrl} target="_blank" rel="noreferrer">{tableUrl}</a>
      </p>

      {isHost ? (
        <button className="primary" disabled={!game || room.players.length < game.minPlayers} onClick={start}>
          {!game ? 'Pick a game' : room.players.length < game.minPlayers ? `Need ${game.minPlayers} players` : 'Start'}
        </button>
      ) : (
        <p className="muted">Waiting for the host to start…</p>
      )}
    </section>
  );
}
