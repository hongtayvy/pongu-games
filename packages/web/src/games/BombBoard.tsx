import { useEffect, useState } from 'react';
import { rankLabel, type BombView, type Card } from '@pongu/shared';

const SYMBOL: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };

function CardFace({ card, selected, small, onClick }: { card: Card; selected?: boolean; small?: boolean; onClick?: () => void }) {
  const red = card.suit === 'D' || card.suit === 'H';
  return (
    <button className={`card${red ? ' red' : ''}${selected ? ' sel' : ''}${small ? ' small' : ''}`} onClick={onClick} disabled={!onClick}>
      <b>{rankLabel(card.rank)}</b>
      <span>{SYMBOL[card.suit]}</span>
    </button>
  );
}

export function BombBoard({ view: v, send }: { view: BombView; send: (action: unknown) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const myTurn = v.turnId === v.meId;
  const out = v.finished.includes(v.meId);

  useEffect(() => {
    setPicked((p) => p.filter((id) => v.hand.some((c) => c.id === id)));
  }, [v.hand]);

  const toggle = (c: Card) => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]));
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';

  return (
    <div className="stack">
      <div className="opponents">
        {v.players
          .filter((p) => p.id !== v.meId)
          .map((p) => (
            <div key={p.id} className={`opp${p.id === v.turnId ? ' turn' : ''}${p.finished ? ' done' : ''}`}>
              <div className="oppname">{p.name}</div>
              <div className="muted">{p.finished ? `out (${v.finished.indexOf(p.id) + 1})` : `${p.handCount} cards`}</div>
            </div>
          ))}
      </div>

      <div className="table">
        <div className="pilebox">
          {v.table ? (
            <>
              <div className="row wrap">
                {v.table.cards.map((c) => (
                  <CardFace key={c.id} card={c} small />
                ))}
              </div>
              <div className="muted">
                {name(v.table.by)}
                {v.table.bomb ? ' · BOMB' : ''}
              </div>
            </>
          ) : (
            <div className="card empty">lead</div>
          )}
        </div>
      </div>

      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.finished[0] === v.meId ? 'You win!' : `${name(v.finished[0] ?? null)} wins.`}</h2>
          <ol>
            {v.finished.map((id) => (
              <li key={id}>{name(id)}</li>
            ))}
          </ol>
        </div>
      ) : (
        <p className={`turnline${myTurn ? ' mine' : ''}`}>
          {myTurn ? (v.mustOpen ? 'Your turn: open with the 3 of clubs' : 'Your turn') : `${name(v.turnId)}'s turn`}
        </p>
      )}

      {out ? (
        <p className="muted">You are out. Nice.</p>
      ) : (
        <div className="mine-area">
          <div className="row wrap">
            {v.hand.map((c) => (
              <CardFace key={c.id} card={c} selected={picked.includes(c.id)} onClick={() => toggle(c)} />
            ))}
          </div>
          <div className="row">
            <button
              className="primary"
              disabled={v.over || picked.length === 0}
              onClick={() => {
                send({ type: 'play', cardIds: picked });
                setPicked([]);
              }}
            >
              {myTurn ? 'Play' : 'Bomb out of turn'}
              {picked.length > 1 ? ` ${picked.length}` : ''}
            </button>
            <button disabled={!v.canPass} onClick={() => send({ type: 'pass' })}>
              Pass
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
