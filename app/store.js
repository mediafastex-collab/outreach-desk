/* Fastex Outreach Desk — store.js
   Storage backends and live datasets:
   - cloud: the artifact's shared database (everyone with edit access sees the same data, live)
   - local: this browser only (used when the page is opened as a plain file)
   The app always starts empty: there is no sample or test data. */
'use strict';

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function errCode(e) { return (e && e.code) || 'unavailable'; }

const capCache = {};
function capability(name) {
  if (!(name in capCache)) {
    const c = window.claude;
    capCache[name] = c && typeof c.use === 'function'
      ? Promise.race([Promise.resolve().then(() => c.use(name)).catch(() => null), wait(12000).then(() => null)])
      : Promise.resolve(null);
  }
  return capCache[name];
}

function CloudBackend(db) {
  const queues = new Map();
  function run(path, fn) {
    const prev = queues.get(path) || Promise.resolve();
    const next = prev.catch(() => {}).then(async () => {
      for (let attempt = 0; ; attempt++) {
        try { return await fn(); }
        catch (e) {
          const c = errCode(e);
          if ((c === 'unavailable' && attempt < 2) || (c === 'resource_exhausted' && attempt < 6)) {
            await wait(500 * (attempt + 1) + Math.random() * 500);
            continue;
          }
          throw e;
        }
      }
    });
    queues.set(path, next);
    const done = () => { if (queues.get(path) === next) queues.delete(path); };
    next.then(done, done);
    return next;
  }
  return {
    kind: 'cloud',
    listen(col, onDocs, onError) {
      let unsub = null, dead = false;
      const start = () => {
        try {
          unsub = db.collection(col).onSnapshot(
            snap => onDocs(snap.docs.filter(d => d.exists).map(d => [d.id, d.data()]), snap.metadata || {}),
            err => {
              if (dead) return;
              if (errCode(err) === 'unavailable') setTimeout(() => { if (!dead) start(); }, 2500);
              else if (onError) onError(err);
            });
        } catch (e) { if (onError) onError(e); }
      };
      start();
      return () => { dead = true; try { if (unsub) unsub(); } catch (e) { /* already closed */ } };
    },
    set(path, data) { return run(path, () => db.doc(path).set(data)); },
    del(path) { return run(path, () => db.doc(path).delete()); },
  };
}

function LocalBackend(opts) {
  const key = opts.key;
  const persist = !!opts.persist;
  let docs = {};
  if (opts.seed) docs = opts.seed;
  else if (persist) { try { docs = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { docs = {}; } }
  const subs = new Map();
  const colOf = path => path.slice(0, path.lastIndexOf('/'));
  const list = col => Object.keys(docs).filter(p => colOf(p) === col).map(p => [p.slice(p.lastIndexOf('/') + 1), docs[p]]);
  const notify = col => { const s = subs.get(col); if (s) for (const cb of Array.from(s)) cb(list(col), { fromCache: false }); };
  let timer = null;
  const flush = () => { clearTimeout(timer); timer = null; if (!persist) return; try { localStorage.setItem(key, JSON.stringify(docs)); } catch (e) { if (opts.onError) opts.onError(e); } };
  const save = () => { if (!persist) return; clearTimeout(timer); timer = setTimeout(flush, 120); };
  if (persist) {
    window.addEventListener('pagehide', flush);
    window.addEventListener('storage', e => {
      if (e.key !== key) return;
      try { docs = JSON.parse(e.newValue || '{}') || {}; } catch (er) { return; }
      for (const col of subs.keys()) notify(col);
    });
  }
  return {
    kind: persist ? 'local' : 'demo',
    listen(col, onDocs) {
      if (!subs.has(col)) subs.set(col, new Set());
      subs.get(col).add(onDocs);
      Promise.resolve().then(() => { const s = subs.get(col); if (s && s.has(onDocs)) onDocs(list(col), { fromCache: false }); });
      return () => { const s = subs.get(col); if (s) s.delete(onDocs); };
    },
    async set(path, data) { docs[path] = clone(data); save(); notify(colOf(path)); },
    async del(path) { delete docs[path]; save(); notify(colOf(path)); },
  };
}

/* Shared storage on the Cloudflare site (Pages Function + D1), behind personal logins (session cookie).
   Keeps a local copy, writes through to the server, and polls for teammates' changes. */
function HttpBackend(opts) {
  const base = opts.base || '/api/';
  const docs = {};
  const ver = {};
  const pending = new Map();
  const subs = new Map();
  let since = 0, loaded = false, timer = null, syncing = null, stopped = false;
  const colOf = path => path.slice(0, path.lastIndexOf('/'));
  const list = col => Object.keys(docs).filter(p => colOf(p) === col).map(p => [p.slice(p.lastIndexOf('/') + 1), docs[p]]);
  const notify = col => { const s = subs.get(col); if (s) for (const cb of Array.from(s)) cb(list(col), { fromCache: false }); };
  const status = (st, extra) => { Store.sync = Object.assign({}, Store.sync, { state: st }, extra || {}); bump(); };
  async function api(method, route, body) {
    let r;
    try {
      r = await fetch(base + route, { method, cache: 'no-store', credentials: 'same-origin', headers: { 'x-od': '1', 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) { throw { code: 'unavailable', message: 'Network error' }; }
    if (r.status === 401) { if (opts.onAuthFail) opts.onAuthFail(); throw { code: 'invalid_argument', message: 'Signed out' }; }
    if (r.status === 403) throw { code: 'permission_denied', message: 'Not allowed' };
    if (r.status === 409) throw { code: 'conflict', message: 'Changed meanwhile' };
    if (r.status === 413) throw { code: 'quota_exceeded', message: 'Too large' };
    if (!r.ok) throw { code: r.status >= 500 ? 'unavailable' : 'invalid_argument', message: 'HTTP ' + r.status };
    return r.json();
  }
  function apply(rows) {
    const touched = new Set();
    for (const d of rows) {
      if (pending.has(d.path)) continue;
      if (ver[d.path] && ver[d.path] >= d.updated) continue;
      ver[d.path] = d.updated;
      if (d.deleted) { if (d.path in docs) { delete docs[d.path]; touched.add(colOf(d.path)); } }
      else { docs[d.path] = d.data; touched.add(colOf(d.path)); }
    }
    return touched;
  }
  function sync() {
    if (syncing || stopped) return syncing;
    syncing = (async () => {
      try {
        let cursor = Math.max(0, since - 5000), more = true;
        const touched = new Set();
        while (more) {
          const res = await api('GET', 'sync?since=' + cursor);
          apply(res.docs).forEach(c => touched.add(c));
          const top = Math.max(res.top || 0, res.docs.reduce((m, d) => Math.max(m, d.updated), cursor));
          since = Math.max(since, top);
          more = !!res.more && top > cursor;
          cursor = top;
        }
        const first = !loaded;
        loaded = true;
        if (first) { for (const col of subs.keys()) notify(col); }
        else touched.forEach(notify);
        status('ok', { last: Date.now() });
      } catch (e) {
        status('offline', { error: e && e.message });
        if (!loaded && e && e.code !== 'invalid_argument') {
          loaded = true;
          for (const col of subs.keys()) notify(col);
        }
      } finally { syncing = null; }
    })();
    return syncing;
  }
  function schedule() {
    clearInterval(timer);
    timer = setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 8000);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  window.addEventListener('focus', () => sync());
  window.addEventListener('online', () => sync());
  async function write(path, fn, local) {
    const n = (pending.get(path) || 0) + 1;
    pending.set(path, n);
    const had = path in docs, prev = docs[path];
    local();
    notify(colOf(path));
    try {
      const res = await fn();
      ver[path] = Math.max(ver[path] || 0, res.updated || 0);
      status('ok', { last: Date.now() });
    } catch (e) {
      if (had) docs[path] = prev; else delete docs[path];
      notify(colOf(path));
      status('offline', { error: e && e.message });
      throw e;
    } finally {
      const left = (pending.get(path) || 1) - 1;
      if (left <= 0) pending.delete(path); else pending.set(path, left);
    }
    setTimeout(sync, 1500);
  }
  return {
    kind: 'server',
    sync,
    listen(col, onDocs) {
      if (!subs.has(col)) subs.set(col, new Set());
      subs.get(col).add(onDocs);
      if (loaded) Promise.resolve().then(() => { const s = subs.get(col); if (s && s.has(onDocs)) onDocs(list(col), { fromCache: false }); });
      else { sync(); schedule(); }
      return () => { const s = subs.get(col); if (s) s.delete(onDocs); };
    },
    set(path, data) {
      const body = clone(data);
      return write(path, () => api('PUT', 'doc?path=' + encodeURIComponent(path), body), () => { docs[path] = body; });
    },
    del(path) {
      return write(path, () => api('DELETE', 'doc?path=' + encodeURIComponent(path)), () => { delete docs[path]; });
    },
    has(path) { return path in docs; },
    /* A client login answering one lead. The server makes the change and sends the record back. */
    async clientUpdate(path, body) {
      const res = await api('POST', 'client-update', Object.assign({ path }, body));
      apply([{ path, updated: res.updated, data: res.data }]).forEach(notify);
      return res;
    },
    async batch(puts, dels) {
      const res = await api('POST', 'batch', { puts: puts || [], dels: dels || [] });
      setTimeout(sync, 500);
      return res;
    },
    stop() { stopped = true; clearInterval(timer); },
  };
}

/* A live view of one backend: clients, sequences, settings and every client's prospects. */
function Dataset(backend, onChange) {
  const ds = { backend, clients: {}, sequences: {}, prospects: {}, posts: {}, settingsDoc: null, got: {}, definitive: {}, pGot: {}, ver: 0 };
  let subs = [], pSubs = {}, cSubs = {};
  const changed = () => { ds.ver++; onChange(ds); };
  const onErr = e => onChange(ds, e);
  const toMap = docs => { const m = {}; for (const [id, d] of docs) m[id] = Object.assign({}, d, { id }); return m; };
  function syncProspects() {
    for (const cid of Object.keys(ds.clients)) {
      if (pSubs[cid]) continue;
      pSubs[cid] = backend.listen('clients/' + cid + '/prospects', docs => {
        const m = {};
        for (const [id, d] of docs) m[id] = Object.assign({}, d, { id, clientId: cid });
        ds.prospects[cid] = m;
        ds.pGot[cid] = true;
        changed();
      }, onErr);
    }
    for (const cid of Object.keys(ds.clients)) {
      if (cSubs[cid]) continue;
      cSubs[cid] = backend.listen('clients/' + cid + '/posts', docs => {
        const m = {};
        for (const [id, d] of docs) m[id] = Object.assign({}, d, { id, clientId: cid });
        ds.posts[cid] = m;
        changed();
      }, onErr);
    }
    for (const cid of Object.keys(cSubs)) {
      if (ds.clients[cid]) continue;
      cSubs[cid]();
      delete cSubs[cid]; delete ds.posts[cid];
    }
    for (const cid of Object.keys(pSubs)) {
      if (ds.clients[cid]) continue;
      pSubs[cid]();
      delete pSubs[cid]; delete ds.prospects[cid]; delete ds.pGot[cid];
    }
  }
  ds.start = () => {
    subs.push(backend.listen('clients', (docs, meta) => {
      ds.clients = toMap(docs); ds.got.clients = true;
      if (!meta.fromCache) ds.definitive.clients = true;
      syncProspects(); changed();
    }, onErr));
    subs.push(backend.listen('sequences', (docs, meta) => {
      ds.sequences = toMap(docs); ds.got.sequences = true;
      if (!meta.fromCache) ds.definitive.sequences = true;
      changed();
    }, onErr));
    subs.push(backend.listen('meta', docs => {
      const m = toMap(docs);
      ds.settingsDoc = m.settings || null; ds.got.meta = true;
      changed();
    }, onErr));
  };
  ds.stop = () => { subs.forEach(u => u()); subs = []; Object.values(pSubs).forEach(u => u()); pSubs = {}; Object.values(cSubs).forEach(u => u()); cSubs = {}; if (backend.stop) backend.stop(); };
  ds.ready = () => !!(ds.got.clients && ds.got.sequences && ds.got.meta);
  ds.allLoaded = () => ds.ready() && Object.keys(ds.clients).every(cid => ds.pGot[cid]);
  return ds;
}

/* ---------- app-level store ---------- */
const Store = {
  mode: 'boot',            // 'boot' | 'cloud' (Claude link) | 'server' (Cloudflare D1) | 'gate' (sign in) | 'setup' (first admin) | 'offline' | 'local' (development only)
  user: null,              // the signed-in user on the Cloudflare site
  sync: { state: 'ok' },
  localPending: null,
  uploadProgress: null,
  serverInfo: null,
  gateError: '',
  real: null,
  demo: null,
  demoOn: false,
  demoAuto: false,
  decided: false,
  readOnly: false,
  lastError: null,
  ver: 0,
  listeners: new Set(),
  active() { return this.demoOn && this.demo ? this.demo : this.real; },
};

let bumpQueued = false;
function bump() {
  Store.ver++;
  if (bumpQueued) return;
  bumpQueued = true;
  let ran = false;
  const run = () => { if (ran) return; ran = true; bumpQueued = false; Store.listeners.forEach(f => f()); };
  requestAnimationFrame(run);
  setTimeout(run, 60);
}

function pref(k, v) {
  try {
    if (v === undefined) { const raw = localStorage.getItem('fod.' + k); return raw == null ? null : JSON.parse(raw); }
    if (v === null) localStorage.removeItem('fod.' + k); else localStorage.setItem('fod.' + k, JSON.stringify(v));
  } catch (e) { /* storage blocked: preferences just won't persist */ }
  return v;
}

const EMPTY_DATA = { clients: {}, seqs: {}, prospects: [], posts: [], settings: DEFAULT_SETTINGS, ready: false, allLoaded: false, ver: -1, kind: 'boot' };
/* Everything in the workspace, regardless of the client switcher. Use for backups, imports and team changes. */
function rawData() {
  const ds = Store.active();
  if (!ds) return EMPTY_DATA;
  if (ds._cacheVer === ds.ver && ds._cache) return ds._cache;
  const prospects = [];
  for (const cid in ds.prospects) for (const pid in ds.prospects[cid]) prospects.push(ds.prospects[cid][pid]);
  const posts = [];
  for (const cid in ds.posts) for (const pid in ds.posts[cid]) posts.push(ds.posts[cid][pid]);
  const settings = Object.assign({}, DEFAULT_SETTINGS, ds.settingsDoc || {});
  if (!Array.isArray(settings.team)) settings.team = [];
  if (!Array.isArray(settings.workDays)) settings.workDays = DEFAULT_SETTINGS.workDays;
  ds._cache = { clients: ds.clients, seqs: ds.sequences, prospects, posts, settings, ready: ds.ready(), allLoaded: ds.allLoaded(), ver: ds.ver, kind: ds.backend.kind };
  ds._cacheVer = ds.ver;
  return ds._cache;
}

/* What the screens show: the whole workspace, or only the client picked in the workspace switcher. */
function currentData() {
  const raw = rawData();
  const id = typeof UI !== 'undefined' ? UI.scope : '';
  if (!id || !raw.clients[id]) return raw;
  const ds = Store.active();
  const sc = ds._scopeCache;
  if (sc && sc.raw === raw && sc.id === id) return sc.data;
  const client = raw.clients[id];
  const prospects = raw.prospects.filter(p => p.clientId === id);
  const used = new Set(prospects.map(p => p.sequenceId));
  if (client.defaultSequenceId) used.add(client.defaultSequenceId);
  (client.lists || []).forEach(l => { if (l.sequenceId) used.add(l.sequenceId); });
  const seqs = {};
  for (const k in raw.seqs) { const q = raw.seqs[k]; if (!q.clientId || q.clientId === id || used.has(k)) seqs[k] = q; }
  const data = Object.assign({}, raw, { clients: { [id]: client }, seqs, prospects, posts: raw.posts.filter(x => x.clientId === id), scope: id });
  ds._scopeCache = { raw, id, data };
  return data;
}

function onDatasetChange(ds, err) {
  if (err) {
    Store.lastError = err;
    if (errCode(err) === 'revoked' || errCode(err) === 'not_granted') Store.readOnly = true;
  }
  if (ds === Store.real) maybeDecideDemo();
  bump();
}

let decideTimer = null;
function maybeDecideDemo() {
  const r = Store.real;
  if (!r || !r.ready()) return;
  const empty = Object.keys(r.clients).length === 0;
  if (Store.demoOn && Store.demoAuto && !empty) {
    exitDemo(false);
    UI.toast('Your workspace has data now, so the sample is closed.');
    return;
  }
  if (Store.decided) return;
  const definitive = r.backend.kind !== 'cloud' || (r.definitive.clients && r.definitive.sequences);
  const decide = () => {
    if (Store.decided) return;
    Store.decided = true;
    bump();
  };
  if (definitive) decide();
  else if (!decideTimer) decideTimer = setTimeout(decide, 4000);
}

function enterDemo(auto) {
  if (Store.demo) Store.demo.stop();
  Store.demo = Dataset(LocalBackend({ key: 'demo', persist: false, seed: {} }), onDatasetChange);
  Store.demo.start();
  Store.demoOn = true;
  Store.demoAuto = !!auto;
  bump();
}
function exitDemo(remember) {
  if (Store.demo) Store.demo.stop();
  Store.demo = null;
  Store.demoOn = false;
  Store.demoAuto = false;
  if (remember) pref('demoDismissed', true);
  bump();
}

const LOCAL_KEY = 'fod.data.v1';
function localDocs() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {}; } catch (e) { return {}; } }
function startLocal() {
  Store.mode = 'local';
  Store.real = Dataset(LocalBackend({ key: LOCAL_KEY, persist: true, onError: () => UI.toast('This browser refused to save. Export a backup from Settings.', { bad: true }) }), onDatasetChange);
  Store.real.start();
  bump();
}
/* Is this page served by the Cloudflare site with shared storage? */
async function probeServer() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.app === 'fastex-outreach-desk' ? j : null;
  } catch (e) { return null; }
}
/* ---------- sign-in (Cloudflare site) ---------- */
async function api(method, route, body) {
  let r;
  try {
    r = await fetch('/api/' + route, { method, cache: 'no-store', credentials: 'same-origin', headers: { 'x-od': '1', 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { return { ok: false, status: 0, error: 'network' }; }
  let j = {};
  try { j = await r.json(); } catch (e) { /* empty */ }
  return Object.assign({ ok: r.ok, status: r.status }, j);
}
const AUTH_ERRORS = {
  network: 'Could not reach the desk. Check your internet connection and try again.',
  bad_login: 'That email or password is not right.',
  inactive: 'This account is turned off. Ask your admin.',
  too_many_tries: 'Too many tries. Wait 15 minutes and try again.',
  bad_code: 'That setup code is not right.',
  weak_password: 'Use a password of at least 8 characters.',
  bad_details: 'Enter a name and a valid email address.',
  email_taken: 'Someone already uses that email.',
  bad_password: 'Your current password is not right.',
  last_admin: 'There must always be at least one active admin.',
  self: 'You can\'t do that to your own account.',
  forbidden: 'Only admins can do that.',
};
const authError = r => AUTH_ERRORS[r.error] || (r.status ? 'Something went wrong (' + r.status + '). Try again.' : AUTH_ERRORS.network);
async function signIn(email, password) {
  const r = await api('POST', 'auth/login', { email, password });
  if (!r.ok) return authError(r);
  connectServer(r.user);
  return '';
}
async function setupAdmin(fields) {
  const r = await api('POST', 'auth/setup', fields);
  if (!r.ok) return authError(r);
  connectServer(r.user);
  return '';
}
async function signOut(message) {
  await api('POST', 'auth/logout');
  if (Store.real) Store.real.stop();
  Store.real = null;
  Store.user = null;
  Store.mode = 'gate';
  Store.gateError = message || '';
  bump();
}
function connectServer(user) {
  if (Store.real) Store.real.stop();
  Store.mode = 'server';
  Store.user = user;
  Store.readOnly = user.role === 'viewer' || user.role === 'client';
  Store.decided = false;
  pref('workspaceKey', null);
  pref('forceLocal', null);
  if (user.memberId) { pref('me', user.memberId); if (typeof UI !== 'undefined') UI.me = user.memberId; }
  const backend = HttpBackend({ base: '/api/', onAuthFail: () => {
    if (Store.real) Store.real.stop();
    Store.real = null;
    Store.user = null;
    Store.mode = 'gate';
    Store.gateError = 'You were signed out. Sign in again.';
    bump();
  } });
  Store.real = Dataset(backend, onDatasetChange);
  Store.real.start();
  const local = localDocs();
  const n = Object.keys(local).length;
  Store.localPending = n && !pref('localUploaded') ? summarizeDocs(local) : null;
  bump();
}
function summarizeDocs(d) {
  const keys = Object.keys(d);
  return {
    total: keys.length,
    clients: keys.filter(k => /^clients\/[^/]+$/.test(k)).length,
    prospects: keys.filter(k => /\/prospects\//.test(k)).length,
    sequences: keys.filter(k => /^sequences\//.test(k)).length,
  };
}
/* Copies this browser's old saved data into the shared workspace. Never overwrites what is already shared. */
async function uploadLocalData() {
  const ds = Store.real;
  if (!ds || ds.backend.kind !== 'server' || !W.guard()) return;
  const local = localDocs();
  const paths = Object.keys(local).filter(p => !ds.backend.has(p));
  const skipped = Object.keys(local).length - paths.length;
  let done = 0;
  try {
    for (let i = 0; i < paths.length; i += 80) {
      const chunk = paths.slice(i, i + 80).map(p => ({ path: p, data: stripDoc(local[p]) }));
      await ds.backend.batch(chunk, []);
      done += chunk.length;
      Store.uploadProgress = { done, total: paths.length };
      bump();
    }
  } catch (e) {
    Store.uploadProgress = null;
    UI.toast('Upload stopped after ' + done + ' records. Check your connection and try again.', { bad: true });
    return;
  }
  Store.uploadProgress = null;
  pref('localUploaded', true);
  Store.localPending = null;
  await ds.backend.sync();
  UI.toast('Uploaded ' + plural(done, 'record') + ' to the shared workspace' + (skipped ? ' (' + skipped + ' were already there)' : '') + '.');
}
function forgetPasscode() { return signOut(); }

async function bootStore() {
  const db = await capability('db');
  if (db) {
    Store.mode = 'cloud';
    Store.real = Dataset(CloudBackend(db), onDatasetChange);
    Store.real.start();
    bump();
    const user = await capability('user');
    if (user && typeof user.can === 'function') {
      try { if ((await user.can('data.write')) === false) { Store.readOnly = true; bump(); } } catch (e) { /* unknown: let writes decide */ }
    }
    return;
  }
  const st = await probeServer();
  Store.serverInfo = st;
  if (st && st.configured) {
    if (st.needsSetup) { Store.mode = 'setup'; bump(); return; }
    const r = await api('GET', 'auth/me');
    if (r.ok && r.user) { connectServer(r.user); return; }
    Store.mode = 'gate';
    bump();
    return;
  }
  /* Data lives only in the shared workspace. A browser-only copy is used just for local development. */
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:') { startLocal(); return; }
  Store.mode = 'offline';
  bump();
}

/* ---------- writes ---------- */
function stripDoc(doc) { const d = JSON.parse(JSON.stringify(doc)); delete d.id; return d; }
function postPath(x) { return 'clients/' + x.clientId + '/posts/' + x.id; }
function prospectPath(p) { return 'clients/' + p.clientId + '/prospects/' + p.id; }
function handleWriteError(e) {
  const c = errCode(e);
  if (c === 'permission_denied') {
    UI.toast('Your role doesn\'t allow that change. Ask an admin if you need it.', { bad: true });
  } else if (Store.mode === 'server' && c === 'unavailable') {
    UI.toast('Could not reach the shared workspace. Check your internet connection; nothing was saved for that change.', { bad: true });
  } else if (c === 'invalid_argument' && Store.mode === 'cloud' && !Store.demoOn) {
    Store.readOnly = true;
    UI.toast('That change was refused. You may only have view access to this workspace.', { bad: true });
  } else if (c === 'quota_exceeded') {
    UI.toast('Storage is full. Delete old prospects or clients, then try again.', { bad: true });
  } else {
    UI.toast('Could not save that change. Check your connection and try again.', { bad: true });
  }
  bump();
}
const W = {
  guard() {
    if (Store.readOnly && !Store.demoOn) { UI.toast('You have view-only access here.', { bad: true }); return false; }
    return true;
  },
  async put(path, doc, quiet) {
    const ds = Store.active();
    try { await ds.backend.set(path, stripDoc(doc)); return true; }
    catch (e) { if (quiet) { Store.lastError = e; return false; } handleWriteError(e); return false; }
  },
  async del(path, quiet) {
    const ds = Store.active();
    try { await ds.backend.del(path); return true; }
    catch (e) { if (quiet) { Store.lastError = e; return false; } handleWriteError(e); return false; }
  },
  saveProspect(p) { return W.put(prospectPath(p), p); },
  deleteProspect(p) { return W.del(prospectPath(p)); },
  savePost(x) { return W.put(postPath(x), x); },
  deletePost(x) { return W.del(postPath(x)); },
  saveClient(c) { return W.put('clients/' + c.id, c); },
  saveSequence(s) { return W.put('sequences/' + s.id, s); },
  deleteSequence(s) { return W.del('sequences/' + s.id); },
  saveSettings(patch) {
    const cur = currentData().settings;
    const next = Object.assign({}, cur, patch, { updatedAt: nowTs() });
    return W.put('meta/settings', next);
  },
  /* Writes many docs with modest parallelism; reports progress. */
  async many(items, fn, onProgress) {
    let done = 0, failed = 0, i = 0;
    const worker = async () => {
      while (i < items.length) {
        const item = items[i++];
        const ok = await fn(item);
        if (ok === false) failed++;
        done++;
        if (onProgress) onProgress(done, items.length);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return { done, failed };
  },
};
