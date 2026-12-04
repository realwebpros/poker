# Next
- Pick the final name + domain, then attach the custom domain to the Worker.
- Full BLS signature check of drand in the browser (now: randomness == sha256(signature) + cross-check drand's own relay).
- Big tournaments: late sign-up, re-entry, "Play again", and hand-for-hand play near the end (now moves happen between each table's own hands).
- "Mental poker" zero-trust tables for private games (no one, not even the server, sees cards).
- Sounds, emoji reactions, hand history viewer in-app, host hand-off if the host leaves.

## Members + sponsored tournaments (2026-12-03)
- [x] Scott runs `bash ~/forclaude/wpn-email-setup.sh` (DNS for wpn.us in SES + worker SES secrets; both were blocked for Claude).
- [x] Once SES shows wpn.us verified: set `MAIL_FROM` to `Square Deal <noreply@wpn.us>` in wrangler.jsonc and redeploy.
- [ ] Lawyer reads one generated `/rules?m=CODE` page before the first real prize.
- [ ] Sponsor billing is offline for now (invoice); Stripe later if it sells.
- [ ] Lobby `r:ip:*` rate rows are never pruned (tiny); prune if the Lobby grows.

## Next up (Scott, 2026-12-03)
- [x] **Bar TV view** (LIVE 12-03 at wpn.us/tv/CODE; next: a Simpleshow slide that shows it): a big-screen page for a venue's TV (e.g. /tv/CODE): sponsor logo, live standings, the final table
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
