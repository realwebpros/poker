# Square Deal

Texas Hold'em with friends: play chips only, cash games and sit-and-go tournaments, and a shuffle
anyone can check. Live at https://squaredeal.sales9745.workers.dev

## The shuffle, in one paragraph

Before each hand the server publishes the SHA-256 fingerprint of a secret and names a **future**
[drand](https://drand.love) round (a public random number nobody can predict). Every seated player's
phone sends its own random number. When the drand round is published, everything is mixed with
HMAC-SHA256 into a key that drives a Fisher-Yates shuffle with rejection sampling (no modulo bias).
After the hand (or the game) the secret is revealed and every phone recomputes the deck and checks
each card. Code: [`public/js/shuffle.js`](public/js/shuffle.js), the same file the server and the
browser both run. Plain-words explanation: [`public/fair.html`](public/fair.html).

## Check a hand yourself

- In the browser: `https://squaredeal.sales9745.workers.dev/verify?t=TABLECODE&h=HANDNUMBER`
- Or by hand: fetch `/api/t/TABLECODE/hands/N` and run `verifyHand(record)` from `shuffle.js`
  (works in any modern browser or Node 20+). Confirm the drand round at
  `https://api.drand.sh/52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971/public/ROUND`.

## What it does not prove

While a hand is in play the server knows the cards, like a dealer. The proofs show the deck was fair
and never changed; they cannot show nobody peeked. Each player's device only ever receives its own
hole cards (see `view()` in [`src/table.js`](src/table.js)).

## Run the tests

    npm test        # rules engine + shuffle (300 random games conserve chips; chi-square bias test)

## License

The shuffle and verifier files are MIT. The rest is published for transparency, all rights reserved.
See [LICENSE](LICENSE).
