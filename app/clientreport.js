/* Fastex Outreach Desk — clientreport.js
   Brand-styled charts (Fastex Media brand kit: Paper, Ink, orange as a signal, Newsreader + Inter)
   shared by the in-app reports and the downloadable client report (Outreach, Personal branding, or both). */
'use strict';

const BRAND = { ink: '#0D0D0D', paper: '#FBFAF8', orange: '#FF6600', ember: '#C94A00', slate: '#63636B', fill: '#F4B183', deep: '#8A3200', line: '#E6E3DD', soft: '#F1EFEA', mid: '#B9B5AD' };
const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FX_SVG = (h, ink) => '<svg viewBox="138 155 338 306" width="' + Math.round(h * 338 / 306) + '" height="' + h + '" aria-hidden="true"><path fill="' + (ink || BRAND.ink) + '" d="M138 241H261.33L290.67 285H138ZM138 330H291.33L262 374H181V461H138Z"/><path fill="' + (ink || BRAND.ink) + '" d="M416 155H476L380.5 298.25L350.5 253.25ZM416 461H476L380.5 317.75L350.5 362.75Z"/><path fill="#FF6600" d="M204 155H264L366 308L264 461H204L306 308Z"/></svg>';

/* ---------- chart builders: return SVG markup ---------- */
function chartNiceMax(v) { if (v <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p; return 10 * p; }

/* Stacked columns over time. keys: [{ k, color, label }] */
function svgColumns(points, keys, opts) {
  const o = Object.assign({ w: 720, h: 230 }, opts || {});
  const padL = 34, padR = 6, padT = 10, padB = 26, iw = o.w - padL - padR, ih = o.h - padT - padB;
  const tot = p => keys.reduce((s, k) => s + (p[k.k] || 0), 0);
  const max = chartNiceMax(Math.max(1, ...points.map(tot)));
  const band = iw / Math.max(1, points.length), bw = Math.max(2, Math.min(22, band * 0.68));
  const y = v => padT + ih - (v / max) * ih;
  const every = Math.ceil(points.length / 8);
  let s = '<svg viewBox="0 0 ' + o.w + ' ' + o.h + '" width="100%" role="img" font-family="Inter, sans-serif">';
  [0, 0.5, 1].forEach(f => { const v = max * f; s += '<line x1="' + padL + '" x2="' + (o.w - padR) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + (f === 0 ? BRAND.mid : BRAND.line) + '"/><text x="' + (padL - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="10.5" fill="' + BRAND.slate + '">' + Math.round(v) + '</text>'; });
  points.forEach((p, i) => {
    const x = padL + band * i + (band - bw) / 2; let base = padT + ih;
    keys.forEach((k, j) => {
      const hh = ((p[k.k] || 0) / max) * ih; if (hh <= 0) return;
      const top = base - hh, last = j === keys.length - 1 || keys.slice(j + 1).every(kk => !(p[kk.k] > 0));
      s += last ? '<path d="M' + x + ',' + base + 'V' + (top + Math.min(3, hh)) + 'Q' + x + ',' + top + ' ' + (x + Math.min(3, bw / 2)) + ',' + top + 'H' + (x + bw - Math.min(3, bw / 2)) + 'Q' + (x + bw) + ',' + top + ' ' + (x + bw) + ',' + (top + Math.min(3, hh)) + 'V' + base + 'Z" fill="' + k.color + '"/>'
        : '<rect x="' + x + '" y="' + top + '" width="' + bw + '" height="' + hh + '" fill="' + k.color + '"/>';
      base = top;
    });
    if (i % every === 0) s += '<text x="' + (padL + band * i + band / 2) + '" y="' + (o.h - 8) + '" text-anchor="middle" font-size="10.5" fill="' + BRAND.slate + '">' + escH(p.label) + '</text>';
  });
  return s + '</svg>';
}

/* Funnel: steps [{ label, v }] with conversion from the step before. */
function svgFunnel(steps, opts) {
  const o = Object.assign({ w: 560 }, opts || {});
  const rowH = 46, h = steps.length * rowH, max = Math.max(1, steps[0] ? steps[0].v : 1), lab = 150, iw = o.w - lab - 70;
  let s = '<svg viewBox="0 0 ' + o.w + ' ' + h + '" width="100%" role="img" font-family="Inter, sans-serif">';
  steps.forEach((st, i) => {
    const bw = Math.max(st.v > 0 ? 4 : 0, (st.v / max) * iw), yy = i * rowH + 8;
    const color = i === steps.length - 1 ? BRAND.orange : i === 0 ? BRAND.ember : ['#D9692A', '#E8874F', '#F2A877', '#F6C39E'][Math.min(3, i - 1)];
    s += '<text x="0" y="' + (yy + 19) + '" font-size="13" fill="' + BRAND.ink + '">' + escH(st.label) + '</text>';
    s += '<rect x="' + lab + '" y="' + yy + '" width="' + iw + '" height="28" rx="6" fill="' + BRAND.soft + '"/>';
    if (bw > 0) s += '<rect x="' + lab + '" y="' + yy + '" width="' + bw + '" height="28" rx="6" fill="' + color + '"/>';
    s += '<text x="' + (lab + iw + 10) + '" y="' + (yy + 19) + '" font-size="14" font-weight="600" fill="' + BRAND.ink + '">' + fmtNum(st.v) + '</text>';
    if (i > 0 && steps[i - 1].v > 0) s += '<text x="' + (lab + Math.max(bw, 0) + 8) + '" y="' + (yy + 19) + '" font-size="11" fill="' + (bw > iw - 60 ? BRAND.paper : BRAND.slate) + '"' + (bw > iw - 60 ? ' text-anchor="end" dx="-16"' : '') + '>' + Math.round(st.v / steps[i - 1].v * 100) + '%</text>';
  });
  return s + '</svg>';
}

/* Donut: segs [{ label, v, color }] with a big number in the middle. */
function svgDonut(segs, center, sub, opts) {
  const o = Object.assign({ size: 190 }, opts || {});
  const r = o.size / 2 - 14, c = o.size / 2, tot = segs.reduce((a, x) => a + x.v, 0), C = 2 * Math.PI * r;
  let s = '<svg viewBox="0 0 ' + o.size + ' ' + o.size + '" width="' + o.size + '" height="' + o.size + '" role="img" font-family="Inter, sans-serif">';
  s += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + BRAND.soft + '" stroke-width="22"/>';
  let off = 0;
  if (tot > 0) segs.forEach(x => { if (!x.v) return; const len = x.v / tot * C; s += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + x.color + '" stroke-width="22" stroke-dasharray="' + Math.max(0, len - 2) + ' ' + (C - Math.max(0, len - 2)) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 ' + c + ' ' + c + ')"/>'; off += len; });
  s += '<text x="' + c + '" y="' + (c + 4) + '" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-size="34" fill="' + BRAND.ink + '">' + escH(center) + '</text>';
  if (sub) s += '<text x="' + c + '" y="' + (c + 24) + '" text-anchor="middle" font-size="11" fill="' + BRAND.slate + '">' + escH(sub) + '</text>';
  return s + '</svg>';
}
function legendHtml(segs, fmt) {
  const tot = segs.reduce((a, x) => a + x.v, 0) || 1;
  return '<div class="cr-legend">' + segs.filter(x => x.v > 0).map(x => '<div><span class="sw" style="background:' + x.color + '"></span><span class="lb">' + escH(x.label) + '</span><span class="vl">' + (fmt ? fmt(x.v) : fmtNum(x.v)) + '</span><span class="pc">' + Math.round(x.v / tot * 100) + '%</span></div>').join('') + '</div>';
}
/* Horizontal bars: rows [{ label, v, color, note }] */
function hbarsHtml(rows, fmt) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return '<div class="cr-hbars">' + rows.map(r => '<div class="row"><span class="lb">' + escH(r.label) + '</span><span class="tr"><span style="width:' + Math.max(r.v > 0 ? 2 : 0, r.v / max * 100) + '%;background:' + (r.color || BRAND.fill) + '"></span></span><span class="vl">' + (fmt ? fmt(r.v) : fmtNum(r.v)) + (r.note ? ' <em>' + escH(r.note) + '</em>' : '') + '</span></div>').join('') + '</div>';
}
function deltaHtml(cur, prev, rate) {
  if (prev == null || cur == null) return '';
  const d = rate ? Math.round((cur - prev) * 10) / 10 : cur - prev;
  if (!rate && prev === 0 && cur === 0) return '';
  const pc = !rate && prev > 0 ? Math.round(d / prev * 100) : null;
  const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
  const txt = d === 0 ? 'Same as before' : (d > 0 ? '▲ ' : '▼ ') + (rate ? Math.abs(d) + ' pts' : (pc != null ? Math.abs(pc) + '%' : fmtNum(Math.abs(d))));
  return '<span class="cr-delta ' + cls + '">' + txt + '</span>';
}


/* ---------- period comparison ---------- */
function isWholeMonth(r) { return !!(r && r.from && r.to && r.from.slice(8) === '01' && addDays(r.to, 1).slice(8) === '01'); }
/* "September 2026", or "1 Sep – 15 Sep 2026" */
function periodName(r) {
  if (!r || !r.from) return 'All time';
  if (isWholeMonth(r)) return MONTHS_LONG[Number(r.from.slice(5, 7)) - 1] + ' ' + r.from.slice(0, 4) + ' (1 – ' + Number(r.to.slice(8)) + ' ' + MONTHS[Number(r.to.slice(5, 7)) - 1] + ')';
  return datesText(r);
}
/* "1 – 11 Dec 2026", "28 Nov – 4 Dec 2026", "30 Dec 2025 – 5 Jan 2026" */
function datesText(r) {
  if (!r || !r.from) return '';
  const a = r.from, b = r.to, D = x => Number(x.slice(8)), M = x => MONTHS[Number(x.slice(5, 7)) - 1];
  if (a === b) return D(a) + ' ' + M(a) + ' ' + a.slice(0, 4);
  if (a.slice(0, 7) === b.slice(0, 7)) return D(a) + ' – ' + D(b) + ' ' + M(b) + ' ' + b.slice(0, 4);
  if (a.slice(0, 4) === b.slice(0, 4)) return D(a) + ' ' + M(a) + ' – ' + D(b) + ' ' + M(b) + ' ' + b.slice(0, 4);
  return D(a) + ' ' + M(a) + ' ' + a.slice(0, 4) + ' – ' + D(b) + ' ' + M(b) + ' ' + b.slice(0, 4);
}
/* "▲ ▼ compare with 1 Nov – 11 Nov 2026 (the same days last month)" */
function compareNote(r) {
  const p = prevRange(r); if (!p) return '';
  const why = isWholeMonth(r) ? 'the month before' : (r.from.slice(8) === '01' && r.from.slice(0, 7) === r.to.slice(0, 7)) ? 'the same days last month' : 'the same number of days just before';
  return 'Showing ' + datesText(r) + '. Green ▲ and red ▼ compare with ' + datesText(p) + ' (' + why + ').';
}
/* rows: [label, current, previous, kind] where kind is 'n' (count), 'pct' (rate in %) or 'k' (big count) */
function compareTableHtml(rows, curName, prevName) {
  const f = (v, kind) => v == null ? '–' : kind === 'pct' ? v + '%' : kind === 'k' ? fmtK(v) : fmtNum(v);
  return '<table class="cmp"><thead><tr><th>Metric</th><th class="n">' + escH(curName) + '</th><th class="n">' + escH(prevName) + '</th><th class="n">Change</th></tr></thead><tbody>'
    + rows.map(([l, c, p, kind]) => '<tr><td>' + escH(l) + '</td><td class="n"><b>' + f(c, kind) + '</b></td><td class="n">' + f(p, kind) + '</td><td class="n">' + (c == null || p == null ? '–' : (deltaHtml(c, p, kind === 'pct') || '<span class="cr-delta flat">Same as before</span>')) + '</td></tr>').join('')
    + '</tbody></table>';
}
function outreachCompareRows(a, p) {
  return [['Connection requests', a.k.invites, p.k.invites, 'n'], ['New connections', a.k.accepted, p.k.accepted, 'n'], ['Acceptance rate', a.acceptRate, p.acceptRate, 'pct'],
    ['Messages sent', a.k.messages, p.k.messages, 'n'], ['Replies', a.k.replies, p.k.replies, 'n'], ['Reply rate', a.replyRate, p.replyRate, 'pct'],
    ['Positive replies', a.k.positive, p.k.positive, 'n'], ['Meetings booked', a.k.meetings, p.k.meetings, 'n']];
}
function contentCompareRows(s, p) {
  const avg = x => x.n ? Math.round(x.eng / x.n) : null;
  const rows = [['Posts published', s.n, p.n, 'n'], ['Impressions', s.imp, p.imp, 'n'], ['Engagements', s.eng, p.eng, 'n'], ['Engagement rate', s.er, p.er, 'pct'],
    ['Avg. engagements per post', avg(s), avg(p), 'n']];
  if (s.followers != null && p.followers != null) rows.push(['New followers', s.followers, p.followers, 'n']);
  return rows;
}
/* Every post in full, for the personal branding report. */
function allPostsHtml(posts, client) {
  return '<div class="allposts">' + posts.map((x, i) => {
    const m = x.metrics || {}, imp = num(m.impressions), eng = engagementsOf(x);
    const pills = (x.pillarIds || []).map(id => pillarOf(client, id)).filter(Boolean).map(p => '<span class="pp"><i style="background:' + (p.color || BRAND.orange) + '"></i>' + escH(p.name) + '</span>').join('');
    return '<article class="post-full"><div class="pf-head"><span class="pf-n">' + (i + 1) + '</span><span class="pf-meta">' + escH(fmtShort(x.postedOn) + ' ' + String(x.postedOn || '').slice(0, 4) + (x.postedAt ? ' · ' + fmtTime(x.postedAt) : '') + ' · ' + typeName(client, x.type)) + '</span>' + pills + '</div>'
      + '<div class="pf-text">' + (escH(String(x.text || x.hook || '').trim()) || '<span class="muted">No text saved for this post.</span>') + '</div>'
      + '<div class="top-stats"><span><b>' + fmtNum(imp) + '</b> impressions</span><span><b>' + fmtNum(m.reactions || 0) + '</b> likes</span><span><b>' + fmtNum(m.comments || 0) + '</b> comments</span><span><b>' + fmtNum(m.reposts || 0) + '</b> shares</span>'
      + (num(m.clicks) ? '<span><b>' + fmtNum(m.clicks) + '</b> clicks</span>' : '') + (num(m.saves) ? '<span><b>' + fmtNum(m.saves) + '</b> saves</span>' : '') + (num(m.videoViews) ? '<span><b>' + fmtNum(m.videoViews) + '</b> video views</span>' : '')
      + (imp ? '<span class="er">' + erOf(imp, eng) + '% ER</span>' : '') + '</div>'
      + (x.url ? '<a href="' + escH(x.url) + '">View on LinkedIn</a>' : '') + '</article>';
  }).join('') + '</div>';
}

/* ---------- report data ---------- */
const STATUS_COLORS = { queued: '#D9D6D0', invited: '#C9C4BC', connected: '#F6C39E', active: '#E8874F', replied: '#C94A00', interested: '#FF6600', nurture: '#F0B27A', meeting: '#8A3200', not_interested: '#E8E5DF', finished: '#ECEAE5', withdrawn: '#F3F1ED', paused: '#E0DDD7' };
function outreachReport(data, clientId, range) {
  const ps = data.prospects.filter(p => !clientId || p.clientId === clientId);
  const a = analyze(ps, range), pr = prevRange(range), prev = pr ? analyze(ps, pr) : null;
  const sc = statusCounts(ps), series = dailySeries(a, range, TODAY);
  const pipeline = STATUS_ORDER.map(k => ({ label: STATUSES[k].label, v: sc[k] || 0, color: STATUS_COLORS[k] || BRAND.mid, k })).filter(x => x.v > 0);
  return { a, prev, sc, series, pipeline, total: ps.length };
}
function contentReport(data, clientId, range) {
  const all = data.posts.filter(x => !clientId || x.clientId === clientId);
  const posts = all.filter(x => inPeriod(x.postedOn, range)).sort((a, b) => (a.postedOn + (a.postedAt || '')).localeCompare(b.postedOn + (b.postedAt || '')));
  const pr = prevRange(range), prevPosts = pr ? all.filter(x => inPeriod(x.postedOn, pr)) : null;
  const followers = list => list.reduce((s, x) => s + num((x.metrics || {}).followers), 0);
  const s = Object.assign(postsSummary(posts), { followers: followers(posts) });
  const prev = prevPosts ? Object.assign(postsSummary(prevPosts), { followers: followers(prevPosts) }) : null;
  const client = clientId ? data.clients[clientId] : null;
  const { pillars, types } = contentOf(client);
  const byPillar = pillars.map(p => { const ps = posts.filter(x => (x.pillarIds || []).indexOf(p.id) !== -1); return Object.assign({ p }, postsSummary(ps)); });
  const byType = types.map(t => Object.assign({ t }, postsSummary(posts.filter(x => x.type === t.id)))).filter(g => g.n);
  const top = posts.filter(x => num((x.metrics || {}).impressions) > 0 || engagementsOf(x) > 0).slice().sort((a, b) => engagementsOf(b) - engagementsOf(a)).slice(0, 3);
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const byDay = wd.map((d, i) => Object.assign({ d }, postsSummary(posts.filter(x => x.postedOn && (weekdayOf(x.postedOn) + 6) % 7 === i))));
  const timeline = posts.map(x => ({ label: fmtShort(x.postedOn), impressions: num((x.metrics || {}).impressions) }));
  return { posts, s, prev, byPillar, byType, top, byDay, timeline, client };
}

/* ---------- in-app pieces ---------- */
function Svg({ svg, cls }) { return html`<div class=${'svgbox ' + (cls || '')} dangerouslySetInnerHTML=${{ __html: svg }}></div>`; }
function KpiCard({ k, v, sub, delta }) {
  return html`<div class="panel kpi"><span class="k">${k}</span><span class="v">${v}</span>
    ${(sub || delta) && html`<span class="s">${delta && html`<span dangerouslySetInnerHTML=${{ __html: delta }}></span>`} ${sub || ''}</span>`}</div>`;
}

/* ---------- the downloadable client report ---------- */
UI.reportPrefs = { kind: 'both', notes: '' };
function ClientReportModal({ clientId: c0, period: p0 }) {
  const data = rawData();
  const clients = Object.values(data.clients).filter(c => c.status !== 'archived').sort((a, b) => byText(a.name, b.name));
  const [cid, setCid] = useState(c0 || UI.scope || (clients[0] || {}).id || '');
  const [period, setPeriod] = useState(() => p0 && p0.period && p0.period !== 'today' ? { period: p0.period, from: p0.from || '', to: p0.to || '' } : { period: 'month', from: '', to: '' });
  const [kind, setKind] = useState(UI.reportPrefs.kind);
  const [notes, setNotes] = useState(UI.reportPrefs.notes);
  const [err, setErr] = useState('');
  const range = periodRange(period.period, TODAY, period);
  const nP = data.prospects.filter(p => p.clientId === cid).length;
  const nC = data.posts.filter(x => x.clientId === cid && inPeriod(x.postedOn, range)).length;
  const open = () => {
    if (!cid) { setErr('Pick a client.'); return; }
    if (period.period === 'custom' && (!period.from || !period.to)) { setErr('Pick both dates.'); return; }
    UI.reportPrefs = { kind, notes };
    const w = window.open('', '_blank');
    if (!w) { setErr('Your browser blocked the new tab. Allow pop-ups for this site and try again.'); return; }
    const doc = clientReportHtml(rawData(), cid, range, kind, notes);
    w.document.open(); w.document.write(doc); w.document.close();
    const wire = () => {
      const b = w.document.getElementById('cr-print');
      if (b) b.addEventListener('click', () => w.print());
      const c = w.document.getElementById('cr-close');
      if (c) c.addEventListener('click', () => w.close());
    };
    if (w.document.readyState === 'complete') wire(); else w.addEventListener('load', wire);
    UI.close();
  };
  const kinds = [['outreach', 'Outreach report', 'Invites, acceptances, messages, replies, meetings and pipeline.', nP + ' prospects'],
    ['content', 'Personal branding report', 'Posts by pillar and type, impressions, engagement and top posts.', nC + ' posts in this period'],
    ['both', 'Both in one report', 'Outreach and personal branding, one after the other.', '']];
  return html`<${Modal} title="Download report" sub="A branded PDF with the Fastex Media logo, ready to send to the client." foot=${html`
      <button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button>
      <button type="button" class="btn primary" onClick=${open}><${Icon} n="download" s=${14} />Create report</button>`}>
    <div class="stack">
      <div class="fields">
        <label class="field"><span>Client</span>
          ${UI.scope ? html`<div class="input" style="display:flex;align-items:center">${(data.clients[cid] || {}).name}</div>`
            : html`<select id="cr-client" class="select" value=${cid} onChange=${e => setCid(e.target.value)}>${clients.map(c => html`<option key=${c.id} value=${c.id} selected=${cid === c.id}>${c.name}</option>`)}</select>`}</label>
        <div class="field"><span>Period</span>
          <select id="cr-period" class="select" value=${period.period} onChange=${e => setPeriod({ period: e.target.value, from: period.from || addDays(TODAY, -29), to: period.to || TODAY })}>
            ${PERIOD_OPTIONS.filter(o => o[0] !== 'today').map(([k, l]) => html`<option key=${k} value=${k} selected=${period.period === k}>${l.replace('…', '')}</option>`)}
            <optgroup label="A specific month">${monthOptions(12, TODAY).map(([k, l]) => html`<option key=${k} value=${k} selected=${period.period === k}>${l}</option>`)}</optgroup></select>
          <span class="hint">${range.from ? fmtShort(range.from) + ' – ' + fmtShort(range.to) + ' ' + range.to.slice(0, 4) : 'Everything up to today'}</span>
          ${period.period === 'custom' && html`<div class="team-row" style="margin-top:6px"><input class="input sm" type="date" aria-label="From" value=${period.from} onInput=${e => setPeriod(Object.assign({}, period, { from: e.target.value }))} /><span class="muted">to</span><input class="input sm" type="date" aria-label="To" value=${period.to} onInput=${e => setPeriod(Object.assign({}, period, { to: e.target.value }))} /></div>`}
        </div>
      </div>
      <div class="field"><span>What to include</span>
        <div class="report-kinds">${kinds.map(([k, t, d, m]) => html`<button type="button" key=${k} class="choice report-kind" aria-pressed=${kind === k ? 'true' : 'false'} onClick=${() => setKind(k)}>
          <span class="rk-radio"></span><strong>${t}</strong><span>${d}</span>${m && html`<span class="rk-meta">${m}</span>`}</button>`)}</div></div>
      <label class="field"><span>Highlights and next steps <span class="hint">optional, shown on the first page</span></span>
        <textarea id="cr-notes" class="textarea" rows="4" placeholder=${'For example:\n• 3 meetings booked with founders in Mumbai\n• Next month: double down on case-study posts'} value=${notes} onInput=${e => setNotes(e.target.value)}></textarea></label>
      <p class="muted" style="font-size:12.5px">The report opens in a new tab. Click <strong>Download PDF</strong> there and choose "Save as PDF".</p>
      ${err && html`<div class="note-box bad">${err}</div>`}
    </div>
  <//>`;
}

function clientReportHtml(data, clientId, range, kind, notes) {
  const client = data.clients[clientId];
  const agency = 'Fastex Media';
  const periodLabel = range.from ? (range.label + ' · ' + fmtShort(range.from) + ' – ' + fmtShort(range.to) + ' ' + range.to.slice(0, 4)) : 'All time';
  const wantO = kind !== 'content', wantC = kind !== 'outreach';
  const O = wantO ? outreachReport(data, clientId, range) : null;
  const C = wantC ? contentReport(data, clientId, range) : null;
  const kpi = (label, value, delta, sub, hero) => '<div class="kpi' + (hero ? ' hero' : '') + '"><div class="k">' + escH(label) + '</div><div class="v">' + value + '</div><div class="s">' + (delta || '') + (sub ? ' <span>' + escH(sub) + '</span>' : '') + '</div></div>';
  const sec = (n, eyebrow, title, lede) => '<header class="sec-head"><div class="eyebrow"><span class="num">' + n + '</span>' + escH(eyebrow) + '</div><h2>' + escH(title) + '</h2>' + (lede ? '<p class="lede">' + escH(lede) + '</p>' : '') + '</header>';
  const card = (title, body, note) => '<section class="card"><div class="card-head"><h3>' + escH(title) + '</h3>' + (note ? '<span>' + escH(note) + '</span>' : '') + '</div>' + body + '</section>';
  const pctTxt = v => v == null ? '–' : v + '%';
  let n = 0, body = '';

  /* cover / summary */
  const glance = [];
  if (O) glance.push(['Connection requests', fmtNum(O.a.k.invites)], ['Replies', fmtNum(O.a.k.replies)], ['Meetings booked', fmtNum(O.a.k.meetings)]);
  if (C) glance.push(['Posts published', fmtNum(C.s.n)], ['Impressions', fmtK(C.s.imp)], ['Engagement rate', C.s.er == null ? '–' : C.s.er + '%']);
  body += '<section class="cover">'
    + '<div class="cover-top"><div class="brand">' + FX_SVG(34) + '<div><strong>FASTEX</strong><span>MEDIA</span></div></div><div class="cover-date">Prepared ' + escH(fmtLong(TODAY)) + '</div></div>'
    + '<div class="cover-main"><div class="eyebrow">LinkedIn ' + (kind === 'both' ? 'growth' : kind === 'content' ? 'personal branding' : 'outreach') + ' report</div>'
    + '<h1>' + escH(client ? client.name : 'All clients') + '</h1><p class="period">' + escH(periodLabel) + '</p></div>'
    + '<div class="glance">' + glance.map(g => '<div><div class="v">' + g[1] + '</div><div class="k">' + escH(g[0]) + '</div></div>').join('') + '</div>'
    + (notes && notes.trim() ? '<div class="notes"><div class="eyebrow">Highlights and next steps</div><div class="notes-body">' + escH(notes.trim()).replace(/\n/g, '<br>') + '</div></div>' : '')
    + '</section>';

  if (O) {
    n++;
    const a = O.a, p = O.prev ? O.prev : null;
    const funnel = [{ label: 'Invited', v: a.funnel.invited }, { label: 'Accepted', v: a.funnel.accepted }, { label: 'Replied', v: a.funnel.replied }, { label: 'Positive reply', v: a.funnel.positive }, { label: 'Meeting booked', v: a.funnel.meeting }];
    const replyRows = Object.entries(a.replyAfter).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([l, v], i) => ({ label: l, v, color: i === 0 ? BRAND.orange : BRAND.fill }));
    body += '<section class="section">' + sec(String(n).padStart(2, '0'), 'Outreach', 'LinkedIn outreach', 'Connection requests and conversations run from ' + (client ? client.name + '\'s' : 'the') + ' LinkedIn profile.')
      + '<div class="kpis">'
      + kpi('Connection requests', fmtNum(a.k.invites), p && deltaHtml(a.k.invites, p.k.invites), '', true)
      + kpi('New connections', fmtNum(a.k.accepted), p && deltaHtml(a.k.accepted, p.k.accepted), a.funnel.invited ? pctTxt(a.acceptRate) + ' acceptance' : '')
      + kpi('Messages sent', fmtNum(a.k.messages), p && deltaHtml(a.k.messages, p.k.messages))
      + kpi('Replies', fmtNum(a.k.replies), p && deltaHtml(a.k.replies, p.k.replies), a.msgCohort ? pctTxt(a.replyRate) + ' reply rate' : '')
      + kpi('Positive replies', fmtNum(a.k.positive), p && deltaHtml(a.k.positive, p.k.positive))
      + kpi('Meetings booked', fmtNum(a.k.meetings), p && deltaHtml(a.k.meetings, p.k.meetings), '', true)
      + '</div>' + (p ? '<p class="cmp-note">' + escH(compareNote(range)) + '</p>' : '')
      + (p ? card(periodName(range) + ' vs ' + periodName(prevRange(range)), compareTableHtml(outreachCompareRows(a, p), periodName(range), periodName(prevRange(range))), 'Change from the period before') : '')
      + card('Activity over time', '<div class="legend"><span><i style="background:' + BRAND.ember + '"></i>Connection requests</span><span><i style="background:' + BRAND.orange + '"></i>Messages</span></div>' + svgColumns(O.series.points, [{ k: 'invites', color: BRAND.ember }, { k: 'messages', color: BRAND.orange }]), O.series.weekly ? 'Per week' : 'Per day')
      + '<div class="two">'
      + card('Conversion funnel', funnel[0].v ? svgFunnel(funnel) : '<p class="empty">No connection requests in this period.</p>', 'People invited in this period')
      + card('Pipeline today', O.pipeline.length ? '<div class="donut-wrap">' + svgDonut(O.pipeline, fmtNum(O.total), 'prospects') + legendHtml(O.pipeline) + '</div>' : '<p class="empty">No prospects yet.</p>', 'All prospects, by stage')
      + '</div>'
      + (replyRows.length ? card('Which message got the reply', hbarsHtml(replyRows), 'Last step sent before they replied') : '')
      + '</section>';
  }

  if (C) {
    n++;
    const s = C.s, p = C.prev;
    const pillSegs = C.byPillar.map(g => ({ label: g.p.name, v: g.n, color: g.p.color || BRAND.orange })).filter(x => x.v);
    const isMonth = range.from && range.from.slice(8) === '01' && addDays(range.to, 1).slice(8) === '01';
    body += '<section class="section">' + sec(String(n).padStart(2, '0'), 'Personal branding', 'LinkedIn content', 'What went out on ' + (client ? client.name + '\'s' : 'the') + ' profile and how it performed.')
      + '<div class="kpis">'
      + kpi('Posts published', fmtNum(s.n), p && deltaHtml(s.n, p.n), '', true)
      + kpi('Impressions', fmtK(s.imp), p && deltaHtml(s.imp, p.imp), s.n ? fmtK(Math.round(s.imp / s.n)) + ' per post' : '')
      + kpi('Engagements', fmtNum(s.eng), p && deltaHtml(s.eng, p.eng), 'Likes, comments, shares, clicks, saves')
      + kpi('Engagement rate', s.er == null ? '–' : s.er + '%', p && deltaHtml(s.er, p.er, true), '', true)
      + kpi('New followers', fmtNum(s.followers), p && deltaHtml(s.followers, p.followers))
      + kpi('Avg. engagements', s.n ? fmtNum(Math.round(s.eng / s.n)) : '–', '', 'per post')
      + '</div>' + (p ? '<p class="cmp-note">' + escH(compareNote(range)) + '</p>' : '')
      + (p ? card(periodName(range) + ' vs ' + periodName(prevRange(range)), compareTableHtml(contentCompareRows(s, p), periodName(range), periodName(prevRange(range))), 'Change from the period before') : '')
      + (C.timeline.length ? card('Impressions per post', svgColumns(C.timeline, [{ k: 'impressions', color: BRAND.orange }], { h: 200 }), 'In the order they went out') : '')
      + '<div class="two">'
      + card('Content pillar mix', pillSegs.length ? '<div class="donut-wrap">' + svgDonut(pillSegs, fmtNum(s.n), 'posts') + legendHtml(pillSegs) + '</div>' : '<p class="empty">No pillars tagged yet.</p>', 'A post with two pillars counts in both')
      + card('Post types', C.byType.length ? hbarsHtml(C.byType.map((g, i) => ({ label: g.t.name, v: g.n, color: i === 0 ? BRAND.orange : BRAND.fill, note: g.er != null ? g.er + '% ER' : '' }))) : '<p class="empty">No posts in this period.</p>', 'Posts and engagement rate')
      + '</div>'
      + (C.byPillar.length ? card('Pillar performance', '<table><thead><tr><th>Pillar</th><th class="n">Posts</th>' + (isMonth ? '<th class="n">Target</th>' : '') + '<th class="n">Impressions</th><th class="n">Engagements</th><th class="n">Eng. rate</th></tr></thead><tbody>'
        + C.byPillar.map(g => '<tr><td><span class="dot" style="background:' + (g.p.color || BRAND.orange) + '"></span>' + escH(g.p.name) + '</td><td class="n">' + g.n + '</td>' + (isMonth ? '<td class="n">' + (num(g.p.target) ? (g.n >= num(g.p.target) ? '<b class="hit">' + g.n + '/' + num(g.p.target) + '</b>' : g.n + '/' + num(g.p.target)) : '–') + '</td>' : '') + '<td class="n">' + fmtNum(g.imp) + '</td><td class="n">' + fmtNum(g.eng) + '</td><td class="n">' + (g.er == null ? '–' : g.er + '%') + '</td></tr>').join('')
        + '</tbody></table>') : '')
      + (C.top.length ? card('Top posts', '<div class="tops">' + C.top.map((x, i) => {
        const m = x.metrics || {}; const txt = String(x.text || x.hook || '');
        return '<article class="top"><div class="rank">' + (i + 1) + '</div><div class="top-body"><div class="top-meta">' + escH(fmtShort(x.postedOn) + (x.postedAt ? ' · ' + fmtTime(x.postedAt) : '') + ' · ' + typeName(C.client, x.type)) + '</div>'
          + '<p>' + escH(txt.length > 230 ? txt.slice(0, 230).replace(/\s+\S*$/, '') + '…' : txt || 'Untitled post').replace(/\n/g, '<br>') + '</p>'
          + '<div class="top-stats"><span><b>' + fmtNum(m.impressions || 0) + '</b> impressions</span><span><b>' + fmtNum(m.reactions || 0) + '</b> likes</span><span><b>' + fmtNum(m.comments || 0) + '</b> comments</span><span><b>' + fmtNum(m.reposts || 0) + '</b> shares</span>' + (num(m.impressions) ? '<span class="er">' + erOf(num(m.impressions), engagementsOf(x)) + '% ER</span>' : '') + '</div>'
          + (x.url ? '<a href="' + escH(x.url) + '">View on LinkedIn</a>' : '') + '</div></article>';
      }).join('') + '</div>', 'Most engagements') : '')
      + (s.n ? card('When posts went out', hbarsHtml(C.byDay.map(g => ({ label: g.d, v: g.n, color: g.er != null && g.er === Math.max(...C.byDay.map(z => z.er || 0)) ? BRAND.orange : BRAND.fill, note: g.er != null ? g.er + '% ER' : '' }))), 'Posts per weekday · orange = best engagement rate') : '')
      + (C.posts.length ? '<section class="allposts-wrap"><div class="card-head"><h3>Every post this period</h3><span>' + C.posts.length + ' posts, full text, in the order they went out</span></div>' + allPostsHtml(C.posts, C.client) + '</section>' : '')
      + '</section>';
  }

  const css = `
@page { size: A4; margin: 12mm 12mm 14mm;
  @top-left { content: ""; } @top-center { content: ""; } @top-right { content: ""; }
  @bottom-left { content: "${agency} · fastexmedia.com"; font: 9px Inter, sans-serif; color: #63636B; }
  @bottom-center { content: ""; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 9px Inter, sans-serif; color: #63636B; } }
* { box-sizing: border-box; }
html, body, * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
body { margin: 0; background: #E9E6E0; color: #0D0D0D; font: 13px/1.5 Inter, system-ui, sans-serif; }
.toolbar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 12px; justify-content: space-between; padding: 12px 24px; background: #FFFFFF; color: #0D0D0D; border-bottom: 1px solid #E6E3DD; }
.toolbar .t { font-size: 13px; opacity: .85; } .toolbar .b { display: flex; gap: 8px; }
.toolbar button { font: 600 13px Inter, sans-serif; border-radius: 999px; padding: 9px 18px; cursor: pointer; border: 1px solid #E6E3DD; background: transparent; color: #0D0D0D; }
.toolbar button.main { background: #FF6600; color: #FFFFFF; border-color: #FF6600; }
.doc { width: 210mm; margin: 24px auto 60px; background: #FBFAF8; padding: 16mm 14mm; box-shadow: 0 10px 40px rgba(13,13,13,.12); }
h1, h2, h3 { font-family: Newsreader, Georgia, serif; font-weight: 400; margin: 0; letter-spacing: -0.01em; }
.eyebrow { font-size: 10.5px; letter-spacing: .14em; text-transform: uppercase; color: #C94A00; font-weight: 600; }
.cover { padding-bottom: 8mm; }
.cover-top { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10mm; border-bottom: 1px solid #E6E3DD; }
.brand { display: flex; align-items: center; gap: 10px; } .brand strong { display: block; font-size: 15px; letter-spacing: .08em; } .brand span { display: block; font-size: 9.5px; letter-spacing: .32em; color: #63636B; }
.cover-date { font-size: 11px; color: #63636B; }
.cover-main { padding: 18mm 0 10mm; } .cover-main h1 { font-size: 54px; line-height: 1.02; margin-top: 10px; } .period { font-size: 15px; color: #63636B; margin: 10px 0 0; }
.glance { display: grid; grid-template-columns: repeat(${Math.min(6, Math.max(3, glance.length))}, 1fr); border-top: 2px solid #FF6600; }
.glance > div { padding: 14px 12px 4px 0; } .glance .v { font-family: Newsreader, Georgia, serif; font-size: 34px; line-height: 1; } .glance .k { font-size: 11px; color: #63636B; margin-top: 6px; }
.glance > div:first-child .v { color: #0D0D0D; }
.notes { margin-top: 10mm; padding: 16px 18px; background: #fff; border: 1px solid #E6E3DD; border-left: 3px solid #FF6600; border-radius: 0 14px 14px 0; }
.notes-body { margin-top: 8px; font-size: 13.5px; line-height: 1.6; }
.section { break-before: page; padding-top: 2mm; }
.cover + .section { break-before: auto; padding-top: 4mm; }
.sec-head { margin-bottom: 7mm; } .sec-head .num { display: inline-block; margin-right: 10px; color: #0D0D0D; } .sec-head h2 { font-size: 36px; margin-top: 6px; } .lede { color: #63636B; margin: 6px 0 0; font-size: 13px; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 10px; }
.kpi { background: #fff; border: 1px solid #E6E3DD; border-radius: 16px; padding: 14px 16px; break-inside: avoid; }
.kpi.hero { background: #FFF1E6; border-color: #F6C39E; color: #0D0D0D; } .kpi.hero .k { color: #C94A00; } .kpi.hero .s span { color: #63636B; }
.kpi .k { font-size: 11.5px; color: #63636B; } .kpi .v { font-family: Newsreader, Georgia, serif; font-size: 34px; line-height: 1.1; margin-top: 4px; } .kpi .s { font-size: 11px; margin-top: 4px; min-height: 14px; } .kpi .s span { color: #63636B; }
.cr-delta { font-weight: 600; font-size: 11px; } .cr-delta.up { color: #1D7A46; } .cr-delta.down { color: #B3261E; } .cr-delta.flat { color: #63636B; }
.kpi.hero .cr-delta.up { color: #1D7A46; } .kpi.hero .cr-delta.down { color: #B3261E; }
.card { background: #fff; border: 1px solid #E6E3DD; border-radius: 18px; padding: 14px 16px 16px; margin-bottom: 10px; break-inside: avoid; }
.card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 10px; } .card-head h3 { font-size: 19px; } .card-head span { font-size: 10.5px; color: #63636B; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .two .card { margin-bottom: 10px; }
.legend { display: flex; gap: 14px; font-size: 11px; color: #63636B; margin: -4px 0 6px; } .legend i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.donut-wrap { display: flex; align-items: center; gap: 14px; } .donut-wrap svg { flex: none; width: 150px; height: 150px; }
.cr-legend { flex: 1; display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; min-width: 0; }
.cr-legend > div { display: grid; grid-template-columns: 10px 1fr auto 34px; gap: 7px; align-items: center; } .cr-legend .sw { width: 10px; height: 10px; border-radius: 3px; } .cr-legend .lb { overflow-wrap: anywhere; line-height: 1.25; } .cr-legend .vl { font-weight: 600; } .cr-legend .pc { color: #63636B; text-align: right; }
.cr-hbars { display: flex; flex-direction: column; gap: 8px; } .cr-hbars .row { display: grid; grid-template-columns: 120px 1fr 92px; gap: 10px; align-items: center; font-size: 12px; }
.cr-hbars .lb { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .cr-hbars .tr { height: 12px; background: #F1EFEA; border-radius: 999px; overflow: hidden; } .cr-hbars .tr span { display: block; height: 100%; border-radius: 999px; }
.cr-hbars .vl { font-weight: 600; } .cr-hbars .vl em { font-style: normal; font-weight: 400; color: #63636B; font-size: 10.5px; margin-left: 4px; }
table { width: 100%; border-collapse: collapse; font-size: 12px; } th { text-align: left; font-weight: 500; color: #63636B; font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; padding: 6px 8px; border-bottom: 1px solid #E6E3DD; }
td { padding: 8px; border-bottom: 1px solid #F1EFEA; } .n { text-align: right; font-variant-numeric: tabular-nums; } .dot { display: inline-block; width: 8px; height: 8px; border-radius: 999px; margin-right: 8px; } .hit { color: #1D7A46; }
.tops { display: flex; flex-direction: column; gap: 10px; } .top { display: grid; grid-template-columns: 34px 1fr; gap: 12px; padding: 12px 0; border-top: 1px solid #F1EFEA; } .top:first-child { border-top: 0; padding-top: 0; }
.rank { width: 30px; height: 30px; border-radius: 999px; background: #FF6600; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-family: Newsreader, Georgia, serif; font-size: 16px; } .top:first-child .rank { background: #FF6600; color: #0D0D0D; }
.cmp { width: 100%; border-collapse: collapse; font-size: 12px; } .cmp th { text-align: left; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: #63636B; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid #E6E3DD; } .cmp td { padding: 7px 8px; border-bottom: 1px solid #F1EFEA; } .cmp .n { text-align: right; font-variant-numeric: tabular-nums; } .cmp th.n:nth-child(2), .cmp td.n:nth-child(2) { color: #0D0D0D; } .cmp td.n:nth-child(3) { color: #63636B; }
.cmp-note { font-size: 11px; color: #63636B; margin: -2px 0 10px; }
.allposts-wrap { margin-top: 4mm; } .allposts-wrap > .card-head { margin-bottom: 8px; }
.post-full { background: #fff; border: 1px solid #E6E3DD; border-radius: 16px; padding: 14px 16px; margin-bottom: 10px; break-inside: avoid; }
.pf-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-bottom: 8px; } .pf-n { width: 24px; height: 24px; border-radius: 999px; background: #FFF1E6; color: #C94A00; font-weight: 700; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; } .pf-meta { font-size: 11px; color: #63636B; }
.pp { display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; padding: 2px 8px; border-radius: 999px; background: #F1EFEA; } .pp i { width: 7px; height: 7px; border-radius: 99px; display: inline-block; }
.pf-text { white-space: pre-wrap; font-size: 12.5px; line-height: 1.55; margin-bottom: 10px; color: #0D0D0D; } .post-full a { font-size: 11px; color: #C94A00; }
.top-meta { font-size: 10.5px; color: #63636B; } .top p { margin: 4px 0 8px; font-size: 12.5px; line-height: 1.5; } .top-stats { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 11px; color: #63636B; } .top-stats b { color: #0D0D0D; } .top-stats .er { color: #C94A00; font-weight: 600; }
.top a { font-size: 11px; color: #C94A00; } .empty { color: #63636B; font-size: 12px; margin: 0; }
.footer { margin-top: 10mm; padding-top: 6mm; border-top: 1px solid #E6E3DD; display: flex; justify-content: space-between; font-size: 10.5px; color: #63636B; }
@media print { html, body { background: #FFFFFF; } .doc { background: #FFFFFF !important; } .cover-top { padding-bottom: 7mm; } .cover-main { padding: 12mm 0 6mm; } .notes { margin-top: 6mm; } .toolbar { display: none; } .doc { width: auto; margin: 0; padding: 0; box-shadow: none; } }`;
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + escH((client ? client.name + ' · ' : '') + 'LinkedIn report · ' + periodLabel) + '</title>'
    + '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400&display=swap">'
    + '<style>' + css + '</style></head><body>'
    + '<div class="toolbar"><span class="t">Preview · ' + escH(client ? client.name : '') + ' · ' + escH(periodLabel) + '</span><div class="b"><button id="cr-close" type="button">Close</button><button id="cr-print" class="main" type="button">Download PDF</button></div></div>'
    + '<main class="doc">' + body + '<div class="footer"><span>' + FX_SVG(14) + ' &nbsp;Prepared by ' + agency + ' for ' + escH(client ? client.name : 'our clients') + '</span><span>Confidential · fastexmedia.com</span></div></main></body></html>';
}
