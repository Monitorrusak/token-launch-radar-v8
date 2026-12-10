/* Value model: log(market cap / TVL) of traded families; miss = exp(mean |ln(market cap / fit)|), held out two ways (cv, wf).
   A term (the 4-week TVL carry too) stays only if both misses fall by more than the best of PLACEBOS noise columns. */
'use strict';

const PLACEBOS = 20;

const monthsLog = (f) => Math.log1p(f.months ?? UNDATED_MONTHS);
const COMMON_TERMS = {
  size: { key: 'size', label: 'Size curve (log TVL)', columns: (f) => [Math.log(f.tvl) - Math.log(1e8)] },
  category: { key: 'category', label: 'Category (ridge)', byCategory: true },
  growth: { key: 'growth', label: '7-day TVL growth', columns: (f) => [clamp(f.growth, -30, 30) / 10] },
};
const VALUE_TERMS = [
  COMMON_TERMS.size, { ...COMMON_TERMS.category, label: 'Category (ridge λ 20)', lam: 20 }, COMMON_TERMS.growth,
  { key: 'age', label: 'Months tracked', columns: (f) => [monthsLog(f)] },
  { key: 'chains', label: 'Chain count', columns: (f) => [Math.log(Math.max(1, f.chains))] },
  { key: 'breadth', label: 'Products per token', columns: (f) => [Math.log(f.members)] },
];
// Placebo column: the family key hashed (FNV-1a) into a seeded stream.
const valueNoise = (salt) => ({ key: 'noise', label: 'Placebo (hashed key)', columns: (f) => [seeded([...(f.key || '')].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), salt))() - 0.5] });
const valueTarget = (f) => Math.log(f.mcap) - Math.log(f.tvl);
const fitValue = (items, terms, cats) => { const d = designFor(terms, cats); return { d, b: fitHuberRidge(items.map(d.row), items.map(valueTarget), d.penalty) }; };
// The carry: TVL four weeks on at half its 7-day pace (pace clamped to +-25%).
const valueCarried = (f) => ({ ...f, tvl: f.tvl * (1 + (clamp(f.growth, -25, 25) / 100) * 0.5) ** 4 });
const valueMiss = (fit, f) => valueTarget(f) - dot(fit.d.row(f), fit.b);
const valueGain = (a, b) => [a.cv - b.cv, a.wf - b.wf];
const valueX = (x) => round(Math.exp(x), 3), valueKeys = (run) => run.kept.map((t) => t.key);

/** Forward selection in a fixed order, then the carry test. */
function valueChoose(fams, cats) {
  let kept = [], nz = null;
  const test = (t, f = fams) => heldOut(f, f.length, (tr) => fitValue(tr, t, cats), valueMiss, Math.abs), flat = test([]);
  const table = [termVerdict('flat', null, true, flat, Math.exp)]; let now = flat;
  const noise = () => { if (!nz) { const g = Array.from({ length: PLACEBOS }, (_, j) => valueGain(now, test([...kept, valueNoise(j)]))); nz = [0, 1].map((i) => Math.max(...g.map((x) => x[i]))); } return nz; };
  const step = (key, label, trial) => { const gain = valueGain(now, trial), ok = gain.every((g) => g > 0) && gain.every((g, i) => g > noise()[i]);
    table.push({ ...termVerdict(key, label, ok, trial, Math.exp), gain: gain.map(valueX), noise: nz?.map(valueX) }); return ok; };
  for (const t of [...VALUE_TERMS, valueNoise(-1)]) { const trial = test([...kept, t]); if (step(t.key, t.label, trial)) { kept = [...kept, t]; now = trial; nz = null; } }
  step('carry', '4-week TVL carry', test(kept, fams.map(valueCarried)));
  return { kept, table, final: now, flat };
}
const valueScore = (m) => { const a = m.map(Math.abs); return { median: valueX(quantile(a, 0.5)), within2: round(a.filter((v) => v <= Math.log(2)).length / a.length, 3) }; };

function valueStage(comps) {
  const cats = [...new Set(comps.map((f) => f.category))].sort(), run = valueChoose(comps, cats), T = run.final, band = (a, b) => [a, b].map((q) => quantile(T.misses, q));
  const inside = ([lo, hi]) => round(T.wfMisses.filter((m) => m >= lo && m <= hi).length / T.wfMisses.length, 3);  // cv bands, checked on wf misses
  const tv = comps.map((f) => f.tvl), missQ = band(0.25, 0.75), missQ2 = band(0.1, 0.9);
  return { run, fit: fitValue(comps, run.kept, cats), test: T, cats, comps, span: [Math.min(...tv), Math.max(...tv)], missQ, missQ2, in_band: inside(missQ), in_band80: inside(missQ2),
    scores: { model_wf: valueScore(T.wfMisses), flat_wf: valueScore(run.flat.wfMisses) } };
}
function valueRefit(V, resample) { const vf = fitValue(resample(V.comps), V.run.kept, V.cats), at = (r) => Math.exp(dot(vf.d.row(r.peer), vf.b)); at.b = vf.b; return at; }
const valuePrice = (V, peer) => Math.exp(dot(V.fit.d.row(peer), V.fit.b));

const valueRow = (r, { V }) => {
  const [lo, hi] = V.missQ, [lo2, hi2] = V.missQ2, [min, max] = V.span, at = (q, odds = 1) => Math.max(1, Math.round(r.launchValue * Math.exp(q) * odds));
  return { multiple: round(r.multiple, 4), launch_value_usd: Math.round(r.launchValue),
    launch_p25_usd: at(lo), launch_p75_usd: at(hi), implied_p25_usd: at(lo, r.odds), implied_p75_usd: at(hi, r.odds), implied_p10_usd: at(lo2, r.odds), implied_p90_usd: at(hi2, r.odds),
    extrapolated: r.peer.tvl < min || r.peer.tvl > max, value_factors: factorParts(V.fit, r.peer) };
};
function valueSection({ V }) {
  const R = V.run, F = V.fit, table = R.table, x = valueX;
  return { kept: valueKeys(R), families: V.comps.length, table, miss_cv: x(V.test.cv), flat_cv: x(R.flat.cv), miss_wf: x(V.test.wf), flat_wf: x(R.flat.wf), in_band: V.in_band, in_band80: V.in_band80, scores: V.scores,
    size_power: R.kept[0]?.key === 'size' ? round(1 + F.b[1], 3) : 1, base_b: round(F.b[0], 3), se: V.se.map((x) => round(x, 3)), placebo: { draws: PLACEBOS, noise: table.find((t) => t.key === 'noise') },
    // fit: the price with this token left out (LOO: misses[i] is comps[i]'s)
    peers: V.comps.map(({ key, name, category, tvl, mcap, months }, i) => ({ key, name, category, tvl, mcap, months, fit: Math.round(mcap * Math.exp(-V.test.misses[i])) })) };
}
