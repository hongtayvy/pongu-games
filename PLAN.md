# PLAN

Branch per phase, local commits only, no push. `/clear` between phases.

## Phase 1: Platform + Shampoo
- [x] Monorepo, tsconfig, Vitest
- [x] shared: Player, GameModule, OptionSchema, card + rng helpers
- [x] shared: Shampoo module + tests
- [x] shared: game registry
- [x] server: RoomManager (4-letter codes, lobby, host, rejoin by token, idle expiry) + tests
- [x] server: Socket.IO wiring (create/join/select-game/start/action)
- [x] web: Home, Lobby (pick game + options), Shampoo board, reconnect via localStorage
- [x] typecheck + tests + build green, commit

## Later phases
- [ ] 2 Bomb
- [ ] 3 Egyptian Rat Screw, Speed, Super Speed (real-time: first action wins)
- [ ] 4 Horse Race, Eights, Rainbow, Flip Cup
- [ ] 5 Port Super Flawed, Letter Drop
- [ ] Host-screen mode (Jackbox style)

## Open questions
- Shampoo: no draw pile described. Default: after playing from hand, draw back up to 3 while the deck lasts (option `drawPile`).
- Shampoo: no card-swap phase before play (face-up cards fixed on deal).
- Shampoo: `pickUpPile` off = take only the top card of the pile (spec says toggle, not what the alternative is).
- Shampoo: a play of several equal-rank cards at once is allowed.
- Shampoo: first player is player 1 (no lowest-card rule).
- Face-down card that fails: revealed, goes onto the pile, player picks up the whole pile.
- Deployment target (Render + Cloudflare like super_flawed) not decided.
- ccusage is not installed; baseline not recorded.
