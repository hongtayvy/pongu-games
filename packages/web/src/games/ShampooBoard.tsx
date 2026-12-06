import { useEffect, useState } from 'react';
import { canPlayRank, rankLabel, type Card, type ShampooView } from '@pongu/shared';

const SYMBOL: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };

function CardFace({ card, selected, dim, small, onClick }: { card: Card; selected?: boolean; dim?: boolean; small?: boolean; onClick?: () => void }) {
  const red = card.suit === 'D' || card.suit === 'H';
  return (
    <button
      className={`card${red ? ' red' : ''}${selected ? ' sel' : ''}${dim ? ' dim' : ''}${small ? ' small' : ''}`}
      onClick={onClick}
      disabled={!onClick}
    >
      <b>{rankLabel(card.rank)}</b>
      <span>{SYMBOL[card.suit]}</span>
    </button>
  );
}

const Back = ({ small, onClick }: { small?: boolean; onClick?: () => void }) => (
  <button className={`card back${small ? ' small' : ''}`} onClick={onClick} disabled={!onClick} aria-label="Face-down card" />
);

export function ShampooBoard({ view: v, send }: { view: ShampooView; send: (action: unknown) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const myTurn = v.turnId === v.meId;
  const zoneCards = v.zone === 'hand' ? v.hand : v.zone === 'up' ? v.up : [];
  const pile = v.top ? [v.top] : [];
  const pileCards = pile; // only the top card is public

  // Drop the selection when it stops being valid (turn passed, cards played).
  useEffect(() => {
    setPicked((p) => p.filter((id) => zoneCards.some((c) => c.id === id)));
  }, [v.hand, v.up, v.turnId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pileForRule = v.top ? [v.top] : [];
  const playable = (c: Card) => canPlayRank(c.rank, pileForRule);
  const anyPlayable = zoneCards.some(playable);

  const toggle = (c: Card) => {
    if (!myTurn) return;
    setPicked((p) => {
      const first = zoneCards.find((x) => x.id === p[0]);
      if (p.includes(c.id)) return p.filter((x) => x !== c.id);
      if (first && first.rank === c.rank) return [...p, c.id];
      return [c.id];
    });
  };

  const winnerNames = v.finished.map((id) => v.players.find((p) => p.id === id)?.name ?? '?');
  const loser = v.players.find((p) => p.id === v.loser);

  return (
    <div className="stack">
      <div className="opponents">
        {v.players
          .filter((p) => p.id !== v.meId)
          .map((p) => (
            <div key={p.id} className={`opp${p.id === v.turnId ? ' turn' : ''}${p.finished ? ' done' : ''}`}>
              <div className="oppname">{p.name}</div>
              <div className="muted">{p.finished ? 'out' : `${p.handCount} in hand`}</div>
              <div className="row tiny">
                {p.up.map((c) => (
                  <CardFace key={c.id} card={c} small />
                ))}
                {Array.from({ length: p.downCount }, (_, i) => (
                  <Back key={i} small />
                ))}
              </div>
            </div>
          ))}
      </div>

      <div className="table">
        <div className="pilebox">
          <div className="muted">Deck {v.deckSize}</div>
        </div>
        <div className="pilebox">
          {pileCards.length ? <CardFace card={pileCards[0]!} /> : <div className="card empty">empty</div>}
          <div className="muted">Pile {v.pileSize}</div>
        </div>
      </div>

      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.loser === v.meId ? 'You are the Shampoo.' : `${loser?.name ?? 'Someone'} is the Shampoo.`}</h2>
          <ol>
            {winnerNames.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
            {loser && <li>{loser.name} (last)</li>}
          </ol>
        </div>
      ) : (
        <p className={`turnline${myTurn ? ' mine' : ''}`}>
          {myTurn ? 'Your turn' : `${v.players.find((p) => p.id === v.turnId)?.name ?? ''}'s turn`}
        </p>
      )}

      {v.finished.includes(v.meId) ? (
        <p className="muted">You are out. Nice.</p>
      ) : (
        <div className="mine-area">
          {v.zone === 'down' ? (
            <div className="row">
              {Array.from({ length: v.downCount }, (_, i) => (
                <Back key={i} onClick={myTurn ? () => send({ type: 'playDown', index: i }) : undefined} />
              ))}
            </div>
          ) : (
            <>
              <div className="row wrap">
                {zoneCards.map((c) => (
                  <CardFace
                    key={c.id}
                    card={c}
                    selected={picked.includes(c.id)}
                    dim={!playable(c)}
                    onClick={myTurn ? () => toggle(c) : undefined}
                  />
                ))}
              </div>
              {v.zone === 'hand' && v.up.length > 0 && (
                <div className="row tiny">
                  {v.up.map((c) => (
                    <CardFace key={c.id} card={c} small />
                  ))}
                  {Array.from({ length: v.downCount }, (_, i) => (
                    <Back key={i} small />
                  ))}
                </div>
              )}
              <div className="row">
                <button
                  className="primary"
                  disabled={!myTurn || picked.length === 0}
                  onClick={() => {
                    send({ type: 'play', cardIds: picked });
                    setPicked([]);
                  }}
                >
                  Play{picked.length > 1 ? ` ${picked.length}` : ''}
                </button>
                <button disabled={!myTurn || anyPlayable || v.pileSize === 0} onClick={() => send({ type: 'pickUp' })}>
                  Pick up
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
