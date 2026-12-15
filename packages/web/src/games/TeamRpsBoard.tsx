import type { TeamRpsView, Throw } from '@pongu/shared';

const ICON: Record<Throw, string> = { rock: '✊', paper: '✋', scissors: '✌️' };
const CHOICES: Throw[] = ['rock', 'paper', 'scissors'];

export function TeamRpsBoard({ view: v, send }: { view: TeamRpsView; send: (action: unknown) => void }) {
  const upNames = v.teams.map((t) => t.members.find((m) => m.up)?.name ?? '');
  return (
    <div className="stack">
      <div className="teams">
        {v.teams.map((t, i) => (
          <div key={t.name} className={`team${v.myTeam === i ? ' mine' : ''}${v.winnerTeam === i ? ' winner' : ''}`}>
            <h2>
              {t.name}
              {v.myTeam === i ? ' (you)' : ''}
            </h2>
            <ul className="list">
              {t.members.map((m) => (
                <li key={m.id} className={`${m.out ? 'off' : ''}${m.up ? ' turn' : ''}`}>
                  <span>{m.name}</span>
                  {m.up && <span className="tag">{v.locked[i] ? 'locked in' : 'up'}</span>}
                  {m.out && <span className="tag">out</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {v.last && (
        <div className="result">
          <div className="duel">
            <span>{ICON[v.last.a]}</span>
            <span className="muted">vs</span>
            <span>{ICON[v.last.b]}</span>
          </div>
        </div>
      )}
      <p className="log">{v.log}</p>

      {v.over ? (
        <div className="result">
          <h2>{v.myTeam === v.winnerTeam ? 'Your team wins!' : `Team ${(v.winnerTeam ?? 0) + 1} wins.`}</h2>
        </div>
      ) : v.imUp ? (
        v.myThrow ? (
          <p className="muted">You threw {ICON[v.myThrow]}. Waiting for the other side…</p>
        ) : (
          <div className="mine-area">
            <p className="turnline mine">You are up! Throw for your team</p>
            <div className="row">
              {CHOICES.map((c) => (
                <button key={c} className="bigbtn" onClick={() => send({ type: 'throw', choice: c })}>
                  {ICON[c]}
                  <small> {c}</small>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <p className="muted">
          Up now: {upNames[0]} vs {upNames[1]}. Cheer them on!
        </p>
      )}
    </div>
  );
}
