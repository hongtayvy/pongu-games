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
- [x] 4b Phase 4 rule answers applied (Horse reshuffles, Rainbow negative/own points, Flip Cup hold-to-charge)
- [x] 5 Super Flawed and Letter Drop stay separate sites: the home page links to them (branch phase-5-hub)
- [x] Team Rock Paper Scissors
- [x] Second deck: Shampoo (6+ players), Egyptian Rat Screw (7+)
- [x] Host-screen mode: `/?table=CODE` shows the public table, read-only
- [x] Idle-turn timer (host sets 30/60/90 s; server plays a harmless move)
- [x] Voice chat (host toggle; WebRTC mesh) - built, NOT tested on real devices
- [ ] Deploy (see DEPLOY.md; needs your Render and Cloudflare logins)
- [ ] Apple TV table client (later; native SwiftUI over the same WebSocket)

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
- Horse Race: kings are the horses (removed from the deck): 5 track cards, 43 in the deck. A horse starts at 0; track row k turns over when every horse is at k or beyond; that suit steps back one. Past row 5 (position 6) wins. ANSWERED: when the deck runs out, flipped cards are reshuffled and drawing continues.
- Horse Race: bets are one per player per race, hidden until all are in, text capped at 80 chars. A correct suit scores 1. Races are an option (default 3). Anyone can tap 'Flip next card'.
- Eights: ace is low (A-2-...-K). 8s start a suit and may always be played; cards must be the same suit, one rank out from either end. A player with no play is skipped automatically. No winner; the result lists who emptied their hand first.
- Rainbow: the server is the dealer. ANSWERED: a wrong guess is negative, one point per card in the pile (including the new flip). A correct rainbow/double rainbow flips a middle card (the guesser picks which) and the guesser gains it. Middle value: ace 1, face 10, sideways x2. Most points wins. If a flip would run short, discard is reshuffled, then the pile too.
- Flip Cup: no timer or motion sensors. ANSWERED: hold a button to charge (the bar sweeps 0 to 1 and back), release to flick; same on phone and laptop. Gyroscope flick maybe later (needs HTTPS and an iPhone permission tap). Each round has a hidden sweet spot; odds of upright = 0.6 - 2 x distance from it (min 5%). First to land upright wins the round; rounds option default 3. All randomness is seeded from the room.

## Still open / needs you
- Egyptian Rat Screw: bad-slap penalty count is "TBD" in your notes; default stays 2 (a lobby option, 0-5).
- Second deck is done for Shampoo and ERS only. Bomb (max 5) and Eights (max 8) are single-deck: duplicate cards would break straights/bombs and rows. Say if you want them anyway.
- Shampoo family house rules: send them and I will add them as toggles (Hmong names for cards or rules too).
- Other Hmong card games to host: send the list and rules, one phase each.
- Team RPS: teams are random each game (Team 1 / Team 2); host-chosen teams not built.
- Turn timer covers Shampoo, Bomb, Eights, Rainbow and ERS only. Real-time games (Speed, Flip Cup, Team RPS, Horse Race) have no turns.
- Voice: mesh WebRTC with Google's public STUN. Fine for up to 8 on friendly networks; some home or mobile networks need a TURN server (not set up).
- Deployment (DEPLOY.md) and pushing to GitHub: waiting for your go-ahead.
