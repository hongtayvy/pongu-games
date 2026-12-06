import { describe, expect, it } from 'vitest';
import { IDLE_MS, RoomManager } from './rooms';

function setup() {
  let t = 1000;
  const m = new RoomManager(() => t);
  const adv = (ms: number) => (t += ms);
  const host = m.create('Ann');
  if (!host.ok) throw new Error('create');
  return { m, adv, host: host.session };
}

describe('RoomManager', () => {
  it('creates a room with a 4-letter code', () => {
    const { host } = setup();
    expect(host.code).toMatch(/^[A-Z]{4}$/);
  });

  it('joins by code (case-insensitive), rejects bad code, duplicate and empty names', () => {
    const { m, host } = setup();
    expect(m.join(host.code.toLowerCase(), 'Bo').ok).toBe(true);
    expect(m.join('ZZZZ', 'Bo').ok).toBe(false);
    expect(m.join(host.code, 'bo').ok).toBe(false);
    expect(m.join(host.code, '  ').ok).toBe(false);
    expect(m.roomState(host.code)!.players.map((p) => p.name)).toEqual(['Ann', 'Bo']);
  });

  it('rejoins by token and marks the player connected again', () => {
    const { m, host } = setup();
    const bo = m.join(host.code, 'Bo');
    if (!bo.ok) throw new Error();
    m.disconnect(host.code, bo.session.playerId);
    expect(m.roomState(host.code)!.players[1]!.connected).toBe(false);
    const back = m.join(host.code, '', bo.session.token);
    expect(back.ok && back.session.playerId).toBe(bo.session.playerId);
    expect(m.roomState(host.code)!.players[1]!.connected).toBe(true);
  });

  it('moves host when the host disconnects', () => {
    const { m, host } = setup();
    const bo = m.join(host.code, 'Bo');
    if (!bo.ok) throw new Error();
    m.disconnect(host.code, host.playerId);
    expect(m.roomState(host.code)!.hostId).toBe(bo.session.playerId);
  });

  it('only the host picks a game and starts; needs enough players', () => {
    const { m, host } = setup();
    const bo = m.join(host.code, 'Bo');
    if (!bo.ok) throw new Error();
    expect(m.selectGame(host.code, bo.session.playerId, 'shampoo').ok).toBe(false);
    expect(m.selectGame(host.code, host.playerId, 'nope').ok).toBe(false);
    expect(m.start(host.code, host.playerId).ok).toBe(false);
    expect(m.selectGame(host.code, host.playerId, 'shampoo', { drawPile: false, bogus: 1 }).ok).toBe(true);
    expect(m.roomState(host.code)!.options).toEqual({ faceUp: true, pickUpPile: true, drawPile: false });
    expect(m.start(host.code, host.playerId).ok).toBe(true);
    expect(m.roomState(host.code)!.phase).toBe('playing');
    expect(m.join(host.code, 'Cy').ok).toBe(false);
  });

  it('sends each player only their own view', () => {
    const { m, host } = setup();
    const bo = m.join(host.code, 'Bo');
    if (!bo.ok) throw new Error();
    m.selectGame(host.code, host.playerId, 'shampoo');
    m.start(host.code, host.playerId);
    const views = m.views(host.code)!;
    const a = views.get(host.playerId) as any;
    const b = views.get(bo.session.playerId) as any;
    expect(a.meId).toBe(host.playerId);
    expect(b.meId).toBe(bo.session.playerId);
    for (const card of b.hand) expect(JSON.stringify(a)).not.toContain(`"${card.id}"`);
    expect(a.players[1]).not.toHaveProperty('hand');
  });

  it('rejects actions from the wrong player and out-of-game actions', () => {
    const { m, host } = setup();
    expect(m.action(host.code, host.playerId, { type: 'pickUp' }).ok).toBe(false);
    const bo = m.join(host.code, 'Bo');
    if (!bo.ok) throw new Error();
    m.selectGame(host.code, host.playerId, 'shampoo');
    m.start(host.code, host.playerId);
    expect(m.action(host.code, bo.session.playerId, { type: 'pickUp' }).ok).toBe(false);
  });

  it('expires idle rooms', () => {
    const { m, adv, host } = setup();
    adv(IDLE_MS - 1);
    expect(m.sweep()).toEqual([]);
    adv(2);
    expect(m.sweep()).toEqual([host.code]);
    expect(m.size()).toBe(0);
  });
});
