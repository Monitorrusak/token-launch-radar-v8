# token-launch-radar-v8

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Monitorrusak/token-launch-radar-v8/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Monitorrusak/token-launch-radar-v8/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Radar** reads DefiLlama's sealed snapshot and accounts for all 758 protocols exactly once: 198 that record no token are ranked, 416 whose token already trades are the comparables (128 of them priced, grouped by ticker into 96 priced tokens), and 144 are set aside by a stated rule (bridges, liquid staking and restaking, exchange products, versioned and wrapped names). All 40 watchlist protocols are on the board. The All protocols tab lists every one of the 758 with its lane and reason.

An implied value is built from the protocol's own figures:

`implied value = TVL x multiple x launch odds`

- **Multiple**: a Huber ridge fit of log(market cap / TVL) on the 96 priced tokens. Candidate terms (size curve, category with a ridge penalty of 20, 7-day growth, months tracked, chain count, products per token) are tried in a fixed order and kept only if both held-out misses fall by more than the best of 20 hashed-noise columns. Only the size curve survives: market cap grows as TVL^0.49 (bootstrap SE 0.11). Held-out miss, model against a flat multiple: leave-one-out mean x4.40 against x5.29 (median x3.39 against x4.33); walk-forward mean x4.15 against x5.31 (median x2.73 against x4.53). The placebo column is rejected, and the page prints every verdict.
- **Carry, tested and dropped**: TVL carried four weeks at half its 7-day pace lowers both misses, but only by x1.006, under the noise bar of x1.009 and x1.023, so it gets no exemption and is not in the formula.
- **Odds**: a ridge logit of which protocols record a token (96 + 136 token families against the 198 ranked rows), by months with no token, category and 7-day growth; size is tested and rejected. Held-out Brier is 0.178 against 0.249 for the base rate (10-fold) and 0.217 against 0.366 walk-forward; the AUC is 0.81 and 0.67. The rank uses the chance of a launch within 12 months; a farm uses the chance of a launch inside its own horizon. The score is fitted on "has a token now", not on dated launch events, which the snapshot does not hold.
- **Parent and twin marks, tested and refused**: an inferred parent (at or above the floor, passing every visible rule, yet off the watchlist; 20 rows) would lower the Brier score, but only no-token rows carry the mark, so its gain is built into the label and the term is refused. A twin (a name that starts like a traded token's, marked on both sides, 8 rows) does not lower both scores. So the halving of the odds for those rows (23 of 198) stays an assumption, and the page says so.
- **Bands**: each implied value carries a P25–P75 and a P10–P90 range from the held-out misses; walk-forward, 59% of tokens fall inside the first (aim 50) and 78% inside the second (aim 80). A rank band from 200 seeded refits (P10–P90) sits under every rank.

**Farm plan**: eleven dated steps per protocol, each with its dollar cost and its hands-on and elapsed time (verify, size, fund, position, points, weekly cadence, holding cost, risk cap, exit trigger in dollars of TVL, claim and sell with slippage and vest drift, verdict), a calendar, cost tiles, a chance of a net gain and a net-by-deposit grid (six deposits, three drop shares). The stated scenario is $10,000, 10% of the launch to depositors, 12 weeks; the board re-costs every plan at another deposit, drop share (3–15%) or horizon (4–52 weeks). A FARM call needs a positive net, $10 or more per hands-on hour, odds at least 1.25x break-even and TVL not down 20% in 7 days.

At the stated scenario the board calls **0 FARM, 32 MARGINAL and 166 SKIP**, and 3 FARM, 35 MARGINAL and 160 SKIP at each protocol's best deposit within its cap (0.25% of TVL); 147 rows lose money at any size. Every MARGINAL row misses the $10-an-hour bar (half also miss the odds bar); the closest, GoonFi, makes $9.32 an hour. Other horizons barely move this: 4, 8, 26 and 52 weeks give 0, 0, 1 and 0 FARM, and a 7.5% drop share gives 0. The board shows the best-deposit FARM calls in its "Best farms in view" rail and what each near miss still needs under "Closest to FARM". The exit trigger is credited with 25% of the expected loss, an assumption; FARM calls at a credit of 0 / 25 / 50 / 75% are 0 / 0 / 2 / 4. The chance of a net gain (launch odds inside the horizon times the share of held-out value misses under which the drop covers the costs) has a median of 5% and a maximum of 12%: a FARM call is a positive expectation, not a likely win.

**The page**: five proof cards, the formula with the first row worked by hand, the ranked board (filters by chain, category, tier, call, rising 7 days and under 6 months; CSV or JSON export of the rows in view), and a detail view per protocol (`#/p/<slug>`) with the factor walk, a log-log chart of market cap against TVL with the size curve and its band, the five nearest priced tokens with their leave-one-out price, and the farm plan. The All protocols tab (`#/ledger`) has a Priced comps view: each of the 96 tokens with its market cap, its price refit without it, and the miss.

The model is a set of plain scripts in `dashboard/` that share one scope. `main.ts` runs them in Node to write `board.json` and prints its FNV-1a checksum; the static page runs the same files in the browser on the same snapshot and shows whether its board equals `board.json` row for row and step for step, with both checksums. That check proves file, page and code agree; it does not prove the model right. There is no clock and no network, so two runs write the same bytes.

## Run it

```sh
mkdir out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

Open `out/dashboard/index.html` (no network needed). `node tools/shoot.mjs --out out` retakes the three screenshots at 1440x900 with headless Edge or Chrome (the board, GoonFi's detail page, and the MARGINAL rows sorted by net dollars an hour); run `main.ts` again afterwards so they land in the dossier.

- `main.ts`: the entrypoint (Node 22, standard library only): board.json, data.js, dashboard/, screenshots/, dossier.json.
- `dashboard/core.js`: the stated scenario, small maths, ridge fits, held-out tests and the term chooser.
- `dashboard/ledger.js`, `value.js`, `odds.js`, `farm.js`: buckets and token families; the multiple and its tests; the launch odds; the farm plans. `model.js` composes the board.
- `dashboard/page.js`, `style.css`, `index.html`: the board, the filters, the All protocols ledger and the detail view.
- `lib/gate.ts`: the gate's board rules, checked before anything is written.
- `vendor/makefun-board.ts`: make.fun's dossier library, unchanged from the kit.

Implied values are this board's own claim from the snapshot, not a forecast that any token will launch, and not financial advice. DefiLlama recording no token is not proof that none exists.

---

<sub>Entered on [make.fun](https://make.fun/?ref=p10r0j8a&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
