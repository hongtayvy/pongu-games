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
- [x] 3b Speed, Super Speed (branch phase-3b-speed, off phase-3-ers)
- [x] 4 Horse Race, Eights, Rainbow, Flip Cup (branch phase-4-games, off phase-3b-speed)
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
- Speed: 2 players only. 26 cards each: the first card (Super Speed: first 2) opens the middle, 5 go to hand, the rest is the draw pile. Pile i comes from player i % 2.
- Speed: no turns; a play needs a card one rank off the top of a middle pile (ace is next to both K and 2). After a play you draw back up to 5.
- Speed: 'Stuck' is only accepted if you really have no play. Any play clears both stuck flags. When both are stuck, each flips their draw pile's top card onto their share of the middle (hand card if the draw pile is empty).
- Super Speed: 4 middle piles, each flips 2 (player A: piles 0 and 2, B: 1 and 3). 'First to have 4 cards left' is read as: first to have 4 or fewer cards (hand plus draw) wins. Speed wins at 0.
- Speed: two plays racing for the same pile are settled by server arrival order; the loser gets an error and keeps the card.
- Horse Race: kings are the horses (removed from the deck): 5 track cards, 43 in the deck. A horse starts at 0; track row k turns over when every horse is at k or beyond; that suit steps back one. Past row 5 (position 6) wins. If the deck runs out, the leader wins.
- Horse Race: bets are one per player per race, hidden until all are in, text capped at 80 chars. A correct suit scores 1. Races are an option (default 3). Anyone can tap 'Flip next card'.
- Eights: ace is low (A-2-...-K). 8s start a suit and may always be played; cards must be the same suit, one rank out from either end. A player with no play is skipped automatically. No winner; the result lists who emptied their hand first.
- Rainbow: the server is the dealer. Points lost on a wrong guess = number of cards in the pile (including the new flip). Middle value: ace 1, face 10, sideways x2. The giver picks which face-down middle card to flip and cannot give points to themself. Fewest points wins. If a flip would run short, discard is reshuffled, then the pile too.
- Flip Cup: no timer or motion sensors. A flick's power comes from swipe speed (0 to 1). Each round has a hidden sweet spot; odds of upright = 0.6 - 2 x distance from it (min 5%). First to land upright wins the round; rounds option default 3. All randomness is seeded from the room.
