/* Fastex Outreach Desk — today.js
   The daily queue: replies first, then tasks grouped by LinkedIn account, pending invites, next 7 days. */
'use strict';

const APP_URL = 'https://claude.ai/artifact/CyC48fDDDMYaUXHywg9HGR';

function gcalRoutineLink(settings) {
  const time = /^\d{2}:\d{2}$/.test(settings.reminderTime || '') ? settings.reminderTime : '09:30';
  const hh = parseInt(time.slice(0, 2), 10), mm = parseInt(time.slice(3), 10);
  const days = (settings.workDays && settings.workDays.length ? settings.workDays : [1, 2, 3, 4, 5]).slice().sort();
  let d = TODAY;
  for (let i = 0; i < 7 && days.indexOf(weekdayOf(d)) === -1; i++) d = addDays(d, 1);
  const endMin = Math.min(hh * 60 + mm + 30, 23 * 60 + 59);
  const stamp = (h, m) => d.replace(/-/g, '') + 'T' + pad2(h) + pad2(m) + '00';
  const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'LinkedIn outreach run · ' + (settings.agencyName || 'Outreach Desk'),
    details: 'Open the Outreach Desk and clear the Today list: acceptances, replies, follow-ups, then new invites.' + (APP_URL ? '\n\n' + APP_URL : ''),
    dates: stamp(hh, mm) + '/' + stamp(Math.floor(endMin / 60), endMin % 60),
    recur: 'RRULE:FREQ=WEEKLY;BYDAY=' + days.map(x => BY[x]).join(','),
  });
  try { params.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) { /* default zone */ }
  return 'https://calendar.google.com/calendar/render?' + params.toString();
}

function Meter({ label, v, max }) {
  const ratio = max > 0 ? v / max : 0;
  const cls = ratio >= 1 ? 'meter full' : ratio >= 0.8 ? 'meter warn' : 'meter';
  return html`<span class=${cls} title=${label + ': ' + v + ' of ' + max}>
    <span>${label} <b class="num">${v}/${max}</b></span>
    <span class="meter-track"><span class="meter-fill" style=${{ width: Math.min(100, Math.round(ratio * 100)) + '%' }}></span></span>
  </span>`;
}

function doneLabel(task) {
  if (task.kind === 'reminder') return 'Done';
  const t = task.step && task.step.type;
  if (t === 'connect') return 'Invite sent';
  if (groupOf(t) === 'message') return 'Sent';
  return 'Done';
}

function TaskRow({ task, showClient }) {
  const p = task.p;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const g = task.group;
  const icon = task.kind === 'step' ? (STEP_TYPES[task.step.type] || STEP_TYPES.task).icon : GROUP_ICON[g];
  const sub = roleLine(p);
  const key = acctKeyOf(p);
  const wait = task.kind === 'step' ? cooldownLeft(key) : 0;
  const run = fn => async () => { if (busy) return; setBusy(true); try { await fn(); } finally { setBusy(false); } };
  const isConnect = task.kind === 'step' && task.step.type === 'connect';
  const text = task.kind === 'step' ? String(task.text || '').trim() : '';
  const ph = text ? placeholders(text) : 0;
  const lastReply = task.kind === 'reply' || task.kind === 'shared' ? (p.log || []).slice().reverse().find(e => e.kind === 'replied') : null;
  let label;
  if (task.kind === 'step') label = task.title;
  else if (task.kind === 'reply') label = 'Replied ' + relDay(task.due, TODAY) + (p.replyAfter ? ' after ' + p.replyAfter.toLowerCase() : '');
  else if (task.kind === 'reminder') label = 'Reminder';
  else if (task.kind === 'shared') label = 'Shared with client ' + relDay(task.due, TODAY);
  const openLink = wait > 0 ? html`<button type="button" class="btn sm" disabled title="Short pause between sends on this account"><${Icon} n="clock" s=${14} />Wait ${wait}s</button>` : html`<a class="btn sm" href=${p.url} target="_blank" rel="noopener noreferrer"
      onClick=${text ? () => copyText(text, 'Message copied') : undefined}
      title=${text ? 'Copies the message, then opens their profile' : 'Open their LinkedIn profile'}>
      <${Icon} n=${text ? 'copy' : 'external'} s=${14} />${text ? 'Copy & open' : 'Open profile'}</a>`;
  let actions;
  if (viewOnly()) {
    actions = html`<a class="btn sm" href=${p.url} target="_blank" rel="noopener noreferrer"><${Icon} n="external" s=${14} />Open profile</a>
      ${task.kind === 'shared' && isClientUser() && html`<button type="button" class="btn sm soft" onClick=${() => UI.open('clientUpdate', { p })}><${Icon} n="flag" s=${14} />Give update</button>`}`;
  } else if (task.kind === 'reply') {
    actions = html`${openLink}
      <button type="button" class="btn sm soft" disabled=${busy} onClick=${() => UI.open('reply', { p, mode: 'outcome' })}><${Icon} n="flag" s=${14} />Log outcome</button>`;
  } else if (task.kind === 'shared') {
    actions = html`${openLink}
      <button type="button" class="btn sm soft" disabled=${busy} onClick=${() => UI.open('reply', { p, mode: 'outcome' })}><${Icon} n="flag" s=${14} />Log client update</button>`;
  } else if (task.kind === 'reminder') {
    actions = html`${openLink}
      <button type="button" class="btn sm soft" disabled=${busy} onClick=${run(() => Act.reminderDone(fresh(p)))}><${Icon} n="check" s=${14} />Done</button>`;
  } else {
    actions = html`${openLink}
      <button type="button" class="btn sm soft" disabled=${busy || wait > 0} onClick=${run(() => Act.done(fresh(p)))}><${Icon} n="check" s=${14} />${doneLabel(task)}</button>`;
  }
  return html`<article class=${'task' + (task.kind !== 'reply' && task.kind !== 'shared' && task.due < TODAY ? ' is-overdue' : '') + (UI.flash === p.clientId + '/' + p.id ? ' flash' : '')} data-pkey=${p.clientId + '/' + p.id}>
    <div class=${'task-icon ' + GROUP_TONE[g]}><${Icon} n=${icon} /></div>
    <div class="task-body">
      <div class="task-top">
        <button type="button" class="task-name" onClick=${() => UI.openProspect(p)}>${fullName(p)}</button>
        <span title="Stage"><${StatusPill} status=${p.status} /></span>
        ${sub && html`<span class="task-sub">${sub}</span>`}
      </div>
      <div class="task-meta">
        ${showClient && html`<${ClientChip} client=${task.client} />`}
        ${p.potential && p.potential !== 'low' && html`<${PotentialPill} v=${p.potential} />`}
        ${task.kind === 'step' && !open && html`<${StepDots} p=${p} seq=${task.seq} />`}
        <span class="task-step">${label}</span>
        ${task.kind !== 'reply' && task.kind !== 'shared' && (task.due < TODAY || task.time) && html`<${Due} due=${task.due} time=${task.time} />`}
        ${task.missing && task.missing.length > 0 && html`<span class="pill tone-overdue" title="These fields are empty on the prospect">Missing ${task.missing.join(', ')}</span>`}
        ${ph > 0 && html`<span class="pill tone-today" title="Replace the [bracketed] text before sending">${plural(ph, 'placeholder')} to edit</span>`}
        ${isConnect && text && html`<${Chars} text=${text} connect=${true} />`}
        ${isConnect && !text && html`<span class="muted" style="font-size:12.5px">No note (fine for most invites)</span>`}
      </div>
      ${task.kind === 'step' && open && html`<${Journey} p=${p} seq=${task.seq} />`}
      ${text && html`<button type="button" class=${'task-msg' + (open ? '' : ' clamp')} aria-expanded=${open ? 'true' : 'false'} title=${open ? 'Collapse' : 'Show the full message'} onClick=${() => setOpen(!open)}><span class="mt"><${MsgText} text=${text} /></span></button>`}
      ${task.kind === 'step' && !text && task.step.type !== 'connect' && html`<p class="task-note">${(STEP_TYPES[task.step.type] || STEP_TYPES.task).verb}.</p>`}
      ${lastReply && lastReply.note && html`<p class="task-note">“${lastReply.note}”</p>`}
      ${task.kind === 'reminder' && html`<p class="task-note">${task.note || 'Follow up with ' + (p.firstName || 'them') + '.'}</p>`}
    </div>
    <div class="task-actions">
      ${actions}
      ${!viewOnly() && html`<${Menu} icon="more" items=${taskMenuItems(Object.assign({}, task, { p: fresh(p) }))} title="More actions" />`}
    </div>
  </article>`;
}

/* Long lists render in pages so big imports stay fast. */
function ShowMore({ shown, total, step, onMore }) {
  if (total <= shown) return null;
  return html`<div class="panel-pad"><button type="button" class="btn sm" onClick=${onMore}>Show ${Math.min(step, total - shown)} more of ${fmtNum(total - shown)}</button></div>`;
}

function pauseText(a) {
  const s = a.sender, ps = invitePause(s, a.usage, TODAY), who = s ? s.name : 'This account';
  const n = plural(a.overLimit.length, 'connection request');
  if (ps && ps.reason === 'weekly') return html`<strong>${n} on hold.</strong> ${who} has sent ${ps.used} of ${ps.limit} invites in the last 7 days (weekly limit). Invites start again on <strong>${fmtLong(ps.on)}</strong>${ps.free && ps.free !== Infinity ? ' with ' + ps.free + ' available' : ''}. You can change the limit in Clients → LinkedIn accounts.`;
  if (ps && ps.reason === 'daily') return html`<strong>${n} on hold.</strong> ${who} has sent today's ${ps.limit} invites. More go out tomorrow.`;
  return html`${n} more queued for the next working day.`;
}
function AccountGroup({ a, tasks }) {
  const data = currentData();
  const [limit, setLimit] = useState(30);
  const op = memberName(data.settings, a.operatorId);
  const s = a.sender;
  const u = a.usage;
  const dLim = s ? parseInt(s.dailyInvites, 10) || 0 : 0;
  const wLim = s ? parseInt(s.weeklyInvites, 10) || 0 : 0;
  const listChips = useMemo(() => {
    if (!(a.client.lists || []).length) return [];
    const m = {};
    tasks.forEach(x => { const k = x.p.listId && (a.client.lists || []).some(l => l.id === x.p.listId) ? x.p.listId : '_none'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((x, y) => y[1] - x[1]);
  }, [tasks, a.client]);
  return html`<section class="panel acct" aria-label=${(s ? s.name : 'No account') + ', ' + a.client.name}>
    <header class="acct-head">
      <div class="acct-title">
        <${ClientChip} client=${a.client} />
        <strong>${s ? s.name : 'No LinkedIn account set'}</strong>
        ${op && html`<span class="muted">run by ${op}</span>`}
      </div>
      <div class="acct-meta">
        ${dLim > 0 && html`<${Meter} label="Invites today" v=${u.invitesToday} max=${dLim} />`}
        ${wLim > 0 && html`<${Meter} label="7 days" v=${u.invitesWeek} max=${wLim} />`}
        <span class="num">${plural(u.messagesToday, 'message')} today</span>
      </div>
      ${cooldownLeft(a.key) > 0 && html`<${Countdown} secs=${cooldownLeft(a.key)} total=${cooldownTotal(a.key)} />`}
      ${!viewOnly() && html`<button type="button" class="btn sm run-cta-sm" onClick=${() => UI.open('run', { key: a.key })}><${Icon} n="zap" s=${14} />Focus run${UI.todayFilter.listId && UI.todayFilter.clientId === a.client.id ? ' · ' + listLabel(data, a.client.id, UI.todayFilter.listId) : ''}</button>`}
    </header>
    ${!UI.todayFilter.listId && listChips.length > 0 && (a.client.lists || []).length > 1 && html`<div class="acct-lists" role="group" aria-label="Work one list">
      <span class="label"><${Icon} n="list" s=${13} />Lists</span>
      ${listChips.map(([lid, n]) => html`<button type="button" key=${lid} onClick=${() => UI.set({ todayFilter: Object.assign({}, UI.todayFilter, { clientId: a.client.id, listId: lid }) })} title="Show only this list here and in Focus run">${listLabel(data, a.client.id, lid)}<span class="n">${n}</span></button>`)}
    </div>`}
    ${tasks.slice(0, limit).map(x => html`<${TaskRow} key=${x.key} task=${x} />`)}
    <${ShowMore} shown=${limit} total=${tasks.length} step=${50} onMore=${() => setLimit(limit + 50)} />
    ${a.overLimit.length > 0 && html`<div class="overflow-note"><${Icon} n="info" s=${14} />
      ${pauseText(a)}</div>`}
  </section>`;
}

function SchedulePanel({ board }) {
  const all = board.accounts.flatMap(a => a.tasks).filter(x => x.due === TODAY);
  const timed = all.filter(x => x.time).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  const anytime = all.length - timed.length;
  const now = nowClock();
  const groups = [];
  timed.forEach(x => {
    const label = x.kind === 'reminder' ? 'Reminder' : stepShort(x.seq, x.idx);
    const key = x.time + '|' + x.client.id + '|' + (x.sender ? x.sender.id : '') + '|' + label;
    const g = groups.find(y => y.key === key);
    if (g) g.items.push(x); else groups.push({ key, time: x.time, label, items: [x] });
  });
  const nextG = groups.find(g => g.time > now);
  const nextKey = nextG ? nextG.key : '';
  return html`<section class="panel">
    <div class="panel-head"><h3>Today's schedule</h3><span class="mono muted">${nowClock() && fmtClock(now)}</span></div>
    ${timed.length === 0 ? html`<p class="panel-pad muted" style="font-size:13px">No timed tasks today. Give sequence steps a send time, or snooze and remind with a time, and they line up here.</p>`
      : html`<ul class="agenda">${groups.map(gp => html`<li key=${gp.key} class=${gp.time <= now ? 'past' : gp.key === nextKey ? 'next' : ''}>
          <span class="t mono">${fmtClock(gp.time)}</span>
          ${gp.items.length > 2
            ? html`<button type="button" class="a" onClick=${() => UI.set({ todayFilter: Object.assign({}, UI.todayFilter, { clientId: gp.items[0].client.id }) })}><strong>${gp.items.length} × ${gp.label}</strong><span class="muted">${gp.items[0].client.name} · ${gp.items[0].sender ? gp.items[0].sender.name : ''}</span></button>`
            : html`<div class="a-multi">${gp.items.map(x => html`<button type="button" key=${x.key} class="a" onClick=${() => UI.openProspect(x.p)}><strong>${fullName(x.p)}</strong><span class="muted">${gp.label} · ${x.client.name}</span></button>`)}</div>`}
        </li>`)}</ul>`}
    ${anytime > 0 && html`<p class="panel-pad muted" style="padding-top:${timed.length ? 4 : 0}px;font-size:12.5px">+ ${plural(anytime, 'task')} any time today</p>`}
  </section>`;
}

function stepChip(seq, i) {
  const s = seq.steps[i];
  if (s.type === 'connect') return 'Invite';
  if (s.type === 'message') return 'Msg ' + messageNumber(seq, i);
  return (STEP_TYPES[s.type] || STEP_TYPES.task).short;
}
function Journey({ p, seq }) {
  if (!seq || !seq.steps.length) return null;
  const cur = stepIndexOf(p, seq);
  const open = ['queued', 'active', 'invited'].indexOf(p.status) !== -1;
  const skipped = new Set((p.log || []).filter(e => e.kind === 'skipped').map(e => e.stepId));
  const chips = [];
  seq.steps.forEach((st, i) => {
    let state = i < cur ? (skipped.has(st.id) ? 'skip' : 'done') : i === cur && open && p.status !== 'invited' ? 'now' : 'next';
    chips.push({ key: st.id, label: stepChip(seq, i), state });
    if (st.type === 'connect') {
      const accepted = !!(p.acceptedOn || p.alreadyConnected);
      chips.push({ key: st.id + ':gate', label: accepted ? 'Accepted' : p.status === 'invited' ? 'Waiting to accept' : 'Accept', state: accepted ? 'done' : p.status === 'invited' ? 'wait' : 'next', gate: true });
    }
  });
  let nowLabel = 'now';
  if (open && p.status !== 'invited' && cur < seq.steps.length) {
    const due = stepDue(p, seq, cur, currentData().settings);
    if (due > TODAY) nowLabel = 'next, ' + fmtShort(due);
    else if (due < TODAY) nowLabel = 'overdue';
  }
  if (!open) chips.push({ key: 'end', label: (STATUSES[p.status] || {}).label || p.status, state: 'end' });
  return html`<ol class="journey" aria-label="Sequence progress">
    ${chips.map(c => html`<li key=${c.key} class=${'j-' + c.state + (c.gate ? ' j-gate' : '')}>${c.state === 'done' ? html`<${Icon} n="check" s=${11} />` : c.state === 'wait' ? html`<${Icon} n="clock" s=${11} />` : ''}${c.label}${c.state === 'now' ? ' · ' + nowLabel : ''}</li>`)}
  </ol>`;
}

function flashTask(p) {
  UI.set({ todayFilter: Object.assign({}, UI.todayFilter, { tab: 'todo', group: 'all' }), flash: p.clientId + '/' + p.id });
  setTimeout(() => {
    const el = document.querySelector('[data-pkey="' + p.clientId + '/' + p.id + '"]');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 120);
  setTimeout(() => { if (UI.flash === p.clientId + '/' + p.id) UI.set({ flash: null }); }, 4000);
}
async function acceptAndGuide(p, on) {
  const ok = await Act.accept(p, on);
  if (!ok) return;
  const q = fresh(p);
  const seq = seqFor(q);
  if (q.status === 'active' && seq) {
    const i = stepIndexOf(q, seq);
    const due = stepDue(q, seq, i, currentData().settings);
    UI.toasts = UI.toasts.slice(0, -1);
    UI.toast(fullName(q) + ' accepted. ' + stepShort(seq, i) + (due <= TODAY ? ' is ready to send now.' : ' is scheduled for ' + fmtDay(due) + '.'),
      { undo: () => W.saveProspect(p), action: due <= TODAY ? { label: 'Go to ' + stepShort(seq, i), run: () => flashTask(q) } : null });
  }
}

function WaitingRow({ task }) {
  const p = task.p;
  const [busy, setBusy] = useState(false);
  const stale = task.stale;
  return html`<article class="task" data-pkey=${p.clientId + '/' + p.id}>
    <div class=${'task-icon ' + (stale ? 'tone-overdue' : 'tone-info')}><${Icon} n="clock" /></div>
    <div class="task-body">
      <div class="task-top">
        <button type="button" class="task-name" onClick=${() => UI.openProspect(p)}>${fullName(p)}</button>
        <span title="Stage"><${StatusPill} status=${p.status} /></span>
        <span class="task-sub">${roleLine(p)}</span>
      </div>
      <div class="task-meta">
        <span class="task-step">Invite sent ${relDay(p.invitedOn || task.due, TODAY)}${p.invitedOn ? ' (' + fmtDay(p.invitedOn) + ')' : ''}</span>
        ${stale && html`<span class="pill tone-overdue">No answer for ${task.pendingDays} days. Consider withdrawing</span>`}
      </div>
      <${Journey} p=${p} seq=${task.seq} />
    </div>
    <div class="task-actions">
      <a class="btn sm" href=${p.url} target="_blank" rel="noopener noreferrer"><${Icon} n="external" s=${14} />Open profile</a>
      ${!viewOnly() && html`<button type="button" class="btn sm primary" disabled=${busy} title="They now show as a connection on LinkedIn" onClick=${async () => { setBusy(true); try { await acceptAndGuide(fresh(p), TODAY); } finally { setBusy(false); } }}><${Icon} n="userCheck" s=${14} />Accepted</button>
      <${Menu} icon="more" items=${[
        { label: 'Accepted on an earlier day…', icon: 'calendar', onSelect: () => UI.open('date', { title: 'When did ' + (p.firstName || 'they') + ' accept?', sub: 'Message 1 is scheduled from this date.', confirmLabel: 'Mark accepted', withTime: true, timeLabel: 'At (optional)', presets: [{ label: 'Today', value: TODAY }, { label: 'Yesterday', value: addDays(TODAY, -1) }, { label: '2 days ago', value: addDays(TODAY, -2) }], onConfirm: d => acceptAndGuide(fresh(p), d) }) },
        { label: 'They replied to the invite…', icon: 'reply', onSelect: () => UI.open('reply', { p: fresh(p) }) },
        { label: 'Not yet, check again in a week', icon: 'clock', onSelect: () => Act.snooze(fresh(p), addDays(TODAY, 7)) },
        { label: 'Withdraw invite…', icon: 'logout', onSelect: () => openWithdraw(fresh(p)) },
        { divider: true },
        { label: 'Open details', icon: 'user', onSelect: () => UI.openProspect(p) },
      ]} />`}
    </div>
  </article>`;
}

function WaitingTab({ board, settings }) {
  const accts = board.accounts.filter(a => a.pending.length);
  if (!accts.length) return html`<div class="panel"><${Empty} icon="userCheck" title="Nobody is waiting">When you send a connection request it shows up here until you mark the person as accepted.</${Empty}></div>`;
  return html`<div class="stack-lg">
    ${!viewOnly() && html`<div class="steps-strip">
      <div><span class="n">1</span>Open LinkedIn as the account below → <a href=${LINKEDIN_LINKS.connections} target="_blank" rel="noopener noreferrer">My Network → Connections</a>, sorted by "Recently added".</div>
      <div><span class="n">2</span>Anyone here who now shows as a connection: click <strong>Accepted</strong>.</div>
      <div><span class="n">3</span>Their <strong>Message 1</strong> moves to <strong>To do</strong> right away, ready to send.</div>
    </div>`}
    ${accts.map(a => html`<${WaitingGroup} key=${a.key} a=${a} settings=${settings} />`)}
  </div>`;
}
function WaitingGroup({ a, settings }) {
  const [limit, setLimit] = useState(40);
  return html`<section class="panel acct">
    <header class="acct-head">
      <div class="acct-title"><${ClientChip} client=${a.client} /><strong>${a.sender ? a.sender.name : 'No LinkedIn account set'}</strong>
        <span class="muted">${plural(a.pending.length, 'person', 'people')} waiting${a.stale.length ? ' · ' + a.stale.length + ' over ' + settings.staleDays + ' days' : ''}</span></div>
      ${!viewOnly() && html`<button type="button" class="btn sm" onClick=${() => UI.open('accept', { key: a.key })}><${Icon} n="checkSquare" s=${14} />Tick several at once</button>`}
    </header>
    ${a.pending.slice(0, limit).map(x => html`<${WaitingRow} key=${x.key} task=${x} />`)}
    <${ShowMore} shown=${limit} total=${a.pending.length} step=${100} onMore=${() => setLimit(limit + 100)} />
  </section>`;
}

function UpcomingTab({ board }) {
  if (!board.upcoming.length) return html`<div class="panel"><${Empty} icon="calendar" title="Nothing scheduled in the next 14 days">New steps appear here as invites get accepted and messages go out.</${Empty}></div>`;
  return html`<div class="stack-lg">${board.upcoming.map(day => html`<${UpcomingDay} key=${day.date} day=${day} />`)}</div>`;
}
function UpcomingDay({ day }) {
  const [limit, setLimit] = useState(30);
  const tasks = useMemo(() => day.tasks.slice().sort(taskOrder), [day]);
  return html`<section class="panel acct">
    <header class="acct-head"><div class="acct-title"><strong>${fmtLong(day.date)}</strong><span class="muted">${relDay(day.date, TODAY)} · ${plural(day.tasks.length, 'task')}</span></div></header>
    ${tasks.slice(0, limit).map(x => html`<article class="task" key=${x.key}>
      <div class=${'task-icon ' + GROUP_TONE[x.group]}><${Icon} n=${x.kind === 'step' ? (STEP_TYPES[x.step.type] || STEP_TYPES.task).icon : GROUP_ICON[x.group]} /></div>
      <div class="task-body">
        <div class="task-top"><button type="button" class="task-name" onClick=${() => UI.openProspect(x.p)}>${fullName(x.p)}</button><span class="task-sub">${roleLine(x.p)}</span></div>
        <div class="task-meta">
          <${ClientChip} client=${x.client} /><span class="task-step">${x.kind === 'reminder' ? 'Reminder' + (x.note ? ': ' + x.note : '') : x.title}</span>
          ${x.time && html`<span class="pill tone-neutral"><${Icon} n="clock" s=${11} />${fmtClock(x.time)}</span>`}
          <span class="muted" style="font-size:12.5px">${x.sender ? 'from ' + x.sender.name : ''}</span>
        </div>
        ${x.kind === 'step' && html`<${Journey} p=${x.p} seq=${x.seq} />`}
      </div>
      <div class="task-actions">
        <button type="button" class="btn sm" onClick=${() => UI.openProspect(x.p)}>Details</button>
        ${!viewOnly() && html`<${Menu} icon="more" items=${taskMenuItems(Object.assign({}, x, { p: fresh(x.p) }))} />`}
      </div>
    </article>`)}
    <${ShowMore} shown=${limit} total=${tasks.length} step=${50} onMore=${() => setLimit(limit + 50)} />
  </section>`;
}

function DoneTab({ data, f }) {
  const dq = needleOf(f.q);
  const af = UI.addedFilter;
  const rows = useMemo(() => {
    const added = addedRange(af, TODAY);
    const out = [];
    for (const p of data.prospects) {
      const c = data.clients[p.clientId];
      if (!c) continue;
      if (added && !inPeriod(addedOnOf(p), added)) continue;
      if (dq && haystack(p).indexOf(dq) === -1) continue;
      if (f.clientId && p.clientId !== f.clientId) continue;
      if (f.clientId && f.listId && (f.listId === '_none' ? p.listId : p.listId !== f.listId)) continue;
      const sender = senderOf(c, p);
      if (f.operatorId && operatorOf(c, sender) !== f.operatorId) continue;
      for (const e of p.log || []) if (e.on === TODAY && e.kind !== 'added') out.push({ e, p, c, sender });
    }
    return out.sort((a, b) => ((a.e.ts || '') < (b.e.ts || '') ? 1 : -1));
  }, [data, TODAY, f.clientId, f.listId, f.operatorId, af.period, af.from, af.to, dq]);
  if (!rows.length) return html`<div class="panel"><${Empty} icon="check" title="Nothing logged yet today">Everything you mark as sent, accepted or replied shows up here with the time.</${Empty}></div>`;
  return html`<section class="panel">
    <div class="panel-head"><h3>Done today</h3><span class="mono muted">${rows.length}</span></div>
    <ul class="acts feed">${rows.map((x, i) => {
      const k = ACTIVITY_KINDS[activityKind(x.e)];
      return html`<li class="act" key=${i}>
        <span class="act-time mono">${x.e.ts ? fmtTime(x.e.ts) : '–'}</span>
        <span class=${'act-ic tone-' + k.tone}><${Icon} n=${k.icon} s=${13} /></span>
        <div class="act-body">
          <div class="act-text"><button type="button" class="linkish strong" onClick=${() => UI.openProspect(x.p)}>${fullName(x.p)}</button> <span class="muted">· ${x.sender ? x.sender.name : ''}</span></div>
          <div class="act-text">${activityText(x.e)}${actorName(data.settings, x.e) ? html` <span class="muted">· by ${actorName(data.settings, x.e)}</span>` : ''}</div>
          ${activityNote(x.e) && html`<div class="act-note">${activityNote(x.e)}</div>`}
        </div>
        <span class="act-client"><${ClientChip} client=${x.c} /></span>
      </li>`;
    })}</ul>
  </section>`;
}

/* A ready message for the client (WhatsApp or email) listing the leads they still have to answer. */
function updateRequestText(client, tasks) {
  return 'Hi ' + client.name + ', could you please share an update on ' + (tasks.length === 1 ? 'this lead' : 'these ' + tasks.length + ' leads') + '?\n\n'
    + tasks.map((x, i) => (i + 1) + '. ' + fullName(x.p) + (roleLine(x.p) ? ', ' + roleLine(x.p) : x.p.url ? ' - ' + x.p.url : '')).join('\n')
    + '\n\nFor each one, please tell us: interested, not interested, or meeting booked.\nIf you have an Outreach Desk login, you can also update them there: https://outreach.fastexmedia.com';
}
function SharedGroup({ client, tasks }) {
  const [limit, setLimit] = useState(30);
  return html`<section class="panel acct">
    <header class="acct-head"><div class="acct-title"><${ClientChip} client=${client} /><span class="muted">${plural(tasks.length, 'lead')} waiting for ${isClientUser() ? 'your' : 'their'} update</span></div>
      ${!isClientUser() && html`<button type="button" class="btn sm" onClick=${() => copyText(updateRequestText(client, tasks), 'Message with ' + plural(tasks.length, 'lead') + ' copied')}><${Icon} n="copy" s=${14} />Copy update request</button>`}</header>
    ${tasks.slice(0, limit).map(x => html`<${TaskRow} key=${x.key} task=${x} />`)}
    <${ShowMore} shown=${limit} total=${tasks.length} step=${50} onMore=${() => setLimit(limit + 50)} />
  </section>`;
}

function TodayView() {
  const data = currentData();
  const [replyLimit, setReplyLimit] = useState(30);
  const f = UI.todayFilter;
  const tab = f.tab || 'todo';
  const af = UI.addedFilter;
  const added = addedRange(af, TODAY);
  const tq = needleOf(f.q);
  const board = useMemo(() => buildBoard(data, { today: TODAY, clientId: f.clientId, operatorId: f.operatorId, listId: f.clientId ? f.listId : '', added, q: tq }), [data, TODAY, f.clientId, f.operatorId, f.listId, tq, af.period, af.from, af.to]);
  const setF = patch => UI.set({ todayFilter: Object.assign({}, f, patch) });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = (f.clientId && !UI.scope ? 1 : 0) + (f.listId ? 1 : 0) + (f.operatorId ? 1 : 0) + (af.period && af.period !== 'all' ? 1 : 0);
  const showFilters = filtersOpen || activeFilters > 0;
  const c = board.counts;
  const g = f.group && f.group !== 'reply' ? f.group : 'all';
  const match = x => g === 'all' || (g === 'overdue' ? x.due < TODAY : x.group === g);
  const accounts = board.accounts.map(a => ({ a, tasks: a.tasks.filter(match) })).filter(x => x.tasks.length || (g === 'all' && x.a.overLimit.length));
  const showReplies = tab === 'replies' && board.replies.length > 0;
  const todo = c.overdue + c.dueToday;
  const total = c.doneToday + todo;
  const progress = total > 0 ? Math.round((c.doneToday / total) * 100) : 0;
  const noClients = Object.keys(data.clients).length === 0;
  const go = (t, patch) => setF(Object.assign({ tab: t }, patch || {}));
  const types = [['all', 'All'], ['message', 'Messages'], ['invite', 'Invites'], ['touch', 'Touches'], ['reminder', 'Reminders'], ['overdue', 'Overdue']];
  /* [key, label, count, small line under it, show that line as a warning] */
  const tabs = [
    ['todo', 'To do', todo, c.overdue ? fmtNum(c.overdue) + ' overdue' : 'Due today', c.overdue > 0],
    ['replies', isClientUser() ? 'Replies' : 'Replies to log', c.replies, viewOnly() ? 'Just replied' : c.replies ? 'Log what happened' : 'All logged'],
    isClientUser() ? ['shared', 'Need your update', c.shared, c.shared ? 'Tell us how it went' : 'All answered', c.shared > 0]
      : ['shared', 'With client', c.shared, c.shared ? 'Ask for an update' : 'None waiting'],
    ['waiting', 'Waiting for acceptance', c.pending, c.stale ? fmtNum(c.stale) + ' pending too long' : 'Invites sent'],
    ['upcoming', 'Upcoming', c.upcoming, 'Next 14 days'],
    ['done', 'Done today', c.doneToday, 'Logged so far'],
  ];
  const sharedBy = [];
  board.shared.forEach(x => { const g = sharedBy.find(y => y.client.id === x.client.id); if (g) g.tasks.push(x); else sharedBy.push({ client: x.client, tasks: [x] }); });
  const timed = board.accounts.some(a => a.tasks.some(x => x.due === TODAY && x.time));

  return html`<div class="page">
    <header class="page-head">
      <div>
        <p class="eyebrow">${fmtLong(TODAY)}</p>
        <h1>Today</h1>
        ${noClients ? html`<p class="lede">Nothing to do yet.</p>` : html`<div class="day-progress">
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style=${{ width: progress + '%' }}></div></div>
          <span class="progress-text num">${todo === 0 ? 'All done for today' : fmtNum(c.doneToday) + ' done · ' + fmtNum(todo) + ' to go'}</span>
        </div>`}
        ${f.clientId && f.listId && html`<p class="filter-note"><${Icon} n="list" s=${13} />Only list <strong>${listLabel(data, f.clientId, f.listId)}</strong> (${(data.clients[f.clientId] || {}).name}). Focus run follows it. <button type="button" class="linkish" onClick=${() => setF({ listId: '' })}>Show all lists</button></p>`}
        ${added && html`<p class="filter-note"><${Icon} n="calendar" s=${13} />Only people added ${addedText(af, added)}. <button type="button" class="linkish" onClick=${() => UI.set({ addedFilter: { period: 'all', from: '', to: '' } })}>Show everyone</button></p>`}
      </div>
      <div class="head-actions">
        <${HelpButton} view="today" />
        ${!isClientUser() && html`<button type="button" class="btn" onClick=${() => copyText(planText(board, data), "Today's plan")}><${Icon} n="copy" s=${14} />Copy plan</button>`}
        ${!viewOnly() && html`<button type="button" class="btn run-cta" disabled=${todo === 0} onClick=${() => UI.open('run', { key: '' })}><${Icon} n="zap" s=${15} />Start Focus run</button>`}
      </div>
    </header>

    ${noClients ? html`<div class="panel"><${Empty} icon="briefcase" title="Add your first client"
        action=${html`<div class="btn-row" style="justify-content:center"><${HelpButton} view="today" /><button type="button" class="btn primary" onClick=${() => UI.open('client', {})}><${Icon} n="plus" s=${14} />Add client</button></div>`}>
        Each client gets one or more LinkedIn sending accounts. Then add prospects and this page fills itself.</${Empty}></div>` : html`

    ${board.accounts.filter(a => a.overLimit.length > 0).map(a => html`<div class="note-box warn pause-banner" key=${'pause-' + a.key}><${Icon} n="pause" s=${14} /><span>${board.accounts.length > 1 ? html`<strong>${a.client.name}${a.sender ? ' · ' + a.sender.name : ''}:</strong> ` : ''}${pauseText(a)}</span></div>`)}
    <div class="day-tabs" role="tablist" aria-label="Today's work">
      ${tabs.map(([k, l, n, sub, warn]) => html`<button type="button" role="tab" key=${k} class="day-tab" aria-selected=${tab === k ? 'true' : 'false'} onClick=${() => go(k, k === 'todo' ? { group: 'all' } : null)}>
        <span class="l">${l}</span><span class="v">${fmtNum(n)}</span><span class=${'s' + (warn ? ' warn' : '')}>${sub}</span></button>`)}
    </div>

    <div class="toolbar">
      <${SearchBox} id="today-search" grow=${true} value=${f.q} placeholder="Search name or company…" onInput=${v => setF({ q: v })} />
      <button type="button" class=${'btn' + (activeFilters ? ' filter-on' : '')} aria-expanded=${showFilters ? 'true' : 'false'} onClick=${() => setFiltersOpen(!showFilters)}><${Icon} n="sliders" s=${14} />Filters${activeFilters ? ' · ' + activeFilters : ''}</button>
      ${tab === 'todo' && html`<div class="seg" role="group" aria-label="Task type">
        ${types.map(([k, l]) => html`<button type="button" key=${k} aria-pressed=${g === k ? 'true' : 'false'} onClick=${() => setF({ group: k })}>${l}</button>`)}
      </div>`}
    </div>
    ${showFilters && html`<div class="toolbar filter-row">
      ${!UI.scope && html`<${ClientSelect} id="today-client" cls="select sm" data=${data} value=${f.clientId} all=${true} onChange=${v => setF({ clientId: v, listId: '' })} />`}
      <${ClientListSelect} id="today-list" data=${data} clientId=${UI.scope || f.clientId} listId=${f.listId} onChange=${(c, l) => setF({ clientId: UI.scope || c, listId: l })} />
      <${MemberSelect} id="today-member" cls="select sm" settings=${data.settings} value=${f.operatorId} all=${true} allLabel="All team members" onChange=${v => setF({ operatorId: v })} />
      <${PeriodFilter} id="today-added" prefix="Added" allLabel="Any time" value=${af} onChange=${v => UI.set({ addedFilter: v })} title="Only people added to the desk in this period (for imports: the date in the sheet)" />
      ${activeFilters > 0 && html`<button type="button" class="btn sm ghost" onClick=${() => { setF({ clientId: UI.scope || '', listId: '', operatorId: '' }); UI.set({ addedFilter: { period: 'all', from: '', to: '' } }); }}>Clear filters</button>`}
    </div>`}

    ${board.hiddenClients.length > 0 && html`<p class="muted" style="font-size:12.5px">${plural(board.hiddenClients.length, 'paused client')} hidden: ${board.hiddenClients.map(id => (data.clients[id] || {}).name).join(', ')}.</p>`}

    ${tab === 'replies' ? html`<div class="stack-lg">
        <p class="todo-math">These people replied, so their sequence has stopped.${viewOnly() ? '' : ' Log what happened; the client takes it forward from there.'}</p>
        ${board.replies.length ? html`<section class="panel acct">
          <header class="acct-head"><div class="acct-title"><span class="pill tone-reply"><${Icon} n="reply" s=${12} />Replies to log</span>${!viewOnly() && html`<span class="muted">Click Log outcome and note what happened.</span>`}</div></header>
          ${board.replies.slice(0, replyLimit).map(x => html`<${TaskRow} key=${x.key} task=${x} showClient=${true} />`)}
          <${ShowMore} shown=${replyLimit} total=${board.replies.length} step=${50} onMore=${() => setReplyLimit(replyLimit + 50)} />
        </section>` : html`<div class="panel"><${Empty} icon="check" title="No replies to log">Every reply has an outcome.</${Empty}></div>`}
      </div>`
      : tab === 'shared' ? html`<div class="stack-lg">
        <p class="todo-math">${isClientUser() ? 'Leads we passed to you, oldest first. Click Give update to tell us how each one went.' : 'Leads you passed to the client, oldest first. Copy the request, send it to them, then log what they say. Clients with a login can also answer here themselves.'}</p>
        ${board.shared.length ? html`${sharedBy.map(g => html`<${SharedGroup} key=${g.client.id} client=${g.client} tasks=${g.tasks} />`)}` : html`<div class="panel"><${Empty} icon="briefcase" title=${isClientUser() ? 'Nothing waiting for you' : 'No leads with the client'}>${isClientUser() ? 'When we share a new lead with you, it shows up here.' : 'When you log a reply as "Lead shared with client", it waits here until the update is logged.'}</${Empty}></div>`}
      </div>`
      : tab === 'waiting' ? html`<${WaitingTab} board=${board} settings=${data.settings} />`
      : tab === 'upcoming' ? html`<${UpcomingTab} board=${board} />`
      : tab === 'done' ? html`<${DoneTab} data=${data} f=${f} />`
      : html`<div class=${'today-grid' + (timed ? '' : ' solo')}>
      <div class="stack-lg">
        ${isClientUser() && c.shared > 0 && html`<div class="note-box ask-update"><span><strong>${plural(c.shared, 'lead')} ${c.shared === 1 ? 'is' : 'are'} waiting for your update.</strong> Tell us if they are interested, not interested or have booked a meeting.</span>
          <button type="button" class="btn sm primary" onClick=${() => go('shared')}>Give updates</button></div>`}
        ${!isClientUser() && c.overdue > 0 && html`<div class="overdue-banner" role="alert">
          <${Icon} n="alert" s=${16} />
          <span><strong>${plural(c.overdue, 'overdue task')}. Need to complete.</strong> Finish these first, or snooze them to a new date.</span>
          ${g !== 'overdue' && html`<button type="button" class="btn sm" onClick=${() => setF({ group: 'overdue' })}>Show only overdue</button>`}
        </div>`}
        ${accounts.map(x => html`<${AccountGroup} key=${x.a.key} a=${x.a} tasks=${x.tasks} />`)}
        ${accounts.length === 0 && html`<div class="panel"><${Empty} icon="check" title=${g === 'all' ? 'All done for now' : 'Nothing of this type is due'}
            action=${html`<div class="btn-row" style="justify-content:center">
              ${c.pending > 0 && html`<button type="button" class="btn" onClick=${() => go('waiting')}>Check ${plural(c.pending, 'pending invite')}</button>`}
              ${c.upcoming > 0 && html`<button type="button" class="btn" onClick=${() => go('upcoming')}>See upcoming</button>`}</div>`}>
          ${c.upcoming ? plural(c.upcoming, 'task') + ' coming up in the next 14 days.' : 'Add prospects to keep the pipeline moving.'}</${Empty}></div>`}
      </div>
      ${timed && html`<aside class="today-side"><${SchedulePanel} board=${board} /></aside>`}
    </div>`}`}
  </div>`;
}

/* ---------- acceptance check ---------- */
function AcceptanceModal({ accountKey }) {
  const data = currentData();
  const af = UI.addedFilter;
  const added = addedRange(af, TODAY);
  const board = useMemo(() => buildBoard(data, { today: TODAY, added }), [data, TODAY, af.period, af.from, af.to]);
  const a = board.accounts.find(x => x.key === accountKey);
  const [sel, setSel] = useState(() => new Set());
  const [when, setWhen] = useState(TODAY);
  const [remind, setRemind] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(150);
  const list = a ? a.pending : [];
  const needle = q.trim().toLowerCase();
  const shown = needle ? list.filter(x => (fullName(x.p) + ' ' + roleLine(x.p) + ' ' + (x.p.url || '')).toLowerCase().indexOf(needle) !== -1) : list;
  const toggle = k => { const n = new Set(sel); if (n.has(k)) n.delete(k); else n.add(k); setSel(n); };
  const chosen = list.filter(x => sel.has(x.key));
  const accept = async () => {
    setBusy(true);
    await Act.bulk(chosen.map(x => fresh(x.p)), p => actAccept(p, seqFor(p), when, me()), n => plural(n, 'prospect') + ' marked accepted. Their first messages are now in To do.');
    setSel(new Set()); setBusy(false);
  };
  const withdraw = async () => {
    setBusy(true);
    await Act.bulk(chosen.map(x => fresh(x.p)), p => actWithdraw(p, TODAY, me(), remind ? addDays(TODAY, 21) : null), n => plural(n, 'invite') + ' marked withdrawn.');
    setSel(new Set()); setBusy(false);
  };
  const presets = [{ label: 'Today', value: TODAY }, { label: 'Yesterday', value: addDays(TODAY, -1) }, { label: '2 days ago', value: addDays(TODAY, -2) }];
  return html`<${Modal} title="Check acceptances" size="wide"
    sub=${a ? (a.sender ? a.sender.name : 'No account') + ' · ' + a.client.name + ' · ' + plural(list.length, 'invite') + ' waiting' + (added ? ' · added ' + addedText(af, added) : '') : 'Nothing pending'}
    foot=${html`
      <label class="check left"><input id="acc-remind" type="checkbox" checked=${remind} onChange=${e => setRemind(e.target.checked)} />Remind me to re-invite withdrawn people in 3 weeks</label>
      <button type="button" class="btn" disabled=${!chosen.length || busy} onClick=${withdraw}><${Icon} n="logout" s=${14} />Withdraw ${chosen.length || ''}</button>
      <button type="button" class="btn primary" disabled=${!chosen.length || busy} onClick=${accept}><${Icon} n="userCheck" s=${14} />Mark ${chosen.length || ''} accepted</button>`}>
    ${!a || !list.length ? html`<${Empty} icon="check" title="No pending invites">Everyone on this account has accepted, replied or been withdrawn.</${Empty}>` : html`
      <div class="note-box">Log in as <strong>${a.sender ? a.sender.name : 'this account'}</strong>, open My Network, and tick everyone who now shows as a connection.
        <a href=${LINKEDIN_LINKS.connections} target="_blank" rel="noopener noreferrer">Open Connections</a> ·
        <a href=${LINKEDIN_LINKS.sent} target="_blank" rel="noopener noreferrer">Open Sent invitations</a>.
        Withdraw on LinkedIn first, then log it here.</div>
      <div class="toolbar">
        <span class="label">Accepted on</span>
        <div class="seg" role="group" aria-label="Acceptance date">
          ${presets.map(x => html`<button type="button" key=${x.label} aria-pressed=${when === x.value ? 'true' : 'false'} onClick=${() => setWhen(x.value)}>${x.label}</button>`)}
        </div>
        <input id="acc-date" type="date" class="input sm" style="width:auto" value=${when} onInput=${e => setWhen(e.target.value)} />
        ${list.length > 20 && html`<input id="acc-search" type="search" class="input sm" style="width:200px" placeholder="Find a name…" value=${q} onInput=${e => { setQ(e.target.value); setLimit(150); }} />`}
        <span style="flex:1"></span>
        <button type="button" class="btn sm ghost" onClick=${() => setSel(new Set(shown.map(x => x.key)))}>${needle ? 'Select ' + shown.length + ' shown' : 'Select all'}</button>
        ${a.stale.length > 0 && html`<button type="button" class="btn sm ghost" onClick=${() => setSel(new Set(a.stale.map(x => x.key)))}>Select ${a.stale.length} stale</button>`}
        ${sel.size > 0 && html`<button type="button" class="btn sm ghost" onClick=${() => setSel(new Set())}>Clear</button>`}
      </div>
      <div class="checklist">
        ${shown.slice(0, limit).map(x => html`<label key=${x.key}>
          <input type="checkbox" checked=${sel.has(x.key)} onChange=${() => toggle(x.key)} />
          <span style="min-width:0"><strong>${fullName(x.p)}</strong> <span class="muted">${roleLine(x.p)}</span></span>
          <span class="btn-row" style="gap:6px;flex-wrap:nowrap">
            ${x.stale && html`<span class="pill tone-overdue">stale</span>`}
            <span class="mono muted">${x.pendingDays}d</span>
            <a class="btn sm ghost icon" href=${x.p.url} target="_blank" rel="noopener noreferrer" aria-label=${'Open ' + fullName(x.p) + ' on LinkedIn'}><${Icon} n="external" s=${14} /></a>
          </span>
        </label>`)}
        ${!shown.length && html`<p class="muted" style="padding:10px 4px">Nobody waiting matches “${q.trim()}”.</p>`}
      </div>
      ${shown.length > limit && html`<button type="button" class="btn sm" style="align-self:flex-start" onClick=${() => setLimit(limit + 300)}>Show ${Math.min(300, shown.length - limit)} more of ${fmtNum(shown.length - limit)}</button>`}`}
  <//>`;
}

/* ---------- focus run: one task at a time ---------- */
/* Profile details shown in Focus run, editable on the spot. */
function ProfileStrip({ p, missing }) {
  const [edit, setEdit] = useState(false);
  const init = () => ({ position: p.position || '', company: p.company || '', title: p.title || '', location: p.location || '' });
  const [v, setV] = useState(init);
  useEffect(() => { setV(init()); setEdit(false); }, [p.id]);
  const needs = (missing || []).length > 0 || (!p.company && !p.position);
  const save = async () => {
    const patch = { position: v.position.trim(), company: v.company.trim(), title: v.title.trim(), location: v.location.trim() };
    if (await Act.update(fresh(p), patch, 'Details saved for ' + fullName(p) + '.')) setEdit(false);
  };
  const applyPaste = d => setV(Object.assign({}, v, { position: d.position || v.position, company: d.company || v.company, title: d.title || v.title, location: d.location || v.location }));
  if (!edit) {
    return html`<div class=${'profile-strip' + (needs ? ' needs' : '')}>
      <dl>
        <div><dt>Position</dt><dd>${p.position || positionFromHeadline(p.title) || html`<span class="muted">not set</span>`}</dd></div>
        <div><dt>Company</dt><dd>${p.company || html`<span class="muted">not set</span>`}</dd></div>
        <div><dt>Headline</dt><dd>${p.title || html`<span class="muted">not set</span>`}</dd></div>
        <div><dt>Location</dt><dd>${p.location || html`<span class="muted">not set</span>`}</dd></div>
      </dl>
      <button type="button" class=${'btn sm' + (needs ? ' primary' : '')} onClick=${() => setEdit(true)}><${Icon} n="edit" s=${14} />${needs ? 'Add details' : 'Edit'}</button>
    </div>`;
  }
  return html`<div class="profile-strip editing">
    <${ProfilePaste} onApply=${applyPaste} />
    <div class="fields">
      <label class="field"><span>Position</span><input id="ps-pos" class="input sm" value=${v.position} onInput=${e => setV(Object.assign({}, v, { position: e.target.value }))} /></label>
      <label class="field"><span>Company</span><input id="ps-co" class="input sm" value=${v.company} onInput=${e => setV(Object.assign({}, v, { company: e.target.value }))} /></label>
      <label class="field full"><span>Headline</span><input id="ps-hl" class="input sm" value=${v.title} onInput=${e => setV(Object.assign({}, v, { title: e.target.value }))} /></label>
      <label class="field full"><span>Location</span><input id="ps-loc" class="input sm" value=${v.location} onInput=${e => setV(Object.assign({}, v, { location: e.target.value }))} /></label>
    </div>
    <div class="btn-row"><button type="button" class="btn sm primary" onClick=${save}>Save details</button><button type="button" class="btn sm ghost" onClick=${() => { setV(init()); setEdit(false); }}>Cancel</button></div>
  </div>`;
}

function RunModal({ accountKey }) {
  const data = currentData();
  const af = UI.addedFilter;
  const added = addedRange(af, TODAY);
  const rq = needleOf(UI.todayFilter.q);
  const rl = UI.todayFilter.clientId ? UI.todayFilter.listId || '' : '';
  const runSub = [rl ? 'List: ' + listLabel(data, UI.todayFilter.clientId, rl) : '', added ? 'Only people added ' + addedText(af, added) : '', rq ? 'Only names matching “' + String(UI.todayFilter.q).trim() + '”' : ''].filter(Boolean).join(' · ') || undefined;
  const board = useMemo(() => buildBoard(data, { today: TODAY, clientId: accountKey && !rl ? '' : UI.todayFilter.clientId, operatorId: accountKey ? '' : UI.todayFilter.operatorId, listId: rl, added, q: rq }), [data, TODAY, af.period, af.from, af.to, rq, rl]);
  const [skipped, setSkipped] = useState(() => new Set());
  const [doneKeys, setDoneKeys] = useState(() => new Set());
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [opened, setOpened] = useState(false);
  const accs = accountKey ? board.accounts.filter(a => a.key === accountKey) : board.accounts;
  const queue = accs.flatMap(a => a.tasks).filter(x => !skipped.has(x.key) && !doneKeys.has(x.key));
  const task = queue[0];
  const text = task && task.kind === 'step' ? String(task.text || '') : '';
  useEffect(() => { setDraft(text); setOpened(false); }, [task ? task.key : '']);
  const title = accountKey && accs[0] ? 'Focus run · ' + (accs[0].sender ? accs[0].sender.name : accs[0].client.name) : 'Focus run';
  const act = fn => async () => {
    if (busy || !task) return;
    setBusy(true);
    const k = task.key;
    try { const ok = await fn(); if (ok !== false) { setDoneKeys(s => new Set(s).add(k)); setCount(n => n + 1); } }
    finally { setBusy(false); }
  };
  const skip = () => { if (task) setSkipped(s => new Set(s).add(task.key)); };
  if (!task) {
    return html`<${Modal} title=${title} sub=${runSub} size="narrow" foot=${html`<button type="button" class="btn primary" onClick=${() => UI.close()}>Close</button>`}>
      <${Empty} icon="check" title=${count ? 'Run complete' : 'Nothing due here'}>${count ? plural(count, 'task') + ' done in this run.' + (skipped.size ? ' ' + skipped.size + ' skipped for now.' : '') : 'No tasks are due for this selection.'}</${Empty}>
    <//>`;
  }
  const p = task.p;
  const isStep = task.kind === 'step';
  const wait = isStep ? cooldownLeft(acctKeyOf(p)) : 0;
  const markDone = act(() => task.kind === 'reminder' ? Act.reminderDone(fresh(p)) : Act.done(fresh(p)));
  const step2 = html`<div class=${'run-step' + (opened ? ' on' : '')}>
      <span class="run-step-n">2</span>
      <div class="run-step-body"><strong>Back here? Mark it done</strong><span class="muted">${opened ? 'Sent it on LinkedIn? Click below and the next person opens.' : 'After you send it on LinkedIn, come back and click this.'}</span>
        <button type="button" class=${'btn ' + (opened ? 'primary' : '') + ' run-next'} disabled=${busy || wait > 0} onClick=${markDone}><${Icon} n="check" s=${15} />${wait > 0 ? 'Wait ' + wait + 's' : doneLabel(task) + ' · next person'}</button></div>
    </div>`;
  return html`<${Modal} title=${title} sub=${runSub} size="wide" foot=${html`
      <span class="left run-progress">${count} done · ${queue.length} to go</span>
      <button type="button" class="btn" disabled=${busy} onClick=${() => UI.open('reply', { p: fresh(p), back: { type: 'run', props: { key: accountKey } } })}><${Icon} n="reply" s=${14} />They replied</button>
      ${isStep && html`<button type="button" class="btn" disabled=${busy} onClick=${act(() => Act.snooze(fresh(p), addDays(TODAY, 1)))}><${Icon} n="clock" s=${14} />Tomorrow</button>`}
      <button type="button" class="btn" disabled=${busy} onClick=${skip}><${Icon} n="skip" s=${14} />Later</button>
`}>
    <div class="run-card">
      <div>
        <div class="task-meta" style="margin-bottom:8px"><${ClientChip} client=${task.client} /><span class="task-step">${task.sender ? task.sender.name : ''}</span><${StatusPill} status=${p.status} /></div>
        <div class="run-name">${fullName(p)}</div>
        <div class="muted">${roleLine(p) || 'No position or company yet'}</div>
      </div>
      <${ProfileStrip} p=${fresh(p)} missing=${task.missing} />
      ${wait > 0 && html`<div class="pace-banner"><${Countdown} secs=${wait} total=${cooldownTotal(acctKeyOf(p))} label="Short pause before the next send:" /><span class="muted">A random ${pacingSettings().min}–${pacingSettings().max} second gap between sends keeps this account's activity looking human. Read the profile meanwhile.</span></div>`}
      <div class="task-meta">
        <span class=${'pill ' + GROUP_TONE[task.group]}><${Icon} n=${isStep ? (STEP_TYPES[task.step.type] || STEP_TYPES.task).icon : GROUP_ICON[task.group]} s=${12} />${isStep ? task.title : 'Reminder'}</span>
        ${task.variant && html`<span class="pill tone-neutral" title="Variant A goes out on odd dates, Variant B on even dates">Variant ${task.variant}</span>`}
        <${Due} due=${task.due} time=${task.time} />
        ${task.missing && task.missing.length > 0 && html`<span class="pill tone-overdue">Missing ${task.missing.join(', ')}</span>`}
        ${isStep && task.step.type === 'connect' && draft.trim() && html`<${Chars} text=${draft} connect=${true} />`}
      </div>
      ${isStep && text.trim() ? html`
        <label class="field"><span>Message <span class="hint">edits here are only for this send</span></span>
          <textarea id="run-draft" class="textarea run-msg" value=${draft} onInput=${e => setDraft(e.target.value)}></textarea></label>
        ${placeholders(draft) > 0 && html`<div class="note-box warn">Replace the [bracketed] placeholders before sending.</div>`}
        <div class=${'run-step' + (!opened ? ' on' : ' done')}>
          <span class="run-step-n">${opened ? html`<${Icon} n="check" s=${13} />` : '1'}</span>
          <div class="run-step-body"><strong>Copy the message and open their profile</strong><span class="muted">Paste it on LinkedIn and send.</span>
            <div class="btn-row">
              ${wait > 0 ? html`<button type="button" class="btn primary" disabled><${Icon} n="clock" s=${14} />Copy & open in ${wait}s</button>`
                : html`<a class=${'btn ' + (!opened ? 'primary' : '')} href=${p.url} target="_blank" rel="noopener noreferrer" onClick=${() => { copyText(draft, 'Message copied'); setOpened(true); }}><${Icon} n="copy" s=${14} />Copy & open profile</a>`}
              <button type="button" class="btn" onClick=${() => { copyText(draft, 'Message copied'); setOpened(true); }}><${Icon} n="copy" s=${14} />Copy only</button>
            </div></div>
        </div>
        ${step2}`
      : html`
        <div class="note-box">${isStep ? (STEP_TYPES[task.step.type] || STEP_TYPES.task).verb + '.' : (task.note || 'Follow up with ' + (p.firstName || 'them') + '.')}</div>
        <div class=${'run-step' + (!opened ? ' on' : ' done')}>
          <span class="run-step-n">${opened ? html`<${Icon} n="check" s=${13} />` : '1'}</span>
          <div class="run-step-body"><strong>Open their profile and do it</strong>
            <div class="btn-row"><a class=${'btn ' + (!opened ? 'primary' : '')} href=${p.url} target="_blank" rel="noopener noreferrer" onClick=${() => setOpened(true)}><${Icon} n="external" s=${14} />Open profile</a></div></div>
        </div>
        ${step2}`}
    </div>
  <//>`;
}

/* ---------- replies & outcomes ---------- */
function ReplyModal({ p: p0, mode, back }) {
  const p = fresh(p0);
  const isOutcome = mode === 'outcome';
  const fromClient = isOutcome && p.status === 'shared';
  const [on, setOn] = useState(TODAY);
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState(isOutcome ? 'interested' : 'replied');
  const [follow, setFollow] = useState(addDays(TODAY, 2));
  const [nurture, setNurture] = useState(addDays(TODAY, 30));
  const [meetingOn, setMeetingOn] = useState(addDays(TODAY, 3));
  const [meetRemind, setMeetRemind] = useState(false);
  const [remind, setRemind] = useState(false);
  const options = [
    !isOutcome && { v: 'replied', label: 'I need to answer them', hint: 'Stays in Replies to log until you log an outcome.' },
    !fromClient && { v: 'shared', label: 'Lead shared with client', hint: 'Waits in the With client tab until you log their update.' },
    { v: 'interested', label: 'Interested', hint: 'Positive reply. The client takes it from here; no follow-up is set.' },
    { v: 'meeting', label: 'Meeting booked', hint: 'The goal. Counted as a positive reply in reports.' },
    { v: 'nurture', label: 'Not now / later', hint: 'Not interested right now. No follow-up unless you tick it below.' },
    { v: 'not_interested', label: 'Not interested', hint: 'Closes the prospect.' },
    isOutcome && { v: 'resume', label: 'Resume the sequence', hint: 'It was an auto-reply or out-of-office.' },
  ].filter(Boolean);
  const finish = () => { if (back) UI.open(back.type, back.props); else UI.close(); };
  const submit = async e => {
    if (e) e.preventDefault();
    const opts = {};
    if (outcome === 'interested') { opts.followUpOn = remind ? follow : null; opts.followUpNote = remind ? 'Follow up on their interest' : ''; }
    if (outcome === 'nurture') { opts.followUpOn = remind ? nurture : null; opts.followUpNote = remind ? 'Check back in' : ''; }
    if (outcome === 'meeting' && !meetRemind) opts.followUpOn = null;
    if (outcome === 'meeting') { opts.meetingOn = meetingOn; if (meetRemind) { opts.followUpOn = meetingOn; opts.followUpNote = 'Meeting today. Confirm and send the agenda.'; } }
    if (outcome === 'shared') opts.followUpOn = null;
    if (outcome === 'not_interested' || outcome === 'meeting') { if (!meetRemind || outcome === 'not_interested') { opts.followUpOn = null; } }
    if (isOutcome && note.trim()) opts.note = note.trim();
    finish();
    if (outcome === 'resume') await Act.resume(p);
    else if (isOutcome) await Act.outcome(p, outcome, opts);
    else await Act.reply(p, on, note.trim(), outcome, opts);
  };
  return html`<${Modal} title=${fromClient ? 'Log client update' : isOutcome ? 'Log the outcome' : 'Log a reply'} sub=${fullName(p) + (p.company ? ' · ' + p.company : '')} onClose=${finish}
    foot=${html`<button type="button" class="btn" onClick=${finish}>Cancel</button><button type="submit" form="reply-form" class="btn primary">Save</button>`}>
    <form id="reply-form" class="stack" onSubmit=${submit}>
      ${!isOutcome && html`<div class="fields">
        <label class="field"><span>Replied on</span><input id="reply-on" type="date" class="input" value=${on} onInput=${e => setOn(e.target.value)} /></label>
        <div class="field"><span>Quick pick</span><div class="seg">
          <button type="button" aria-pressed=${on === TODAY ? 'true' : 'false'} onClick=${() => setOn(TODAY)}>Today</button>
          <button type="button" aria-pressed=${on === addDays(TODAY, -1) ? 'true' : 'false'} onClick=${() => setOn(addDays(TODAY, -1))}>Yesterday</button>
        </div></div>
      </div>`}
      <label class="field"><span>${fromClient ? 'What did the client say?' : isOutcome ? 'What happened?' : 'What did they say?'} <span class="hint">optional, saved in their history</span></span>
        <textarea id="reply-note" class="textarea" style="min-height:64px" placeholder="Asked for pricing and a case study" value=${note} onInput=${e => setNote(e.target.value)}></textarea></label>
      <fieldset class="field" style="border:0;padding:0;margin:0">
        <span class="label">${isOutcome ? 'Outcome' : 'Where does this leave them?'}</span>
        <div class="checklist" style="max-height:none">
          ${options.map(o => html`<label key=${o.v}>
            <input type="radio" name="outcome" checked=${outcome === o.v} onChange=${() => setOutcome(o.v)} />
            <span><strong>${o.label}</strong><br /><span class="muted" style="font-size:12.5px">${o.hint}</span></span><span></span>
          </label>`)}
        </div>
      </fieldset>
      ${(outcome === 'interested' || outcome === 'nurture') && html`<label class="check"><input id="reply-remind" type="checkbox" checked=${remind} onChange=${e => setRemind(e.target.checked)} />Remind us to follow up (only if Fastex Media handles the next step)</label>`}
      ${outcome === 'interested' && remind && html`<label class="field"><span>Follow up on</span><input id="reply-follow" type="date" class="input" value=${follow} onInput=${e => setFollow(e.target.value)} /></label>`}
      ${outcome === 'nurture' && remind && html`<label class="field"><span>Follow up on</span><input id="reply-nurture" type="date" class="input" value=${nurture} onInput=${e => setNurture(e.target.value)} /></label>`}
      ${outcome === 'meeting' && html`<div class="fields">
        <label class="field"><span>Meeting date</span><input id="reply-meeting" type="date" class="input" value=${meetingOn} onInput=${e => setMeetingOn(e.target.value)} /></label>
        <label class="check" style="align-self:end"><input id="reply-meet-remind" type="checkbox" checked=${meetRemind} onChange=${e => setMeetRemind(e.target.checked)} />Remind me on the day</label>
      </div>`}
    </form>
  <//>`;
}

/* Client logins: how did a lead we shared go? */
function ClientUpdateModal({ p: p0 }) {
  const p = fresh(p0);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [meetingOn, setMeetingOn] = useState('');
  const [busy, setBusy] = useState(false);
  const options = [
    { v: 'interested', label: 'Interested', hint: 'You are talking to them.' },
    { v: 'meeting', label: 'Meeting booked', hint: 'A call or meeting is fixed.' },
    { v: 'not_interested', label: 'Not interested', hint: 'It will not go further.' },
  ];
  const submit = async e => {
    e.preventDefault();
    if (!status || busy) return;
    setBusy(true);
    const ok = await Act.clientUpdate(p, { status, note: note.trim(), meetingOn: status === 'meeting' && meetingOn ? meetingOn : undefined });
    setBusy(false);
    if (ok) UI.close();
  };
  return html`<${Modal} title="How did it go?" sub=${fullName(p) + (roleLine(p) ? ' · ' + roleLine(p) : '')} size="narrow"
    foot=${html`<button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button><button type="submit" form="cu-form" class="btn primary" disabled=${!status || busy}>${busy ? 'Saving…' : 'Send update'}</button>`}>
    <form id="cu-form" class="stack" onSubmit=${submit}>
      <div class="checklist" style="max-height:none">
        ${options.map(o => html`<label key=${o.v}>
          <input type="radio" name="cu-status" checked=${status === o.v} onChange=${() => setStatus(o.v)} />
          <span><strong>${o.label}</strong><br /><span class="muted" style="font-size:12.5px">${o.hint}</span></span><span></span>
        </label>`)}
      </div>
      ${status === 'meeting' && html`<label class="field"><span>Meeting date <span class="hint">optional</span></span><input id="cu-meeting" type="date" class="input" value=${meetingOn} onInput=${e => setMeetingOn(e.target.value)} /></label>`}
      <label class="field"><span>Anything we should know? <span class="hint">optional, the Fastex Media team sees it</span></span>
        <textarea id="cu-note" class="textarea" maxlength="1000" style="min-height:64px" value=${note} onInput=${e => setNote(e.target.value)}></textarea></label>
    </form>
  <//>`;
}

function WithdrawModal({ p: p0 }) {
  const p = fresh(p0);
  const [remind, setRemind] = useState(true);
  const days = p.invitedOn ? daysBetween(p.invitedOn, TODAY) : 0;
  return html`<${Modal} title="Withdraw invite" sub=${fullName(p) + ' · pending ' + plural(days, 'day')} size="narrow"
    foot=${html`<button type="button" class="btn" onClick=${() => UI.close()}>Cancel</button>
      <button type="button" class="btn primary" onClick=${() => { UI.close(); Act.withdraw(p, remind ? addDays(TODAY, 21) : null); }}>Mark withdrawn</button>`}>
    <p class="soft">Withdraw it on LinkedIn first (My Network → Manage → Sent), then log it here. Old pending invites count against the account, so clearing them keeps it healthy.</p>
    <p><a href=${LINKEDIN_LINKS.sent} target="_blank" rel="noopener noreferrer">Open Sent invitations</a></p>
    <label class="check"><input id="wd-remind" type="checkbox" checked=${remind} onChange=${e => setRemind(e.target.checked)} />Remind me to re-invite on ${fmtDay(addDays(TODAY, 21))}. LinkedIn blocks a new invite for about 3 weeks.</label>
  <//>`;
}
