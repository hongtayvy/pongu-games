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
- [x] 2 Bomb (branch phase-2-bomb)
- [x] 3a Egyptian Rat Screw (branch phase-3-ers)
- [ ] 3b Speed, Super Speed (real-time: first action wins)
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
- Bomb: 2 is high, 3 low, suit order C < D < H < S. Straights run 3..A (no 2, no wrap) and must be one suit.
- Bomb: "run of pairs" = 3+ consecutive ranks, two cards each; the brief's "suited" is not enforceable with one deck, so no suit rule.
- Bomb: when a player goes out, the table clears and the next player leads.
- Bomb: any bomb (even out of turn) beats any bomb; four 2s count. A bomb that would empty your hand is refused.
- Bomb: with wild 3s, the weakest legal reading of the cards is used; a non-bomb reading is preferred.
- Bomb: 2-5 players, whole deck dealt round-robin (uneven hands with 3 or 5 players).
- ERS: only doubles and sandwiches are slappable (sandwich is an option). Pile shows its top 3 cards.
- ERS: face-card challenge: payer takes the pile if the answerer flips no face card in time; payer then leads. A slap wins the pile over any challenge.
- ERS: a player at 0 cards is out for good (cannot slap), except that they get cards back if they win a pending challenge.
- ERS: slaps carry the version the client saw; a slap that arrives after someone else's good slap is 'too late' and costs nothing. A slap on a stale non-slap pile is a normal bad slap.
- ERS: bad slap cards go under the pile; 2-6 players; the first player is player 1.
