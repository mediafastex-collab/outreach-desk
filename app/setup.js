/* Fastex Outreach Desk — setup.js
   Clients (with their LinkedIn sending accounts), sequences, and settings. */
'use strict';

/* ---------- clients ---------- */
function ensureDefaultSequence() {
  const data = currentData();
  const live = Object.values(data.seqs).filter(s => !s.archived);
  if (live.length) return Promise.resolve(live.sort((a, b) => byText(a.createdAt, b.createdAt))[0]);
  const seq = makeSequence('standard');
  return W.saveSequence(seq).then(ok => (ok ? seq : null));
}

function ClientCard({ c, data, usage, board }) {
  const ps = data.prospects.filter(p => p.clientId === c.id);
  const sc = statusCounts(ps);
  const a30 = analyze(ps, periodRange('30d', TODAY));
  const accts = board.accounts.filter(a => a.client.id === c.id);
  const due = accts.reduce((n, a) => n + a.tasks.length, 0) + board.replies.filter(r => r.client.id === c.id).length;
  const seq = data.seqs[c.defaultSequenceId];
  const mgr = memberName(data.settings, c.ownerId);
  const pendingBy = {};
  ps.forEach(p => { if (p.status === 'invited') pendingBy[p.senderId || 'none'] = (pendingBy[p.senderId || 'none'] || 0) + 1; });
  const setStatus = status => W.guard() && W.saveClient(Object.assign({}, c, { status, updatedAt: nowTs() })).then(ok => ok && UI.toast(c.name + ' is now ' + status + '.'));
  return html`<article class="panel client-card">
    <div class="top">
      <div class="name">
        <span style="display:flex;gap:10px;align-items:center;min-width:0"><span class=${'swatch-dot c' + ((c.colorIdx | 0) % CLIENT_COLORS)} style="background:currentColor"></span><h3>${c.name}</h3></span>
        ${c.status && c.status !== 'active' ? html`<span class="pill tone-neutral">${c.status === 'paused' ? 'Paused' : 'Archived'}</span>` : due > 0 && html`<span class="pill tone-today">${plural(due, 'task')} today</span>`}
      </div>
      <p class="muted" style="font-size:12.5px">${mgr ? 'Managed by ' + mgr + ' · ' : ''}${seq ? seq.name : 'No default sequence'}</p>
      ${c.notes && html`<p class="soft" style="font-size:13px">${c.notes}</p>`}
    </div>
    <div class="pipe">
      <div><span class="v num">${sc.invited}</span><span class="k">Invites pending</span></div>
      ${sc.connected > 0 && !(sc.active + sc.queued) ? html`<div><span class="v num">${sc.connected}</span><span class="k">Connected</span></div>`
        : html`<div><span class="v num">${sc.active + sc.queued}</span><span class="k">In progress</span></div>`}
      <div><span class="v num">${sc.replied + sc.shared + sc.interested + sc.nurture}</span><span class="k">Conversations</span></div>
      <div><span class="v num">${sc.meeting}</span><span class="k">Meetings</span></div>
    </div>
    <div class="sender-list">
      ${(c.senders || []).map(s => {
        const u = usage[c.id + '|' + s.id] || emptyUsage();
        const d = parseInt(s.dailyInvites, 10) || 0, w = parseInt(s.weeklyInvites, 10) || 0;
        const op = memberName(data.settings, s.ownerId);
        return html`<div class="sender" key=${s.id}>
          <div class="row1"><strong>${s.name}</strong>${s.url && html`<a href=${s.url} target="_blank" rel="noopener noreferrer" style="font-size:12.5px">Profile</a>`}</div>
          <div class="row2">
            ${op && html`<span>run by ${op}</span>`}
            ${d > 0 && html`<${Meter} label="Today" v=${u.invitesToday} max=${d} />`}
            ${w > 0 && html`<${Meter} label="7 days" v=${u.invitesWeek} max=${w} />`}
            <span class="num">${pendingBy[s.id] || 0} pending</span>
          </div>
        </div>`;
      })}
      ${!(c.senders || []).length && html`<div class="sender"><span class="muted">No LinkedIn accounts yet. Edit the client to add one.</span></div>`}
    </div>
    <div class="cc-rows">
      <div class="cc-row"><span class="k"><${Icon} n="route" s=${13} />Sequences</span>
        <span class="v">${Object.values(data.seqs).filter(x => x.clientId === c.id && !x.archived).map(x => html`<button type="button" key=${x.id} class="linkish" onClick=${() => UI.go('sequences', { seqSelected: x.id, seqScope: c.id })}>${x.name}${c.defaultSequenceId === x.id ? ' (default)' : ''}</button>`)}
          ${!Object.values(data.seqs).some(x => x.clientId === c.id && !x.archived) && html`<span class="muted">Shared: ${seq ? seq.name : 'none'}</span>`}
          ${can('sequences', c.id) && html`<button type="button" class="btn sm ghost" onClick=${() => UI.open('newSeq', { clientId: c.id })}><${Icon} n="plus" s=${13} />New</button>`}</span></div>
      <div class="cc-row"><span class="k"><${Icon} n="list" s=${13} />Lists</span>
        <span class="v">${(c.lists || []).map(l => html`<button type="button" key=${l.id} class="linkish" onClick=${() => UI.go('prospects', { prospectFilter: Object.assign({}, UI.prospectFilter, { clientId: c.id, listId: l.id, senderId: '', status: '' }) })}>${l.name} (${ps.filter(p => p.listId === l.id).length})</button>`)}
          ${can('clients', c.id) && html`<button type="button" class="btn sm ghost" onClick=${() => UI.open('lists', { clientId: c.id })}><${Icon} n=${(c.lists || []).length ? 'edit' : 'plus'} s=${13} />${(c.lists || []).length ? 'Manage' : 'New list'}</button>`}</span></div>
    </div>
    <div class="panel-pad" style="padding-block:10px;font-size:12.5px;color:var(--ink-2)">
      Last 30 days: <strong>${fmtPct(a30.acceptRate)}</strong> acceptance · <strong>${fmtPct(a30.replyRate)}</strong> reply rate · <strong>${a30.k.meetings}</strong> meetings
    </div>
    <div class="foot">
      <button type="button" class="btn sm" onClick=${() => UI.go('prospects', { prospectFilter: Object.assign({}, UI.prospectFilter, { clientId: c.id, senderId: '', status: '' }) })}><${Icon} n="users" s=${14} />Prospects</button>
      ${can('write', c.id) && html`<button type="button" class="btn sm" onClick=${() => UI.open('bulk', { clientId: c.id })}><${Icon} n="upload" s=${14} />Add prospects</button>`}
      <span style="flex:1"></span>
      ${can('clients', c.id) && html`<button type="button" class="btn sm" onClick=${() => UI.open('client', { id: c.id })}><${Icon} n="edit" s=${14} />Edit</button>`}
      ${can('clients', c.id) && html`<${Menu} icon="more" items=${[
        c.status === 'paused' ? { label: 'Resume client', icon: 'play', onSelect: () => setStatus('active') } : c.status !== 'archived' ? { label: 'Pause client', icon: 'pause', onSelect: () => setStatus('paused') } : null,
        c.status === 'archived' ? { label: 'Restore client', icon: 'undo', onSelect: () => setStatus('active') } : { label: 'Archive client', icon: 'inbox', onSelect: () => setStatus('archived') },
        { divider: true },
        !can('clients', c.id) ? null : { label: 'Delete client and prospects…', icon: 'trash', danger: true, onSelect: () => UI.open('confirm', {
          title: 'Delete ' + c.name + '?', danger: true, typed: 'DELETE', confirmLabel: 'Delete for good',
          body: 'This removes the client and all ' + plural(ps.length, 'prospect') + ' with their history. Archive instead if you might need the numbers later.',
          onConfirm: async () => {
            if (!W.guard()) return;
            await W.many(ps, p => W.del(prospectPath(p), true));
            await W.del('clients/' + c.id);
            UI.toast(c.name + ' deleted.');
          } }) },
      ]} />`}
    </div>
  </article>`;
}

function ClientsView() {
  const data = currentData();
  const [showArchived, setShowArchived] = useState(false);
  const [cq, setCq] = useState('');
  const usage = useMemo(() => senderUsage(data.prospects, TODAY), [data, TODAY]);
  const board = useMemo(() => buildBoard(data, { today: TODAY }), [data, TODAY]);
  const cn = needleOf(cq);
  const all = Object.values(data.clients).sort((a, b) => byText(a.name, b.name));
  const list = cn ? all.filter(c => [c.name, c.notes].concat((c.senders || []).map(s => s.name), (c.lists || []).map(l => l.name)).join(' ').toLowerCase().indexOf(cn) !== -1) : all;
  const live = list.filter(c => c.status !== 'archived');
  const archived = list.filter(c => c.status === 'archived');
  const senders = live.reduce((n, c) => n + (c.senders || []).length, 0);
  return html`<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">${plural(live.length, 'client')} · ${plural(senders, 'LinkedIn account')}</p><h1>Clients</h1>
        <p class="lede">The companies you run outreach for and the LinkedIn accounts you send from.</p></div>
      <div class="head-actions">
        <${HelpButton} view="clients" />
        ${can('settings') && html`<button type="button" class="btn" onClick=${() => UI.open('people', {})}><${Icon} n="users" s=${14} />Account managers</button>`}
        ${can('newClient') && html`<button type="button" class="btn primary" onClick=${() => UI.open('client', {})}><${Icon} n="plus" s=${14} />Add client</button>`}</div>
    </header>
    ${all.length > 3 && html`<div class="toolbar"><${SearchBox} id="client-search" value=${cq} placeholder="Search client, LinkedIn account or list…" onInput=${setCq} /></div>`}
    ${cn && live.length === 0 ? html`<div class="panel"><${Empty} icon="search" title="No clients match">Nothing matches “${cq.trim()}”.</${Empty}></div>`
    : live.length === 0 ? html`<div class="panel"><${Empty} icon="briefcase" title="No clients yet"
        action=${html`<button type="button" class="btn primary" onClick=${() => UI.open('client', {})}><${Icon} n="plus" s=${14} />Add client</button>`}>
        Add the companies you run outreach for, with the LinkedIn account (or accounts) you send from.</${Empty}></div>`
      : html`<div class="client-grid">${live.map(c => html`<${ClientCard} key=${c.id} c=${c} data=${data} usage=${usage} board=${board} />`)}</div>`}
    ${archived.length > 0 && html`<div class="stack">
      <button type="button" class="btn ghost" style="align-self:flex-start" onClick=${() => setShowArchived(!showArchived)}><${Icon} n=${showArchived ? 'chevDown' : 'chevRight'} s=${14} />${plural(archived.length, 'archived client')}</button>
      ${showArchived && html`<div class="client-grid">${archived.map(c => html`<${ClientCard} key=${c.id} c=${c} data=${data} usage=${usage} board=${board} />`)}</div>`}
    </div>`}
  </div>`;
}

function blankSender(name) { return Object.assign({ id: uid('sn'), name: name || '', url: '', ownerId: '' }, SENDER_DEFAULTS); }

function ClientModal({ id }) {
  const data = currentData();
  const existing = id ? data.clients[id] : null;
  const [v, setV] = useState(() => existing ? clone(existing) : {
    id: uid('cl'), name: '', colorIdx: Object.keys(data.clients).length % CLIENT_COLORS, status: 'active', ownerId: UI.me || '',
    defaultSequenceId: (Object.values(data.seqs).find(s => !s.archived) || {}).id || '', notes: '', senders: [blankSender('')],
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [newMgr, setNewMgr] = useState(null);
  const set = k => e => setV(Object.assign({}, v, { [k]: e.target.value }));
  const setSender = (i, k) => e => { const s = v.senders.slice(); s[i] = Object.assign({}, s[i], { [k]: e.target.value }); setV(Object.assign({}, v, { senders: s })); };
  const inUse = sid => data.prospects.filter(p => p.clientId === v.id && p.senderId === sid).length;
  const removeSender = i => { const s = v.senders.slice(); s.splice(i, 1); setV(Object.assign({}, v, { senders: s })); };
  const save = async e => {
    e.preventDefault();
    setErr('');
    const name = String(v.name || '').trim();
    if (!name) { setErr('Give the client a name.'); return; }
    const senders = (v.senders || []).map(s => Object.assign({}, s, {
      name: String(s.name || '').trim(), url: s.url && normalizeLinkedIn(s.url) ? normalizeLinkedIn(s.url).url : '',
      dailyInvites: Math.max(0, parseInt(s.dailyInvites, 10) || 0), weeklyInvites: Math.max(0, parseInt(s.weeklyInvites, 10) || 0), dailyMessages: Math.max(0, parseInt(s.dailyMessages, 10) || 0),
    })).filter(s => s.name);
    if (!senders.length) { setErr('Add at least one LinkedIn account with a name, e.g. the founder you send as.'); return; }
    const badUrl = (v.senders || []).find(x => String(x.url || '').trim() && !normalizeLinkedIn(x.url));
    if (badUrl) { setErr((badUrl.name || 'An account') + ': ' + checkLinkedIn(badUrl.url).error); return; }
    if (!W.guard()) return;
    setBusy(true);
    let seqId = v.defaultSequenceId;
    if (!seqId || !data.seqs[seqId]) { const s = await ensureDefaultSequence(); seqId = s ? s.id : ''; }
    const doc = Object.assign({}, v, { name, senders, defaultSequenceId: seqId, updatedAt: nowTs(), createdAt: v.createdAt || nowTs() });
    const ok = await W.saveClient(doc);
    setBusy(false);
    if (!ok) return;
    UI.close();
    if (!existing && UI.scope) UI.setScope(doc.id);
    UI.toast(existing ? 'Client saved.' : name + ' added. Next, add their prospects.', existing ? null : { undo: () => W.del('clients/' + doc.id) });
  };
  const over = s => (parseInt(s.dailyInvites, 10) || 0) > 30 || (parseInt(s.weeklyInvites, 10) || 0) > 150;
  return html`<${Modal} title=${existing ? 'Edit client' : 'Add a client'} size="wide"
    foot=${html`<button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button><button type="submit" form="client-form" class="btn primary" disabled=${busy}>${existing ? 'Save client' : 'Add client'}</button>`}>
    <form id="client-form" class="stack" onSubmit=${save}>
      <div class="fields">
        <label class="field"><span>Client name</span><input id="c-name" class="input" data-autofocus placeholder="Acme Analytics" value=${v.name} onInput=${set('name')} /></label>
        <label class="field"><span>Account manager</span><${MemberSelect} id="c-owner" role="manager" allowNew=${true} settings=${data.settings} value=${newMgr !== null ? '__new' : v.ownerId} onChange=${x => { if (x === '__new') setNewMgr(''); else { setNewMgr(null); setV(Object.assign({}, v, { ownerId: x })); } }} />
          ${newMgr !== null && html`<div class="team-row" style="margin-top:6px"><input id="c-newmgr" class="input sm" data-autofocus placeholder="Account manager's name" value=${newMgr} onInput=${e => setNewMgr(e.target.value)} />
            <button type="button" class="btn sm" disabled=${!newMgr.trim()} onClick=${async () => { const m = await addPerson(newMgr, ['manager']); if (m) { setV(Object.assign({}, v, { ownerId: m.id })); setNewMgr(null); } }}>Add</button>
            <button type="button" class="btn sm ghost" onClick=${() => setNewMgr(null)}>Cancel</button></div>`}</label>
        <label class="field"><span>Default sequence</span><${SequenceSelect} id="c-seq" data=${data} clientId=${v.id} value=${v.defaultSequenceId} allowEmpty=${Object.keys(data.seqs).length ? '' : 'Standard 4-step (created on save)'} onChange=${x => setV(Object.assign({}, v, { defaultSequenceId: x }))} /></label>
        <div class="field"><span>Color</span><div class="swatches">
          ${Array.from({ length: CLIENT_COLORS }, (_, i) => html`<button type="button" key=${i} class=${'swatch c' + i} style="background:var(--c${i}-fg)" aria-label=${'Color ' + (i + 1)} aria-pressed=${(v.colorIdx | 0) === i ? 'true' : 'false'} onClick=${() => setV(Object.assign({}, v, { colorIdx: i }))}></button>`)}
        </div></div>
        <label class="field full"><span>Notes <span class="hint">ICP, offer, booking link, tone of voice</span></span><textarea id="c-notes" class="textarea" style="min-height:64px" value=${v.notes} onInput=${set('notes')}></textarea></label>
      </div>
      <div class="stack">
        <div><span class="label">LinkedIn accounts you send from</span>
          <p class="muted" style="font-size:12.5px;margin-top:2px">Safe defaults: 20 invites a day and 100 a week per account. New or low-activity accounts should start lower.</p></div>
        ${v.senders.map((s, i) => html`<div class="sender-edit" key=${s.id}>
          <label class="field"><span>Name</span><input id=${'s-name-' + i} class="input sm" placeholder="Jane Founder" value=${s.name} onInput=${setSender(i, 'name')} /></label>
          <label class="field"><span>Profile URL</span><input id=${'s-url-' + i} class="input sm" placeholder="linkedin.com/in/…" value=${s.url} onInput=${setSender(i, 'url')} /></label>
          <label class="field"><span>Run by</span><${MemberSelect} id=${'s-owner-' + i} cls="select sm" role="operator" settings=${data.settings} value=${s.ownerId} onChange=${x => setSender(i, 'ownerId')({ target: { value: x } })} /></label>
          <label class="field"><span>Invites/day</span><input id=${'s-d-' + i} class="input sm" type="number" min="0" value=${s.dailyInvites} onInput=${setSender(i, 'dailyInvites')} /></label>
          <label class="field"><span>Invites/week</span><input id=${'s-w-' + i} class="input sm" type="number" min="0" value=${s.weeklyInvites} onInput=${setSender(i, 'weeklyInvites')} /></label>
          <label class="field"><span>Msgs/day</span><input id=${'s-m-' + i} class="input sm" type="number" min="0" value=${s.dailyMessages} onInput=${setSender(i, 'dailyMessages')} /></label>
          <button type="button" class="btn sm ghost icon rm" aria-label="Remove account" disabled=${v.senders.length === 1 || inUse(s.id) > 0} title=${inUse(s.id) ? 'Prospects use this account. Move them first.' : 'Remove'} onClick=${() => removeSender(i)}><${Icon} n="trash" s=${14} /></button>
          ${over(s) && html`<span class="hint" style="grid-column:1/-1;color:var(--today)">That's above what most agencies consider safe for manual outreach.</span>`}
        </div>`)}
        <button type="button" class="btn sm" style="align-self:flex-start" onClick=${() => setV(Object.assign({}, v, { senders: v.senders.concat(blankSender('')) }))}><${Icon} n="plus" s=${14} />Add another account</button>
      </div>
      ${err && html`<div class="note-box bad">${err}</div>`}
    </form>
  <//>`;
}

/* ---------- sequences ---------- */
const STEP_CHOICES = ['connect', 'message', 'inmail', 'voice', 'visit', 'engage', 'follow', 'task'];
function daysWord(d) { return d + ' day' + (d === 1 ? '' : 's'); }
/* Plain-English timing for step i. */
function whenPhrase(seq, i) {
  const st = seq.steps[i];
  const d = Math.max(0, parseInt(st.delayDays, 10) || 0);
  const prev = seq.steps[i - 1];
  let w;
  if (i === 0) w = d === 0 ? 'On the day you add them' : daysWord(d) + ' after you add them';
  else if (prev && prev.type === 'connect') w = d === 0 ? 'As soon as they accept' : daysWord(d) + ' after they accept';
  else w = d === 0 ? 'Same day as the step before' : daysWord(d) + ' after the step before';
  return w + (isClock(st.time) ? ', at ' + fmtClock(st.time) : '');
}
function delayWords(seq, i) {
  const prev = seq.steps[i - 1];
  if (i === 0) return ['Do this', 'days after the prospect is added'];
  if (prev && prev.type === 'connect') return ['Do this', 'days after they accept the invite'];
  return ['Wait', 'days after the step before'];
}

function FlowStep({ seq, i, open, onToggle, onChange, onMove, onRemove, taRef, inUse, day, ro }) {
  const st = seq.steps[i];
  const t = STEP_TYPES[st.type] || STEP_TYPES.task;
  const set = (k, v) => onChange(Object.assign({}, st, { [k]: v }));
  const d = Math.max(0, parseInt(st.delayDays, 10) || 0);
  const hasText = st.type !== 'visit' && st.type !== 'follow';
  const words = delayWords(seq, i);
  const otherConnect = seq.steps.some((x, j) => j !== i && x.type === 'connect');
  const preview = String(st.template || '').replace(/\s+/g, ' ').trim();
  const insertVar = name => {
    const el = taRef(st.id);
    const token = '{{' + name + '}}';
    const cur = st.template || '';
    if (el && typeof el.selectionStart === 'number') {
      const a = el.selectionStart, b = el.selectionEnd;
      set('template', cur.slice(0, a) + token + cur.slice(b));
      setTimeout(() => { try { el.focus(); el.selectionStart = el.selectionEnd = a + token.length; } catch (e) { /* ignore */ } }, 0);
    } else set('template', cur + token);
  };
  return html`<li class=${'flow-step' + (open ? ' open' : '')}>
    <span class="flow-node"><${Icon} n=${t.icon} s=${15} /></span>
    <div class="flow-card">
      <button type="button" class="flow-head" aria-expanded=${open ? 'true' : 'false'} onClick=${onToggle}>
        <span class="flow-day mono">${day}</span>
        <span class="flow-main">
          <span class="flow-title">${stepTitle(seq, i)}</span>
          <span class="flow-when">${whenPhrase(seq, i)}</span>
          ${!open && html`<span class="flow-preview">${preview ? preview.slice(0, 110) + (preview.length > 110 ? '…' : '') : t.verb + '.'}</span>`}
        </span>
        ${inUse > 0 && html`<span class="pill tone-info" title="People currently waiting on this step">${inUse} here</span>`}
        <span class="flow-edit">${open ? 'Close' : ro ? 'Read' : 'Edit'}<${Icon} n=${open ? 'chevDown' : 'chevRight'} s=${14} /></span>
      </button>
      ${open && ro && html`<div class="flow-body stack">
        ${st.time && html`<p class="muted" style="font-size:12.5px">Sent at ${st.time}</p>`}
        ${hasText ? html`<div class="field"><span>${String(st.templateB || '').trim() && st.type !== 'connect' ? 'Variant A' : t.text}</span>
          <div class="msg-read">${String(st.template || '').trim() || (st.type === 'connect' ? 'No note: the request goes out without a message.' : '–')}</div></div>` : html`<p class="soft">${t.verb}.</p>`}
        ${hasText && st.type !== 'connect' && String(st.templateB || '').trim() && html`<div class="field"><span>Variant B <span class="hint">goes out on even dates, Variant A on odd dates</span></span>
          <div class="msg-read">${st.templateB}</div></div>`}
      </div>`}
      ${open && !ro && html`<div class="flow-body">
        <div class="field"><span>What happens</span>
          <div class="choice-grid">${STEP_CHOICES.map(k => html`<button type="button" key=${k} class="choice" aria-pressed=${st.type === k ? 'true' : 'false'} disabled=${k === 'connect' && otherConnect}
            title=${k === 'connect' && otherConnect ? 'A sequence has only one connection request' : ''} onClick=${() => set('type', k)}><${Icon} n=${STEP_TYPES[k].icon} s=${15} />${STEP_TYPES[k].name}</button>`)}</div></div>
        <div class="field"><span>When</span>
          <div class="when-row">
            <span>${words[0]}</span>
            <span class="stepper">
              <button type="button" class="btn sm icon" aria-label="One day less" disabled=${d === 0} onClick=${() => set('delayDays', Math.max(0, d - 1))}>−</button>
              <input id=${'fl-d-' + st.id} class="input sm num" type="number" min="0" max="365" value=${d} aria-label="Days" onInput=${e => set('delayDays', Math.max(0, parseInt(e.target.value, 10) || 0))} />
              <button type="button" class="btn sm icon" aria-label="One day more" onClick=${() => set('delayDays', d + 1)}>+</button>
            </span>
            <span>${words[1]}</span>
          </div>
          <div class="when-row">
            <span>Send at</span>
            <input id=${'fl-t-' + st.id} class="input sm" type="time" style="width:130px" value=${st.time || ''} onInput=${e => set('time', e.target.value)} />
            ${st.time ? html`<button type="button" class="btn sm ghost" onClick=${() => set('time', '')}>Any time of day</button>` : html`<span class="muted" style="font-size:12.5px">optional, leave empty for any time that day</span>`}
          </div>
          <span class="hint">Weekends and other non-working days move to the next working day.</span>
        </div>
        ${hasText && html`<div class="field"><span>${t.text}</span>
          <textarea id=${'fl-m-' + st.id} ref=${el => taRef(st.id, el)} class="textarea" style=${st.type === 'connect' ? 'min-height:80px' : 'min-height:120px'} value=${st.template || ''} onInput=${e => set('template', e.target.value)}
            placeholder=${st.type === 'connect' ? 'Optional. Many invites work better with no note.' : 'Hi {{firstName}}, …'}></textarea>
          <div class="btn-row" style="justify-content:space-between">
            <div class="var-chips"><span class="muted" style="font-size:12px">Insert:</span>${TEMPLATE_VARS.map(([k, l]) => html`<button type="button" key=${k} title=${'Inserts {{' + k + '}}'} onClick=${() => insertVar(k)}>${l}</button>`)}</div>
            <${Chars} text=${st.template} connect=${st.type === 'connect'} />
          </div>
          <span class="hint">Text in [square brackets] is flagged on every task until you replace it, so nothing goes out half-written.</span>
        </div>`}
        ${hasText && st.type !== 'connect' && html`<div class="field"><span>Variant B <span class="hint">optional. When filled, the text above (Variant A) goes out on odd dates and this one on even dates</span></span>
          <textarea id=${'fl-mb-' + st.id} class="textarea" style="min-height:100px" value=${st.templateB || ''} onInput=${e => set('templateB', e.target.value)}
            placeholder="Leave empty to always send the text above."></textarea>
          ${String(st.templateB || '').trim() && html`<div class="btn-row" style="justify-content:flex-end"><${Chars} text=${st.templateB} connect=${false} /></div>`}
        </div>`}
        <label class="field"><span>Short name <span class="hint">optional, e.g. "Value" or "Breakup"</span></span>
          <input id=${'fl-l-' + st.id} class="input sm" style="max-width:280px" value=${st.label || ''} onInput=${e => set('label', e.target.value)} /></label>
        <div class="btn-row flow-tools">
          <button type="button" class="btn sm" disabled=${i === 0} onClick=${() => onMove(i, -1)}><${Icon} n="up" s=${14} />Move up</button>
          <button type="button" class="btn sm" disabled=${i === seq.steps.length - 1} onClick=${() => onMove(i, 1)}><${Icon} n="down" s=${14} />Move down</button>
          <span style="flex:1"></span>
          <button type="button" class="btn sm danger" disabled=${seq.steps.length === 1} onClick=${() => onRemove(i)}><${Icon} n="trash" s=${14} />Delete step</button>
        </div>
      </div>`}
    </div>
  </li>`;
}

function seqSignature(s) {
  return JSON.stringify([s.name || '', s.description || '', s.clientId || null,
    (s.steps || []).map(x => [x.id, x.type, x.label || '', parseInt(x.delayDays, 10) || 0, x.template || '', x.templateB || '', x.time || ''])]);
}
function SequenceEditor({ seq, data }) {
  const [d, setD] = useState(() => clone(seq));
  const [base, setBase] = useState(() => seqSignature(seq));
  const [openId, setOpenId] = useState(null);
  const [more, setMore] = useState(false);
  const refs = useRef({});
  const dirty = seqSignature(d) !== base;
  useEffect(() => {
    const sig = seqSignature(seq);
    if (sig === base) return;
    if (!dirty) { setD(clone(seq)); setBase(sig); }
  }, [seq.updatedAt]);
  const taRef = (id, el) => { if (el !== undefined) refs.current[id] = el; return refs.current[id]; };
  const users = data.prospects.filter(p => p.sequenceId === seq.id);
  const openUsers = users.filter(p => ['queued', 'active', 'invited'].indexOf(p.status) !== -1);
  const waitingAt = sid => openUsers.filter(p => p.stepId === sid).length;
  const issues = validateSequence(d);
  const bad = issues.some(x => x.level === 'bad');
  const setStep = i => st => { const steps = d.steps.slice(); steps[i] = st; setD(Object.assign({}, d, { steps })); };
  const move = (i, dir) => { const steps = d.steps.slice(); const j = i + dir; if (j < 0 || j >= steps.length) return; const t = steps[i]; steps[i] = steps[j]; steps[j] = t; setD(Object.assign({}, d, { steps })); };
  const remove = i => UI.open('confirm', { title: 'Delete ' + stepTitle(d, i) + '?', confirmLabel: 'Delete step', danger: true,
    body: waitingAt(d.steps[i].id) ? plural(waitingAt(d.steps[i].id), 'person is', 'people are') + ' waiting on this step. After you save, they move on to the next one.' : 'The step is removed when you save the sequence.',
    onConfirm: () => { const steps = d.steps.slice(); steps.splice(i, 1); setD(Object.assign({}, d, { steps })); setOpenId(null); } });
  const add = (type, at) => {
    const st = { id: uid('st'), type, label: '', delayDays: type === 'connect' ? 0 : type === 'message' ? 3 : 1, time: '', template: type === 'message' ? 'Hi {{firstName}}, ' : '' };
    const steps = d.steps.slice();
    steps.splice(at == null ? steps.length : at, 0, st);
    setD(Object.assign({}, d, { steps }));
    setOpenId(st.id);
  };
  const pts = cadence(d);
  const lastAccept = pts.filter(x => x.fromAccept).slice(-1)[0];
  const lastPlain = pts.filter(x => !x.fromAccept).slice(-1)[0];
  const dayOf = i => { const x = pts[i]; if (!x) return ''; return x.fromAccept ? 'Day ' + x.day + '*' : 'Day ' + x.day; };
  const hasConnect = d.steps.some(x => x.type === 'connect');
  const addMenu = at => STEP_CHOICES.map(k => ({ label: STEP_TYPES[k].name, icon: STEP_TYPES[k].icon, disabled: k === 'connect' && hasConnect, onSelect: () => add(k, at) }));
  const save = async () => {
    if (bad || !W.guard()) return;
    const doc = Object.assign({}, d, { name: String(d.name || '').trim(), updatedAt: nowTs() });
    if (await W.saveSequence(doc)) {
      setD(clone(doc)); setBase(seqSignature(doc));
      UI.toast('Sequence saved. ' + (openUsers.length ? plural(openUsers.length, 'prospect') + ' pick up the change on their next step.' : ''));
    }
  };
  const duplicate = async () => {
    if (!W.guard()) return;
    const copy = Object.assign(clone(d), { id: uid('seq'), name: d.name + ' (copy)', createdAt: nowTs(), updatedAt: nowTs(), archived: false });
    copy.steps = copy.steps.map(s => Object.assign({}, s, { id: uid('st') }));
    if (await W.saveSequence(copy)) { UI.set({ seqSelected: copy.id }); UI.toast('Copied. You are editing the copy.'); }
  };
  const toggleArchive = async () => {
    if (!W.guard()) return;
    if (await W.saveSequence(Object.assign({}, seq, { archived: !seq.archived, updatedAt: nowTs() }))) UI.toast(seq.archived ? 'Sequence restored.' : 'Sequence archived. People already in it keep going.');
  };
  const del = () => UI.open('confirm', { title: 'Delete ' + seq.name + '?', danger: true, confirmLabel: 'Delete', body: 'Nobody uses this sequence, so it is safe to delete.', onConfirm: async () => { if (await W.deleteSequence(seq)) { UI.set({ seqSelected: null }); UI.toast('Sequence deleted.'); } } });
  const ro = !can('sequences', seq.clientId || null);
  const togglePause = async () => {
    if (!W.guard()) return;
    const on = !seq.paused;
    if (await W.saveSequence(Object.assign({}, seq, { paused: on, pausedOn: on ? TODAY : null, updatedAt: nowTs() })))
      UI.toast(on ? 'Sequence paused. Its invites and messages leave Today until you resume it.' : 'Sequence resumed. Its invites and messages are back in Today.');
  };
  const exportSeq = () => {
    const rows = [['Step', 'Type', 'When', 'Label', 'Send time', 'Message', 'Variant B']];
    d.steps.forEach((st, i) => rows.push([i + 1, (STEP_TYPES[st.type] || STEP_TYPES.task).name, dayOf(i).replace('*', ' after acceptance'), st.label || '', st.time || '', st.template || '', st.templateB || '']));
    const slug = String(d.name || 'sequence').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    saveFile(slug + '.csv', toCSV(rows));
  };
  const statusBar = () => html`<div class=${'seq-status ' + (seq.archived ? 'is-archived' : seq.paused ? 'is-paused' : openUsers.length ? 'is-active' : 'is-idle')}>
    <span class="dot"></span>
    <span class="t">${seq.archived ? html`<strong>Archived.</strong> People already in it keep going.`
      : seq.paused ? html`<strong>Paused${seq.pausedOn ? ' since ' + fmtDay(seq.pausedOn) : ''}.</strong> ${plural(openUsers.length, 'person', 'people')} on hold: their invites and messages stay out of Today until you resume.`
      : openUsers.length ? html`<strong>Active.</strong> ${plural(openUsers.length, 'person', 'people')} moving through it now.`
      : html`<strong>Active, nobody in it yet.</strong> Add people to a list that uses it.`}</span>
    ${!ro && !seq.archived && html`<button type="button" class=${'btn sm' + (seq.paused ? ' primary' : '')} onClick=${togglePause}><${Icon} n=${seq.paused ? 'play' : 'pause'} s=${14} />${seq.paused ? 'Resume sequence' : 'Pause sequence'}</button>`}
    ${!isClientUser() && html`<button type="button" class="btn sm" onClick=${exportSeq}><${Icon} n="download" s=${14} />Export</button>`}
  </div>`;
  return editorBody();
  function editorBody() {
  if (ro) return html`<div class="stack-lg">
    <div class="panel panel-pad stack">
      ${statusBar()}
      <h3 style="font-size:20px">${d.name}</h3>
      ${d.description && html`<p class="soft">${d.description}</p>`}
      <div class="seq-summary">
        <div><span class="k">Steps</span><span class="v">${d.steps.length}</span></div>
        <div><span class="k">Messages</span><span class="v">${d.steps.filter(x => groupOf(x.type) === 'message').length}</span></div>
        <div><span class="k">${lastAccept ? 'From acceptance to last step' : 'Total length'}</span><span class="v">${lastAccept ? daysWord(lastAccept.day) : lastPlain ? daysWord(lastPlain.day) : '–'}</span></div>
        <div><span class="k">In progress now</span><span class="v">${openUsers.length}</span></div>
      </div>
      ${seq.clientId && listsOf(data, seq.clientId).some(l => l.sequenceId === seq.id) && html`<p class="muted" style="font-size:12.5px"><${Icon} n="list" s=${13} /> Used by: ${listsOf(data, seq.clientId).filter(l => l.sequenceId === seq.id).map(l => l.name).join(', ')}</p>`}
    </div>
    <section class="panel panel-pad stack">
      <div class="flow-head-row"><h3 style="font-size:15px;font-weight:600">The steps</h3><span class="muted" style="font-size:12.5px">Click a step to read the full message.${lastAccept ? ' *Days marked with a star count from acceptance.' : ''}</span></div>
      <ol class="flow">
        ${d.steps.map((st, i) => html`
          <${FlowStep} key=${st.id} seq=${d} i=${i} ro=${true} open=${openId === st.id || openId === '__all'} onToggle=${() => setOpenId(openId === st.id ? null : st.id)} inUse=${waitingAt(st.id)} day=${dayOf(i)} />
          ${st.type === 'connect' && i < d.steps.length - 1 && html`<li class="flow-gate" key=${st.id + ':g'}><span class="flow-node gate"><${Icon} n="pause" s=${13} /></span>
            <div><strong>Pause until they accept.</strong> <span class="muted">The messages below start once the connection is accepted.</span></div></li>`}
        `)}
      </ol>
      <div class="btn-row"><button type="button" class="btn sm" onClick=${() => setOpenId(openId === '__all' ? null : '__all')}>${openId === '__all' ? 'Collapse all' : 'Expand all'}</button></div>
    </section>
  </div>`;
  const usedBy = Object.values(data.clients).flatMap(c => (c.lists || []).filter(l => l.sequenceId === seq.id).map(l => c.name + ' · ' + l.name));
  return html`<div class="stack-lg">
    <div class="panel panel-pad stack">
      ${statusBar()}
      ${!seq.clientId && html`<p class="muted" style="font-size:12.5px"><${Icon} n="list" s=${13} /> ${usedBy.length ? 'Lists using this sequence: ' + usedBy.join(', ') + '.' : 'Shared template: copy it for a client to attach it to their lists.'}</p>`}
      <div class="seq-summary">
        <div><span class="k">Steps</span><span class="v">${d.steps.length}</span></div>
        <div><span class="k">Messages</span><span class="v">${d.steps.filter(x => groupOf(x.type) === 'message').length}</span></div>
        <div><span class="k">${lastAccept ? 'From acceptance to last step' : 'Total length'}</span><span class="v">${lastAccept ? daysWord(lastAccept.day) : lastPlain ? daysWord(lastPlain.day) : '–'}</span></div>
        <div><span class="k">In progress now</span><span class="v">${openUsers.length}</span></div>
      </div>
      <div class="fields">
        <label class="field"><span>Name</span><input id="seq-name" class="input" value=${d.name} onInput=${e => setD(Object.assign({}, d, { name: e.target.value }))} /></label>
        <label class="field"><span>Available to</span><select id="seq-scope" class="select" value=${d.clientId || ''} onChange=${e => setD(Object.assign({}, d, { clientId: e.target.value || null }))}>
          <option value="" selected=${!d.clientId}>All clients</option>
          ${Object.values(data.clients).sort((a, b) => byText(a.name, b.name)).map(c => html`<option key=${c.id} value=${c.id} selected=${d.clientId === c.id}>Only ${c.name}</option>`)}
        </select></label>
        ${seq.clientId && data.clients[seq.clientId] && html`<div class="field full"><span>Used by lists <span class="hint">people in a ticked list follow this sequence; new people added to it start here automatically</span></span>
          ${listsOf(data, seq.clientId).length ? html`<div class="client-checks">${listsOf(data, seq.clientId).map(l => {
            const on = l.sequenceId === seq.id;
            const other = !on && l.sequenceId && data.seqs[l.sequenceId];
            return html`<label class="check" key=${l.id} title=${other ? 'Now uses ' + other.name : ''}><input type="checkbox" checked=${on} disabled=${!can('clients', seq.clientId)}
              onChange=${e => setListsSequence(seq.clientId, seq, listsOf(data, seq.clientId).filter(x => x.id === l.id ? e.target.checked : x.sequenceId === seq.id).map(x => x.id), true).then(ok => ok && UI.toast(e.target.checked ? l.name + ' now uses ' + seq.name + '.' : l.name + ' no longer uses ' + seq.name + '.'))} />${l.name}${other ? html` <span class="muted" style="font-size:12px">(now ${other.name})</span>` : ''}</label>`;
          })}</div>` : html`<span class="muted" style="font-size:12.5px">${data.clients[seq.clientId].name} has no lists yet. <button type="button" class="linkish" onClick=${() => UI.open('lists', { clientId: seq.clientId })}>Create a list</button></span>`}
        </div>`}
        ${more && html`<label class="field full"><span>Description</span><input id="seq-desc" class="input" placeholder="When to use this sequence" value=${d.description || ''} onInput=${e => setD(Object.assign({}, d, { description: e.target.value }))} /></label>`}
      </div>
      ${!more && html`<button type="button" class="btn sm ghost" style="align-self:flex-start" onClick=${() => setMore(true)}>+ Add a description</button>`}
    </div>
    ${issues.length > 0 && html`<div class="stack">${issues.map((x, i) => html`<div key=${i} class=${'note-box ' + (x.level === 'bad' ? 'bad' : 'warn')}>${x.text}</div>`)}</div>`}
    <section class="panel panel-pad stack">
      <div class="flow-head-row"><h3 style="font-size:15px;font-weight:600">The steps</h3><span class="muted" style="font-size:12.5px">Click a step to edit it.${lastAccept ? ' *Days marked with a star count from acceptance.' : ''}</span></div>
      <ol class="flow">
        ${d.steps.map((st, i) => html`
          <${FlowStep} key=${st.id} seq=${d} i=${i} open=${openId === st.id} onToggle=${() => setOpenId(openId === st.id ? null : st.id)}
            onChange=${setStep(i)} onMove=${move} onRemove=${remove} taRef=${taRef} inUse=${waitingAt(st.id)} day=${dayOf(i)} />
          ${st.type === 'connect' && i < d.steps.length - 1 && html`<li class="flow-gate" key=${st.id + ':g'}><span class="flow-node gate"><${Icon} n="pause" s=${13} /></span>
            <div><strong>Pause until they accept.</strong> <span class="muted">Nothing else goes out until you click "Accepted" for them on Today.</span></div></li>`}
          ${i < d.steps.length - 1 && html`<li class="flow-add" key=${st.id + ':a'}><${Menu} label="Add step here" icon="plus" btnClass="btn sm ghost" items=${addMenu(i + 1)} /></li>`}
        `)}
      </ol>
      <div class="btn-row">
        <button type="button" class="btn" onClick=${() => add('message')}><${Icon} n="plus" s=${14} />Add a message at the end</button>
        <${Menu} label="Add another kind of step" btnClass="btn" items=${addMenu(null)} />
      </div>
    </section>
    <div class="panel panel-pad btn-row" style="position:sticky;bottom:calc(env(safe-area-inset-bottom, 0px) + 12px);z-index:4;box-shadow:var(--shadow-2)">
      <button type="button" class="btn primary" disabled=${!dirty || bad} onClick=${save}><${Icon} n="check" s=${14} />Save sequence</button>
      ${dirty && html`<button type="button" class="btn ghost" onClick=${() => { setD(clone(seq)); setBase(seqSignature(seq)); }}>Discard changes</button>`}
      <span style="flex:1"></span>
      ${seq.clientId && data.clients[seq.clientId] && data.clients[seq.clientId].defaultSequenceId !== seq.id && html`<button type="button" class="btn sm" onClick=${() => W.guard() && W.saveClient(Object.assign(clone(data.clients[seq.clientId]), { defaultSequenceId: seq.id, updatedAt: nowTs() })).then(ok => ok && UI.toast('Now the default for ' + data.clients[seq.clientId].name + '.'))}>Make ${data.clients[seq.clientId].name}'s default</button>`}
      <button type="button" class="btn sm" onClick=${duplicate}><${Icon} n="copy" s=${14} />Duplicate</button>
      ${users.length ? html`<button type="button" class="btn sm" onClick=${toggleArchive}>${seq.archived ? 'Restore' : 'Archive'}</button>`
        : html`<button type="button" class="btn sm danger" onClick=${del}><${Icon} n="trash" s=${14} />Delete</button>`}
    </div>
  </div>`;
  }
}

const SEQ_PRESETS = [['standard', 'Standard 4-step (3 / 5 / 7 days)'], ['warmup', 'Warm-up first (visit, engage, invite)'], ['short', 'Short: 2 messages'], ['blank', 'Blank']];

function NewSequenceModal({ clientId, listId }) {
  const data = currentData();
  const [cid, setCid] = useState(clientId || UI.scope || '');
  const [lid, setLid] = useState(listId || '');
  const [newList, setNewList] = useState('');
  const [from, setFrom] = useState('preset:standard');
  const [name, setName] = useState('');
  const [makeDefault, setMakeDefault] = useState(!!(clientId || UI.scope) && !listId);
  const [busy, setBusy] = useState(false);
  const existing = Object.values(data.seqs).filter(s => !s.archived).sort((a, b) => byText(a.name, b.name));
  const client = data.clients[cid];
  const suggested = () => {
    if (from.indexOf('copy:') === 0) { const src = data.seqs[from.slice(5)]; return (src ? src.name : 'Sequence') + (client ? ' · ' + client.name : ' (copy)'); }
    const pr = SEQUENCE_PRESETS[from.slice(7)] || SEQUENCE_PRESETS.blank;
    const ln = lid === '__new' ? newList.trim() : lid ? listName(data, cid, lid) : '';
    if (ln) return (client ? client.name + ' · ' : '') + ln;
    return (client ? client.name + ' · ' : '') + pr.name;
  };
  const create = async () => {
    if (!W.guard()) return;
    setBusy(true);
    let seq;
    if (from.indexOf('copy:') === 0) {
      const src = data.seqs[from.slice(5)];
      seq = Object.assign(clone(src), { id: uid('seq'), archived: false, createdAt: nowTs(), updatedAt: nowTs() });
      seq.steps = seq.steps.map(st => Object.assign({}, st, { id: uid('st') }));
    } else seq = makeSequence(from.slice(7));
    seq.name = name.trim() || suggested();
    seq.clientId = cid || null;
    const ok = await W.saveSequence(seq);
    if (ok && cid && makeDefault && client) await W.saveClient(Object.assign(clone(currentData().clients[cid]), { defaultSequenceId: seq.id, updatedAt: nowTs() }));
    setBusy(false);
    if (!ok) return;
    UI.close();
    UI.go('sequences', { seqSelected: seq.id });
    let where = '';
    if (cid && lid === '__new' && newList.trim()) { const l = await createList(cid, newList, seq.id); if (l) where = ' Prospects added to the new list “' + l.name + '” will follow it.'; }
    else if (cid && lid) { await setListsSequence(cid, seq, [lid], false); where = ' Everyone added to “' + listName(data, cid, lid) + '” will follow it.'; }
    UI.toast(seq.name + ' created.' + where + ' Write its messages below.');
  };
  return html`<${Modal} title="New sequence" sub="Build one per client so each client's cadence and messaging stay their own." size="narrow"
    foot=${html`<button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button><button type="button" class="btn primary" disabled=${busy} onClick=${create}>Create sequence</button>`}>
    <label class="field"><span>For</span><select id="ns-client" class="select" value=${cid} onChange=${e => { setCid(e.target.value); setLid(''); setMakeDefault(!!e.target.value); }}>
      <option value="" selected=${!cid}>All clients (shared template)</option>
      ${Object.values(data.clients).filter(c => c.status !== 'archived').sort((a, b) => byText(a.name, b.name)).map(c => html`<option key=${c.id} value=${c.id} selected=${cid === c.id}>${c.name} only</option>`)}
    </select></label>
    ${cid && html`<label class="field"><span>For list <span class="hint">people in this list get these messages automatically</span></span>
      <select id="ns-list" class="select" value=${lid} onChange=${e => { setLid(e.target.value); setMakeDefault(!e.target.value); }}>
        <option value="" selected=${!lid}>No specific list (any of ${client ? client.name + "'s" : 'the client\'s'} prospects)</option>
        ${listsOf(data, cid).map(l => html`<option key=${l.id} value=${l.id} selected=${lid === l.id}>${l.name}${l.sequenceId && data.seqs[l.sequenceId] ? ' (now: ' + data.seqs[l.sequenceId].name + ')' : ''}</option>`)}
        <option value="__new" selected=${lid === '__new'}>+ New list…</option>
      </select>
      ${lid === '__new' && html`<input id="ns-newlist" class="input" style="margin-top:6px" placeholder="List name, e.g. Mumbai" value=${newList} onInput=${e => setNewList(e.target.value)} />`}</label>`}
    <label class="field"><span>Start from</span><select id="ns-from" class="select" value=${from} onChange=${e => setFrom(e.target.value)}>
      <optgroup label="Templates">${SEQ_PRESETS.map(([k, l]) => html`<option key=${k} value=${'preset:' + k} selected=${from === 'preset:' + k}>${l}</option>`)}</optgroup>
      ${existing.length > 0 && html`<optgroup label="Copy an existing sequence">${existing.map(x => html`<option key=${x.id} value=${'copy:' + x.id} selected=${from === 'copy:' + x.id}>${x.name}</option>`)}</optgroup>`}
    </select></label>
    <label class="field"><span>Name</span><input id="ns-name" class="input" data-autofocus placeholder=${suggested()} value=${name} onInput=${e => setName(e.target.value)} /></label>
    ${cid && html`<label class="check"><input id="ns-default" type="checkbox" checked=${makeDefault} onChange=${e => setMakeDefault(e.target.checked)} />Also make it ${client ? client.name + "'s" : 'the client'} default for prospects not in a list</label>`}
  <//>`;
}

function SequencesView() {
  const data = currentData();
  const [scope, setScope] = useState(UI.seqScope || '');
  const [sq, setSq] = useState('');
  const sn = needleOf(sq);
  const all = Object.values(data.seqs).sort((a, b) => (a.archived === b.archived ? byText(a.name, b.name) : a.archived ? 1 : -1));
  const list = all.filter(s => (!scope || (scope === '_shared' ? !s.clientId : s.clientId === scope)) && (!sn || [s.name, s.description, (data.clients[s.clientId] || {}).name].join(' ').toLowerCase().indexOf(sn) !== -1));
  const counts = {};
  data.prospects.forEach(p => { if (['queued', 'active', 'invited'].indexOf(p.status) !== -1) counts[p.sequenceId] = (counts[p.sequenceId] || 0) + 1; });
  const mostUsed = list.filter(s => !s.archived).slice().sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))[0];
  const sel = (data.seqs[UI.seqSelected] && list.some(x => x.id === UI.seqSelected) ? data.seqs[UI.seqSelected] : null) || mostUsed || list[0];
  const groups = [];
  const shared = list.filter(s => !s.clientId);
  if (shared.length) groups.push({ key: '_shared', title: 'Shared templates', items: shared });
  Object.values(data.clients).sort((a, b) => byText(a.name, b.name)).forEach(c => {
    const items = list.filter(s => s.clientId === c.id);
    if (items.length) groups.push({ key: c.id, title: c.name, client: c, items });
  });
  const orphan = list.filter(s => s.clientId && !data.clients[s.clientId]);
  if (orphan.length) groups.push({ key: '_orphan', title: 'Deleted clients', items: orphan });
  const canSeq = can('sequences');
  const setScopeP = v => { setScope(v); UI.seqScope = v; };
  const clientsWithout = Object.values(data.clients).filter(c => c.status !== 'archived' && !all.some(s => s.clientId === c.id));
  return html`<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">${plural(all.filter(s => !s.archived).length, 'sequence')} · ${all.filter(s => !s.archived && !s.paused && counts[s.id]).length} active · ${all.filter(s => !s.archived && s.paused).length} paused</p><h1>Sequences</h1>
        <p class="lede">The steps each prospect goes through. Click a step to ${canSeq ? 'change' : 'read'} it.</p></div>
      <div class="head-actions"><${HelpButton} view="sequences" />${canSeq && html`<button type="button" class="btn primary" onClick=${() => UI.open('newSeq', { clientId: scope && scope[0] !== '_' ? scope : '' })}><${Icon} n="plus" s=${14} />New sequence</button>`}</div>
    </header>
    <div class="toolbar">
      <${SearchBox} id="seq-search" value=${sq} placeholder="Search sequences…" onInput=${setSq} />
      <select id="seq-scope-filter" class="select sm" value=${scope} onChange=${e => setScopeP(e.target.value)} aria-label="Show sequences for">
        <option value="" selected=${!scope}>All sequences</option>
        <option value="_shared" selected=${scope === '_shared'}>Shared templates</option>
        ${Object.values(data.clients).sort((a, b) => byText(a.name, b.name)).map(c => html`<option key=${c.id} value=${c.id} selected=${scope === c.id}>${c.name}</option>`)}
      </select>
      ${canSeq && clientsWithout.length > 0 && html`<span class="muted" style="font-size:12.5px">${clientsWithout.map(c => c.name).join(', ')} ${clientsWithout.length === 1 ? 'uses' : 'use'} shared templates.
        <button type="button" class="btn sm ghost" onClick=${() => UI.open('newSeq', { clientId: clientsWithout[0].id })}>Create one for ${clientsWithout[0].name}</button></span>`}
    </div>
    ${!all.length ? html`<div class="panel"><${Empty} icon="route" title="No sequences yet"
        action=${canSeq && html`<button type="button" class="btn primary" onClick=${() => UI.open('newSeq', {})}><${Icon} n="plus" s=${14} />Create a sequence</button>`}>
        Start with the standard cadence: invite, then messages on acceptance, +3, +5 and +7 days.</${Empty}></div>`
    : !list.length ? html`<div class="panel"><${Empty} icon="route" title="Nothing here yet"
        action=${canSeq && html`<button type="button" class="btn primary" onClick=${() => UI.open('newSeq', { clientId: scope[0] === '_' ? '' : scope })}><${Icon} n="plus" s=${14} />New sequence</button>`}>
        ${scope && scope[0] !== '_' ? 'This client has no sequence of its own yet. It can still use shared templates.' : 'No sequences match.'}</${Empty}></div>`
    : html`<div class="seq-layout">
      <nav class="panel seq-list" aria-label="Sequences">
        ${groups.map(g => html`<div key=${g.key}>
          <div class="seq-group">${g.client ? html`<${ClientChip} client=${g.client} />` : g.title}
            ${g.client && can('sequences', g.client.id) && html`<button type="button" class="btn sm ghost icon" title=${'New sequence for ' + g.client.name} aria-label=${'New sequence for ' + g.client.name} onClick=${() => UI.open('newSeq', { clientId: g.client.id })}><${Icon} n="plus" s=${13} /></button>`}</div>
          ${g.items.map(s => html`<button type="button" key=${s.id} class="seq-item" aria-current=${sel && sel.id === s.id ? 'true' : 'false'} onClick=${() => UI.set({ seqSelected: s.id })}>
            <span class="n">${s.name}${g.client && g.client.defaultSequenceId === s.id ? html` <span class="pill tone-accent" style="height:18px">default</span>` : ''}</span>
            <span class="m">${s.archived ? html`<span class="seq-tag is-archived">Archived</span>` : s.paused ? html`<span class="seq-tag is-paused">Paused</span>` : counts[s.id] ? html`<span class="seq-tag is-active">Active</span>` : html`<span class="seq-tag is-idle">Not in use</span>`} ${plural(s.steps.length, 'step')} · ${counts[s.id] || 0} in progress</span>
          </button>`)}
        </div>`)}
      </nav>
      ${sel && html`<${SequenceEditor} key=${sel.id} seq=${sel} data=${data} />`}
    </div>`}
  </div>`;
}

/* ---------- people master (account managers & team) ---------- */
function PeopleEditor() {
  const data = rawData();
  const s = data.settings;
  const [name, setName] = useState('');
  const [role, setRole] = useState('manager');
  const team = (s.team || []).slice().sort((a, b) => byText(a.name, b.name));
  const clientsOf = id => Object.values(data.clients).filter(c => c.ownerId === id);
  const accountsOf = id => Object.values(data.clients).reduce((n, c) => n + (c.senders || []).filter(x => x.ownerId === id).length, 0);
  const saveTeam = next => W.guard() && W.saveSettings({ team: next });
  const rename = (m, n) => { const v = n.trim(); if (v && v !== m.name) saveTeam(s.team.map(x => (x.id === m.id ? Object.assign({}, x, { name: v }) : x))).then(ok => ok && UI.toast('Renamed to ' + v + '.')); };
  const toggleRole = (m, r) => {
    const roles = Array.isArray(m.roles) ? m.roles.slice() : ['manager', 'operator'];
    const i = roles.indexOf(r);
    if (i === -1) roles.push(r); else roles.splice(i, 1);
    if (!roles.length) { UI.toast('Keep at least one role, or remove the person.', { bad: true }); return; }
    saveTeam(s.team.map(x => (x.id === m.id ? Object.assign({}, x, { roles }) : x)));
  };
  const remove = m => {
    const cl = clientsOf(m.id), ac = accountsOf(m.id);
    const go = async () => {
      if (!W.guard()) return;
      const touched = Object.values(data.clients).filter(c => c.ownerId === m.id || (c.senders || []).some(x => x.ownerId === m.id));
      for (const c of touched) {
        await W.saveClient(Object.assign(clone(c), { ownerId: c.ownerId === m.id ? '' : c.ownerId, senders: (c.senders || []).map(x => (x.ownerId === m.id ? Object.assign({}, x, { ownerId: '' }) : x)), updatedAt: nowTs() }));
      }
      if (await saveTeam(s.team.filter(x => x.id !== m.id))) {
        if (UI.me === m.id) { pref('me', null); UI.me = ''; }
        UI.toast(m.name + ' removed.' + (touched.length ? ' Their clients and accounts are now unassigned.' : ''));
      }
    };
    if (!cl.length && !ac) { go(); return; }
    UI.open('confirm', { title: 'Remove ' + m.name + '?', confirmLabel: 'Remove', danger: true, onConfirm: go,
      body: m.name + ' manages ' + plural(cl.length, 'client') + (ac ? ' and runs ' + plural(ac, 'LinkedIn account') : '') + '. Those will become unassigned. Past activity they logged stays in the history.' });
  };
  const add = async e => {
    e.preventDefault();
    const roles = role === 'both' ? ['manager', 'operator'] : [role];
    const m = await addPerson(name, roles);
    if (m) { setName(''); UI.toast(m.name + ' added.'); }
  };
  return html`<div class="stack">
    ${team.length === 0 ? html`<p class="muted" style="font-size:13px">No one yet. Add your account managers and the people who run LinkedIn accounts.</p>` : html`
      <div class="people">
        ${team.map(m => html`<div class="person" key=${m.id}>
          <input id=${'pm-' + m.id} class="input sm" value=${m.name} aria-label="Name" onBlur=${e => rename(m, e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') e.target.blur(); }} />
          <label class="check"><input type="checkbox" checked=${hasRole(m, 'manager')} onChange=${() => toggleRole(m, 'manager')} />Account manager</label>
          <label class="check"><input type="checkbox" checked=${hasRole(m, 'operator')} onChange=${() => toggleRole(m, 'operator')} />Runs LinkedIn accounts</label>
          <span class="muted num" style="font-size:12px">${plural(clientsOf(m.id).length, 'client')} · ${plural(accountsOf(m.id), 'account')}</span>
          <button type="button" class="btn sm ghost icon" aria-label=${'Remove ' + m.name} title="Remove" onClick=${() => remove(m)}><${Icon} n="trash" s=${14} /></button>
        </div>`)}
      </div>`}
    <form class="person add" onSubmit=${add}>
      <input id="pm-new" class="input sm" placeholder="Full name, e.g. Priya Shah" value=${name} onInput=${e => setName(e.target.value)} />
      <select id="pm-role" class="select sm" value=${role} onChange=${e => setRole(e.target.value)} aria-label="Role">
        <option value="manager" selected=${role === 'manager'}>Account manager</option>
        <option value="operator" selected=${role === 'operator'}>Runs LinkedIn accounts</option>
        <option value="both" selected=${role === 'both'}>Both</option>
      </select>
      <button type="submit" class="btn sm primary" disabled=${!name.trim()}><${Icon} n="plus" s=${14} />Add</button>
    </form>
  </div>`;
}
function PeopleModal() {
  return html`<${Modal} title="Account managers & team" sub="Add, rename or remove people. Removing someone unassigns their clients; their past activity stays." size="wide"
    foot=${html`<button type="button" class="btn primary" onClick=${() => UI.close()}>Done</button>`}>
    <${PeopleEditor} />
  <//>`;
}

/* ---------- settings ---------- */
function backupJSON(data) {
  return JSON.stringify({
    app: 'fastex-outreach-desk', version: 1, exportedAt: nowTs(),
    settings: data.settings, clients: Object.values(data.clients), sequences: Object.values(data.seqs), prospects: data.prospects, posts: data.posts,
  }, null, 1);
}
async function restoreBackup(text, fileName) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { UI.toast('That file is not a valid backup or import file.', { bad: true }); return; }
  if (!obj || obj.app !== 'fastex-outreach-desk' || !Array.isArray(obj.clients)) { UI.toast('That file is not an Outreach Desk backup or import file.', { bad: true }); return; }
  UI.open('importFile', { obj, fileName });
}

/* Preview and import a backup or a prepared import file. Never touches existing records unless asked. */
function ImportFileModal({ obj, fileName }) {
  const data = rawData();
  const [overwrite, setOverwrite] = useState(false);
  const [withSettings, setWithSettings] = useState(false);
  const [progress, setProgress] = useState(null);
  const exists = path => {
    const parts = path.split('/');
    if (parts[0] === 'clients' && parts.length === 2) return !!data.clients[parts[1]];
    if (parts[0] === 'sequences') return !!data.seqs[parts[1]];
    if (parts[0] === 'meta') return !!(Store.active() && Store.active().settingsDoc);
    if (parts[2] === 'posts') return data.posts.some(x => x.clientId === parts[1] && x.id === parts[3]);
    return !!findProspect(parts[1], parts[3]);
  };
  const items = [];
  if (obj.settings && withSettings) items.push(['meta/settings', obj.settings]);
  (obj.sequences || []).forEach(x => x && x.id && items.push(['sequences/' + x.id, x]));
  (obj.clients || []).forEach(x => x && x.id && items.push(['clients/' + x.id, x]));
  (obj.prospects || []).forEach(x => x && x.id && x.clientId && items.push([prospectPath(x), x]));
  (obj.posts || []).forEach(x => x && x.id && x.clientId && items.push([postPath(x), x]));
  const fresh_ = items.filter(it => !exists(it[0]));
  const todo = overwrite ? items : fresh_;
  const statusCounts = {};
  (obj.prospects || []).forEach(x => { statusCounts[x.status] = (statusCounts[x.status] || 0) + 1; });
  const run = async () => {
    if (!W.guard()) return;
    const be = Store.active() && Store.active().backend;
    setProgress({ done: 0, total: todo.length });
    let failed = 0;
    if (be && be.batch) {
      for (let k = 0; k < todo.length; k += 80) {
        const chunk = todo.slice(k, k + 80);
        try { await be.batch(chunk.map(it => ({ path: it[0], data: stripDoc(it[1]) })), []); }
        catch (e) { failed += chunk.length; }
        setProgress({ done: Math.min(todo.length, k + 80), total: todo.length });
      }
      if (be.sync) await be.sync();
    } else {
      const res = await W.many(todo, it => W.put(it[0], it[1], true), (d, t) => setProgress({ done: d, total: t }));
      failed = res.failed;
    }
    UI.close();
    UI.toast(failed ? failed + ' records failed. Run the import again; finished ones are skipped.' : 'Imported ' + plural(todo.length - failed, 'record') + '.', failed ? { bad: true } : null);
  };
  const n = k => (obj[k] || []).length;
  return html`<${Modal} title=${obj.label ? 'Import: ' + obj.label : 'Restore a backup'} sub=${fileName || ''}
    foot=${progress ? html`<span class="left mono muted">Importing ${progress.done} of ${progress.total}…</span>` : html`
      <button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button>
      <button type="button" class="btn primary" disabled=${!todo.length} onClick=${run}>Import ${plural(todo.length, 'record')}</button>`}>
    <div class="seq-summary">
      <div><span class="k">Clients</span><span class="v">${n('clients')}</span></div>
      <div><span class="k">Sequences</span><span class="v">${n('sequences')}</span></div>
      <div><span class="k">Prospects</span><span class="v">${n('prospects')}</span></div>
      ${n('posts') > 0 && html`<div><span class="k">Posts</span><span class="v">${n('posts')}</span></div>`}
      <div><span class="k">Already here</span><span class="v">${items.length - fresh_.length}</span></div>
    </div>
    ${(obj.clients || []).length > 0 && html`<p class="soft" style="font-size:13px">Clients: ${obj.clients.map(c => c.name).join(', ')}</p>`}
    ${Object.keys(statusCounts).length > 0 && html`<div class="counts-row">${Object.keys(statusCounts).map(k => html`<span key=${k} class=${'pill tone-' + ((STATUSES[k] || {}).tone || 'neutral')}>${statusCounts[k]} ${((STATUSES[k] || {}).label || k).toLowerCase()}</span>`)}</div>`}
    <label class="check"><input id="imp-over" type="checkbox" checked=${overwrite} onChange=${e => setOverwrite(e.target.checked)} />Replace records that already exist (otherwise they are left exactly as they are)</label>
    ${obj.settings && html`<label class="check"><input id="imp-set" type="checkbox" checked=${withSettings} onChange=${e => setWithSettings(e.target.checked)} />Also restore settings and team from the file</label>`}
    <p class="muted" style="font-size:12.5px">Safe to run twice: with replacing off, anything already imported is skipped.</p>
  <//>`;
}

/* ---------- users & access (admins) ---------- */
function tempPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(r, x => abc[x % abc.length]).join('');
}
function showTempPassword(user, pw) {
  UI.open('text', { title: 'Temporary password for ' + user.name, sub: 'Send this to them privately. They\'ll be asked to choose their own password when they sign in. It won\'t be shown again.',
    text: 'Outreach Desk: https://outreach.fastexmedia.com\nEmail: ' + user.email + '\nTemporary password: ' + pw });
}
const Users = { list: null, loading: false, error: '' };
async function loadUsers() {
  Users.loading = true; bump();
  const r = await api('GET', 'users');
  Users.loading = false;
  if (r.ok) { Users.list = r.users; Users.error = ''; } else Users.error = authError(r);
  bump();
}
function accessText(u, data) {
  if (u.role === 'admin' || (!u.clients && u.role !== 'client')) return 'All clients';
  const names = u.clients.map(id => (data.clients[id] || {}).name).filter(Boolean);
  return names.length ? names.join(', ') : 'No clients';
}
function UsersPanel() {
  const data = rawData();
  useEffect(() => { if (!Users.list && !Users.loading) loadUsers(); }, []);
  const list = Users.list || [];
  const act = async (u, patch, msg) => {
    const r = await api('PUT', 'users/' + u.id, patch);
    if (!r.ok) { UI.toast(authError(r), { bad: true }); return false; }
    await loadUsers(); if (msg) UI.toast(msg); return true;
  };
  const reset = u => UI.open('confirm', { title: 'Reset ' + u.name + '\'s password?', body: 'You\'ll get a temporary password to send them. Their current sessions end and they pick a new password at next sign-in.', confirmLabel: 'Reset password',
    onConfirm: async () => { const pw = tempPassword(); if (await act(u, { password: pw })) showTempPassword(u, pw); } });
  const remove = u => UI.open('confirm', { title: 'Delete ' + u.name + '?', danger: true, confirmLabel: 'Delete user', body: 'They can no longer sign in. Their past activity stays in the history. To pause access instead, turn the account off.',
    onConfirm: async () => { const r = await api('DELETE', 'users/' + u.id); if (!r.ok) { UI.toast(authError(r), { bad: true }); return; } await loadUsers(); UI.toast(u.name + ' was deleted.'); } });
  const team = list.filter(u => u.role !== 'client'), clientUsers = list.filter(u => u.role === 'client');
  const row = u => html`<div class="user-row" key=${u.id}>
          <span class="me-av">${(u.name || '?').charAt(0).toUpperCase()}</span>
          <div class="user-main">
            <div><strong>${u.name}</strong>${Store.user && u.id === Store.user.id && html` <span class="muted">(you)</span>`} <span class="muted">${u.email}</span></div>
            <div class="task-meta">
              <span class=${'pill ' + (u.role === 'admin' ? 'tone-accent' : u.role === 'viewer' || u.role === 'client' ? 'tone-muted' : 'tone-info')}>${ROLE_INFO[u.role].label}</span>
              ${u.role === 'client' ? html`<span class="muted" style="font-size:12.5px">Sees:</span>${(u.clients || []).map(id => data.clients[id]).filter(Boolean).map(c => html`<${ClientChip} key=${c.id} client=${c} />`)}${!(u.clients || []).length && html`<span class="pill tone-overdue">No accounts shared</span>`}`
                : html`<span class="muted" style="font-size:12.5px">${accessText(u, data)}</span>`}
              ${!u.active && html`<span class="pill tone-overdue">Turned off</span>`}
              ${u.mustChange && u.active && html`<span class="pill tone-today">Temporary password</span>`}
              <span class="muted" style="font-size:12px">${u.lastLogin ? 'Last sign-in ' + relDay(isoOf(new Date(u.lastLogin)), TODAY) : 'Never signed in'}</span>
            </div>
          </div>
          <div class="btn-row" style="flex-wrap:nowrap">
            <button type="button" class="btn sm" onClick=${() => UI.open('user', { u })}><${Icon} n="edit" s=${14} />Edit</button>
            <${Menu} icon="more" title="More" items=${[
              { label: 'Reset password…', icon: 'lock', onSelect: () => reset(u) },
              Store.user && u.id !== Store.user.id ? { label: u.active ? 'Turn off (block sign-in)' : 'Turn back on', icon: u.active ? 'pause' : 'play', onSelect: () => act(u, { active: !u.active }, u.active ? u.name + ' can no longer sign in.' : u.name + ' can sign in again.') } : null,
              Store.user && u.id !== Store.user.id ? { divider: true } : null,
              Store.user && u.id !== Store.user.id ? { label: 'Delete user…', icon: 'trash', danger: true, onSelect: () => remove(u) } : null,
            ]} />
          </div>
        </div>`;
  return html`<section class="panel">
    <div class="panel-head"><h3>Team</h3><span class="mono muted">${team.length}</span></div>
    <div class="panel-pad stack">
      <p class="soft" style="font-size:13px">Your Fastex Media people. Everyone signs in with their own email and password. Their role decides what they can change, and client access decides which clients they can see at all.</p>
      ${Users.error && html`<div class="note-box bad">${Users.error}</div>`}
      ${Users.loading && !Users.list ? html`<p class="muted">Loading users…</p>` : html`<div class="user-list">${team.map(row)}</div>`}
      <details class="role-help"><summary>What each role can do</summary>
        <ul class="tips">${Object.keys(ROLE_INFO).map(k => html`<li key=${k}><strong>${ROLE_INFO[k].label}:</strong> ${ROLE_INFO[k].desc}</li>`)}</ul></details>
    </div>
  </section>
  <section class="panel client-logins">
    <div class="panel-head"><h3>Client logins</h3><span class="mono muted">${clientUsers.length}</span></div>
    <div class="panel-pad stack">
      <p class="soft" style="font-size:13px">Logins you give to your clients. They see the dashboard, reports and sequences for <strong>only the accounts shared with them</strong>, and can download the PDF report. They can answer the leads you shared with them (interested, not interested or meeting booked). They can't change anything else, use Focus run or export data.</p>
      ${Users.list && (clientUsers.length ? html`<div class="user-list">${clientUsers.map(row)}</div>`
        : html`<p class="muted" style="font-size:13px">No client logins yet.</p>`)}
      <button type="button" class="btn sm" style="align-self:flex-start" onClick=${() => UI.open('user', { role: 'client' })}><${Icon} n="plus" s=${14} />Add client login</button>
    </div>
  </section>`;
}
function UserModal({ u, role: role0 }) {
  const data = rawData();
  const team = (data.settings.team || []).slice().sort((a, b) => byText(a.name, b.name));
  const clients = Object.values(data.clients).sort((a, b) => byText(a.name, b.name));
  const editing = !!u;
  const self = editing && Store.user && u.id === Store.user.id;
  const [v, setV] = useState(() => ({ name: u ? u.name : '', email: u ? u.email : '', role: u ? u.role : (role0 || 'member'),
    all: u ? !u.clients : true, clients: u && u.clients ? u.clients.slice() : [], memberId: u ? (u.memberId || '') : '__new', password: editing ? '' : tempPassword() }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k, x) => setV(Object.assign({}, v, { [k]: x }));
  const toggleClient = id => set('clients', v.clients.indexOf(id) === -1 ? v.clients.concat(id) : v.clients.filter(x => x !== id));
  const save = async e => {
    e.preventDefault();
    if (!v.name.trim() || !v.email.trim()) { setErr('Enter a name and email.'); return; }
    if (v.role === 'client' && !v.clients.length) { setErr('Pick at least one client this person can see.'); return; }
    if (!editing && v.password.length < 8) { setErr('The temporary password needs at least 8 characters.'); return; }
    setBusy(true); setErr('');
    let memberId = v.memberId;
    if (memberId === '__new') {
      const existing = team.find(m => m.name.toLowerCase() === v.name.trim().toLowerCase());
      const m = existing || await addPerson(v.name.trim(), v.role === 'viewer' || v.role === 'client' ? ['manager'] : ['manager', 'operator']);
      memberId = m ? m.id : '';
    }
    const body = { name: v.name.trim(), email: v.email.trim(), role: v.role, clients: v.role === 'admin' ? null : v.role === 'client' ? v.clients : v.all ? null : v.clients, memberId: v.role === 'client' ? null : (memberId || null) };
    if (!editing) body.password = v.password;
    const r = editing ? await api('PUT', 'users/' + u.id, body) : await api('POST', 'users', body);
    setBusy(false);
    if (!r.ok) { setErr(authError(r)); return; }
    await loadUsers();
    UI.close();
    if (self && Store.user) { Object.assign(Store.user, r.user); bump(); }
    if (!editing) showTempPassword(r.user, v.password); else UI.toast(r.user.name + ' updated.');
  };
  return html`<${Modal} title=${editing ? 'Edit ' + u.name : v.role === 'client' ? 'Add client login' : 'Add team member'} size="wide" foot=${html`
      <button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button>
      <button type="submit" form="user-form" class="btn primary" disabled=${busy}>${busy ? 'Saving…' : editing ? 'Save' : v.role === 'client' ? 'Add client login' : 'Add team member'}</button>`}>
    <form id="user-form" class="stack" onSubmit=${save}>
      <div class="fields">
        <label class="field"><span>Name</span><input id="u-name" class="input" data-autofocus value=${v.name} onInput=${e => set('name', e.target.value)} /></label>
        <label class="field"><span>Email <span class="hint">they sign in with this</span></span><input id="u-email" class="input" type="email" value=${v.email} onInput=${e => set('email', e.target.value)} /></label>
      </div>
      <div class="field"><span>Role</span>
        <div class="role-grid">${Object.keys(ROLE_INFO).map(k => html`<button type="button" key=${k} class="choice role-choice" aria-pressed=${v.role === k ? 'true' : 'false'} disabled=${self && k !== 'admin'} onClick=${() => set('role', k)}>
          <strong>${ROLE_INFO[k].label}</strong><span>${ROLE_INFO[k].desc}</span></button>`)}</div>
        ${self && html`<span class="hint">You can't change your own role.</span>`}</div>
      ${v.role !== 'admin' && html`<div class="field"><span>Client access${v.role === 'client' ? html` <span class="hint">only these accounts are shared with them</span>` : ''}</span>
        ${v.role !== 'client' && html`<div class="seg" role="group" aria-label="Client access">
          <button type="button" aria-pressed=${v.all ? 'true' : 'false'} onClick=${() => set('all', true)}>All clients</button>
          <button type="button" aria-pressed=${!v.all ? 'true' : 'false'} onClick=${() => set('all', false)}>Only selected clients</button>
        </div>`}
        ${(!v.all || v.role === 'client') && html`<div class="client-checks">${clients.map(c => html`<label class="check" key=${c.id}><input type="checkbox" checked=${v.clients.indexOf(c.id) !== -1} onChange=${() => toggleClient(c.id)} /><${ClientChip} client=${c} /></label>`)}</div>
          <span class="hint">They won't see other clients at all: not on Today, Prospects, Activity or Reports.</span>`}
      </div>`}
      ${v.role !== 'client' && html`<label class="field"><span>Team member <span class="hint">their name on activity and account assignments</span></span>
        <select id="u-member" class="select" value=${v.memberId} onChange=${e => set('memberId', e.target.value)}>
          <option value="__new" selected=${v.memberId === '__new'}>Create "${v.name.trim() || 'their name'}" in the team list</option>
          <option value="" selected=${v.memberId === ''}>Not linked</option>
          ${team.map(m => html`<option key=${m.id} value=${m.id} selected=${v.memberId === m.id}>${m.name}</option>`)}
        </select></label>`}
      ${!editing && html`<label class="field"><span>Temporary password <span class="hint">they choose their own at first sign-in</span></span>
        <div class="team-row"><input id="u-password" class="input mono" value=${v.password} onInput=${e => set('password', e.target.value)} />
          <button type="button" class="btn" onClick=${() => set('password', tempPassword())}>New</button></div></label>`}
      ${err && html`<div class="note-box bad">${err}</div>`}
    </form>
  <//>`;
}

/* Clients × users grid on Team & access: who manages each client and who can see it. */
function ClientAccessPanel() {
  const data = rawData();
  useEffect(() => { if (!Users.list && !Users.loading) loadUsers(); }, []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const allIds = Object.keys(data.clients);
  const people = (Users.list || []).filter(u => u.active && u.role !== 'admin' && u.role !== 'client');
  const clientLogins = (Users.list || []).filter(u => u.active && u.role === 'client');
  const admins = (Users.list || []).filter(u => u.active && u.role === 'admin');
  const n = needleOf(q);
  const clients = Object.values(data.clients).filter(c => !n || (c.name || '').toLowerCase().indexOf(n) !== -1).sort((a, b) => byText(a.name, b.name));
  const sees = (u, cid) => !u.clients || u.clients.indexOf(cid) !== -1;
  const putClients = async (u, list, msg) => {
    setBusy(u.id);
    const r = await api('PUT', 'users/' + u.id, { clients: list });
    setBusy('');
    if (!r.ok) { UI.toast(authError(r), { bad: true }); return false; }
    await loadUsers(); if (msg) UI.toast(msg); return true;
  };
  const toggle = (u, c) => {
    const base = u.clients ? u.clients.slice() : allIds.slice();
    const on = base.indexOf(c.id) !== -1;
    const list = on ? base.filter(x => x !== c.id) : base.concat(c.id);
    putClients(u, list, on ? u.name + ' can no longer see ' + c.name + '.' : u.name + ' can now see ' + c.name + '.');
  };
  const setAll = u => u.clients ? putClients(u, null, u.name + ' now sees all clients, including new ones.')
    : putClients(u, allIds.slice(), u.name + ' now sees only the ticked clients. New clients won\'t be added automatically.');
  const setManager = async (c, mid) => {
    if (!W.guard()) return;
    const ok = await W.saveClient(Object.assign(clone(c), { ownerId: mid, updatedAt: nowTs() }));
    if (!ok) return;
    const linked = mid && (Users.list || []).find(u => u.memberId === mid && u.role !== 'admin');
    if (linked && !sees(linked, c.id)) await putClients(linked, linked.clients.concat(c.id), c.name + ' assigned to ' + linked.name + ', who can now see it.');
    else UI.toast(c.name + ' assigned to ' + (memberName(data.settings, mid) || 'no one') + '.');
  };
  return html`<section class="panel">
    <div class="panel-head"><h3>Client assignments</h3><span class="muted" style="font-size:12.5px">Who manages each client, and who can see it</span></div>
    <div class="panel-pad stack">
      <p class="soft" style="font-size:13px">Pick an account manager for each client, and tick the people who should see it. People only see the clients ticked for them. Admins${admins.length ? ' (' + admins.map(a => a.name).join(', ') + ')' : ''} always see everything. Changes apply when they refresh the page.</p>
      ${allIds.length > 8 && html`<${SearchBox} id="ca-q" value=${q} onInput=${setQ} placeholder="Search clients…" />`}
    </div>
    ${!Users.list ? html`<p class="panel-pad muted">Loading…</p>` : html`<div class="table-wrap"><table class="data access-table">
      <thead><tr><th>Client</th><th>Account manager</th><th>Client logins</th>
        ${people.map(u => html`<th key=${u.id} class="n"><div class="ac-head"><strong>${u.name}</strong><span class="muted">${ROLE_INFO[u.role].label}</span>
          <label class="check ac-all" title="See every client, including ones added later"><input type="checkbox" disabled=${busy === u.id} checked=${!u.clients} onChange=${() => setAll(u)} />All</label></div></th>`)}</tr></thead>
      <tbody>${clients.map(c => html`<tr key=${c.id}>
        <td><${ClientChip} client=${c} /></td>
        <td><${MemberSelect} id=${'ca-m-' + c.id} cls="select sm" role="manager" settings=${data.settings} value=${c.ownerId} onChange=${x => setManager(c, x)} /></td>
        <td>${(() => { const cl = clientLogins.filter(u => (u.clients || []).indexOf(c.id) !== -1); return cl.length ? html`<span style="font-size:12.5px">${cl.map(u => u.name).join(', ')}</span>` : html`<span class="muted" style="font-size:12.5px">–</span>`; })()}</td>
        ${people.map(u => html`<td key=${u.id} class="n"><input type="checkbox" aria-label=${u.name + ' can see ' + c.name} disabled=${busy === u.id || !u.clients} checked=${sees(u, c.id)} onChange=${() => toggle(u, c)} /></td>`)}
      </tr>`)}</tbody>
    </table></div>
    ${!people.length && html`<p class="panel-pad muted" style="font-size:13px">Add a user who isn't an admin to choose which clients they see.</p>`}
    ${people.some(u => !u.clients) && html`<p class="panel-pad muted" style="font-size:12.5px">Untick <strong>All</strong> under a person's name to choose their clients one by one.</p>`}`}
  </section>`;
}

/* What each role may do, shown on Team & access. */
const PERMISSION_ROWS = [
  ['See prospects, activity, sequences and reports', 1, 1, 1, 1, 1],
  ['Download the branded PDF report', 1, 1, 1, 1, 1],
  ['Export CSV files and backups', 1, 1, 1, 1, 0],
  ['Work Today and Focus run, log invites, messages and replies', 1, 1, 1, 0, 0],
  ['Answer shared leads: interested, not interested, meeting', 1, 1, 1, 0, 1],
  ['Add and import prospects, edit their details', 1, 1, 1, 0, 0],
  ['Delete prospects', 1, 1, 0, 0, 0],
  ['Add and edit clients, LinkedIn accounts and lists', 1, 1, 0, 0, 0],
  ['Create and edit sequences and messages', 1, 1, 0, 0, 0],
  ['Workspace settings: pacing, schedule, team list', 1, 0, 0, 0, 0],
  ['Add users, set roles and client access, reset passwords', 1, 0, 0, 0, 0],
];
function UsersView() {
  if (!Store.user || !can('users')) {
    return html`<div class="page"><div class="panel"><${Empty} icon="lock" title="Admins only">Ask an admin to change users, roles or client access.</${Empty}></div></div>`;
  }
  const n = (Users.list || []).filter(u => u.active).length;
  return html`<div class="page">
    <header class="page-head">
      <div><p class="eyebrow">${Users.list ? plural(n, 'active user') : 'Admins only'}</p><h1>Team & access</h1>
        <p class="lede">Who can sign in, what their role lets them do, and which clients they can see.</p></div>
      <div class="head-actions"><button type="button" class="btn" onClick=${() => UI.open('user', { role: 'client' })}><${Icon} n="briefcase" s=${14} />Add client login</button><button type="button" class="btn primary" onClick=${() => UI.open('user', {})}><${Icon} n="plus" s=${14} />Add team member</button></div>
    </header>
    <div class="settings-grid">
      <div class="stack-lg">
        <${UsersPanel} />
      </div>
      <div class="stack-lg">
        <section class="panel">
          <div class="panel-head"><h3>Account managers & team</h3><span class="muted" style="font-size:12.5px">Names used on activity and account assignments</span></div>
          <div class="panel-pad stack"><${PeopleEditor} />
            <span class="hint">Each user is linked to a name here, so the activity they log is signed with it. New users get one automatically.</span></div>
        </section>
      </div>
    </div>
    <${ClientAccessPanel} />
    <section class="panel">
          <div class="panel-head"><h3>Roles & permissions</h3><span class="muted" style="font-size:12.5px">Checked by the server on every change</span></div>
          <div class="table-wrap"><table class="data perm-table">
            <thead><tr><th>Can…</th>${Object.keys(ROLE_INFO).map(k => html`<th key=${k} class="n">${ROLE_INFO[k].label}</th>`)}</tr></thead>
            <tbody>${PERMISSION_ROWS.map(r => html`<tr key=${r[0]}><td>${r[0]}</td>${r.slice(1).map((v, i) => html`<td key=${i} class="n">${v ? html`<span class="perm-yes" aria-label="Yes"><${Icon} n="check" s=${14} /></span>` : html`<span class="muted" aria-label="No">–</span>`}</td>`)}</tr>`)}</tbody>
          </table></div>
          <p class="panel-pad muted" style="font-size:12.5px">Client access limits Managers, Members and Viewers to the clients you choose: they don't see the other clients anywhere. Client logins only ever see the accounts shared with them. Admins always see every client.</p>
        </section>
  </div>`;
}

/* Admins: the automatic daily backups, each one downloadable as a normal backup file. */
function BackupsPanel() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => { api('GET', 'backups').then(r => { if (r.ok || r.backups) setList(r.backups || []); else setErr('Could not load the backups. Try again in a minute.'); }); }, []);
  const download = async day => {
    if (busy) return;
    setBusy(day);
    const out = { app: 'fastex-outreach-desk', version: 1, label: 'Daily backup, ' + fmtLong(day), exportedAt: nowTs(), backupDay: day, settings: null, clients: [], sequences: [], prospects: [], posts: [] };
    let after = '', more = true;
    while (more) {
      const r = await api('GET', 'backups/' + day + '?after=' + encodeURIComponent(after));
      if (!r.rows) { setBusy(''); UI.toast('The backup could not be downloaded. Try again.', { bad: true }); return; }
      for (const x of r.rows) {
        const k = x.path.split('/');
        if (x.path === 'meta/settings') out.settings = x.data;
        else if (k[0] === 'sequences') out.sequences.push(Object.assign({}, x.data, { id: k[1] }));
        else if (k[0] === 'clients' && k.length === 2) out.clients.push(Object.assign({}, x.data, { id: k[1] }));
        else if (k[2] === 'prospects') out.prospects.push(Object.assign({}, x.data, { id: k[3], clientId: k[1] }));
        else if (k[2] === 'posts') out.posts.push(Object.assign({}, x.data, { id: k[3], clientId: k[1] }));
        after = x.path;
      }
      more = r.more;
    }
    setBusy('');
    saveFile('outreach-backup-' + day + '.json', JSON.stringify(out));
  };
  const shown = all ? list : (list || []).slice(0, 5);
  return html`<section class="panel">
    <div class="panel-head"><h3>Daily backups</h3><span class="muted" style="font-size:12.5px">Automatic, kept for 30 days</span></div>
    <div class="panel-pad stack">
      <p class="soft" style="font-size:13px">The first time anyone opens the desk each day, a copy of all clients, prospects, sequences and posts is saved. To bring something back, download that day and import it above.</p>
      ${err ? html`<p class="muted">${err}</p>` : !list ? html`<p class="muted">Loading…</p>` : !list.length ? html`<p class="muted">The first backup is being made. Check again in a minute.</p>` : html`<ul class="backup-list">${shown.map(b => html`<li key=${b.day}>
        <span><strong>${fmtLong(b.day)}</strong><br /><span class="muted">${fmtTime(new Date(b.at).toISOString())} · ${plural(b.n, 'record')}</span></span>
        <button type="button" class="btn sm" disabled=${!!busy} aria-label=${'Download the backup of ' + fmtLong(b.day)} onClick=${() => download(b.day)}><${Icon} n="download" s=${14} />${busy === b.day ? 'Preparing…' : 'Download'}</button></li>`)}</ul>
        ${list.length > shown.length && html`<button type="button" class="btn sm ghost" style="align-self:flex-start" onClick=${() => setAll(true)}>Show all ${list.length} days</button>`}`}
      <p class="muted" style="font-size:12.5px">These copies are stored in the same Cloudflare database. Download one now and then to keep a copy somewhere else too.</p>
    </div>
  </section>`;
}

function SettingsView() {
  const data = currentData();
  const s = data.settings;
  const [agency, setAgency] = useState(s.agencyName || '');
  useEffect(() => { setAgency(s.agencyName || ''); }, [s.agencyName]);
  const save = patch => W.guard() && W.saveSettings(patch).then(ok => ok && UI.toast('Settings saved.'));
  const toggleDay = d => { const set = new Set(s.workDays || []); if (set.has(d)) set.delete(d); else set.add(d); save({ workDays: Array.from(set).sort() }); };
  const all = rawData();
  const docCount = 1 + Object.keys(all.clients).length + Object.keys(all.seqs).length + all.prospects.length;
  const onRestore = async e => { const f = e.target.files && e.target.files[0]; if (!f) return; restoreBackup(await readFileText(f), f.name); e.target.value = ''; };
  const isAdmin = can('settings');
  const storage = Store.mode === 'server' ? 'Saved in your shared Cloudflare workspace. Everyone signs in with their own account and sees the clients their access allows; changes from teammates appear within a few seconds.'
    : Store.mode === 'cloud' ? 'Saved in this page\'s shared storage. Everyone you share it with (with edit access) sees the same data, live.'
    : 'Saved in this browser only. Export a backup regularly, or open the published page to share with your team.';
  return html`<div class="page">
    <header class="page-head"><div><p class="eyebrow">${s.agencyName || 'Workspace'}</p><h1>Settings</h1></div><div class="head-actions"><${HelpButton} view="settings" /></div></header>
    <div class="settings-grid">
      <div class="stack-lg">
        ${Store.user && isAdmin && html`<div class="note-box"><${Icon} n="shield" s=${14} /> Users, roles, permissions and the team list are in <button type="button" class="linkish" onClick=${() => UI.go('users')}>Team & access</button> in the left sidebar.</div>`}
        ${Store.user && html`<section class="panel"><div class="panel-head"><h3>Your account</h3></div>
          <div class="panel-pad stack">
            <p class="soft" style="font-size:13px"><strong>${Store.user.name}</strong> · ${Store.user.email} · ${ROLE_INFO[Store.user.role].label}${Store.user.clients ? ' · ' + accessText(Store.user, rawData()) : ''}</p>
            <div class="btn-row"><button type="button" class="btn" onClick=${() => UI.open('password', {})}><${Icon} n="lock" s=${14} />Change password</button>
              <button type="button" class="btn ghost" onClick=${() => signOut()}><${Icon} n="logout" s=${14} />Log out</button></div>
          </div></section>`}
        ${!isAdmin && html`<p class="muted" style="font-size:13px">Workspace settings (team, pacing, schedule) can only be changed by an admin.</p>`}
        ${isAdmin && html`<section class="panel">
          <div class="panel-head"><h3>Workspace</h3></div>
          <div class="panel-pad stack">
            <label class="field"><span>Agency name</span>
              <div class="team-row"><input id="set-agency" class="input" value=${agency} onInput=${e => setAgency(e.target.value)} />
                <button type="button" class="btn" disabled=${agency.trim() === (s.agencyName || '')} onClick=${() => save({ agencyName: agency.trim() })}>Save</button></div></label>
          </div>
        </section>
        ${!Store.user && html`<section class="panel">
          <div class="panel-head"><h3>Account managers & team</h3><span class="muted" style="font-size:12.5px">The master list used across clients and LinkedIn accounts</span></div>
          <div class="panel-pad stack">
            <${PeopleEditor} />
            <label class="field"><span>On this device, I am</span>
              <${MemberSelect} id="set-me" settings=${s} value=${UI.me} noneLabel="Not set" onChange=${x => { pref('me', x || null); UI.set({ me: x }); }} />
              <span class="hint">Signs the activity you log, and lets you filter Today to your accounts.</span></label>
          </div>
        </section>`}
        <section class="panel">
          <div class="panel-head"><h3>Pause between sends</h3><span class="muted" style="font-size:12.5px">Keeps each LinkedIn account human-paced</span></div>
          <div class="panel-pad stack">
            <label class="check"><input id="set-pace-on" type="checkbox" checked=${s.pacingOn !== false} onChange=${e => save({ pacingOn: e.target.checked })} />After each invite or message, wait a random number of seconds before the same account can send again</label>
            <div class="when-row">
              <span>Wait between</span>
              <input id="set-pace-min" class="input sm num" type="number" min=${PACING_FLOOR} max="120" style="width:72px" value=${Math.max(PACING_FLOOR, s.pacingMin || PACING_FLOOR)} disabled=${s.pacingOn === false}
                onChange=${e => { const mn = Math.max(PACING_FLOOR, Math.min(120, parseInt(e.target.value, 10) || PACING_FLOOR)); save({ pacingMin: mn, pacingMax: Math.max(mn, s.pacingMax || 20) }); }} />
              <span>and</span>
              <input id="set-pace-max" class="input sm num" type="number" min=${PACING_FLOOR} max="300" style="width:72px" value=${Math.max(s.pacingMin || PACING_FLOOR, s.pacingMax || 20)} disabled=${s.pacingOn === false}
                onChange=${e => { const mx = Math.max(Math.max(PACING_FLOOR, s.pacingMin || PACING_FLOOR), Math.min(300, parseInt(e.target.value, 10) || 20)); save({ pacingMax: mx }); }} />
              <span>seconds</span>
            </div>
            <span class="hint">A new random wait is picked after every send, never less than ${PACING_FLOOR} seconds. During the wait, that account's "Copy & open" and "Sent" buttons show a countdown. Other accounts are not affected.</span>
          </div>
        </section>
        <section class="panel">
          <div class="panel-head"><h3>Schedule</h3></div>
          <div class="panel-pad stack">
            <div class="field"><span>Working days <span class="hint">due dates on other days move to the next working day</span></span>
              <div class="day-toggles">${[1, 2, 3, 4, 5, 6, 0].map(d => html`<button type="button" key=${d} aria-pressed=${(s.workDays || []).indexOf(d) !== -1 ? 'true' : 'false'} onClick=${() => toggleDay(d)}>${WEEKDAYS[d]}</button>`)}</div></div>
            <div class="fields">
              <label class="field"><span>Flag invites pending after</span>
                <select id="set-stale" class="select" value=${String(s.staleDays)} onChange=${e => save({ staleDays: parseInt(e.target.value, 10) })}>
                  ${[14, 21, 28, 30, 45].map(n => html`<option key=${n} value=${String(n)} selected=${s.staleDays === n}>${n} days</option>`)}
                </select></label>
              <label class="field"><span>Daily run starts at</span>
                <input id="set-time" type="time" class="input" value=${s.reminderTime || '09:30'} onChange=${e => save({ reminderTime: e.target.value })} /></label>
            </div>
            <a class="btn" style="align-self:flex-start" href=${gcalRoutineLink(s)} target="_blank" rel="noopener noreferrer"><${Icon} n="calendar" s=${14} />Add weekday reminder to Google Calendar</a>
          </div>
        </section>`}
      </div>
      <div class="stack-lg">
        <section class="panel">
          <div class="panel-head"><h3>Data</h3><span class="mono muted">${fmtNum(docCount)} records</span></div>
          <div class="panel-pad stack">
            <p class="soft" style="font-size:13px">${storage}</p>
            ${!isClientUser() && html`<div class="btn-row">
              <button type="button" class="btn" onClick=${() => saveFile('outreach-backup-' + TODAY + '.json', backupJSON(rawData()))}><${Icon} n="download" s=${14} />Export backup (JSON)</button>
              <button type="button" class="btn" disabled=${!data.prospects.length} onClick=${() => saveFile('prospects-' + TODAY + '.csv', prospectsCSV(data.prospects.map(p => ({ p, next: nextAction(p, data, TODAY) })), data))}><${Icon} n="download" s=${14} />Export prospects (CSV)</button>
            </div>`}
            ${isAdmin && html`<label class="field"><span>Import a backup or prepared file <span class="hint">you see a preview before anything is saved</span></span>
              <input id="set-restore" type="file" accept=".json,application/json" class="input" onChange=${onRestore} /></label>`}
            ${Store.mode === 'cloud' && html`<p class="muted" style="font-size:12.5px">Shared storage holds up to about 25,000 records.</p>`}
            ${Store.mode === 'server' && can('write') && Object.keys(localDocs()).length > 0 && html`<div class="btn-row">
              <button type="button" class="btn" onClick=${uploadLocalData}><${Icon} n="upload" s=${14} />Upload this browser's old data</button>
            </div>`}
          </div>
        </section>
        ${Store.mode === 'server' && isAdmin && html`<${BackupsPanel} />`}
        <section class="panel">
          <div class="panel-head"><h3>LinkedIn safety guide</h3></div>
          <div class="panel-pad">
            <ul class="tips">
              <li>Keep each account to about 15–25 invites a day and roughly 100 a week. New accounts should start at 5–10 a day.</li>
              <li>Withdraw invites that are still pending after three weeks. A long pending list hurts the account.</li>
              <li>Connection notes max out at 300 characters (200 on free accounts). A blank note often gets accepted just as well.</li>
              <li>No pitch in the invite or the first message. Earn the reply first.</li>
              <li>Vary the first line of each client's templates so accounts don't send identical copy.</li>
              <li>Do the work by hand, at human speed. This desk never sends anything for you.</li>
            </ul>
          </div>
        </section>
        ${!Store.demoOn && isAdmin && html`<section class="panel">
          <div class="panel-head"><h3>Danger zone</h3></div>
          <div class="panel-pad stack">
            <p class="soft" style="font-size:13px">Delete every client, sequence and prospect in this workspace. Export a backup first.</p>
            <button type="button" class="btn danger" style="align-self:flex-start" onClick=${() => UI.open('confirm', {
              title: 'Delete all data?', danger: true, typed: 'DELETE', confirmLabel: 'Delete everything',
              body: 'This removes ' + plural(docCount, 'record') + ' for everyone who uses this workspace. It cannot be undone.',
              onConfirm: async () => {
                if (!W.guard()) return;
                const paths = all.prospects.map(prospectPath).concat(Object.keys(all.clients).map(id => 'clients/' + id), Object.keys(all.seqs).map(id => 'sequences/' + id), ['meta/settings']);
                const res = await W.many(paths, pth => W.del(pth, true));
                UI.toast(res.failed ? res.failed + ' records could not be deleted.' : 'All data deleted.', res.failed ? { bad: true } : null);
              } })}><${Icon} n="trash" s=${14} />Delete all data</button>
          </div>
        </section>`}
      </div>
    </div>
  </div>`;
}
