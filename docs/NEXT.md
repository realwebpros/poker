# Next
- [x] Name + domain: Abe’s Den at abesden.com (12-03).
- Full BLS signature check of drand in the browser (now: randomness == sha256(signature) + cross-check drand's own relay).
- Big tournaments: late sign-up, re-entry, "Play again", and hand-for-hand play near the end (now moves happen between each table's own hands).
- "Mental poker" zero-trust tables for private games (no one, not even the server, sees cards).
- Sounds, emoji reactions, hand history viewer in-app, host hand-off if the host leaves.

## Brand (Scott, 2026-12-09)
- [x] **Logo rethink**: Scott picked C "Your hand" 12-09, live everywhere: Scott isn't digging the red penny seal. Try a logo that is a picture of the app itself
      (a phone with the table and a face on it, or the table from above), and show it beside the current seal at real size.

## Members + sponsored tournaments (2026-12-03)
- [x] Scott runs `bash ~/forclaude/wpn-email-setup.sh` (DNS for wpn.us in SES + worker SES secrets; both were blocked for Claude).
- [x] Once SES shows wpn.us verified: set `MAIL_FROM` to `Abe’s Den <noreply@wpn.us>` in wrangler.jsonc and redeploy.
- [ ] Lawyer reads one generated `/rules?m=CODE` page before the first real prize.
- [x] Sponsor billing: self-serve Stripe page (12-10), replaces invoicing.
- [ ] Lobby `r:ip:*` rate rows are never pruned (tiny); prune if the Lobby grows.

## Next up (Scott, 2026-12-03)
- [x] **Bar TV view** (LIVE 12-03 at /tv/CODE; venue address /tv/joes-pub for a Simpleshow Web page slide, 12-03): a big-screen page for a venue's TV (e.g. /tv/CODE): sponsor logo, live standings, the final table
      big, blind clock, "join from your phone" QR. Ties to Simpleshow (which already runs TVs in businesses).
- [ ] **Paid private tables**: the host pays a small fee to create a private table and invites family/crew; players free.
      Fee is for the software, never tied to chips or prizes (keeps it clear of gambling). Needs Stripe + a price decision.
- [ ] Sponsor ads beyond the card: optional short sponsor video at level breaks (a later step).
- [x] Team nights / customer events (12-03): sponsored tournament with **Private** (unlisted) + **Only for emails ending in** a company domain.
- [ ] Ideas from Scott: employers sponsor a prize for teams after work; vendors host customer poker nights as a sales tool.
      Pricing for companies to be decided (per event). Employer prizes to employees are usually taxable pay: the company's HR handles it.

## Ideas (Scott, 12-03)
- Same concept beyond Hold'em: other card/table games on the same rails (members, sponsors, TV, cams, fair shuffle). Not started.

## 2026-12-04
Listed on webpros.net/work (Free public sites card: web, phone app, bar TV; "Free · play chips only, no gambling").

## Sponsorship, streamlined (12-10)
- [x] Show-this-screen vouchers (12-10).
- [x] Sponsor a game page with Stripe (12-10, TEST mode; test purchase + sponsor email OK 12-18; Scott OK'd $49/$149 12-18).
- [x] Sponsor payments LIVE 12-18 (`abesden-stripe-live.sh go`; undo = `abesden-stripe.sh`). First real sponsor: watch the order go to done.
- [ ] Digital gift card prizes (Scott 12-18: **Giftbit is the way to go**): Setup steps for Scott: `~/forclaude/giftbit-setup.md`; key script `~/forclaude/abesden-giftbit.sh testbed|live` (Secret Manager `giftbit-api-key-<mode>`, Worker GIFTBIT_KEY + GIFTBIT_MODE). 12-17 Scott dropped Tremendous (keeps money left unused after a year) for **Giftbit**. Giftbit terms read 12-17 (giftbit.com/terms, /faq, /developers): no API or platform fees, face value only (2.9% if funded by card, bank transfer free); earns from brand margins. Standard rewards have no claim-by date (terms 6.3 caps how long the sender keeps one open at a year and keeps expired unclaimed amounts "unless otherwise agreed": pick Standard, confirm in writing). Unused balance is refundable; an account with no orders for 12 months goes inactive and can be closed 6 months later with the balance refunded (a fee only if we ignore refund notices). Bans "Gambling" (we take no player money, but get a written OK for a play-chips poker prize); 4.4(c) bars acting "as a service bureau", so Web Pros is the prize giver, as with Tremendous. Sender can limit brands (single, a 3-5 shortlist, or full catalog): leave out the prepaid Visa (expires in 6 months, rest forfeited). Free sandbox (Testbed); production after a business check. Nothing on W-9/1099: we track that ourselves (next item). Before any build: lawyer plus Giftbit's written OK.
- [x] DROPPED (Scott 12-17, again 12-18: not using Tremendous; kept for the record) ON HOLD (12-15, Scott: "a huge hassle just to help people out"): digital gift cards via Tremendous. Terms checked 12-15: no contest/prize wording; their banned list has "Internet Gambling Entities" (defined by taking player money, which we never do) and "Money transmitter"; the platform terms require a license to pay out other businesses' money, so Web Pros would have to be the prize giver (sponsor buys a package, we pay prizes as our own cost). Before any build: lawyer, plus a written OK from Tremendous. Catalog can exclude Visa; charity option exists; W-9 collection built in; sandbox keys free.
- [ ] Track each winner's yearly prize total ($600 -> 1099).
- [x] /admin Sponsor orders card (12-18).
- [x] /admin Start now for sponsored games (12-18).
- [x] Short nights (12-18): fewer than 2 players at the start time -> sign-ups stay open 15 min (a 2nd player starts it at once) -> then per game `sponsor.alone`: 'cancel' (default) or 'win' (lone player gets 1st). Emails the team + a self-serve sponsor. A cancelled PAID night earns a free re-run (Scott 12-18): Lobby order `credits`/`reruns`/`rerunKey`, sponsor books it at `/sponsors/rerun/?o=&k=` (link in the cancel email, also on the /admin order card); terms say so. Test `node test/rerun.mjs`.
- [ ] **Plug-in TV kit for bars** (Scott 12-18: yes). A Fire TV Stick set up at the bench: registered to the Web Pros Amazon account,
      Simpleshow TV app + the "starts by itself" grant (~/simpleshow/tv-app/README "Kit setup"), paired to a Simpleshow channel
      in OUR account whose one slide is `abesden.com/tv/<venue>`, bar's Wi-Fi pre-entered if they send it, shipped with the
      remote and a one-line card. Cost ~$40-50 stick + shipping + Simpleshow $2-4/mo. Then an add-on on /sponsors/start/
      (or free with the four-night pack). FIRST: test on Scott's own stick (Zippy test game, Sun 12-20 7 pm, slide
      abesden.com/tv/zippy): chip animations smooth? connected all evening? switches from countdown to the live table by itself?
- [ ] **Name (Scott thinking, 12-18):** "Abe's Den" is hard to remember. Even Scott says "Abe's place" or forgets it. He owns
      luckyducky.app (Porkbun, parked) and likes a cute duck mascot. Concern raised: "Lucky Ducky" / "Lucky Duck" are registered
      for gaming and bingo machines (a cartoon-duck logo), and DuckyLuck / 1uckyDuck are casinos. Options: a lawyer clearance
      check, or file our own trademark application (the examiner checks for conflicts), or go ahead and rebrand if a letter
      ever comes. If renamed: keep abesden.com forwarding (Google sign-in origin, Stripe "ABES DEN", TV addresses, emails).
