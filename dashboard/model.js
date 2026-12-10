/* Model assembly: prices every pre-token protocol, then writes the board. Pure: no clock, network or randomness. */
'use strict';

const BOOT = 200, GUARD = 0.5;  // GUARD halves the odds for a traded sibling name or an inferred parent

/** Every pre-token row priced and sorted; rank bands from BOOT seeded refits on resampled tokens and peers. */
function price(snap) {
  const buckets = sortIntoBuckets(snap), fams = groupTradedTokens(snap), V = valueStage(fams.filter((f) => f.mcap > 0 && f.tvl > 0));
  const sibling = new Map(fams.filter((f) => f.leadWord.length >= 4).map((f) => [f.leadWord, f])), parented = new Set(buckets.parented);
  const peerOf = (p) => ({ ...asPeer(p, snap.as_of), parented: +parented.has(p), twin: +sibling.has(firstWord(p.name)) });
  const pop = [...fams.map((f) => ({ ...f, parented: 0, twin: 0, y: 1 })), ...buckets.ranked.map((p) => ({ ...peerOf(p), y: 0 }))], O = oddsStage(pop);
  const rows = buckets.ranked.map((p) => {
    const peer = peerOf(p), multiple = valuePrice(V, peer), { now, later, hazard } = oddsAt(O.fit, peer);
    const twin = sibling.get(firstWord(p.name)), guard = (twin || parented.has(p)) && !O.run.kept.some((t) => t.key === 'parent' || t.key === 'twin') ? GUARD : 1, launchValue = peer.tvl * multiple;
    return { p, peer, multiple, launchValue, now, later, hazard, guard, twin, parent: parented.has(p), odds: hazard * guard, implied: launchValue * hazard * guard };
  }).sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  const rand = seeded(20261214), resample = (a) => a.map(() => a[Math.floor(rand() * a.length)]), ranks = rows.map(() => []), coef = [];
  for (let b = 0; b < BOOT; b++) {
    const multipleOf = valueRefit(V, resample), hazardOf = oddsRefit(O, resample);
    coef.push(multipleOf.b);
    const vals = rows.map((r) => r.peer.tvl * multipleOf(r) * hazardOf(r.peer) * r.guard);
    vals.forEach((v, i) => ranks[i].push(1 + vals.filter((w) => w > v).length));
  }
  rows.forEach((r, i) => { r.band = [0.1, 0.9].map((q) => Math.round(quantile(ranks[i], q))); });
  V.se = [0, 1].map((j) => { const c = coef.map((b) => b[j]), m = mean(c); return Math.sqrt(mean(c.map((x) => (x - m) ** 2))); });   // bootstrap standard errors of the intercept and the size slope
  return { buckets, watch: new Set(snap.watchlist), V, O, rows, asOf: snap.as_of };
}

function build(snap, scenario, priced) {
  const sc = { ...SCENARIO, ...scenario }, run = priced || price(snap);
  const rows = run.rows.map((r, i) => ({ rank: i + 1, ...ledgerRow(r, run), ...valueRow(r, run), ...oddsRow(r, run), implied_value_usd: Math.max(1, Math.round(r.implied)), rank_band: r.band, ...farmRow(r, run, sc) }));
  return { as_of: run.asOf, scenario: sc, boot: BOOT, rows, value: valueSection(run), odds: oddsSection(run), ledger: ledgerSection(run, snap), farm: farmSection(rows) };
}

globalThis.Radar = { build, price, usd, SCENARIO, FARM_PER_HOUR };
