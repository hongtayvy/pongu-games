# pongugames

Multiplayer card-game site: host makes a 4-letter room, friends join on phones. Same pattern as ~/projects/super_flawed.
Monorepo (npm workspaces): `packages/shared` (types, GameModule interface, game rules), `packages/server` (Node + Socket.IO), `packages/web` (React + Vite).

## Commands
- Tests: `npm test` (Vitest, whole repo). Types: `npm run typecheck`. Build: `npm run build`.
- Dev: `npm run dev:server` (port 4000), `npm run dev:web` (port 5173).

## Conventions
1. Server is the referee. Clients send actions; server runs `reduce`, then sends each player only their own `view`.
2. A game is one folder `packages/shared/src/games/<id>/` exporting a `GameModule`, registered in `games/index.ts`. Nothing else changes.
3. Rules are pure functions: no I/O, no Date, no Math.random (take an rng from `options.seed`). Every rule gets a Vitest test.
4. Players are keyed by a persistent player id plus a session token in localStorage, never by socket id.
5. Unclear rule: pick the simplest, make it an option, list it in PLAN.md "Open questions".

## Hub features (phase 5)
- Table screen: `/?table=CODE`, server event `watch-room`; views come from `view(state, '')`, so a view must never expose private cards for an unknown player id (`tableprivacy.test.ts` checks every game).
- Turn timer: optional `turnOf` and `autoMove` on a GameModule; `RoomManager.tick()` plays the move. Games without them have no timer.
- Voice: server relays WebRTC signaling only (`voice-*` events); audio is peer to peer.
