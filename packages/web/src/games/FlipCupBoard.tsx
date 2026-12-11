import { useRef } from 'react';
import type { FlipCupView } from './shared-ui';

const NOTE = { upright: 'Upright!', short: 'Too soft', over: 'Too hard' } as const;

export function FlipCupBoard({ view: v, send }: { view: FlipCupView; send: (action: unknown) => void }) {
  const start = useRef<{ y: number; t: number } | null>(null);
  const me = v.players.find((p) => p.id === v.meId);
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';
  const live = v.phase === 'flick' && !v.over;

  // Power = swipe speed upward, about 0 (a nudge) to 1 (a hard flick). No motion sensors.
  const release = (y: number) => {
    const s = start.current;
    start.current = null;
    if (!s || !live) return;
    const dt = Math.max(16, performance.now() - s.t);
    const speed = (s.y - y) / dt; // px per ms, upward is positive
    send({ type: 'flick', power: Math.max(0, Math.min(1, speed / 2.5)) });
  };

  return (
    <div className="stack">
      <p className="muted">
        Round {v.round} of {v.rounds}
      </p>
      <ul className="list">
        {v.players.map((p) => (
          <li key={p.id}>
            <span>{p.name}{p.id === v.meId ? ' (you)' : ''}</span>
            <span className="muted">{p.last ? NOTE[p.last] : ''}</span>
            <span className="tag">{p.flicks} flicks · {p.wins} wins</span>
          </li>
        ))}
      </ul>

      <div
        className={`flickpad${live ? '' : ' off'}`}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          start.current = { y: e.clientY, t: performance.now() };
        }}
        onPointerUp={(e) => release(e.clientY)}
        onPointerCancel={() => (start.current = null)}
      >
        <div className={`cup${me?.last === 'upright' ? ' up' : me?.last === 'over' ? ' over' : me?.last === 'short' ? ' short' : ''}`} />
        <p className="muted">{live ? 'Swipe up on the cup to flick. Soft or hard? Find the sweet spot.' : ''}</p>
      </div>

      <p className="log">{v.log}</p>
      {v.phase === 'done' && !v.over && (
        <button className="primary" onClick={() => send({ type: 'next' })}>
          Next round
        </button>
      )}
      {v.over && (
        <div className="result">
          <h2>{v.winners.includes(v.meId) ? 'You win!' : `${v.winners.map(name).join(' & ')} win${v.winners.length === 1 ? 's' : ''}.`}</h2>
        </div>
      )}
    </div>
  );
}
