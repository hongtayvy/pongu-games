import { useEffect, useState } from 'react';
import { adjacent, rankLabel, type Card, type SpeedView } from '@pongu/shared';

const SYMBOL: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };

function CardFace({ card, selected, onClick }: { card: Card; selected?: boolean; onClick?: () => void }) {
  const red = card.suit === 'D' || card.suit === 'H';
  return (
    <button className={`card${red ? ' red' : ''}${selected ? ' sel' : ''}`} onClick={onClick} disabled={!onClick}>
      <b>{rankLabel(card.rank)}</b>
      <span>{SYMBOL[card.suit]}</span>
    </button>
  );
}

export function SpeedBoard({ view: v, send }: { view: SpeedView; send: (action: unknown) => void }) {
  const [picked, setPicked] = useState<string | null>(null);

  // Cards leave your hand when played; drop a stale selection.
  useEffect(() => {
    if (picked && !v.hand.some((c) => c.id === picked)) setPicked(null);
  }, [v.hand, picked]);

  const card = v.hand.find((c) => c.id === picked) ?? null;
  const name = (id: string | null) => (id === v.meId ? 'You' : v.opponent.name);

  return (
    <div className="stack">
      <div className={`opp${v.opponent.stuck ? ' turn' : ''}`}>
        <div className="oppname">{v.opponent.name}</div>
        <div className="muted">
          {v.opponent.handCount} in hand, {v.opponent.drawCount} to draw{v.opponent.stuck ? ' · stuck' : ''}
        </div>
      </div>

      <div className="table">
        {v.piles.map((p, i) => {
          const fits = !!card && !!p.top && adjacent(card.rank, p.top.rank);
          return (
            <div key={i} className="pilebox">
              {p.top ? (
                <CardFace card={p.top} selected={fits} onClick={card && !v.over ? () => { send({ type: 'play', cardId: card.id, pile: i }); setPicked(null); } : undefined} />
              ) : (
                <div className="card empty">empty</div>
              )}
              <div className="muted">{p.size}</div>
            </div>
          );
        })}
      </div>

      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.winner === v.meId ? 'You win!' : `${name(v.winner)} wins.`}</h2>
        </div>
      ) : (
        <p className="muted">
          Cards left: {v.meId ? 'you' : v.meName} {v.left.me}, {v.opponent.name} {v.left.opponent}
          {v.target > 0 ? ` (first to ${v.target} wins)` : ''}
        </p>
      )}

      {!v.over && (
        <div className="mine-area">
          <div className="row wrap">
            {v.hand.map((c) => (
              <CardFace key={c.id} card={c} selected={picked === c.id} onClick={() => setPicked(picked === c.id ? null : c.id)} />
            ))}
          </div>
          <p className="muted">Tap a card, then a pile. Draw pile: {v.drawCount}</p>
          <button className="primary bigbtn" disabled={v.meStuck || !v.noPlay} onClick={() => send({ type: 'stuck' })}>
            {v.meStuck ? 'Waiting for the other player…' : 'Stuck'}
          </button>
        </div>
      )}
    </div>
  );
}
