# History

What shipped, when, and why. Newest last. Commit SHAs in brackets. The open punch list is `NEXT.md`.

## 2026-12-03: built and launched in one day

Scott asked for "like WSOP, just hold'em", with the most open, honest shuffle possible. His decisions: Texas Hold'em only,
**play chips only** (Utah bans gambling), private tables with friends first, a PWA, and tournaments.

**The game** [9ea4601]
- Cash games and sit-and-go tournaments, one Durable Object per table, WebSockets.
- Provably fair shuffle: server seed commitment + every player's phone seed + a future drand round, HMAC into
  Fisher-Yates. Each phone checks opened hands; `/verify` checks any hand by hand. The message `squaredeal/v1|` is frozen.
- Keep-alive pings answered without waking the table (request budget) [9c07819].
- Repo made PUBLIC (shuffle, verifier and engine MIT; the rest all rights reserved) [9b4cc7d].

**Bigger games and company**
- Big multi-table tournaments, up to 90 players: balancing, merging, standings at `/m/CODE` [fcac212].
- Terms page; house bots for practice and to fill tournaments [4c53808]. Bots never play on alone at cash tables:
  a bot-only table once ran 93 hands unattended [0cebbf6].
- Webcams on Cloudflare Realtime [cf435e9]; "spotlight" (Scott's idea): your face shows on your turn or while you hold
  Talk [270d9cb].
- First domain wpn.us; www redirect had to be a zone rule [3ddb9e4].

**Making hands easy to follow**
- Move labels, move list, fold animation, hand names [270d9cb].
- Story view (a hand as a conversation) [e5b6589]. Scott found it "way harder for my brain to understand", so the
  Table view stayed the main screen and Story moved to the menu [0f4e533].
- Seated view (3D from your chair) [88a08ac]: the default on phones, flat Table on computers, as Scott preferred [660f61e].
- Steady action bar; chips slide to the winner [71c3ea0].

**Admin, members, sponsors**
- Admin page; Close a game for good (players sent home, data deleted, late pings ignored) [e05a5ef].
- Members by emailed 6-digit code (typed, not a link, so it works in an installed iPhone app) + sponsored tournaments:
  free entry, sponsor prize, official rules page, entry checks, prize claims [8b99ef4]. Email from noreply@wpn.us [e135ee4].
- Money talk: Scott asked about pooled entry fees. A pot from entry fees is gambling; free entry with a sponsor's prize
  is the safe route. Monetization he chose: sponsored freerolls (bar leagues and home-game clubs pitched, not built).
- Sign-in required to play [871f687]. Lesson: the cache-first service worker kept Scott's phone on the old app, so the
  worker went network-first and `tools/deploy.sh` stamps `?v=` on app.js and style.css [449c8e2]. Always deploy with it.
- Sponsored test runs, sponsor card at each blind level, thank-you offer, opt-in list, sponsor report [0a4d774].
- Private sponsored tournaments + company email lock, for team nights and customer events [1543736].
- Member profile once (name, birthday 18+, address, phone, news opt-in) [a26fca6].

**Bar TV**
- `/tv/CODE` for a venue's TV: sign-up screen with QR, live table + blinds + leaders, winner screen [b7f1e37].
- `/tv` with no code: a picker [f6e03d1].
- Only organizers start tables and tournaments; everyone else plays, joins or practices vs bots [b61f9c7].

**The name: Abe’s Den**
- Rejected: Square Deal (taken; "square" = nerd and Square payments), WPN (= Winning Poker Network, real money),
  Lodge Night (too long). Scott picked Abe’s Den and bought abesden.com.
- Logo 4a: red penny seal "ABE’S DEN / IN FAIR PLAY WE TRUST" with a three-card fan: ace of spades, the "Ace of Cabins"
  in front, an "Ace of Riverboats" [941a22e]. He turned down a drawn Abe face, green with a hat (reads Irish), "No. 16",
  and symbols that don't say "game".
- Renamed and LIVE at abesden.com; wpn.us still serves it [a51d2e2].

**Safer admin, Google sign-in**
- Scott asked if email codes were insecure. Codes are standard and as safe as the email account (15 min, 5 tries,
  5 per hour). The weak spot was the admin key link, so admin became a member flag and key links stopped working
  [c4ebf11].
- Sign in with Google in its own GCP project `abesden-login` (the shared web-pros OAuth app is over Google's limit of
  10 sites) [6a8e71e]; switched on, abesden.com only [621259b]. Scott signed in with Google and reached /admin.

**Venue TV address**
- Scott: a bar runs the Simpleshow app on a Fire Stick and adds Abe’s Den as a Web page slide. Tournament codes change
  every week, so `/tv/joes-pub` is a fixed address per bar that always shows its current or next game [19940d6].

## 2026-12-04
- Listed on webpros.net/work [c74c145].

## 2026-12-09: easier on an iPhone
Scott played on his iPhone: upright looked fine but "could be better for older eyes", sideways was "really hard to
read", faces were small, and when cards slid he wondered what happened.
- Bigger names, chip counts, board cards, pot and hand name on phones. The last move sits on each player's plate as a
  coloured tag (green call/check, orange bet/raise, red all in, grey folded). The "SQUARE DEAL" felt watermark now
  says ABE’S DEN.
- Whose turn: the gold edge on their plate pulses. Move labels are bigger and stay ~3 s; each new street pops
  "The flop" / "The turn" / "The river" over the board.
- Sideways phone (landscape, height ≤ 520px): Fold/Call/Raise become a column on the right, the topbar is one line,
  the felt is wider (2.3:1) and fills the rest.
- Faces: ONE big face for whoever is talking, else whoever's turn it is (never your own): upright it sits in the open
  felt between the middle and your cards, sideways in the lower-left corner, with the name under it (`CAMS.spotSlot`).

## 2026-12-09 (later): cards, camera, auto-start
Scott: "the cards need to be bigger, and cooler looking"; his face did not show "when cards are dealt"; and he
wanted public games to start when enough people sit down.
- Cards: ivory face, number top-left + small suit top-right (still readable when the name plate covers the bottom),
  a big suit below (`data-s` + `::after`). Backs are Abe's Den red with a gold edge and gold spade. One size knob per
  place (`--cw`): upright phone board 54px, your cards 62px. Four-colour deck switch in the table menu (`sd.four`).
- Camera (default "While I'm in the hand" since 12-09): the old switch "Only show me on my turn" was ON by default, so a face showed only while acting. Now a clear
  choice: On my turn / While I'm in the hand / All the time (`CAMS.mode`, `sd.camMode`; the server keeps
  `cam.mode` and still sends `turnOnly` for old clients). You always see your own face (faded = others can't).
  The camera remembers itself (`sd.camWant`) and comes back on at the next table you sit at.
- Tournaments: "Start" choice when making one: when I press Start / when N sit down / when all seats fill
  (`settings.startWhen`); big tournaments: when N sign up (not sponsored ones, they have a start time).
  `test/autostart.mjs`.

## 2026-12-09: marketing pages (PREVIEW)
Scott asked for a marketing site, "big, bold and beautiful", and how to price the bar side with an ROI story.
- Three short pages built by `tools/site.mjs` (one source for header/footer; `tools/deploy.sh` runs it) + `public/site.css`:
  /welcome/ (home: "Poker night, anywhere."), /friends/ (game night), /bars/ ("Fill your Tuesday.": drawn bar TV with a
  REAL QR to abesden.com, 4 beats, a profit calculator the owner moves themselves, what sponsors get, free 6-week pilot
  via mailto). Pictures all drawn in HTML/CSS/SVG (phone at a table with a big face, text-message invite, bar wall + TV).
- (Was a preview first; live the same day, below.)
  signed-out "/" shows /welcome/, a matching share card.
- Pricing thinking (for Scott, 12-09): bars pay ~$175-200/night for hosted trivia; we need no host, so come in well under.
  Prove it with a free pilot at 2-3 bars (players, return visits + the bar's own sales number), then set the price.
- 12-09: /teams/ added ("Hang out. Off the clock."): a company-only game (the sponsored tournament's email-domain lock,
  set up by us from /admin), a drawn laptop with coworkers' faces + a team-chat invite, "Easier to say yes to than happy
  hour", customer nights for vendors, free for the first teams then a price per event. Nav + home door added.
- 12-09 LIVE (Scott: "go ahead and make it live"): signed-out "/" goes to /welcome/ (route() in app.js; Play buttons
  use /?play=1 so they reach sign-in); noindex off, canonical links, sitemap.xml + robots.txt, share picture
  public/og-site.png (`tools/share-site.mjs` on the local server, refuses without Inter Tight; bump ?v= in site.mjs).
  New /sponsors/ ("Sponsors wanted. Put your name on game night."): the real blind-level sponsor card drawn on a phone,
  4 beats, good fits, no sponsor fee during the pilot (sponsor provides the prize), mailto hello@webpros.net.
  The sign-in screen links "What is Abe’s Den?" to /welcome/.

## 2026-12-09: night report for bars
The proof for the bar pilot. `/report/<venue>#k=KEY` (`public/js/report.js`, opened from `route()` with no sign-in):
last night's players, new faces, came back, average minutes stayed, sponsor views, the top three; the bar types its
sales for each night and a typical same weekday before poker, and sees the difference; every night as a bar
(new vs came back); totals (nights, players a night, different people, regulars 3+, hours of play, average sales lift).
- Data: Tourney `/night` (counts; players as one-way keys sha256('night|'+email or pid), no names or emails).
  Worker `/api/venue/:slug/report|sales` (admin, or `x-venue-key`); Lobby keeps `vk:slug` (hash of the key),
  `vs:slug` (sales), `vn:CODE` (a finished night, kept so it outlives the tournament's 45-day delete) and
  `v.all` (up to 200 nights; the TV list stays 20). Math in `src/report.js` (`venueReport`, plain Node).
- /admin: "Bar report" (admins see it signed in) and "Bar report link" (a new private link; the old one stops working).
- Tests: `node test/report.mjs` (math), `node test/sponsored.mjs && node test/report.mjs http://127.0.0.1:8799`.

## 2026-12-09: the marketing home is abesden.com/, the game is /play, every page in one look
- `/` = the marketing home (`public/index.html`, built by `tools/site.mjs`); `/welcome/` now redirects to it.
- The game shell moved `public/index.html` -> `public/play.html`. `wrangler.jsonc` `not_found_handling: "none"` and the
  worker's last line serves `/play` for any address that is not a file (/t/CODE, /m/CODE, /tv/…, /report/…).
  Manifest `start_url` `/play`, service worker `sd-v3` caches `/play`. Apps installed earlier open `/`: the home page sends
  standalone visits (and old `/?play=1` links) to `/play`. Signed-in visitors see "Open the game" in the header.
- `/fair`, `/verify`, `/terms`, `/rules` now wear the site header and footer: sources in `site/pages/*.html`, site.mjs drops
  their old brand line (it throws if the line is gone) and wraps them; styles in `public/doc.css` (all under `.doc`).
- Sample bar report: `/report/sample` (made-up "The Copper Tap", 8 Tuesdays, sales boxes work locally) shown in a
  browser frame on /bars/ ("Proof it paid off."). `venueReport` moved to `public/js/venuereport.js` so the browser uses
  the same math as the server.
- The game's home screen: green felt banner ("Pull up a chair, Scott."), the name box in it, big tiles (New table, Join
  with a code, Practice against bots), "Play for a real prize" card. The sign-in gate got the same banner.
- Gotcha: the game already has a `.felt` class (the table). A tile named `.felt` grew to 600 px tall. Prefix new classes.

## 2026-12-09: contact form with tickets, and logo options
- `/contact/` (built by `tools/site.mjs`, `?about=bar|sponsor|team|player|other` picks the topic). The bar, team and
  sponsor "Ask" buttons now go there instead of mailto. Footer and nav link to it.
- `POST /api/contact` -> `cleanTicket` -> Lobby `tk:0000101` (counter `tseq`, starts at 101), then SES emails the team
  (Reply-To = the sender, so answering from the inbox reaches them) and sends the sender a copy with the ticket number.
  Hidden `website` field = robots get a fake ok and no ticket; 5 messages per hour per address.
- The forward address is NOT in the repo (public): it is Lobby `contactTo`, set in /admin (Messages card, "Change") or
  `POST /api/admin/contact-to`; empty = `CLAIMS_TO`. Set 12-09 to Scott's chosen inbox; a live test ticket #101 mailed fine.
- /admin "Messages" card: open/done tabs, new/open/done, reply by email, private notes. Test: `node test/contact.mjs` (local).
- Logo options as a picture of the app: `tools/logo-options.mjs` -> `brand/app-logo-{a,b,c,d}.svg` and the compare page
  abesden.com/logo-options/ (noindex), each beside the seal in the header, on an iPhone home screen, a tab and the felt.

## 2026-12-09: new logo, "Your hand" (option C)
Two aces and a friend's face (gold ring) on green felt, a picture of the app. Made in `tools/logo-options.mjs`
(`handLogo()`), which writes `public/logo.svg` (site + app), `public/icons/icon.svg`, `brand/icon-square.svg` (iPhone,
square: iOS rounds it) and `brand/icon-maskable.svg` (art at 78% for Android). `brand/render.mjs` makes the PNG icons
and og.png; `tools/share-site.mjs` makes og-site.png. Share images bumped to ?v=2. The old seal stays in
`public/logo-seal.svg` and on /logo-options/ for comparison only.

## 2026-12-09: the new logo on the bar TV
`MARK` in `public/js/tv.js` (logo + "Abe’s Den", `.tvmark`): "Play on Abe’s Den" above the sign-up QR, the logo beside the
game name and in the scan box while playing, "Played on Abe’s Den · abesden.com" on the winner screen, and on the /tv
picker. Before this the TV only showed the brand when there was no sponsor. Shots: `tools/shoot-tv.mjs`.

## 2026-12-09: always-open public tournaments, rankings, no self-made games
- Only admins start tables/tournaments now (`/api/tables`; the home "New table" tile shows for admins only). The
  organizer flag still exists but no longer lets anyone start games: Scott will open that up later, after some thought.
  Everyone else: the open tournaments, a code, practice against bots, sponsored games.
- `HOUSE` in `src/worker.js`: Heads-up (2), Quick Four (4), Six-Max (6), Full Table (9). The Lobby (`ensureHouse`,
  storage `house`) keeps one of each signing up: a single-table tourney with `startWhen = seats` (starts the moment it
  fills), no host (a throwaway pid), `T.house` set only by the Lobby. When a house table reports it is no longer
  waiting, the Lobby opens a fresh copy at once; `/list` also tops them up (bootstrap/recovery, 30-day refresh).
- Rankings: a finished house tourney posts its places once (`rr:CODE`) to Members `/results`. One point per player you
  outlast; wins; top-3 at tables of 4+; played. All-time and per UTC month, keyed by member email (`rk:email`), shown by
  table name only. `GET /api/rankings?period=month|all` (+ `x-pid` for "you"). Home: "Tournaments, open now" cards and a
  Rankings card. Test: `node test/house.mjs` (local).

## 2026-12-09: name box, live-video section, /play home tidy
- Home name: "Playing as Scott · Change name" -> an input with a Save button (before: a bare input with no button,
  read as part of what was below it). First-timers see the input + Save straight away.
- "Practice against bots" is a small link under the open tournaments, not a big tile. "New table" (admins only) says so.
  "Public tables" is now "Being played now"; when nothing is going it points to the tournaments above.
- Marketing: "See their faces. Hear the trash talk." section (`facesSection` in site.mjs: a drawn video wall, LIVE,
  the turn face big, a Talk wave, Hold to talk) on the home page and Game night; hero pill says "live video with friends".

## 2026-12-10: "show this screen" prize vouchers
- Sponsored-game option (admin form: "Prizes are vouchers", used at, good for N days). The winner taps "Get my voucher":
  no legal name or mailing address asked. `M.vouchers[token]` (24 hex, the link is the key), emailed to the winner.
- `/v/CODE/TOKEN` (`public/js/voucher.js`): sponsor, prize, winner, short code, a live ticking clock + moving shine (not a
  screenshot); staff HOLD the button 1.5 s to mark it used (once; 409 after, 410 when expired). API `/api/m/CODE/voucher/TOKEN[/use]`.
- Bar report counts vouchers issued/used ("winners back in"); a voucher night stays live in the report until vouchers lapse.
- Official rules gain a voucher paragraph (no cash value, once, within N days). Test: `VOUCHER=1 node test/sponsored.mjs`.
- Why: Scott asked to streamline sponsorship. Next steps discussed: sponsors self-serve + Stripe, then Tremendous gift cards.

## 2026-12-10: Sponsor a game, self-serve with Stripe
- `/sponsors/start/`: package ($49 one night, $149 four weekly nights: `PLANS` in `src/sponsor.js`), business, email,
  first start time, logo (shrunk to 256 px in the browser), 1-3 prizes, where vouchers are used, value, offer, agree box.
  Prizes are always vouchers at the sponsor's place, so we never handle prize money.
- `/api/sponsor/checkout` stores the order in the Lobby (`so:ID`, logo `sol:ID`), reserves a TV address nobody has
  (`/venue-free`: joes-pub, joes-pub-2 ...; `vr:` rows) and opens Stripe Checkout (suffix ABES DEN).
- Paid: `/sponsors/thanks/` -> `/api/sponsor/confirm` (reads the session from Stripe) AND the signed webhook
  `/api/stripe/webhook` both run `finish()`: Lobby `/so-take` lets one finisher through, makes the night(s) with
  `makeSponsored` (shared with the admin form now), a venue report key, emails the sponsor (game links, TV address,
  private report) and the team. A Stripe TEST key makes every game a hidden test run.
- Terms gain "For sponsors" (#sponsors). Test: `node test/sponsor-self.mjs` (DEV, `.dev.vars` STRIPE_SECRET_KEY=sk_test_dev
  skips Stripe; the test signs its own webhooks with whsec_localtest123).
- Keys: `~/forclaude/abesden-stripe.sh` (Scott runs it; reading Web Pros Stripe secrets is his to OK).
- Same day: closing a house table in /admin left no replacement (the Lobby still held its code); `/forget` now drops
  it from `house` and refills, and a house table missing over 2 min is remade.

## 2026-12-10: unique names
- Player names: Members `nm:<key>` -> owner email (key = lower case, letters and digits only, so "Scott", "scott" and
  "S c o t t" are one name). `/name` and `/profile` claim it (409 + `suggest` when taken; a profile still saves),
  `ensureNames()` once gives existing members their names, oldest account first. House words (abe, admin, dealer...) kept.
- Tables and tournaments seat a member under their claimed name via Members `/seat-name` (typing someone else's name
  at a table doesn't work); seat/start re-checked after that await. A member whose old name lost the tie is asked to pick one.
- App: `setName` is async and only saves locally once the server agrees; the home box, sit sheet and sign-up show
  "taken, try X" and fill in X. `refreshMember` takes the server's name.
- Table names unique among open games: `/api/tables` checks the public list and Lobby `tn:<key>` (empty tables are not
  listed, so the holder table is asked). Tests now use a fresh name per run. Test: `node test/names.mjs`.

## 2026-12-15: Cash prizes and a one-tap claim
- /admin "Cash prizes" checkbox (`sponsor.cash`): the sponsor (Web Pros, a bar, or an employer) pays each winner by Venmo, PayPal, Zelle or check. Official rules get a cash paragraph instead of "cannot be exchanged for cash"; section 6 says the claim is a button filled from the profile.
- Claim: the winner sees "Sending to" (name, address, email from their profile) and taps Claim my prize. Cash adds one box, "How should <sponsor> pay you?" (remembered on the device). Change opens the old fields. The confirm() popup is gone.
- Claim email and /admin claims table show "Pay to".
- Why: the owner asked whether Web Pros or an employer can offer cash with free entry (yes: no entry fee, no pot, prize only from the sponsor; employee prizes are taxable pay), and called the claim form clunky since we already have the info.
- Tremendous gift cards are on hold (NEXT.md has the terms findings).

## 2026-12-16: chips that move, and Sit out stays put

From the first cash-prize test game (one person and five bots, 555 hands, every proof verified, chips in = chips out in every hand):
- **Chips travel**: player -> their bet -> the pot -> the winner, in casino colours, with piles on the felt. The board
  cards and the winner's chips wait until the bets are in. Before, bets just appeared as a number.
- **Sit out** moved to the top bar on computers (table menu on phones). It used to live in the bottom bar, where the
  betting buttons replaced it. Pressed mid-hand, it waits for the hand to end instead of folding your cards.
- On a computer your seat ran about 30px under the bottom bar; it now rests on the rim above it.

**Later the same day: livelier bots, and test games that end**
- **Bots were far too tight**: in that test game they put chips in by choice on 8% of hands (3% heads-up). Now each has
  its own style tied to its name and they enter 25 to 50%. In simulation a six-player game takes about 190 hands
  instead of 560, and the new bots win more than their share against the old ones. They still see only their own cards.
- **A sponsored test game ends when the last real person is out**; the bots left are placed by their chips.
- Found on the way: a tournament table with only bots never dealt, because a table waited for a phone to connect.
  Tables now start themselves.

**/play sometimes showed no tournaments to join**
- The public list dropped any game after 6 quiet hours, but the Lobby still counted the four always-open tournaments
  as open, so it never replaced them. Opening any table cleaned the list up, and the next visit made new ones.
- `src/listed.js` is now the one rule for what is listed: an empty always-open tournament stays until someone sits.
  If someone sat down and 6 hours pass, the Lobby opens a fresh one. Test `test/listed.test.mjs`.

**Hand history, and chips on the TV**
- "What happened there?": a button under the result of each hand, plus "Hand history" in the table menu and on the
  tournament page. Who won and why, who had what, what each person won or lost, what your folded hand would have made,
  then every move street by street. Before, the only record was the shuffle checker behind the Fair button.
- Privacy: you see your own cards and the ones shown at the end, never what others folded (changed the same day: it
  first showed them once the proof opened).
- The bar TV now shows the same moving chips, sized for the room (one shared file, `chips.js`).

**Proofs open at the end in open tournaments and sponsored games**
- They used to open after every hand, so a player could look up what others had folded while still playing them. Now they
  open when the game ends, like regular tables. Every hand can still be checked then. Practice is unchanged.
- Decided against warnings or monitoring: every device checks proofs by itself, so nobody could tell who is studying whom.
- A paused tournament, or one where only bots are still acting, no longer opens its proofs after 30 quiet minutes: it
  takes a full day (`src/reveal.js`), so only an abandoned one opens early. Same for a paused cash table; a quiet one keeps the 30 minutes.

**12-18 Sponsor a game: first real Stripe test purchase.** Stripe is on in TEST mode with the Web Pros test key
`webpros-stripe-secret-key`. It is an older-style key with no `sk_test_` prefix, so the Worker secret `STRIPE_MODE=test`
marks test mode (`isTestKey`), and `~/forclaude/abesden-stripe.sh` asks Stripe for `livemode` instead of going by the
prefix. The webhook secret is in GCP `abesden-stripe-webhook-secret`. Scott paid by hand with card 4242: order done,
one hidden test night (voucher prizes, venue `zippy`). The headless browser can't finish Stripe Checkout because it gets
an hCaptcha, so card tests are done by hand. Going live = the live key `stripe-secret-key`, remove STRIPE_MODE, and a new webhook.

**12-18 Sponsor payments LIVE.** Scott ran `~/forclaude/abesden-stripe-live.sh go`: live key `stripe-secret-key` (Stripe confirmed livemode),
new live webhook (secret in GCP `abesden-stripe-webhook-secret-live`), Worker STRIPE_MODE=live. /api/sponsor/plans says test:false.
Back to test: `~/forclaude/abesden-stripe.sh`.
