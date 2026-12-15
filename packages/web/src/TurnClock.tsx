import { useEffect, useState } from 'react';
import { useRoom } from './room';

/** Counts down the turn timer the server reports. Hidden when there is no timer. */
export function TurnClock() {
  const { room } = useRoom();
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!room || room.turnMsLeft === null || room.turnSeconds <= 0) {
      setLeft(null);
      return;
    }
    const end = Date.now() + room.turnMsLeft;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room]);

  if (left === null) return null;
  return <p className={`clock${left <= 5 ? ' low' : ''}`}>Turn timer: {left}s</p>;
}
