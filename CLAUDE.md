# Abe’s Den (was Square Deal)

Texas Hold'em PWA for friends: play chips only, cash games, sit-and-go and multi-table ("Big") tournaments, provably fair shuffle.
This repo is PUBLIC (github.com/realwebpros/poker): no secrets, no personal names or emails in files or commits.
Renamed Abe’s Den 12-03. Logo since 12-09: "Your hand" (two aces + a face on felt) from `tools/logo-options.mjs`; `brand/render.mjs` makes icons + og.png. LIVE at https://abesden.com (www 301s via a zone redirect rule; Worker assets are served before the Worker runs, so redirects must be zone rules) and still https://wpn.us (Cloudflare Worker `squaredeal`; www 301s via a zone Single Redirect rule; squaredeal.sales9745.workers.dev still works, keep `workers_dev: true` or wrangler turns it off when routes exist).

## Layout
- `public/js/shuffle.js` THE shuffle + verifier. Runs on the server AND in the browser. Changing it breaks
  verification of every old hand: version the message string (`squaredeal/v1|...`) instead.
- `public/js/engine.js` pure no-limit hold'em rules (blinds, min raise, short all-in does not reopen, side pots).
- `public/js/evaluator.js` hand ranking. `public/js/app.js` the whole UI (home, table, sheets).
- `src/table.js` Durable Object per table (WebSocket hibernation, alarms for deal/turn clock/idle reveal).
- `src/worker.js` routes + `Lobby` DO (public tables list).
- `src/tourney.js` `Tourney` DO = one big tournament (`/m/CODE`): sign-ups, blind clock, places, balancing.
  Its tables are normal `Table` DOs with `mode:'mtt'` and `T.mtt`; after every hand (or when stuck with one
  player) a table POSTs `/report` and waits; the answer carries places, moves out and players to add.
  Tables and tournaments share one code space. Moved players see `me.movedTo` and the app follows it.
- `/` is the marketing home, the game is `public/play.html` at `/play` (and every non-file address: the worker serves
  `/play`; `not_found_handling: "none"`). Marketing pages come from `tools/site.mjs` (deploy runs it), including
  `/fair` `/verify` `/terms` `/rules` whose sources are `site/pages/*.html`: edit those, never `public/<page>.html`.
- `public/js/bot.js` house bot: decides from its own hole cards + board + pot only. Server-side in `Table`:
  a bot's turn sets a 1-2 s deadline and the alarm plays `botMove` (`botAct`). Host adds bots (`addbot`),
  home has "Practice against bots"; big-tournament hosts can add bots to the sign-up list.
- `public/js/cams.js` webcams: each seated phone pushes one small video+audio session to Cloudflare Realtime SFU
  (app `squaredeal`, id in wrangler vars, secret `REALTIME_APP_SECRET`), announces it with a `cam` message, and
  everyone pulls the others in one receiving session. Worker proxies `/api/rtc/CODE/{push,pull,renegotiate,close}`
  after `/rtc-check` on the table. Faces are a fixed layer placed next to each seat plate. Test:
  `MEM=1500M chromium-run node tools/shoot-cams.mjs` (two browsers, fake cameras, live site).
  Spotlight (default): video is sent only on your turn or while holding Talk (T key) via replaceTrack;
  the mic stays connected but `enabled=false` (an unsent track can't be pulled). Missing pulls retry 8x.
- Story view (`UI.view`, saved in localStorage `sd.view`): `renderStory()` = small map (dots, gold = whose turn,
  board + pot) + chat-like feed built from the hand's full public `log` (+ last few hands kept client-side in
  `UI.hist`) + "mine" strip. Cam faces anchor to `[data-anchor]` in either view. Shots: `tools/shoot-story.mjs`.
- Seated view (`UI.view='across'`): same `renderStage()`, CSS only: `.stage.across .felt` tips back with rotateX +
  preserve-3d, seats counter-rotate to stand up on the rim. Shots: `tools/shoot-seated.mjs` (VIEW=table to compare).
- Bots never deal by themselves at cash tables (`humanPlaying()`): a bot-only table once ran 93 hands unattended.
- Sign-in is REQUIRED (12-03): `route()` shows `renderGate()` until signed in; server checks `whois()` on table/tourney
  create, table `sit` (attachment `member`, set at WS connect) and tourney `register`. DEV=1 servers let guests play
  (bot tests). Service worker is network-first (`sd-v2`): cache-first kept a phone on an old version.
- Profile (12-03): every member fills `cleanProfile` once (name, birthday 18+, US address or 'XX'+country, phone,
  news opt-in); `whois()` counts a member only with a finished profile. Sponsored entry takes state/age from it.
  Tests sign up through `test/lib-member.mjs` (`makeMember`, `uiSignIn`).
- Members (`src/members.js`, one `Members` DO): sign in with a 6-digit code emailed via SES (`src/mail.js`, hand-signed
  SigV4; secrets `SES_KEY`/`SES_SECRET`, var `MAIL_FROM`). Codes are TYPED (not links) so it works inside an installed
  iPhone app. A member IS a device identity: the first device's pid+token becomes the member's; other devices adopt it.
  Local dev: `.dev.vars` has DEV=1 so `/api/auth/start` returns the code instead of emailing.
- Sponsored tournaments: made only from `/admin` (`POST /api/admin/sponsored`, admin's device = host). `settings.sponsor`
  (`cleanSponsor` in tourney.js): prizes 1-3, value, charity, startAt (auto-start in the alarm), excluded states, logo in
  storage `logo` served at `/api/m/CODE/logo`. Entry needs a member (looked up at WS connect), 18+, rules, US state;
  one per email, no bots. Winner claim form -> `M.claims`, emailed to `CLAIMS_TO` + the winner. `/rules?m=CODE` =
  official rules built from the settings. Test: `node test/sponsored.mjs` (local only), shots `tools/shoot-sponsored.mjs`.
- Bar TV (12-03): `/tv/CODE` (no sign-in; `public/js/tv.js`, dynamic import from `route()`), for a tournament or a table.
  Waiting = sponsor, prizes, countdown, names, big QR; playing = one table drawn top-down (rotates every 40 s) + side
  panel (sponsor, blinds clock, players left, chip leaders, QR); finished = winner + podium + offer. WebSockets only,
  no polling. Venue address (12-03): `/tv/joes-pub` = a bar's fixed TV address (`sponsor.venue`, set in the /admin form,
  default from the sponsor name). Lobby keeps `v:slug` (last 20 codes); `/api/venue/slug` -> `pickVenueGame` (running, else
  finished < 3 h ago, else soonest signing up); the TV re-asks every 10 min. `/tv/X`: 6-char code first, else venue.
  Works inside a Simpleshow Web page slide (tested in its sandboxed iframe). Test: `node test/venue.mjs` (local).
  Links: tourney page TV icon, table menu "Show on a TV". Shots: `tools/shoot-tv.mjs [bots]` (house bots
  play tight: a full run takes well over 5 min) and `tools/shoot-tv-done.mjs CODE` (after `test/mtt.mjs` finishes one).
- Organizers (12-03, PAUSED 12-09: only admins start games now): only they start tables and tournaments. A member is one when the admin switches it on in /admin
  (Members card, `POST /api/admin/organizer` -> Members `/organizer`, `whois().organizer`); admins (`isAdmin()`: admin flag,
  or the x-admin-key header from a script) can too. Everyone else gets only "Practice against bots" (`practice:true`:
  the worker forces private practice settings). DEV skips the check so the bot tests still make tables.
- Admin Close: `/api/admin/close` -> `/admin-close` on the DO (sends `{t:'closed'}`, deletes everything); Lobby keeps an
  `x:CODE` tombstone for an hour so late pings don't re-list it.
- Admin (12-03): `/admin` (`public/admin.html`) is for members with the admin flag: the page sends the member's x-pid/x-token
  and the worker's `isAdmin()` checks `whois().admin`. Old #key= links are ignored and the stored key wiped. The secret
  `ADMIN_KEY` still works as an x-admin-key header for scripts (kept in `~/forclaude/abesden-admin.txt`, never in the repo
  or a link); it set the first admins via `POST /api/admin/admin-flag`. Test: `node test/admin-member.mjs` (local).
- Google sign-in (12-03): `src/google.js` checks the ID token (Google JWKS, aud/iss/exp/email_verified); `/api/auth/google`
  -> Members `/google` -> same `signIn()` as the email code. Var `GOOGLE_CLIENT_ID` (GCP project `abesden-login`, origin
  https://abesden.com only), so `/api/auth/config` returns it only on host abesden.com; wpn.us shows email codes only.
- Bar night report (12-09): `/report/<venue>#k=KEY` (`public/js/report.js`), API `/api/venue/:slug/report|sales`
  (admin or `x-venue-key`), Lobby rows `vk:`/`vs:`/`vn:`, math `public/js/venuereport.js`, sample `/report/sample`, test `test/report.mjs`. See HISTORY 12-09.
- Contact (12-09): `/contact/` -> `/api/contact` -> Lobby tickets `tk:` (+ SES to Lobby `contactTo`, set in /admin, never in
  the repo) and a copy to the sender; /admin Messages card. Test `test/contact.mjs`. Logo options: `tools/logo-options.mjs`.
- Open tournaments + rankings (12-09): `HOUSE` + Lobby `ensureHouse` keep Heads-up/4/6/9 sit-and-gos always signing up
  (start when full, replaced at once); results -> Members `/results` -> `rk:email`; `/api/rankings`. Only admins start games.
  Test `test/house.mjs`.
- Cash prizes + one-tap claim (12-15): `sponsor.cash` (admin checkbox; not with voucher/charity): the claim asks only where to pay (`payTo`, remembered in localStorage `ad-payto`) and shows the profile's name/address/email with a Change button (no form, no confirm). Rules say cash by Venmo/PayPal/Zelle/check within 14 days. Test `CASH=1 node test/sponsored.mjs`; `NOCLAIM=1` leaves the claim open for `tools/shoot-claim.mjs CODE PID TOKEN`.
- Short nights (12-18): sponsored game with < 2 players at startAt -> `M.graceUntil` (15 min; 4 s for a DEV test game) -> `shortNight()`: `sponsor.alone` 'win' = lone player 1st, else `M.cancelled` (TV "Not tonight"). Rules say which. A cancelled paid night (`sponsor.selfServe` = order id) earns a free re-run: Lobby `/so-rr-*`, page `/sponsors/rerun/`, `/api/sponsor/rerun`. Tests `node test/short-night.mjs`, `node test/rerun.mjs`.
- Start now (12-18): /admin button on a waiting (or paused) sponsored game -> `/api/admin/start` -> Tourney `/admin-start`. Test `node test/admin-start.mjs`.
- Prize vouchers (12-10): `sponsor.voucher` -> claim issues `M.vouchers[token]`, page `/v/CODE/TOKEN` (`public/js/voucher.js`), staff hold to mark used. Test `VOUCHER=1 node test/sponsored.mjs`.
- Sponsor a game (12-10, Stripe LIVE 12-18): `/sponsors/start/` -> `src/sponsor.js` (Stripe Checkout, confirm + signed webhook -> idempotent `finish`, `PLANS` $49/$149), Lobby `so:`/`vr:`. Test mode = Worker secret STRIPE_MODE=test (the Web Pros test key has no sk_test_ prefix). Switch: `~/forclaude/abesden-stripe-live.sh go` / `abesden-stripe.sh`. /admin "Sponsor orders" card (12-18): paid / not paid, Check with Stripe (`checkOrder`, uses the saved `sid`), Hide. Test `node test/sponsor-self.mjs`, shots `tools/shoot-orders.mjs`.
- Unique names (12-10): Members `nm:` + `/seat-name` (tables/tourneys seat members as their own name), table names via Lobby `tn:`. Tests must use per-run names. Test `node test/names.mjs`.
- Chips on the move (12-16): `public/js/chips.js`, shared by the app and the TV. `chipFlow().plan(S)` reads the hand's public `log` since the last update; `tossChips` moves chips player -> bet -> pot -> winner on `.fxlayer` (survives re-renders; skipped on first open, hidden tab, reduced motion, Story view). `betWait`/`cardWait` hold back the pile and new board cards until chips land. Shots `tools/shoot-chips.mjs [view] [w] [h]` (also checks nothing covers a button or my seat), TV `tools/shoot-tv-chips.mjs`.
- Hand history (12-16): `public/js/history.js` (`handHistory(codes, no)`), opened from the table menu, "What happened?" after a hand, and the tournament page (`tourney.history` = all its tables). Rows carry `net` (pid's first 8 characters -> chips won or lost). It shows only your own cards and those shown at the end, never what others folded, even once the proof is open (the /verify page and the API do open everything then, as the proof needs). A sealed hand gives a player only their own two cards (`x-pid`/`x-token`). Test `node test/history.mjs`, shots `tools/shoot-history.mjs`.
- Sit out (12-16): top bar on screens 700px+, table menu on phones; mid-hand it waits for the hand to end (`UI.sitNext`). Test `tools/try-sitout.mjs`.
- Bot styles (12-16): `botStyle(name)` picks one of 4 `STYLES` in `bot.js` (steady, likes to bet, likes to see cards, wild), always the same for a name. They enter about 25-50% of hands; the old rules entered 8%.
- Test games end early (12-16): in `report()`, `sponsor.test` + every real person out = finished, bots placed by chips (`final` = pid -> place). Other tournaments still play out. `/mtt/init` sets its own alarm so a bots-only table deals. Test `node test/testgame.mjs` (rerun if the person gets lucky and lasts).
- What is on the public list: `isListed()` in `src/listed.js`, used by `/list`, the cleanup and `makeHouse` alike (12-16: they disagreed and /play showed no tournaments after 6 quiet hours).
- Lobby registry: tables/tourneys report to the Lobby DO (`/seen`, rows `g:CODE`) on change or once a minute.

History: `docs/HISTORY.md` (what shipped, when, and why). Punch list: `docs/NEXT.md`.

## Fairness flow
commit sha256(serverSeed) + pick a FUTURE drand quicknet round -> players' phones send seeds -> at that round:
HMAC(serverSeed, table|hand|drand|sorted seeds) -> Fisher-Yates with rejection sampling -> deal (dealLayout).
Proofs open per hand or at game end (table setting; also after 30 idle min at a cash table, 24 h for anything paused or a tournament in play: `src/reveal.js`). Sealed records hide deck/secret/folded cards.
Clients only ever receive their own hole cards (bots test checks for leaks).

## Test / run / deploy
- `npm test` (engine + shuffle, includes 300 random games conserving chips and a chi-square bias test).
- `tools/dev.sh start|stop` local server on :8799 as a process group (never kill just the wrangler PID).
- `node test/bots.mjs <url> cash|tourney [hands]` 4 bots play over WebSockets, then every proof is verified.
- `node test/mtt.mjs <url> [players] [tableSize]` a whole big tournament with bots: places, chips, moves, proofs.
- `MEM=1300M chromium-run node tools/shoot.mjs <url>` screenshots into tools/shots/. Look at them.
- `tools/deploy.sh` (stamps ?v= on app.js + style.css, then `wrangler deploy`; compat date must be <= what local workerd supports; 2026-06-20 works).

Never change the `squaredeal/v1|` shuffle message or the Worker name `squaredeal`: old hands verify against it.
