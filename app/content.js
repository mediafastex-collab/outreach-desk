/* Fastex Outreach Desk — content.js
   LinkedIn content tracker: every post that goes out per client, with its pillars, post type,
   date and time, URL and engagement numbers, plus a monthly report.
   Data: client.content = { pillars: [{ id, name, color, target }], types: [{ id, name }] }
         clients/{clientId}/posts/{postId} = { url, hook, postedOn, postedAt, type, pillarIds, senderId, metrics, metricsOn, notes } */
'use strict';

UI.contentFilter = { clientId: '', tab: 'posts', period: 'month', from: '', to: '', pillarId: '', type: '', q: '' };

const DEFAULT_POST_TYPES = ['Text', 'Image', 'Carousel / Document', 'Video', 'Poll', 'Article', 'Newsletter', 'Repost'];
const PILLAR_COLORS = ['#D85A30', '#534AB7', '#1D9E75', '#C94A00', '#185FA5', '#993556', '#3B6D11', '#5F5E5A'];
const METRICS = [
  ['impressions', 'Impressions'], ['reactions', 'Likes / reactions'], ['comments', 'Comments'], ['reposts', 'Reposts / shares'],
  ['clicks', 'Clicks'], ['saves', 'Saves'], ['videoViews', 'Video views'], ['followers', 'New followers'],
];

function contentOf(client) {
  const c = (client && client.content) || {};
  const pillars = Array.isArray(c.pillars) ? c.pillars : [];
  const types = Array.isArray(c.types) && c.types.length ? c.types : DEFAULT_POST_TYPES.map((n, i) => ({ id: 'pt_' + i, name: n }));
  return { pillars, types };
}
function pillarOf(client, id) { return contentOf(client).pillars.find(p => p.id === id); }
function typeName(client, id) { const t = contentOf(client).types.find(x => x.id === id); return t ? t.name : (id ? 'Removed type' : '–'); }
const num = v => Math.max(0, Number(v) || 0);
const MEDIA_KINDS = [['image', 'Image'], ['pdf', 'PDF / carousel'], ['video', 'Video'], ['other', 'Other file']];
function firstLine(t) { return String(t || '').split('\n').map(x => x.trim()).find(Boolean) || ''; }
function postTitle(x) { return firstLine(x.text) || x.hook || 'Untitled post'; }
/* Google Drive file id from a share link, or null. */
function driveId(url) {
  const u = String(url || '');
  if (!/drive\.google\.com|docs\.google\.com/.test(u)) return null;
  const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(u) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(u);
  return m ? m[1] : null;
}
function mediaThumb(url) { const id = driveId(url); return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1200' : null; }
function defaultKind(client, typeId) { const n = typeName(client, typeId).toLowerCase(); return /video/.test(n) ? 'video' : /carousel|document|pdf/.test(n) ? 'pdf' : 'image'; }
function engagementsOf(x) { const m = x.metrics || {}; return num(m.reactions) + num(m.comments) + num(m.reposts) + num(m.clicks) + num(m.saves); }
function erOf(imp, eng) { return imp > 0 ? Math.round(eng / imp * 1000) / 10 : null; }
function fmtK(n) { n = num(n); return n >= 10000 ? (Math.round(n / 100) / 10) + 'k' : fmtNum(n); }

/* A LinkedIn post id (19 digits) carries its publish time in its first 41 bits. */
function linkedinPostTime(url) {
  const m = /(?:activity|share|ugcPost)[:\-%3A]+(\d{18,20})/i.exec(String(url || '')) || /(\d{19})/.exec(String(url || ''));
  if (!m || typeof BigInt === 'undefined') return null;
  try {
    const ms = Number(BigInt(m[1]) >> 22n);
    if (ms < Date.UTC(2015, 0, 1) || ms > Date.now() + 86400000) return null;
    const d = new Date(ms);
    return { on: isoOf(d), at: pad2(d.getHours()) + ':' + pad2(d.getMinutes()) };
  } catch (e) { return null; }
}

function PillarPill({ pillar }) {
  if (!pillar) return null;
  const c = pillar.color || PILLAR_COLORS[0];
  return html`<span class="pillar-pill" style=${'color:' + c + ';background:' + c + '14;border-color:' + c + '40'}><span class="dot" style=${'background:' + c}></span>${pillar.name}</span>`;
}

function postsSummary(posts) {
  let imp = 0, eng = 0;
  for (const x of posts) { imp += num((x.metrics || {}).impressions); eng += engagementsOf(x); }
  return { n: posts.length, imp, eng, er: erOf(imp, eng) };
}
function prevRange(r) {
  if (!r || !r.from || !r.to) return null;
  const days = Math.round((dateOf(r.to) - dateOf(r.from)) / 86400000) + 1;
  const isMonth = r.from.slice(8) === '01' && addDays(r.to, 1).slice(8) === '01';
  if (isMonth) { const end = addDays(r.from, -1); return { from: end.slice(0, 8) + '01', to: end }; }
  /* Month to date (1–11 Dec): the same days of the month before (1–11 Nov), cut at that month's end. */
  if (r.from.slice(8) === '01' && r.from.slice(0, 7) === r.to.slice(0, 7)) {
    const end = addDays(r.from, -1), start = end.slice(0, 8) + '01';
    const same = start.slice(0, 8) + r.to.slice(8);
    return { from: start, to: same > end || !isISODate(same) ? end : same };
  }
  return { from: addDays(r.from, -days), to: addDays(r.from, -1) };
}
function slotOf(at) { const h = Number(String(at || '').slice(0, 2)); if (!at || isNaN(h)) return 'Time not set'; return h < 12 ? 'Morning (before 12)' : h < 17 ? 'Afternoon (12–5 pm)' : 'Evening (after 5 pm)'; }
function fmtTime(at) { if (!at) return ''; const [h, m] = at.split(':').map(Number); return ((h % 12) || 12) + ':' + pad2(m) + (h < 12 ? ' am' : ' pm'); }

function ContentView() {
  const data = currentData();
  const f = UI.contentFilter;
  const setF = patch => UI.set({ contentFilter: Object.assign({}, f, patch) });
  const cid = UI.scope || f.clientId;
  const client = cid ? data.clients[cid] : null;
  const range = periodRange(f.period, TODAY, f);
  const n = needleOf(f.q);
  const all = useMemo(() => data.posts.filter(x => !cid || x.clientId === cid), [data, cid]);
  const posts = useMemo(() => all.filter(x => inPeriod(x.postedOn, range) &&
    (!f.pillarId || (x.pillarIds || []).indexOf(f.pillarId) !== -1) && (!f.type || x.type === f.type) &&
    (!n || (String(x.text || x.hook || '') + ' ' + (x.notes || '') + ' ' + (x.url || '')).toLowerCase().indexOf(n) !== -1))
    .sort((a, b) => (b.postedOn + (b.postedAt || '')).localeCompare(a.postedOn + (a.postedAt || ''))), [all, f.period, f.from, f.to, f.pillarId, f.type, n, TODAY]);
  const { pillars, types } = contentOf(client);
  const canAdd = client && can('write', cid);
  const canSetup = client && can('clients', cid);
  const s = postsSummary(posts);
  const kpi = (k, v, sub) => html`<div class="panel kpi"><span class="k">${k}</span><span class="v">${v}</span>${sub && html`<span class="s">${sub}</span>`}</div>`;
  return html`<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">${client ? client.name : 'All clients'} · ${range.label}</p><h1>LinkedIn content</h1>
        <p class="lede">Every post that goes out: pillar, type, date and time, link and engagement.</p></div>
      <div class="head-actions">
        ${!isClientUser() && html`<button type="button" class="btn" disabled=${!posts.length} onClick=${() => saveFile('linkedin-posts-' + TODAY + '.csv', postsCSV(posts, data))}><${Icon} n="download" s=${14} />Export CSV</button>`}
        ${canSetup && html`<button type="button" class="btn" onClick=${() => UI.open('contentSetup', { clientId: cid })}><${Icon} n="list" s=${14} />Pillars & post types</button>`}
        ${canAdd && html`<button type="button" class="btn primary" onClick=${() => UI.open('post', { clientId: cid })}><${Icon} n="plus" s=${14} />Add post</button>`}
      </div>
    </header>
    ${!client && html`<div class="note-box"><${Icon} n="info" s=${14} /> Pick a client to add posts and set up their content pillars.
      ${!UI.scope && html` <${ClientSelect} id="ct-client-pick" cls="select sm" data=${data} value=${f.clientId} all=${true} allLabel="Choose a client…" onChange=${v => setF({ clientId: v, pillarId: '', type: '' })} />`}</div>`}
    ${client && !pillars.length && canSetup && html`<div class="note-box warn">No content pillars for ${client.name} yet. <button type="button" class="linkish" onClick=${() => UI.open('contentSetup', { clientId: cid })}>Add pillars</button> so each post can be tagged.</div>`}
    <div class="toolbar">
      <div class="seg" role="group" aria-label="View">
        ${[['posts', 'Posts'], ['preview', 'Preview'], ['calendar', 'Calendar'], ['report', 'Report']].map(([k, l]) => html`<button type="button" key=${k} aria-pressed=${f.tab === k ? 'true' : 'false'} onClick=${() => setF({ tab: k })}>${l}</button>`)}
      </div>
      <${PeriodFilter} id="ct-period" months=${12} value=${f} onChange=${v => setF(v)} title="When the posts went out" />
      ${!UI.scope && client && html`<${ClientSelect} id="ct-client" cls="select sm" data=${data} value=${f.clientId} all=${true} onChange=${v => setF({ clientId: v, pillarId: '', type: '' })} />`}
      ${client && html`<select id="ct-pillar" class=${'select sm' + (f.pillarId ? ' filter-on' : '')} value=${f.pillarId} onChange=${e => setF({ pillarId: e.target.value })}>
        <option value="">All pillars</option>${pillars.map(p => html`<option key=${p.id} value=${p.id} selected=${f.pillarId === p.id}>${p.name}</option>`)}</select>`}
      ${client && html`<select id="ct-type" class=${'select sm' + (f.type ? ' filter-on' : '')} value=${f.type} onChange=${e => setF({ type: e.target.value })}>
        <option value="">All post types</option>${types.map(t => html`<option key=${t.id} value=${t.id} selected=${f.type === t.id}>${t.name}</option>`)}</select>`}
      <${SearchBox} id="ct-q" grow=${true} value=${f.q} onInput=${v => setF({ q: v })} placeholder="Search posts…" />
      ${(f.pillarId || f.type || f.q) && html`<button type="button" class="btn sm ghost" onClick=${() => setF({ pillarId: '', type: '', q: '' })}>Clear filters</button>`}
    </div>
    <div class="kpis kpis-4">
      ${kpi('Posts', fmtNum(s.n), range.label)}
      ${kpi('Impressions', fmtK(s.imp), s.n ? fmtK(Math.round(s.imp / s.n)) + ' per post' : null)}
      ${kpi('Engagements', fmtNum(s.eng), 'Likes, comments, shares, clicks, saves')}
      ${kpi('Engagement rate', s.er == null ? '–' : s.er + '%', 'Engagements ÷ impressions')}
    </div>
    ${f.tab === 'report' ? html`<${ContentReport} posts=${posts} all=${all} range=${range} client=${client} data=${data} />`
      : f.tab === 'preview' ? html`<${PostFeed} posts=${posts} data=${data} />`
      : f.tab === 'calendar' ? html`<${ContentCalendar} posts=${posts} range=${range} data=${data} />`
      : html`<${PillarBars} posts=${posts} client=${client} range=${range} />
        <${PostsTable} posts=${posts} data=${data} canEdit=${p => can('write', p.clientId)} />`}
  </div>`;
}

function PillarBars({ posts, client, range }) {
  if (!client) return null;
  const { pillars } = contentOf(client);
  if (!pillars.length) return null;
  const isMonth = range.from && range.from.slice(8) === '01' && addDays(range.to, 1).slice(8) === '01';
  const rows = pillars.map(p => ({ p, n: posts.filter(x => (x.pillarIds || []).indexOf(p.id) !== -1).length }));
  const max = Math.max(1, ...rows.map(r => Math.max(r.n, isMonth ? num(r.p.target) : 0)));
  return html`<section class="panel">
    <div class="panel-head"><h3>Posts by pillar</h3><span class="muted" style="font-size:12.5px">${isMonth ? 'Against the monthly target' : 'A post with two pillars counts in both'}</span></div>
    <div class="panel-pad pillar-bars">
      ${rows.map(({ p, n }) => {
        const t = isMonth ? num(p.target) : 0;
        return html`<button type="button" key=${p.id} class="pillar-bar" title="Show only this pillar" onClick=${() => UI.set({ contentFilter: Object.assign({}, UI.contentFilter, { pillarId: UI.contentFilter.pillarId === p.id ? '' : p.id }) })}>
          <span class="nm"><span class="dot" style=${'background:' + (p.color || PILLAR_COLORS[0])}></span>${p.name}</span>
          <span class="track"><span class="fill" style=${'width:' + Math.round((t ? Math.min(n, t) / t : n / max) * 100) + '%;background:' + (p.color || PILLAR_COLORS[0])}></span></span>
          <span class="ct mono">${n}${t ? ' / ' + t : ''}</span></button>`;
      })}
    </div>
  </section>`;
}

function PostsTable({ posts, data, canEdit }) {
  const [shown, setShown] = useState(100);
  if (!posts.length) return html`<div class="panel"><${Empty} icon="calendar" title="No posts in this view">Add posts as they go out, or change the period or filters.</${Empty}></div>`;
  return html`<section class="panel"><div class="table-wrap"><table class="data posts-table">
    <thead><tr><th>Date · time</th><th>Post</th><th>Type</th><th>Pillars</th><th class="n">Impr.</th><th class="n">Likes</th><th class="n">Comm.</th><th class="n">Shares</th><th class="n">Eng. rate</th><th></th></tr></thead>
    <tbody>${posts.slice(0, shown).map(x => {
      const c = data.clients[x.clientId]; const m = x.metrics || {}; const er = erOf(num(m.impressions), engagementsOf(x));
      const sender = c && (c.senders || []).find(s => s.id === x.senderId);
      return html`<tr key=${x.id} class="click-row" onClick=${() => canEdit(x) && UI.open('post', { clientId: x.clientId, id: x.id })}>
        <td class="nowrap">${fmtShort(x.postedOn)}<div class="muted" style="font-size:12px">${fmtTime(x.postedAt) || '–'}</div></td>
        <td class="post-cell"><div class="hook">${postTitle(x)}</div>
          <div class="muted" style="font-size:12px">${!UI.scope && c ? c.name + ' · ' : ''}${sender ? sender.name : ''}${x.url && html` <a href=${x.url} target="_blank" rel="noopener noreferrer" onClick=${e => e.stopPropagation()}>Open post <${Icon} n="external" s=${11} /></a>`}</div></td>
        <td>${typeName(c, x.type)}</td>
        <td>${(x.pillarIds || []).map(id => html`<${PillarPill} key=${id} pillar=${pillarOf(c, id)} />`)}</td>
        <td class="n mono">${m.impressions != null && m.impressions !== '' ? fmtNum(m.impressions) : '–'}</td>
        <td class="n mono">${m.reactions != null && m.reactions !== '' ? fmtNum(m.reactions) : '–'}</td>
        <td class="n mono">${m.comments != null && m.comments !== '' ? fmtNum(m.comments) : '–'}</td>
        <td class="n mono">${m.reposts != null && m.reposts !== '' ? fmtNum(m.reposts) : '–'}</td>
        <td class="n mono">${er == null ? '–' : er + '%'}</td>
        <td class="n">${canEdit(x) && html`<button type="button" class="btn sm ghost" onClick=${e => { e.stopPropagation(); UI.open('post', { clientId: x.clientId, id: x.id }); }}><${Icon} n="edit" s=${13} />${x.metricsOn ? 'Edit' : 'Add numbers'}</button>`}</td>
      </tr>`;
    })}</tbody></table></div>
    ${posts.length > shown && html`<div class="panel-pad"><button type="button" class="btn sm" onClick=${() => setShown(shown + 100)}>Show ${Math.min(100, posts.length - shown)} more</button></div>`}
  </section>`;
}

function ContentCalendar({ posts, range, data }) {
  const start = (range.from || TODAY).slice(0, 8) + '01';
  const [month, setMonth] = useState(start);
  useEffect(() => setMonth(start), [start]);
  const first = dateOf(month);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(month.slice(0, 8) + pad2(d));
  const byDay = {};
  posts.forEach(x => { (byDay[x.postedOn] = byDay[x.postedOn] || []).push(x); });
  const shift = k => { const d = new Date(first.getFullYear(), first.getMonth() + k, 1); setMonth(isoOf(d)); };
  return html`<section class="panel">
    <div class="panel-head"><h3>${MONTHS_LONG[first.getMonth()]} ${first.getFullYear()}</h3>
      <div class="btn-row"><button type="button" class="btn sm" onClick=${() => shift(-1)}>‹ Previous</button><button type="button" class="btn sm" onClick=${() => shift(1)}>Next ›</button></div></div>
    <p class="panel-pad muted" style="font-size:12.5px;padding-bottom:0">Shows posts that match the period and filters above. Set the period to All time to browse any month.</p>
    <div class="panel-pad cal-grid">
      ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => html`<div class="cal-dow" key=${d}>${d}</div>`)}
      ${cells.map((iso, i) => html`<div key=${i} class=${'cal-cell' + (!iso ? ' empty' : '') + (iso === TODAY ? ' today' : '')}>
        ${iso && html`<span class="cal-d">${Number(iso.slice(8))}</span>`}
        ${iso && (byDay[iso] || []).map(x => { const c = data.clients[x.clientId]; const p = pillarOf(c, (x.pillarIds || [])[0]); const col = (p && p.color) || '#63636B';
          return html`<button type="button" key=${x.id} class="cal-post" style=${'border-left-color:' + col} title=${postTitle(x)} onClick=${() => can('write', x.clientId) && UI.open('post', { clientId: x.clientId, id: x.id })}>${fmtTime(x.postedAt) ? fmtTime(x.postedAt) + ' · ' : ''}${typeName(c, x.type)}</button>`; })}
      </div>`)}
    </div>
  </section>`;
}

function ContentReport({ posts, all, range, client, data }) {
  const pr = prevRange(range);
  const prev = pr ? postsSummary(all.filter(x => inPeriod(x.postedOn, pr))) : null;
  const s = postsSummary(posts);
  const { pillars, types } = contentOf(client);
  const usedTypes = client ? types.filter(t => posts.some(x => x.type === t.id)) : [];
  const group = (rows, key) => rows.map(r => { const ps = posts.filter(x => key(x, r)); return Object.assign({ r }, postsSummary(ps)); });
  const byPillar = client ? group(pillars, (x, p) => (x.pillarIds || []).indexOf(p.id) !== -1) : [];
  const byType = client ? group(types, (x, t) => x.type === t.id).filter(g => g.n) : [];
  const wd = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const byDay = wd.map((d, i) => Object.assign({ r: { name: d } }, postsSummary(posts.filter(x => x.postedOn && (weekdayOf(x.postedOn) + 6) % 7 === i)))).filter(g => g.n);
  const slots = ['Morning (before 12)', 'Afternoon (12–5 pm)', 'Evening (after 5 pm)'];
  const bySlot = slots.map(sl => Object.assign({ r: { name: sl } }, postsSummary(posts.filter(x => slotOf(x.postedAt) === sl)))).filter(g => g.n);
  const top = posts.filter(x => num((x.metrics || {}).impressions) > 0).sort((a, b) => engagementsOf(b) - engagementsOf(a)).slice(0, 5);
  const best = rows => rows.filter(g => g.er != null).sort((a, b) => b.er - a.er)[0];
  const delta = (cur, old) => { if (!prev || old == null) return ''; const d = cur - old; return d === 0 ? 'Same as before' : (d > 0 ? '+' : '') + (Math.round(d * 10) / 10); };
  const table = (title, rows, opts) => html`<section class="panel">
    <div class="panel-head"><h3>${title}</h3></div>
    ${rows.length ? html`<div class="table-wrap"><table class="data">
      <thead><tr><th>${opts && opts.label || ''}</th><th class="n">Posts</th>${opts && opts.target ? html`<th class="n">Target</th>` : null}<th class="n">Impressions</th><th class="n">Engagements</th><th class="n">Eng. rate</th></tr></thead>
      <tbody>${rows.map(g => html`<tr key=${g.r.id || g.r.name}><td>${opts && opts.pill ? html`<${PillarPill} pillar=${g.r} />` : g.r.name}</td><td class="n mono">${g.n}</td>${opts && opts.target ? html`<td class="n mono">${num(g.r.target) || '–'}</td>` : null}<td class="n mono">${fmtNum(g.imp)}</td><td class="n mono">${fmtNum(g.eng)}</td><td class="n mono">${g.er == null ? '–' : g.er + '%'}</td></tr>`)}</tbody>
    </table></div>` : html`<p class="panel-pad muted">Nothing to show for this period.</p>`}
  </section>`;
  const bp = best(byPillar), bt = best(byType), bd = best(byDay), bs = best(bySlot);
  const title = (client ? client.name : 'All clients') + ' · LinkedIn content · ' + range.label;
  return html`<div class="stack-lg">
    <section class="panel">
      <div class="panel-head"><h3>Summary</h3><div class="btn-row">
        <button type="button" class="btn sm" onClick=${() => copyText(contentReportText(title, s, prev, byPillar, byType, top, data), 'Report')}><${Icon} n="copy" s=${13} />Copy report</button>
        <button type="button" class="btn sm primary" onClick=${() => UI.open('clientReport', { clientId: client ? client.id : '', period: UI.contentFilter })}><${Icon} n="download" s=${13} />Download report</button></div></div>
      <div class="panel-pad">
        <ul class="tips">
          <li><strong>${plural(s.n, 'post')}</strong> went out${prev ? ' (' + delta(s.n, prev.n) + ' vs the period before)' : ''}, reaching <strong>${fmtNum(s.imp)}</strong> impressions with <strong>${fmtNum(s.eng)}</strong> engagements${s.er != null ? ' (' + s.er + '% engagement rate' + (prev && prev.er != null ? ', ' + delta(s.er, prev.er) + ' pts' : '') + ')' : ''}.</li>
          ${bp && html`<li>Best pillar: <strong>${bp.r.name}</strong> at ${bp.er}% engagement rate.</li>`}
          ${bt && html`<li>Best post type: <strong>${bt.r.name}</strong> at ${bt.er}%.</li>`}
          ${bd && html`<li>Best day: <strong>${bd.r.name}</strong>${bs ? html`, best time: <strong>${bs.r.name.toLowerCase()}</strong>` : ''}.</li>`}
          ${!client && html`<li class="muted">Pick a client to see pillar and post type breakdowns.</li>`}
        </ul>
      </div>
    </section>
    ${prev && html`<p class="cmp-note">${compareNote(range)}</p>`}
    ${prev && html`<section class="panel"><div class="panel-head"><h3>${periodName(range)} vs ${periodName(pr)}</h3><span class="muted" style="font-size:12px">Change from the period before</span></div>
      <div class="table-wrap" dangerouslySetInnerHTML=${{ __html: compareTableHtml(contentCompareRows(s, prev), periodName(range), periodName(pr)) }}></div></section>`}
    ${posts.length > 0 && html`<section class="panel"><div class="panel-head"><h3>Impressions per post</h3><span class="muted" style="font-size:12.5px">In the order they went out</span></div>
      <div class="panel-pad"><${Svg} svg=${svgColumns(posts.slice().sort((x, y) => (x.postedOn + (x.postedAt || '')).localeCompare(y.postedOn + (y.postedAt || ''))).map(x => ({ label: fmtShort(x.postedOn), impressions: num((x.metrics || {}).impressions) })), [{ k: 'impressions', color: BRAND.orange }], { h: 200 })} /></div></section>`}
    ${client && byPillar.some(g => g.n) && html`<div class="report-grid">
      <section class="panel"><div class="panel-head"><h3>Content pillar mix</h3></div>
        <div class="panel-pad"><div class="donut-row"><${Svg} svg=${svgDonut(byPillar.filter(g => g.n).map(g => ({ label: g.r.name, v: g.n, color: g.r.color || BRAND.orange })), fmtNum(s.n), 'posts')} /><div dangerouslySetInnerHTML=${{ __html: legendHtml(byPillar.filter(g => g.n).map(g => ({ label: g.r.name, v: g.n, color: g.r.color || BRAND.orange }))) }}></div></div></div></section>
      <section class="panel"><div class="panel-head"><h3>Post types</h3><span class="muted" style="font-size:12.5px">Posts and engagement rate</span></div>
        <div class="panel-pad" dangerouslySetInnerHTML=${{ __html: hbarsHtml(byType.map((g, i) => ({ label: g.r.name, v: g.n, color: i === 0 ? BRAND.orange : BRAND.fill, note: g.er != null ? g.er + '% ER' : '' }))) }}></div></section>
    </div>`}
    ${client && usedTypes.length > 0 && pillars.length > 0 && html`<section class="panel">
      <div class="panel-head"><h3>Pillar × post type</h3><span class="muted" style="font-size:12.5px">Number of posts</span></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Pillar</th>${usedTypes.map(t => html`<th key=${t.id} class="n">${t.name}</th>`)}<th class="n">Total</th></tr></thead>
        <tbody>${pillars.map(p => { const ps = posts.filter(x => (x.pillarIds || []).indexOf(p.id) !== -1);
          return html`<tr key=${p.id}><td><${PillarPill} pillar=${p} /></td>${usedTypes.map(t => { const k = ps.filter(x => x.type === t.id).length; return html`<td key=${t.id} class="n mono">${k || html`<span class="muted">–</span>`}</td>`; })}<td class="n mono"><strong>${ps.length}</strong></td></tr>`; })}</tbody>
      </table></div>
    </section>`}
    <div class="settings-grid">
      <div class="stack-lg">${client && table('By pillar', byPillar, { pill: true, target: true })}${table('By day of the week', byDay, { label: 'Day' })}</div>
      <div class="stack-lg">${client && table('By post type', byType, { label: 'Type' })}${table('By time of day', bySlot, { label: 'Time' })}</div>
    </div>
    <section class="panel">
      <div class="panel-head"><h3>Top posts</h3><span class="muted" style="font-size:12.5px">Most engagements</span></div>
      ${top.length ? html`<div class="table-wrap"><table class="data"><tbody>${top.map((x, i) => { const c = data.clients[x.clientId];
        return html`<tr key=${x.id}><td class="mono muted">${i + 1}</td><td><div class="hook">${x.url ? html`<a href=${x.url} target="_blank" rel="noopener noreferrer">${postTitle(x)}</a>` : postTitle(x)}</div><div class="muted" style="font-size:12px">${fmtShort(x.postedOn)} · ${typeName(c, x.type)}</div></td>
          <td>${(x.pillarIds || []).map(id => html`<${PillarPill} key=${id} pillar=${pillarOf(c, id)} />`)}</td>
          <td class="n mono">${fmtNum(engagementsOf(x))} eng.</td><td class="n mono">${erOf(num(x.metrics.impressions), engagementsOf(x))}%</td></tr>`; })}</tbody></table></div>`
        : html`<p class="panel-pad muted">Add impressions and engagement numbers to posts to see the top ones.</p>`}
    </section>
    ${posts.length > 0 && html`<section class="panel"><div class="panel-head"><h3>Every post this period</h3><span class="muted" style="font-size:12.5px">${plural(posts.length, 'post')}, full text, in the order they went out</span></div>
      <div class="panel-pad" dangerouslySetInnerHTML=${{ __html: allPostsHtml(posts.slice().sort((x, y) => (x.postedOn + (x.postedAt || '')).localeCompare(y.postedOn + (y.postedAt || ''))), client || data.clients[posts[0].clientId]) }}></div></section>`}
  </div>`;
}

function contentReportText(title, s, prev, byPillar, byType, top, data) {
  const L = [title, '', 'Posts: ' + s.n + (prev ? ' (before: ' + prev.n + ')' : ''), 'Impressions: ' + fmtNum(s.imp), 'Engagements: ' + fmtNum(s.eng), 'Engagement rate: ' + (s.er == null ? '–' : s.er + '%')];
  if (byPillar.length) { L.push('', 'By pillar:'); byPillar.forEach(g => L.push('- ' + g.r.name + ': ' + g.n + (num(g.r.target) ? '/' + num(g.r.target) : '') + ' posts, ' + fmtNum(g.imp) + ' impressions, ' + (g.er == null ? '–' : g.er + '%'))); }
  if (byType.length) { L.push('', 'By post type:'); byType.forEach(g => L.push('- ' + g.r.name + ': ' + g.n + ' posts, ' + (g.er == null ? '–' : g.er + '%'))); }
  if (top.length) { L.push('', 'Top posts:'); top.forEach((x, i) => L.push((i + 1) + '. ' + postTitle(x) + ' (' + fmtShort(x.postedOn) + ') ' + fmtNum(engagementsOf(x)) + ' engagements' + (x.url ? ' ' + x.url : ''))); }
  return L.join('\n');
}

function postsCSV(posts, data) {
  const esc = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const head = ['Client', 'Date', 'Time', 'First line', 'Post text', 'Media links', 'URL', 'Type', 'Pillars', 'Posted from'].concat(METRICS.map(m => m[1]), ['Engagements', 'Engagement rate %', 'Numbers updated', 'Notes']);
  const rows = posts.map(x => {
    const c = data.clients[x.clientId] || {}; const m = x.metrics || {}; const sender = (c.senders || []).find(s => s.id === x.senderId);
    return [c.name, x.postedOn, x.postedAt, postTitle(x), x.text || '', (x.media || []).map(m => m.url).join(' '), x.url, typeName(c, x.type), (x.pillarIds || []).map(id => (pillarOf(c, id) || {}).name).filter(Boolean).join('; '), sender ? sender.name : '']
      .concat(METRICS.map(k => m[k[0]] == null ? '' : m[k[0]]), [engagementsOf(x), erOf(num(m.impressions), engagementsOf(x)) == null ? '' : erOf(num(m.impressions), engagementsOf(x)), x.metricsOn || '', x.notes || '']);
  });
  return [head].concat(rows).map(r => r.map(esc).join(',')).join('\n');
}

/* Add or edit one post. */
function PostModal({ clientId, id }) {
  const data = rawData();
  const client = data.clients[clientId];
  const existing = id ? data.posts.find(x => x.id === id && x.clientId === clientId) : null;
  const { pillars, types } = contentOf(client);
  const videoType = types.find(t => /video/i.test(t.name));
  const [v, setV] = useState(() => existing ? Object.assign({ metrics: {}, media: [], text: existing.hook || '' }, clone(existing)) : {
    url: '', text: '', media: [], postedOn: TODAY, postedAt: '', type: (types[0] || {}).id || '', pillarIds: [], senderId: (client.senders || []).length === 1 ? client.senders[0].id : '', metrics: {}, notes: '',
  });
  const [auto, setAuto] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k, x) => setV(Object.assign({}, v, { [k]: x }));
  const setM = (k, x) => setV(Object.assign({}, v, { metrics: Object.assign({}, v.metrics, { [k]: x === '' ? '' : Math.max(0, Math.round(Number(x) || 0)) }) }));
  const onUrl = u => {
    const t = linkedinPostTime(u);
    if (t) { setV(Object.assign({}, v, { url: u, postedOn: t.on, postedAt: t.at })); setAuto('Date and time filled in from the link: ' + fmtShort(t.on) + ', ' + fmtTime(t.at) + '.'); }
    else { set('url', u); setAuto(''); }
  };
  const setMedia = (i, k, x) => { const r = (v.media || []).slice(); r[i] = Object.assign({}, r[i], { [k]: x }); set('media', r); };
  const addMedia = () => set('media', (v.media || []).concat({ url: '', kind: defaultKind(client, v.type) }));
  const togglePillar = pid => set('pillarIds', v.pillarIds.indexOf(pid) !== -1 ? v.pillarIds.filter(x => x !== pid) : v.pillarIds.concat(pid));
  const save = async e => {
    e.preventDefault();
    if (!W.guard()) return;
    const url = String(v.url || '').trim();
    if (url && !/^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(url) && !/^https?:\/\/lnkd\.in\//i.test(url)) { setErr('That doesn\'t look like a LinkedIn link. Paste the post\'s URL from LinkedIn.'); return; }
    if (!v.postedOn) { setErr('Pick the date the post went out.'); return; }
    if (pillars.length && !v.pillarIds.length) { setErr('Tick at least one content pillar.'); return; }
    setBusy(true); setErr('');
    const before = existing ? JSON.stringify(existing.metrics || {}) : '{}';
    if (String(v.text || '').length > 3000) { setBusy(false); setErr('LinkedIn posts can be up to 3,000 characters.'); return; }
    const metrics = {}; METRICS.forEach(([k]) => { if (v.metrics[k] !== '' && v.metrics[k] != null) metrics[k] = num(v.metrics[k]); });
    const changedNumbers = JSON.stringify(metrics) !== before && Object.keys(metrics).length > 0;
    const doc = Object.assign({}, existing || { id: uid('po'), clientId, createdAt: nowTs(), createdBy: UI.me || '' }, {
      url, text: String(v.text || '').replace(/\s+$/, ''), hook: firstLine(v.text), media: (v.media || []).map(m => ({ url: String(m.url || '').trim(), kind: m.kind || 'other' })).filter(m => /^https?:\/\//.test(m.url)), postedOn: v.postedOn, postedAt: v.postedAt || '', type: v.type, pillarIds: v.pillarIds.filter(pid => pillars.some(p => p.id === pid)),
      senderId: v.senderId || '', metrics, metricsOn: changedNumbers ? TODAY : (existing && existing.metricsOn) || '', notes: String(v.notes || '').trim(), updatedAt: nowTs(),
    });
    const dup = url && data.posts.find(x => x.clientId === clientId && x.url === url && x.id !== doc.id);
    if (dup) { setBusy(false); setErr('This post is already logged (' + fmtShort(dup.postedOn) + '). Edit that one instead.'); return; }
    const ok = await W.savePost(doc);
    setBusy(false);
    if (ok) { UI.close(); UI.toast(existing ? 'Post updated.' : 'Post added.'); }
  };
  const remove = () => UI.open('confirm', { title: 'Delete this post?', danger: true, confirmLabel: 'Delete post', body: 'It\'s removed from the tracker and reports. The post on LinkedIn isn\'t touched.',
    onConfirm: async () => { if (await W.deletePost(existing)) UI.toast('Post deleted.'); } });
  return html`<${Modal} title=${existing ? 'Edit post' : 'Add post'} sub=${client.name} foot=${html`
      ${existing && html`<button type="button" class="btn ghost danger left" onClick=${remove}><${Icon} n="trash" s=${14} />Delete</button>`}
      <button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button>
      <button type="submit" form="post-form" class="btn primary" disabled=${busy}>${busy ? 'Saving…' : existing ? 'Save' : 'Add post'}</button>`} size="xwide">
    <div class="post-editor">
    <form id="post-form" class="stack" onSubmit=${save}>
      <label class="field"><span>Post URL <span class="hint">paste the link and the date and time fill in</span></span>
        <input id="po-url" class="input" data-autofocus placeholder="https://www.linkedin.com/posts/…" value=${v.url} onInput=${e => onUrl(e.target.value)} />
        ${auto && html`<span class="hint good-text"><${Icon} n="check" s=${12} /> ${auto}</span>`}</label>
      <label class="field"><span>Post text <span class="hint">paste the complete post, the preview updates on the right</span></span>
        <textarea id="po-text" class="textarea post-text" rows="9" placeholder="Paste the full LinkedIn post here…" value=${v.text} onInput=${e => set('text', e.target.value)}></textarea>
        <span class=${'hint' + (String(v.text || '').length > 3000 ? ' bad-text' : '')}>${fmtNum(String(v.text || '').length)} / 3,000 characters</span></label>
      <div class="field"><span>Image, PDF or video <span class="hint">paste a Google Drive link (shared as "Anyone with the link"). Files aren't uploaded to the tool.</span></span>
        ${(v.media || []).map((m, i) => html`<div class="team-row" key=${i}>
          <select class="select sm" style="width:150px" aria-label="File type" value=${m.kind} onChange=${e => setMedia(i, 'kind', e.target.value)}>${MEDIA_KINDS.map(([k, l]) => html`<option key=${k} value=${k} selected=${m.kind === k}>${l}</option>`)}</select>
          <input id=${'po-media-' + i} class="input sm" placeholder="https://drive.google.com/file/d/…" value=${m.url} onInput=${e => setMedia(i, 'url', e.target.value)} />
          <button type="button" class="btn sm ghost icon" aria-label="Remove link" onClick=${() => set('media', v.media.filter((x, j) => j !== i))}><${Icon} n="trash" s=${13} /></button></div>`)}
        <div><button type="button" class="btn sm" onClick=${addMedia}><${Icon} n="link" s=${13} />Add Drive link</button></div></div>
      <div class="fields">
        <label class="field"><span>Date</span><input id="po-date" class="input" type="date" value=${v.postedOn} onInput=${e => set('postedOn', e.target.value)} /></label>
        <label class="field"><span>Time</span><input id="po-time" class="input" type="time" value=${v.postedAt} onInput=${e => set('postedAt', e.target.value)} /></label>
        <label class="field"><span>Post type</span><select id="po-type" class="select" value=${v.type} onChange=${e => set('type', e.target.value)}>
          ${types.map(t => html`<option key=${t.id} value=${t.id} selected=${v.type === t.id}>${t.name}</option>`)}</select></label>
        ${(client.senders || []).length > 0 && html`<label class="field"><span>Posted from</span><select id="po-from" class="select" value=${v.senderId} onChange=${e => set('senderId', e.target.value)}>
          <option value="">Company page / other</option>${client.senders.map(s => html`<option key=${s.id} value=${s.id} selected=${v.senderId === s.id}>${s.name}</option>`)}</select></label>`}
      </div>
      <div class="field"><span>Content pillars <span class="hint">tick one or more</span></span>
        ${pillars.length ? html`<div class="pillar-picks">${pillars.map(p => html`<label key=${p.id} class=${'pillar-pick' + (v.pillarIds.indexOf(p.id) !== -1 ? ' on' : '')} style=${'--pc:' + (p.color || PILLAR_COLORS[0])}>
            <input type="checkbox" checked=${v.pillarIds.indexOf(p.id) !== -1} onChange=${() => togglePillar(p.id)} /><span class="dot"></span>${p.name}</label>`)}</div>`
          : html`<p class="muted" style="font-size:13px">No pillars yet. ${can('clients', clientId) ? html`<button type="button" class="linkish" onClick=${() => UI.open('contentSetup', { clientId })}>Set up pillars</button>` : 'Ask a manager to set them up.'}</p>`}
      </div>
      <fieldset class="metrics-box">
        <legend>Engagement numbers <span class="hint">optional, update any time${existing && existing.metricsOn ? ' · last updated ' + fmtShort(existing.metricsOn) : ''}</span></legend>
        <div class="metrics-grid">${METRICS.filter(([k]) => k !== 'videoViews' || !videoType || v.type === videoType.id || v.metrics.videoViews).map(([k, l]) => html`<label class="field" key=${k}><span>${l}</span>
          <input id=${'po-m-' + k} class="input mono" type="number" min="0" inputmode="numeric" value=${v.metrics[k] == null ? '' : v.metrics[k]} onInput=${e => setM(k, e.target.value)} /></label>`)}</div>
        ${num(v.metrics.impressions) > 0 && html`<span class="hint">Engagement rate: ${erOf(num(v.metrics.impressions), engagementsOf(v))}%</span>`}
      </fieldset>
      <label class="field"><span>Notes</span><textarea id="po-notes" class="textarea" rows="2" value=${v.notes} onInput=${e => set('notes', e.target.value)}></textarea></label>
      ${err && html`<div class="note-box bad">${err}</div>`}
    </form>
    <aside class="post-preview-col"><div class="preview-label">Preview</div><${PostCard} post=${v} client=${client} expanded=${true} /></aside>
    </div>
  <//>`;
}

/* A post drawn the way it looks on LinkedIn. */
function PostCard({ post, client, expanded, onOpen }) {
  const [more, setMore] = useState(!!expanded);
  const sender = client && (client.senders || []).find(s => s.id === post.senderId);
  const name = sender ? sender.name : client ? client.name : '';
  const text = String(post.text || post.hook || '');
  const long = text.length > 210 || text.split('\n').length > 3;
  const shown = more || !long ? text : text.slice(0, Math.min(210, text.split('\n').slice(0, 3).join('\n').length)).replace(/\s+$/, '');
  const m = post.metrics || {};
  const media = (post.media || []).filter(x => x && x.url);
  return html`<article class="li-card" onClick=${onOpen}>
    <header class="li-head"><span class="li-av">${(name || '?').charAt(0).toUpperCase()}</span>
      <div><strong>${name || 'Posted from'}</strong><div class="li-sub">${post.postedOn ? fmtShort(post.postedOn) + (post.postedAt ? ' · ' + fmtTime(post.postedAt) : '') : ''}${client ? ' · ' + typeName(client, post.type) : ''}</div>
        <div class="li-pills">${(post.pillarIds || []).map(id => html`<${PillarPill} key=${id} pillar=${pillarOf(client, id)} />`)}</div></div></header>
    ${text ? html`<div class="li-text">${shown}${long && !more && html`<button type="button" class="li-more" onClick=${e => { e.stopPropagation(); setMore(true); }}>…more</button>`}</div>`
      : html`<div class="li-text muted">The post text shows here.</div>`}
    ${media.map((x, i) => html`<${MediaBox} key=${i} m=${x} />`)}
    ${(m.impressions || m.reactions || m.comments || m.reposts) ? html`<footer class="li-stats">
      <span>${fmtNum(m.reactions || 0)} likes</span><span>${fmtNum(m.comments || 0)} comments · ${fmtNum(m.reposts || 0)} reposts</span>
      ${num(m.impressions) > 0 && html`<span class="li-imp">${fmtNum(m.impressions)} impressions · ${erOf(num(m.impressions), engagementsOf(post))}%</span>`}</footer>` : null}
    ${post.url && html`<a class="li-link" href=${post.url} target="_blank" rel="noopener noreferrer" onClick=${e => e.stopPropagation()}>Open on LinkedIn <${Icon} n="external" s=${11} /></a>`}
  </article>`;
}
function MediaBox({ m }) {
  const [bad, setBad] = useState(false);
  const thumb = mediaThumb(m.url);
  useEffect(() => setBad(false), [m.url]);
  const label = (MEDIA_KINDS.find(k => k[0] === m.kind) || MEDIA_KINDS[3])[1];
  const open = e => { e.stopPropagation(); if (driveId(m.url) && m.kind !== 'image') UI.open('media', { url: m.url, kind: m.kind }); else window.open(m.url, '_blank', 'noopener'); };
  return html`<div class=${'li-media kind-' + m.kind} role="button" tabIndex="0" onClick=${open} title="Open the file">
    ${thumb && !bad ? html`<img src=${thumb} alt=${label} loading="lazy" referrerpolicy="no-referrer" onError=${() => setBad(true)} />`
      : html`<div class="li-file"><${Icon} n=${m.kind === 'video' ? 'play' : 'link'} s=${18} /><span>${label}${driveId(m.url) ? ' on Google Drive' : ''}</span><span class="muted" style="font-size:12px">${thumb ? 'No preview: check the file is shared with "Anyone with the link"' : 'Click to open'}</span></div>`}
    ${m.kind === 'video' && thumb && !bad && html`<span class="li-play"><${Icon} n="play" s=${22} /></span>`}
    ${m.kind === 'pdf' && thumb && !bad && html`<span class="li-tag">PDF</span>`}
  </div>`;
}
/* Video or PDF from Drive, played in the tool. */
function MediaModal({ url, kind }) {
  const id = driveId(url);
  return html`<${Modal} title=${kind === 'video' ? 'Video' : 'Document'} size="wide" foot=${html`<a class="btn" href=${url} target="_blank" rel="noopener noreferrer"><${Icon} n="external" s=${14} />Open in Drive</a><button type="button" class="btn primary" onClick=${() => UI.close()}>Close</button>`}>
    <div class="media-frame"><iframe src=${'https://drive.google.com/file/d/' + id + '/preview'} allow="autoplay" allowfullscreen title="File preview"></iframe></div>
  <//>`;
}
/* Every post in the view, as it looks on LinkedIn. */
function PostFeed({ posts, data }) {
  const [shown, setShown] = useState(30);
  if (!posts.length) return html`<div class="panel"><${Empty} icon="calendar" title="No posts in this view">Add posts, or change the period or filters.</${Empty}></div>`;
  return html`<div>
    <div class="li-feed">${posts.slice(0, shown).map(x => html`<${PostCard} key=${x.id} post=${x} client=${data.clients[x.clientId]} onOpen=${() => can('write', x.clientId) && UI.open('post', { clientId: x.clientId, id: x.id })} />`)}</div>
    ${posts.length > shown && html`<div style="text-align:center;margin-top:12px"><button type="button" class="btn sm" onClick=${() => setShown(shown + 30)}>Show more posts</button></div>`}
  </div>`;
}

/* The client's master lists: content pillars (with colour and monthly target) and post types. */
function ContentSetupModal({ clientId }) {
  const data = rawData();
  const client = data.clients[clientId];
  const cur = contentOf(client);
  const [pillars, setPillars] = useState(() => cur.pillars.map(p => Object.assign({}, p)));
  const [types, setTypes] = useState(() => cur.types.map(t => Object.assign({}, t)));
  const [pn, setPn] = useState('');
  const [tn, setTn] = useState('');
  const [busy, setBusy] = useState(false);
  const used = pid => data.posts.filter(x => x.clientId === clientId && (x.pillarIds || []).indexOf(pid) !== -1).length;
  const usedT = tid => data.posts.filter(x => x.clientId === clientId && x.type === tid).length;
  const upd = (list, setList, i, k, val) => { const r = list.slice(); r[i] = Object.assign({}, r[i], { [k]: val }); setList(r); };
  const addP = e => { e.preventDefault(); if (!pn.trim()) return; setPillars(pillars.concat({ id: uid('pl'), name: pn.trim(), color: PILLAR_COLORS[pillars.length % PILLAR_COLORS.length], target: '' })); setPn(''); };
  const addT = e => { e.preventDefault(); if (!tn.trim()) return; setTypes(types.concat({ id: uid('pt'), name: tn.trim() })); setTn(''); };
  const delP = i => { const n = used(pillars[i].id); if (n && !confirm(pillars[i].name + ' is on ' + plural(n, 'post') + '. Remove the pillar? Those posts keep their other pillars.')) return; setPillars(pillars.filter((x, j) => j !== i)); };
  const delT = i => { const n = usedT(types[i].id); if (n) { UI.toast(types[i].name + ' is used by ' + plural(n, 'post') + '. Change those posts first, or rename the type.', { bad: true }); return; } setTypes(types.filter((x, j) => j !== i)); };
  const move = (list, setList, i, d) => { const j = i + d; if (j < 0 || j >= list.length) return; const r = list.slice(); [r[i], r[j]] = [r[j], r[i]]; setList(r); };
  const save = async () => {
    if (!W.guard()) return;
    const P = pillars.filter(p => String(p.name || '').trim()).map(p => ({ id: p.id, name: p.name.trim(), color: p.color, target: num(p.target) || null }));
    const T = types.filter(t => String(t.name || '').trim()).map(t => ({ id: t.id, name: t.name.trim() }));
    if (!T.length) { UI.toast('Keep at least one post type.', { bad: true }); return; }
    setBusy(true);
    const ok = await W.saveClient(Object.assign(clone(client), { content: Object.assign({}, client.content || {}, { pillars: P, types: T }), updatedAt: nowTs() }));
    setBusy(false);
    if (ok) { UI.close(); UI.toast('Pillars and post types saved for ' + client.name + '.'); }
  };
  return html`<${Modal} title=${'Pillars & post types · ' + client.name} sub="The options people pick from when they log a post. Add, rename, reorder or remove them any time." size="wide"
    foot=${html`<button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button><button type="button" class="btn primary" disabled=${busy} onClick=${save}>Save</button>`}>
    <div class="settings-grid">
      <div class="stack">
        <h3 class="sub-h">Content pillars</h3>
        ${pillars.length === 0 && html`<p class="muted" style="font-size:13px">No pillars yet. Add the first one below.</p>`}
        ${pillars.map((p, i) => html`<div class="master-row" key=${p.id}>
          <div class="color-dots">${PILLAR_COLORS.map(c => html`<button type="button" key=${c} class=${'cdot' + (p.color === c ? ' on' : '')} style=${'background:' + c} aria-label="Colour" onClick=${() => upd(pillars, setPillars, i, 'color', c)}></button>`)}</div>
          <input class="input sm grow" aria-label="Pillar name" value=${p.name} onInput=${e => upd(pillars, setPillars, i, 'name', e.target.value)} />
          <input class="input sm mono target" type="number" min="0" placeholder="Target" title="Posts per month (optional)" value=${p.target || ''} onInput=${e => upd(pillars, setPillars, i, 'target', e.target.value)} />
          <span class="mono muted used">${used(p.id)}</span>
          <button type="button" class="btn sm ghost icon" aria-label="Move up" onClick=${() => move(pillars, setPillars, i, -1)}><${Icon} n="up" s=${13} /></button>
          <button type="button" class="btn sm ghost icon" aria-label=${'Remove ' + p.name} onClick=${() => delP(i)}><${Icon} n="trash" s=${13} /></button>
        </div>`)}
        <form class="team-row" onSubmit=${addP}><input id="cs-pillar" class="input sm" placeholder="New pillar, e.g. Case studies" value=${pn} onInput=${e => setPn(e.target.value)} /><button type="submit" class="btn sm" disabled=${!pn.trim()}><${Icon} n="plus" s=${13} />Add</button></form>
        <span class="hint">Target = posts per month (optional). The number on the right is how many posts use it.</span>
      </div>
      <div class="stack">
        <h3 class="sub-h">Post types</h3>
        ${types.map((t, i) => html`<div class="master-row" key=${t.id}>
          <input class="input sm grow" aria-label="Post type name" value=${t.name} onInput=${e => upd(types, setTypes, i, 'name', e.target.value)} />
          <span class="mono muted used">${usedT(t.id)}</span>
          <button type="button" class="btn sm ghost icon" aria-label="Move up" onClick=${() => move(types, setTypes, i, -1)}><${Icon} n="up" s=${13} /></button>
          <button type="button" class="btn sm ghost icon" aria-label=${'Remove ' + t.name} onClick=${() => delT(i)}><${Icon} n="trash" s=${13} /></button>
        </div>`)}
        <form class="team-row" onSubmit=${addT}><input id="cs-type" class="input sm" placeholder="New type, e.g. Infographic" value=${tn} onInput=${e => setTn(e.target.value)} /><button type="submit" class="btn sm" disabled=${!tn.trim()}><${Icon} n="plus" s=${13} />Add</button></form>
      </div>
    </div>
  <//>`;
}
