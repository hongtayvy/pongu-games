import { useState } from 'react';
import { FINISH, SUITS_UI, rankLabel, type HorseView, type Suit } from './shared-ui';

export function HorseBoard({ view: v, send }: { view: HorseView; send: (action: unknown) => void }) {
  const [suit, setSuit] = useState<Suit | null>(null);
  const [text, setText] = useState('');
  const mine = v.bets[v.meId];
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? '';

  return (
    <div className="stack">
      <p className="muted">
        Race {v.race} of {v.races}
      </p>

      <div className="lanes">
        {SUITS_UI.map((s, i) => (
          <div key={s.suit} className={`lane${v.winnerSuit === s.suit ? ' win' : ''}`}>
            <span className={`lanelabel${s.red ? ' red' : ''}`}>{s.symbol}</span>
            <div className="track">
              {Array.from({ length: FINISH + 1 }, (_, k) => (
                <div key={k} className={`cell${k === FINISH ? ' finish' : ''}`}>
                  {v.pos[i] === k ? <span className={`king${s.red ? ' red' : ''}`}>K</span> : null}
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="lane">
          <span className="lanelabel muted">track</span>
          <div className="track">
            <div className="cell" />
            {v.track.map((c, k) => (
              <div key={k} className="cell">
                {c ? <b className={c.suit === 'D' || c.suit === 'H' ? 'red' : ''}>{rankLabel(c.rank)}{SUITS_UI.find((x) => x.suit === c.suit)!.symbol}</b> : '?'}
              </div>
            ))}
            <div className="cell" />
          </div>
        </div>
      </div>

      <p className="log">{v.log}</p>

      {v.phase === 'bet' && (
        <div className="stack controls">
          {mine ? (
            <p className="muted">
              Your bet: {SUITS_UI.find((x) => x.suit === mine.suit)!.symbol} {mine.text}. Waiting for the others
              ({v.players.filter((p) => p.hasBet).length}/{v.players.length}).
            </p>
          ) : (
            <>
              <div className="row">
                {SUITS_UI.map((s) => (
                  <button key={s.suit} className={`suitbtn${s.red ? ' red' : ''}${suit === s.suit ? ' chosen' : ''}`} onClick={() => setSuit(s.suit)}>
                    {s.symbol}
                  </button>
                ))}
              </div>
              <input placeholder="What are you betting? (optional)" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="primary" disabled={!suit} onClick={() => suit && send({ type: 'bet', suit, text })}>
                Place bet
              </button>
            </>
          )}
        </div>
      )}

      {v.phase === 'race' && (
        <button className="primary bigbtn controls" onClick={() => send({ type: 'flip' })}>
          Flip next card ({v.deckSize} left)
        </button>
      )}

      {v.phase !== 'bet' && (
        <ul className="list">
          {v.players.map((p) => {
            const b = v.bets[p.id];
            const won = v.winners.includes(p.id);
            return (
              <li key={p.id}>
                <span>
                  {p.name}: {b ? SUITS_UI.find((x) => x.suit === b.suit)!.symbol : '-'} {b?.text}
                </span>
                <span className="tag">{p.score}{won ? ' +1' : ''}</span>
              </li>
            );
          })}
        </ul>
      )}

      {v.phase === 'done' && !v.over && (
        <button className="primary controls" onClick={() => send({ type: 'next' })}>
          Next race
        </button>
      )}
      {v.over && (
        <div className="result">
          <h2>Final scores</h2>
          <ol>
            {[...v.players].sort((a, b) => b.score - a.score).map((p) => (
              <li key={p.id}>
                {name(p.id)}: {p.score}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
