import { useEffect, useRef, useState } from 'react';
import type { FlipCupView } from './shared-ui';

const NOTE = { upright: 'Upright!', short: 'Too soft', over: 'Too hard' } as const;

export function FlipCupBoard({ view: v, send }: { view: FlipCupView; send: (action: unknown) => void }) {
  const [power, setPower] = useState(0);
  const [charging, setCharging] = useState(false);
  const t0 = useRef(0);
  const raf = useRef(0);
  const me = v.players.find((p) => p.id === v.meId);
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';
  const live = v.phase === 'flick' && !v.over && !!me;

  // Same on phone and laptop: hold to charge (the bar sweeps up and down), release to flick.
  const tick = () => {
    const x = ((performance.now() - t0.current) % 1600) / 800; // 0..2
    setPower(x <= 1 ? x : 2 - x);
    raf.current = requestAnimationFrame(tick);
  };
  const press = () => {
    if (!live) return;
    t0.current = performance.now();
    setCharging(true);
    raf.current = requestAnimationFrame(tick);
  };
  const release = () => {
    if (!charging) return;
    cancelAnimationFrame(raf.current);
    setCharging(false);
    send({ type: 'flick', power });
    setPower(0);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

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

      <div className="flickpad">
        <div className={`cup${me?.last === 'upright' ? ' up' : me?.last === 'over' ? ' over' : me?.last === 'short' ? ' short' : ''}`} />
        <div className="meter"><div className="fill" style={{ width: `${Math.round(power * 100)}%` }} /></div>
        <button
          className="primary bigbtn"
          disabled={!live}
          onPointerDown={press}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          onContextMenu={(e) => e.preventDefault()}
        >
          {charging ? 'Release!' : 'Hold to charge'}
        </button>
      </div>

      <p className="log">{v.log}</p>
      {v.phase === 'done' && !v.over && (
        <button className="primary controls" onClick={() => send({ type: 'next' })}>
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
