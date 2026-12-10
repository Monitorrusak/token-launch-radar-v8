/* Launch Radar page: paints board.json, recomputes the board here and checks it. Routes: #/, #/ledger, #/p/<slug>. */
(function () {
const R = Radar, SNAP = RADAR_SNAPSHOT, FILE = RADAR_BOARD, usd = R.usd, D = R.SCENARIO, $ = id => document.getElementById(id), app = $('app'), J = JSON.stringify;
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'), on = (ev, f) => app.addEventListener(ev, f);
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%', p0 = x => pct(x, 0), f1 = x => x.toFixed(1), f2 = x => x.toFixed(2), f3 = x => x.toFixed(3), x1 = x => '×' + f1(x), x2 = x => '×' + f2(x), x3 = x => '×' + f3(x), p4 = x => x.toPrecision(4), mo = m => m === null ? 'n/a' : f1(m), rng = (a, c) => usd(a) + '–' + usd(c).slice(1);
const signed = x => (x < 0 ? '-' : '+') + usd(Math.abs(x)), net = x => signed(Math.round(x)).replace(/\.00$/, ''), change = x => x === null ? 'n/a' : (x > 0 ? '+' : '') + f1(x) + '%', sf = x => {const i = Math.min(3, Math.floor(Math.log10(x) / 3)); return p4(x / 10 ** (3 * i)) + ('kMB'[i - 1] ?? '')};
const vs = (a, c, f = x1) => f(a) + ' vs ' + f(c), each = (list, f) => list.map(f).join(' / ');
// a priced token; Miss: its cap over the price refit without it (LOO)
const COMP = ['<Token', 'TVL', 'Mcap', 'LOO fit', 'Miss'], comp = (f, s = '') => [esc(f.name) + s, usd(f.tvl), usd(f.mcap), usd(f.fit), (f.mcap > f.fit ? '×' : '÷') + f1(Math.max(f.mcap / f.fit, f.fit / f.mcap))];
const START = {q: '', cat: '', chain: '', tier: '', quick: '', call: '', sort: 'rank', dir: 1, dep: D.deposit, share: D.share, wk: D.weeks, lane: ''};
let st = {...START}, view = 'board', base = FILE, proof, priced;
const boardFor = () => st.dep === D.deposit && st.share === D.share && st.wk === D.weeks ? base : R.build(SNAP, {deposit: st.dep, share: st.share, weeks: st.wk}, priced ||= R.price(SNAP));
// FNV-1a of board.json's bytes
const fnv = o => (new TextEncoder().encode(J(o) + '\n').reduce((h, c) => Math.imul(h ^ c, 16777619), 0x811c9dc5) >>> 0).toString(16).padStart(8, '0');
// proof: this run equals board.json, row by row and in every other field
function check(f) {
	const rs = f.rows, same = rs.map((r, i) => J(r) === J(FILE.rows[i])), equal = same.filter(Boolean).length;
	return {equal, sums: [fnv(f), fnv(FILE)], steps: rs.reduce((n, r, i) => n + (same[i] ? r.farm_steps.length : 0), 0),
		ok: equal === rs.length && rs.length === FILE.rows.length && Object.keys(f).every(k => k === 'rows' || J(f[k]) === J(FILE[k]))};
}

// the hash carries the view: #/?tier=watch&sort=farm.net_per_hour&dir=-1
const query = () => new URLSearchParams(Object.entries(st).filter(([k, v]) => v !== START[k])).toString();
const hash = v => '#/' + (v === 'board' ? '' : v) + (query() ? '?' + query() : ''), VIEWS = {board: drawBoard, ledger: drawList};
function route() {
	const [path, q] = location.hash.replace(/^#\/?/, '').split('?'), slug = path.startsWith('p/') ? decodeURIComponent(path.slice(2)) : null;
	if (q !== undefined) {st = {...START}; for (const [k, v] of new URLSearchParams(q)) if (k in START) st[k] = typeof START[k] === 'number' ? +v : v}
	view = VIEWS[path] ? path : 'board';
	const b = boardFor();
	$('hl').textContent = `${b.rows.length} pre-token protocols ranked by implied value, farm plans costed at ${usd(b.scenario.deposit)} for ${b.scenario.weeks} weeks.`;
	$('meta').textContent = `Snapshot ${b.as_of} · floor ${usd(SNAP.floor_usd)}`;
	slug === null ? VIEWS[view](b) : detail(b, slug);
	app.removeAttribute('aria-busy');
}
function go() {history.replaceState(null, '', hash(view)); route()}

// filters: a chip's count is taken over the rows that pass every OTHER filter
const TIERS = [['watch', 'Watchlist', r => r.watchlist], ['parent', 'Parent inferred', r => r.parented], ['floor', 'Below the floor', r => !r.watchlist && !r.parented]];
const QUICK = [['up', 'Rising 7d', r => r.change_7d >= 5], ['young', 'Under 6 mo', r => (r.months_no_token ?? 99) < 6]];
const CALLS = ['FARM', 'MARGINAL', 'SKIP'].map(c => [c, c, r => r.farm.call === c]), CHIPS = {tier: TIERS, quick: QUICK, call: CALLS};
const COLS = [['rank', '#'], ['name', 'Protocol', 'l'], ['tvl_usd', 'TVL'], ['change_7d', '7d'], ['months_no_token', 'Months'], ['multiple', '× Mult'], ['launch_value_usd', '= Launch'], ['launch_odds', '× Odds'], ['implied_value_usd', '= Implied'], ['farm.net_usd', 'Call · net', 'l'], ['farm.net_per_hour', '$ / hour']];
const get = (r, p) => p.split('.').reduce((o, k) => o[k], r);
const has = (...s) => {const q = st.q.trim().toLowerCase(); return !q || s.some(x => x.toLowerCase().includes(q))};
const passes = (r, skip) => has(r.name, r.slug) && (!st.cat || r.category === st.cat) && (!st.chain || r.chains.includes(st.chain)) && Object.keys(CHIPS).every(k => k === skip || !st[k] || (CHIPS[k].find(x => x[0] === st[k])?.[2](r) ?? 1));
const visible = b => b.rows.filter(r => passes(r)).sort((a, c) => {const x = get(a, st.sort) ?? -999, y = get(c, st.sort) ?? -999; return ((typeof x === 'string' ? x.localeCompare(y) : x - y) || a.rank - c.rank) * st.dir});
// the rows in view: CSV (table columns), JSON (all fields)
function save(v) {
	const rows = visible(boardFor()), K = ['slug', 'category', 'farm.call', ...COLS.map(c => c[0])], a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([v > 'D' ? J(rows) : [K, ...rows.map(r => K.map(k => J(get(r, k))))].join('\n')]));
	a.download = 'radar.' + v.toLowerCase(); a.click();
}
function pick(k, v) {
	if (k === 'x') return save(v);
	if (k === 'clear') st = {...START};
	else if (k === 'sort') {st.dir = st.sort === v ? -st.dir : ['rank', 'name'].includes(v) ? 1 : -1; st.sort = v}
	else {if (k === 'tier') view = 'board'; st[k] = typeof START[k] === 'number' ? +v : st[k] === v && v ? '' : v}
	go();
}
const chips = (b, k, all, list = CHIPS[k], rows = b.rows.filter(r => passes(r, k))) => `<div class="chips">${[...(all ? [['', all]] : []), ...list].map(([v, t, f]) => `<button data-k="${k}" data-v="${v}" class="${st[k] === v ? 'on' : ''}">${t} <b>${f ? rows.filter(f).length : rows.length}</b></button>`).join('')}</div>`;
const sel = (k, label, list, all, fmt = x => x) => `<select data-k="${k}" aria-label="${label}">${(all ? [''] : []).concat(list).map(v => `<option value="${esc(v)}"${String(v) === String(st[k]) ? ' selected' : ''}>${v === '' ? all : esc(fmt(v))}</option>`).join('')}</select>`;
const tabs = b => `<nav class="chips">${[['board', 'Pre-token, ranked', b.rows.length], ['ledger', 'All protocols', b.ledger.total]].map(([v, t, n]) => `<a class="${view === v ? 'on' : ''}" href="${hash(v)}">${t} <b>${n}</b></a>`).join('')}</nav>`;
const search = () => `<input type="search" id="q" aria-label="Search" placeholder="Search protocol or slug" value="${esc(st.q)}">`;
const range = (k, t, lo, hi, s, v) => `<label>${t} <input type="range" data-k="${k}" aria-label="${t}" min="${lo}" max="${hi}" step="${s}" value="${st[k]}"> <b>${v}</b></label>`;
const tbl = (cls, cols, rows) => `<table class="${cls}"><tr>${cols.map(c => `<th${c[0] === '<' ? ' class="l"' : ''}>${c.replace('<', '')}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${cols[i][0] === '<' ? 'l' : 'n'}">${v}</td>`).join('')}</tr>`).join('')}</table>`;
const call = (c, t = c) => `<span class="call ${c}">${t}</span>`, small = (...t) => t.filter(Boolean).map(x => `<small>${x}</small>`).join(''), td = (c, m, s) => `<td class="${c}">${m}${s ? `<span class="sub">${s}</span>` : ''}</td>`;
const tiles = (cls, list) => `<div class="tiles${cls}">${list.map(([t, v]) => `<div><b>${v}</b><span>${t}</span></div>`).join('')}</div>`;

// five proof cards, then the formula with its first worked row
function strip(b) {
	const L = b.ledger, V = b.value, O = b.odds, k = proof, n = b.rows.length, v = b.rows.map(r => r.implied_value_usd), watch = b.rows.filter(r => r.watchlist).length, r = b.rows[0], leak = V.placebo.noise.kept || O.placebo.kept;
	const once = L.accounted && L.ranked + L.traded + L.excluded === L.total, all = watch === L.watchlistTotal, shown = v.every((x, i) => Number.isInteger(x) && x > 0 && (!i || x <= v[i - 1])), good = k && k.ok;
	const ok = x => x ? 'OK' : 'FAIL', cl = x => x ? 'ok' : 'bad', big = (a, c) => `<b>${a} <i>${c}</i></b>`;
	const card = ([c, h, body, key]) => `<div class="cell ${c}"${key ? ` data-k="tier" data-v="${key}"` : ''}><span>${h}</span>${body}</div>`;
	return `<div class="cells">${[
		[cl(all), 'Watchlist covered', big(`${watch}/${L.watchlistTotal}`, ok(all)) + small(`all ranked, plus ${n - watch} more`), 'watch'],
		[cl(shown), 'Every ranked row has a value', big(`${n}/${n}`, ok(shown)) + small(`${usd(v[0])} down to ${usd(v[n - 1])}, in order`)],
		[k ? cl(good) : '', 'Page vs board.json', big(k ? ok(good) : '…', k ? 'equal' : 'recomputing') + small(k ? `${k.equal}/${n} rows, ${k.steps.toLocaleString('en-US')} steps match Node` : 'board.json shown meanwhile', k && `FNV-1a ${k.sums.join(k.sums[0] === k.sums[1] ? ' = ' : ' ≠ ')} (board.json)`)],
		[cl(once), `<a href="${hash('ledger')}">${L.total} protocols</a>, each once ${ok(once)}`, `<b class="seg">${[[L.ranked, 'au'], [L.traded, 'bl'], [L.excluded, 'd']].map(([x, c]) => `<i style="flex:${x};background:var(--${c})"></i>`).join('')}</b>` + small(`${L.ranked} ranked · ${L.traded} record a token · ${L.excluded} set aside`)],
		[cl(!leak), 'Held-out check, walk-forward', `<b>${x1(V.miss_wf)} <i>miss vs ${x1(V.flat_wf)} flat</i> <u class="${leak ? 'down' : 'up'}">${leak ? 'PLACEBO LEAK' : 'placebo rejected'}</u></b>`
			+ small('miss = e^(mean |ln cap − ln price|), tokens held out', `<abbr title="leave-one-out bands, checked walk-forward">P25–P75 holds ${p0(V.in_band)} (aim 50), P10–P90 ${p0(V.in_band80)} (aim 80)</abbr>`,
				`odds Brier ${vs(O.brier_wf, O.base_wf, f3)} base · AUC ${f2(O.auc_cv)} 10-fold, ${f2(O.auc_wf)} walk-forward`)]].map(card).join('')}</div>
<p class="formula"><b>implied value</b> = <span>TVL</span> × <span>multiple</span> × <span>odds from months with no token</span> <em>e.g. ${esc(r.name)}: $${sf(r.tvl_usd)} × ${p4(r.multiple)} × ${pct(r.launch_odds, 2)} = <strong>$${sf(r.implied_value_usd)}</strong></em></p>`;
}

function tr(r, top) {
	const f = r.farm, u = r.change_7d, ch = r.chains, lg = x => clamp(Math.log(x / 3e5) / Math.log(top * 10 / 3e5), 0, 1) * 100, seg = (a, c) => `left:${lg(a).toFixed(0)}%;width:${Math.max(3, lg(c) - lg(a)).toFixed(0)}%`;
	return `<tr data-slug="${r.slug}">${td('n', r.rank, r.rank_band.join('–'))}${td('l', `<a href="#/p/${r.slug}">${esc(r.name)}</a>` + [[r.watchlist, 'w', 'WATCH'], [r.parented, 'p', 'PARENT?'], [r.twin, 'p', '≈' + esc(r.twin)], [r.thin, '', 'THIN'], [r.extrapolated, '', 'EXTRAP']].map(([x, c, t]) => x ? `<span class="tag ${c}">${t}</span>` : '').join(''),
		`${r.category} · ${ch[0]}${ch.length > 1 ? ' +' + (ch.length - 1) : ''}`)}${td('n', usd(r.tvl_usd))}${td('n ' + (u > 0 ? 'up' : u < 0 ? 'down' : ''), change(u))}${td('n', mo(r.months_no_token))}`
		+ td('n', r.multiple.toPrecision(3)) + td('n', usd(r.launch_value_usd)) + td('n', pct(r.launch_odds), r.guard < 1 && pct(r.hazard) + '×½') + td('n val', `<i class="rg"><s style="${seg(r.implied_p10_usd, r.implied_p90_usd)}"></s><u style="${seg(r.implied_p25_usd, r.implied_p75_usd)}"></u><em style="left:${lg(r.implied_value_usd).toFixed(0)}%"></em></i><b>${usd(r.implied_value_usd)}</b>`, rng(r.implied_p25_usd, r.implied_p75_usd))
		+ td('f', call(f.call, f.call + ' ' + net(f.net_usd)), `${p0(f.odds)} odds, needs ${p0(f.breakeven_odds)}`) + td('n ' + (f.net_per_hour > 0 ? 'up' : 'down'), signed(f.net_per_hour), `best ${usd(f.best_deposit)}`) + '</tr>';
}
// rail: best and closest farms, then the held-out term tests
function rail(b, rows) {
	const F = b.farm, V = b.value, O = b.odds, Z = V.table.find(e => e.key === 'carry'), dep = usd(b.scenario.deposit), top = (l, k) => [...l].sort((a, c) => get(c, k) - get(a, k)).slice(0, 4), best = top(rows, 'farm.best.net_per_hour');
	const near = top(rows.filter(r => r.farm.call === 'MARGINAL'), 'farm.net_per_hour'), gap = f => [f.net_per_hour < R.FARM_PER_HOUR && `+${usd(R.FARM_PER_HOUR - f.net_per_hour)}/h`, f.cover < F.cover_min && `odds ×${f2(F.cover_min / f.cover)}`].filter(Boolean).join(', ');
	const flag = e => /noise|placebo/.test(e.key) ? '<b class="down">rejected</b>' : e.key === 'flat' ? 'base' : e.kept ? '<b class="up">kept</b>' : 'no';
	const terms = (T, name, f, flat, h) => tbl('terms', ['<' + name, h, 'Walk', ''], T.table.map(e => [e.key === 'flat' ? flat : esc(e.label), f(e.cv), f(e.wf), flag(e)]));
	const link = (r, sub, c, v) => `<a class="best" href="#/p/${r.slug}"><span>${esc(r.name)}<i>${sub}</i></span>${call(c)}<b class="${v > 0 ? 'up' : 'down'}">${signed(v)}/h</b></a>`;
	return `<aside class="rail"><section><h2>Best farms in view <span>net $/h at each one's best deposit</span></h2>${best.map(r => link(r, 'at ' + usd(r.farm.best_deposit), r.farm.best.call, r.farm.best.net_per_hour)).join('')}
<p class="note">Exit trigger credit ${p0(F.trigger)} of the loss (assumed); FARM calls at ${each(F.credits, c => p0(c.credit))}: ${each(F.credits, c => c.FARM)}.</p></section>
<section><h2>Closest to FARM <span>MARGINAL at ${dep}: what each still needs</span></h2>${near.map(r => link(r, 'needs ' + gap(r.farm), 'MARGINAL', r.farm.net_per_hour)).join('')}</section>
<section><h2>Held-out term tests</h2>${terms(V, `Launch value, ${V.families} tokens`, x2, 'Flat multiple', 'LOO')}
<p class="note">Carry ${Z.kept ? 'kept' : 'dropped'}: its gain ${each(Z.gain, x3)} is ${Z.kept ? 'over' : 'under'} the noise bar ${each(Z.noise, x3)}. Cap ∝ TVL^${f2(V.size_power)} (bootstrap SE ${f2(V.se[1])}; intercept ${f2(V.base_b)} ±${f2(V.se[0])}).</p>${terms(O, `Launch odds, ${O.peers} peers`, f3, 'Base rate', 'Fold')}
<p class="note">A term stays only if both held-out misses fall (value terms: by more than the best of ${V.placebo.draws} noise columns).${O.kept.some(k => /parent|twin/.test(k)) ? '' : ' Neither mark is kept, so the ½ for parents and siblings is assumed.'} LOO: one token out. Fold: 10-fold Brier. Walk: older listings predict newer.</p></section></aside>`;
}
function drawBoard(b) {
	const rows = visible(b), col = COLS.find(c => c[0] === st.sort) || COLS[0], chains = new Map(), F = b.farm, rt = F.risk_tiers, rate = rt.tvl.map(t => t[1]), top = Math.max(...rate), name = k => CHIPS[k].find(x => x[0] === st[k])?.[1], cc = o => each(CALLS, c => o[c[0]]);
	const act = [st.q && `“${st.q}”`, name('tier'), st.cat, st.chain, name('quick'), name('call')].filter(Boolean), th = c => `<th data-k="sort" data-v="${c[0]}" class="${c[2] || ''}${c === col ? ' sorted' : ''}">${c[1]}${c === col ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
	for (const r of b.rows) for (const c of r.chains) chains.set(c, (chains.get(c) || 0) + 1);
	app.innerHTML = strip(b) + `<div class="controls">${tabs(b)}${search()}${sel('cat', 'Category', [...new Set(b.rows.map(r => r.category))].sort(), 'All categories')}${chips(b, 'tier', 'All ranked')}${['CSV', 'JSON'].map(v => `<button data-k="x" data-v="${v}">${v}</button>`).join('')}</div>
<div class="controls">${sel('chain', 'Chain', [...chains.keys()].sort((x, y) => chains.get(y) - chains.get(x) || (x < y ? -1 : 1)), 'All chains', c => `${c} (${chains.get(c)})`)}${chips(b, 'quick')}${chips(b, 'call', 'Any call')}
<label>Deposit ${sel('dep', 'Deposit', F.tiers, 0, usd)}</label>${range('share', 'Drop share', .03, .15, .005, pct(st.share))}${range('wk', 'Horizon', 4, 52, 1, st.wk + ' weeks')}${query() ? '<button data-k="clear">Clear</button>' : ''}</div>
<div class="caption"><span>Showing <b>${rows.length} of ${b.rows.length}</b>${act.length ? ' · <b>' + esc(act.join(' + ')) + '</b>' : ''} · sorted by <b>${col[1].replace(/^[×=] /, '')} ${st.dir > 0 ? '▲' : '▼'}</b></span>
<span>FARM / MARGINAL / SKIP at ${usd(b.scenario.deposit)}: ${cc(F.calls)} · at each protocol's best size: ${cc(F.best_calls)} · ${F.loss_at_any_size} lose at any size</span></div>
<div class="layout"><div class="tablewrap"><table><thead><tr>${COLS.map(th).join('')}</tr></thead><tbody>${rows.map(r => tr(r, b.rows[0].implied_value_usd)).join('')}</tbody></table>${rows.length ? '' : '<p class="note">No protocol matches every filter.</p>'}</div>${rail(b, rows)}</div>
<p class="fine"><b>Calls</b> FARM: net above $0, $${R.FARM_PER_HOUR}/h or more, odds ${F.cover_min}× break-even, TVL not down 20% in 7 days · MARGINAL: net above $0 · SKIP: the rest. <b>Costs</b> loss ${pct(Math.min(...rate))}–${pct(top)} a year by TVL, +${pct(rt.young[1])} under ${rt.young[0]} months, +${pct(rt.fall[1])} after a ${rt.fall[0]}% week; ${p0(D.billRate)} T-bill; cap ${pct(F.cap_share, 2)} of TVL. <b>Odds</b> rank: 12 months; farm: inside its horizon. <b>Marks</b> PARENT? parent inferred · ≈TOKEN traded sibling (both halve the odds) · THIN rank rests on a default · EXTRAP TVL beyond the fit. <b>Bands</b> value: P25–P75 · P10–P90 of held-out misses; rank: P10–P90 of ${b.boot} refits.</p>`;
}

// each protocol in its ledger.js lane; Priced comps: one row per curve token
const LANES = [['ranked', 'Ranked'], ['traded', 'Token trades'], ['aside', 'Set aside'], ['priced', 'Priced comps']].map(([v, t]) => [v, t, x => v === 'priced' ? x.f?.name === x.p.name : x.lane === v]);
function drawList(b) {
	const L = b.ledger, V = b.value, at = new Map(b.rows.map(r => [r.slug, r])), fam = new Map(V.peers.map(f => [f.key, f])), pr = st.lane === 'priced';
	const all = SNAP.protocols.map(p => {const r = at.get(p.slug), t = hasToken(p); return {p, r, f: t && fam.get(tickerOf(p)), lane: r ? 'ranked' : t ? 'traded' : 'aside', why: r ? '' : t ? 'token ' + tickerOf(p) : setAsideReason(p)}})
		.filter(({p, why}) => has(p.name, p.slug, p.category || '', why)).sort((x, y) => y.p.tvl_usd - x.p.tvl_usd), rows = all.filter(x => !st.lane || (LANES.find(l => l[0] === st.lane)?.[2](x) ?? 1));
	if (pr) rows.sort((x, y) => y.f.tvl - x.f.tvl);
	app.innerHTML = strip(b) + `<div class="controls">${tabs(b)}${search()}${chips(b, 'lane', 'All', LANES, all)}</div>
<div class="caption"><span>Showing <b>${rows.length} of ${L.total}</b> protocols, largest TVL first · ${L.traded} with a token, ${L.tradedPriced} priced, grouped into ${V.families} curve tokens</span></div>
<div class="layout"><div class="tablewrap">${pr ? tbl('led', COMP, rows.map(x => comp(x.f, ` <span class="mute">${esc(x.f.category)}</span>`))) : tbl('led', ['<Protocol', '<Lane', '<Rank, token or rule', '<Category', 'TVL'], rows.map(({p, r, f, lane, why}) => [`${esc(p.name)} <span class="mute">${p.slug}</span>`, LANES.find(l => l[0] === lane)[1],
		r ? `<a href="#/p/${p.slug}">#${r.rank}</a> ${usd(r.implied_value_usd)}` : esc(why) + (f ? ` · cap ${usd(f.mcap)}, ${usd(f.fit)} without it` : ''), esc(p.category || 'Other'), usd(p.tvl_usd)]))}</div></div>
<p class="fine">LOO fit (without it): the curve refit without that token, so its miss is held out (${x1(V.miss_cv)} mean leave-one-out, ${x1(V.miss_wf)} walk-forward). Set aside: bridges, liquid (re)staking, exchanges, wrapped or versioned names continue a token; a guessed rule, listed to be overruled.</p>`;
}

// data-k names the state key, data-v (or a select's value) the new value
on('click', e => {const t = e.target.closest('[data-k]'), row = e.target.closest('tr[data-slug]'); if (t) {if (!t.matches('select,input')) pick(t.dataset.k, t.dataset.v)} else if (row && !e.target.closest('a')) location.hash = '#/p/' + row.dataset.slug});
on('change', e => {if (e.target.dataset.k) pick(e.target.dataset.k, e.target.value)});
on('input', e => {if (e.target.id === 'q') {st.q = e.target.value; go(); const q = $('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length)}});

// log-log scatter: priced tokens, this row's size curve and P25–P75 band
function plot(r, V, w = 400, h = 125) {
	const lg = Math.log10, ext = k => {const v = V.peers.map(q => lg(q[k])); return [Math.floor(Math.min(...v)), Math.ceil(Math.max(...v))]}, [a, c] = ext('tvl'), [e, g] = ext('mcap');
	const X = t => ((lg(t) - a) / (c - a) * w).toFixed(1), Y = m => ((g - lg(m)) / (g - e) * h).toFixed(1), dec = i => i % 2 ? '' : '$' + 10 ** (i % 3) + ' kMBT'[Math.floor(i / 3)];
	const fit = k => [a, c].map(i => X(10 ** i) + ',' + Y(r.launch_value_usd * k * (10 ** i / r.tvl_usd) ** V.size_power)), dot = (m, cl) => `<circle class="${cl}" cx="${X(r.tvl_usd)}" cy="${Y(m)}"/>`;
	const axis = ([i0, i1], f) => Array.from({length: i1 - i0 + 1}, (_, j) => f(10 ** (i0 + j), dec(i0 + j))).join('');
	return `<svg class="plot" viewBox="-34 -4 ${w + 38} ${h + 18}" role="img" aria-label="Market cap against TVL, log scales">${axis([a, c], (t, s) => `<line x1="${X(t)}" x2="${X(t)}" y2="${h}"/><text x="${X(t)}" y="${h + 12}">${s}</text>`)}${axis([e, g], (m, s) => `<line y1="${Y(m)}" y2="${Y(m)}" x2="${w}"/><text class="y" x="-4" y="${Y(m)}">${s}</text>`)}
<polygon points="${[...fit(r.launch_p25_usd / r.launch_value_usd), ...fit(r.launch_p75_usd / r.launch_value_usd).reverse()].join(' ')}"/><polyline points="${fit(1).join(' ')}"/>${V.peers.map(q => `<circle cx="${X(q.tvl)}" cy="${Y(q.mcap)}"${q.category === r.category ? ' class="c"' : ''}><title>${esc(q.name)}: cap ${usd(q.mcap)}, ${usd(q.fit)} without it</title></circle>`).join('')}${dot(r.launch_value_usd, 'me')}${dot(r.implied_value_usd, 'odds')}</svg>`;
}
function detail(b, slug) {
	const r = b.rows.find(x => x.slug === slug), V = b.value, O = b.odds, F = b.farm, back = `<a href="${hash('board')}">← Board</a>`;
	if (!r) {app.innerHTML = `<p class="note">${back} · ${esc(slug)} is not a ranked protocol</p>`; return}
	const p = SNAP.protocols.find(x => x.slug === slug), f = r.farm, sc = b.scenario, px = pct(r.peers_with_token_now), py = pct(r.peers_with_token_later), d = q => Math.abs(Math.log(q.tvl / r.tvl_usd));
	const parts = (l, t, what) => l.map(e => (e.key === 'base' ? what : t.table.find(x => x.key === e.key).label) + ' ×' + f2(e.factor)).join(' · ');
	const line = (a, v, n) => `<tr><td class="l">${a}</td><td class="n">${v}</td><td class="l why">${n}</td></tr>`;
	app.innerHTML = `<p class="crumbs">${back}</p>
<section class="hero"><div><div class="eyebrow">#${r.rank} of ${b.rows.length} · ${r.category} · ${r.watchlist ? 'on the watchlist' : r.parented ? 'parent inferred' : 'below the ' + usd(SNAP.floor_usd) + ' floor'} · ${p.chains.join(', ')}</div>
<h2>${esc(r.name)} ${call(f.call, f.call + ' ' + signed(f.net_usd))}</h2><div class="mute">no token on DefiLlama (<span class="mono">${r.slug}</span>), tracked since ${p.listed_at || 'an unreported date: age guessed'}</div></div>
<div class="worth"><div class="eyebrow">Implied value</div><div class="big">${usd(r.implied_value_usd)}</div><div class="mono mute">${usd(r.launch_value_usd)} if launched × ${pct(r.launch_odds)} odds · P25–P75 ${rng(r.implied_p25_usd, r.implied_p75_usd)} · P10–P90 ${rng(r.implied_p10_usd, r.implied_p90_usd)}<br>rank ${r.rank_band.join('–')} in ${b.boot} refits · ${p0(f.chance)} chance of a net gain at ${usd(sc.deposit)}</div></div></section>
<div class="cols"><section class="card"><h2>How ${usd(r.implied_value_usd)} follows from the snapshot</h2><table class="wf">
${line('TVL today', usd(p.tvl_usd), `DefiLlama ${b.as_of}`)}
${line('Multiple ×' + f3(r.multiple), '', parts(r.value_factors, V, 'base') + ' (market cap per dollar of TVL)')}
${line('If launched', usd(r.launch_value_usd), `${usd(r.tvl_usd)} × ${f3(r.multiple)} · P25–P75 ${rng(r.launch_p25_usd, r.launch_p75_usd)}`)}
${line('Peers with a token', px, `at ${mo(r.months_no_token)} months: ` + parts(r.odds_factors, O, 'base odds'))}
${line('Odds ×' + pct(r.launch_odds), '', `${py} 12 months on: (${py} − ${px}) / (1 − ${px}) = ${pct(r.hazard)}${r.guard < 1 ? ' × ' + r.guard + (r.twin ? ' (traded sibling ' + esc(r.twin) + ')' : ' (inferred parent)') : ''}`)}
${line('Implied value', usd(r.implied_value_usd), `${usd(r.launch_value_usd)} × ${pct(r.launch_odds)}`)}</table></section>
<section class="card"><h2>Market cap vs TVL <span>${V.families} priced tokens</span></h2>${plot(r, V)}
<p class="note"><b class="c">${esc(r.category)}</b> · gold: ${esc(r.name)}, its fit and P25–P75 band · ring: × odds</p></section>
<section class="card"><h2>Nearest comps <span>by TVL · LOO: refit without it · <a href="#/ledger?lane=priced">all ${V.families}</a></span></h2>${tbl('terms', COMP, [...V.peers].sort((a, c) => d(a) - d(c)).slice(0, 5).map(q => comp(q)))}</section></div>
<section class="card"><h2>Farm plan <span>${usd(sc.deposit)} on ${f.chain} · ${p0(sc.share)} of the launch to depositors · ${sc.weeks} weeks at ${pct(f.odds)} launch odds · cap ${usd(f.cap_usd)}</span></h2>
<div class="mix">${tbl('grid', ['<Net by deposit', ...F.shares.map(s => p0(s) + ' drop'), `Chance at ${p0(b.scenario.share)}`], f.net_grid.map((n, i) => [usd(F.tiers[i]) + (F.tiers[i] === f.best_deposit ? ' <b>best</b>' : ''), ...n.map((x, j) => `<span class="${x > 0 ? 'up' : 'mute'}${F.tiers[i] === sc.deposit && F.shares[j] === sc.share ? ' cur' : ''}">${signed(x)}</span>`), p0(f.tiers[i].chance)]))}
<ul class="dates">${f.schedule.map(s => `<li><b>${s.date}</b> ${esc(s.what)}</li>`).join('')}</ul>
${tiles('', [['expected drop', usd(f.drop_usd)], ['fees', usd(f.fees_usd)], ['holding cost', usd(f.hold_usd)], [`expected loss (${usd(f.risk_raw_usd)} before the exit credit)`, usd(f.risk_usd)], ['hands-on', f1(f.hands_on_hours) + ' h'], ['break-even odds', p0(f.breakeven_odds)]])}</div>
${tiles(' wide', [[`chance of a net gain (${p0(f.chance_before)} before the exit credit)`, p0(f.chance)], [`net is $0 at this drop share, or at a ${usd(f.breakeven_value_usd)} launch value (now ${usd(r.launch_value_usd)})`, pct(f.breakeven_share)]])}
<p class="note">A gain needs a launch inside the horizon and a drop above costs: FARM is a positive expectation, not a likely win.</p>
<ol class="steps">${r.farm_steps.map(s => {const i = s.indexOf(': '), [n, ...h] = s.slice(0, i).split(' · '); return `<li><b>${esc(n)}</b> <u>${esc(h.join(' · '))}</u> ${esc(s.slice(i + 2))}</li>`}).join('')}</ol></section>`;
	app.scrollTop = 0;
}

// start: paint board.json, then recompute here and check
onhashchange = route;
route();
setTimeout(() => {base = R.build(SNAP, null, priced ||= R.price(SNAP)); proof = check(base); route()}, 30);
})();
