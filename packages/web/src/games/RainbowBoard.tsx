import { useState } from 'react';
import { rankLabel, SUITS_UI, type Card, type Guess, type RainbowView } from './shared-ui';

const GUESSES: { guess: Guess; label: string; hint: string }[] = [
  { guess: 'red', label: 'Red', hint: '2 cards, both red' },
  { guess: 'black', label: 'Black', hint: '2 cards, both black' },
  { guess: 'purple', label: 'Purple', hint: '2 cards, one of each' },
  { guess: 'rainbow', label: 'Rainbow', hint: '4 cards, 2 red 2 black' },
  { guess: 'double', label: 'Double rainbow', hint: '8 cards, 4 red 4 black' },
];

function Mini({ card }: { card: Card }) {
  const s = SUITS_UI.find((x) => x.suit === card.suit)!;
  return (
    <div className={`card small${s.red ? ' red' : ''}`}>
      <b>{rankLabel(card.rank)}</b>
      <span>{s.symbol}</span>
    </div>
  );
}

export function RainbowBoard({ view: v, send }: { view: RainbowView; send: (action: unknown) => void }) {
  const [mid, setMid] = useState<number | null>(null);
  const myTurn = v.turnId === v.meId;
  const iPick = v.pending === v.meId;
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';

  return (
    <div className="stack">
      <ul className="list">
        {v.players.map((p) => (
          <li key={p.id} className={p.id === v.turnId ? 'turn' : ''}>
            <span>{p.name}{p.id === v.meId ? ' (you)' : ''}</span>
            <span className="tag">{p.points > 0 ? '+' : ''}{p.points} pts</span>
          </li>
        ))}
      </ul>

      <div className="row">
        {v.middle.map((m, i) => (
          <button
            key={i}
            className={`mid${m.sideways ? ' sideways' : ''}${mid === i ? ' sel' : ''}`}
            disabled={!iPick || !!m.card}
            onClick={() => setMid(i)}
            aria-label={m.card ? 'Flipped middle card' : 'Face-down middle card'}
          >
            {m.card ? <Mini card={m.card} /> : '?'}
          </button>
        ))}
      </div>
      <p className="muted">Middle cards: sideways ones count double. A wrong guess costs one point per card in the pile.</p>

      <div className="table">
        <div className="pilebox">
          <div className="row wrap">{v.lastFlip.map((c) => <Mini key={c.id} card={c} />)}</div>
          <div className="muted">Pile {v.pileSize} · deck {v.deckSize} · discard {v.discardSize}</div>
        </div>
      </div>

      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.winners.includes(v.meId) ? 'You have the most points!' : `${v.winners.map(name).join(' & ')} win${v.winners.length === 1 ? 's' : ''}.`}</h2>
        </div>
      ) : iPick ? (
        <div className="stack controls">
          <p className="turnline mine">Pick a face-down middle card to gain its points</p>
          <button className="primary" disabled={mid === null} onClick={() => { send({ type: 'middle', index: mid }); setMid(null); }}>
            Flip it
          </button>
        </div>
      ) : (
        <>
          <p className={`turnline${myTurn ? ' mine' : ''}`}>{myTurn ? 'Your guess' : `${name(v.turnId)}'s guess`}</p>
          <div className="choices">
            {GUESSES.map((g) => (
              <button key={g.guess} disabled={!myTurn} onClick={() => send({ type: 'guess', guess: g.guess })}>
                {g.label} <small>{g.hint}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
