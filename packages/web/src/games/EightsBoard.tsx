import { rankLabel, SUITS_UI, type Card, type EightsView } from './shared-ui';

function CardFace({ card, dim, onClick }: { card: Card; dim?: boolean; onClick?: () => void }) {
  const s = SUITS_UI.find((x) => x.suit === card.suit)!;
  return (
    <button className={`card${s.red ? ' red' : ''}${dim ? ' dim' : ''}`} onClick={onClick} disabled={!onClick}>
      <b>{rankLabel(card.rank)}</b>
      <span>{s.symbol}</span>
    </button>
  );
}

const label = (r: number) => (r === 1 ? 'A' : rankLabel(r));

export function EightsBoard({ view: v, send }: { view: EightsView; send: (action: unknown) => void }) {
  const myTurn = v.turnId === v.meId;
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';
  return (
    <div className="stack">
      <div className="opponents">
        {v.players
          .filter((p) => p.id !== v.meId)
          .map((p) => (
            <div key={p.id} className={`opp${p.id === v.turnId ? ' turn' : ''}${p.handCount === 0 ? ' done' : ''}`}>
              <div className="oppname">{p.name}</div>
              <div className="muted">{p.handCount === 0 ? 'out' : `${p.handCount} cards`}</div>
            </div>
          ))}
      </div>

      <div className="lanes">
        {SUITS_UI.map((s, i) => {
          const row = v.rows[i];
          return (
            <div key={s.suit} className="lane">
              <span className={`lanelabel${s.red ? ' red' : ''}`}>{s.symbol}</span>
              <div className="rowcards">
                {row ? Array.from({ length: row.high - row.low + 1 }, (_, k) => <span key={k} className={`chip${s.red ? ' red' : ''}`}>{label(row.low + k)}</span>) : <span className="muted">needs an 8</span>}
              </div>
            </div>
          );
        })}
      </div>

      <p className="log">{v.log}</p>
      {v.over ? (
        <div className="result">
          <h2>All cards played</h2>
          <ol>
            {v.finished.map((id) => (
              <li key={id}>{name(id)}</li>
            ))}
          </ol>
          <p className="muted">Order of emptying their hands. No winner.</p>
        </div>
      ) : (
        <p className={`turnline${myTurn ? ' mine' : ''}`}>{myTurn ? 'Your turn: tap a card that connects' : `${name(v.turnId)}'s turn`}</p>
      )}

      <div className="row wrap controls">
        {v.hand.map((c) => (
          <CardFace key={c.id} card={c} dim={myTurn && !v.playable.includes(c.id)} onClick={myTurn && v.playable.includes(c.id) ? () => send({ type: 'play', cardId: c.id }) : undefined} />
        ))}
      </div>
    </div>
  );
}
