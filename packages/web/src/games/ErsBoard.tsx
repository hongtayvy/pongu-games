import { rankLabel, type Card, type ErsView } from '@pongu/shared';

const SYMBOL: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };

function CardFace({ card }: { card: Card }) {
  const red = card.suit === 'D' || card.suit === 'H';
  return (
    <div className={`card${red ? ' red' : ''}`}>
      <b>{rankLabel(card.rank)}</b>
      <span>{SYMBOL[card.suit]}</span>
    </div>
  );
}

export function ErsBoard({ view: v, send }: { view: ErsView; send: (action: unknown) => void }) {
  const myTurn = v.turnId === v.meId;
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '';
  const me = v.players.find((p) => p.id === v.meId);
  const out = !!me?.out;
  const ch = v.challenge;

  return (
    <div className="stack">
      <div className="opponents">
        {v.players
          .filter((p) => p.id !== v.meId)
          .map((p) => (
            <div key={p.id} className={`opp${p.id === v.turnId ? ' turn' : ''}${p.out ? ' done' : ''}`}>
              <div className="oppname">{p.name}</div>
              <div className="muted">{p.out ? 'out' : `${p.count} cards`}</div>
            </div>
          ))}
      </div>

      <div className="table">
        <div className="pilebox">
          {v.top.length ? (
            <div className="row">
              {v.top.map((c) => (
                <CardFace key={c.id} card={c} />
              ))}
            </div>
          ) : (
            <div className="card empty">empty</div>
          )}
          <div className="muted">Pile {v.pileSize}</div>
        </div>
      </div>

      {ch && (
        <p className="muted">
          {ch.payerName}&apos;s face card: {name(v.turnId)} has {ch.chances} {ch.chances === 1 ? 'chance' : 'chances'} left.
        </p>
      )}
      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.winner === v.meId ? 'You got the whole deck!' : `${name(v.winner)} got the whole deck.`}</h2>
        </div>
      ) : (
        <p className={`turnline${myTurn ? ' mine' : ''}`}>{myTurn ? 'Your turn: flip' : `${name(v.turnId)}'s turn`}</p>
      )}

      {out ? (
        <p className="muted">You are out of cards.</p>
      ) : (
        !v.over && (
          <div className="mine-area">
            <p className="muted">You have {v.myCount} cards.</p>
            <button className="primary bigbtn" disabled={!myTurn} onClick={() => send({ type: 'flip' })}>
              Flip
            </button>
            <button className="bigbtn slap" onClick={() => send({ type: 'slap', seen: v.version })}>
              SLAP
            </button>
          </div>
        )
      )}
    </div>
  );
}
