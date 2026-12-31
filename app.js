'use strict';
(() => {
/* ---------- small helpers ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(36).padStart(2, '0')).join('');
const ICONS = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', board: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v11h-4z', cal: 'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4', bag: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', plus: 'M12 5v14M5 12h14', check: 'M5 13l4 4L19 7', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', clip: 'M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.3 3.3 0 014.7 4.7L9.500 17a1.700 1.700 0 01-2.400-2.400L15 7', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', team: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 20c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 7M22 20c0-3-1.500-5-4-5.700', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6' };
const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const TINTS = ['blue', 'amber', 'mint', 'coral', 'sky', 'lilac'], tint = (c) => `var(--t-${TINTS.includes(c) ? c : 'blue'})`;
const COLS = ['To do', 'Doing', 'Waiting', 'Done'], COLT = { 'To do': 'blue', Doing: 'amber', Waiting: 'coral', Done: 'mint' };
const PRI = ['No priority', 'Low', 'Medium', 'High'], CUR = ['USD', 'PHP', 'GBP', 'CAD', 'AUD', 'EUR'];
const ls = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v); return true } catch { return false } }, del(k) { try { localStorage.removeItem(k) } catch {} } };

/* dates are kept as YYYY-MM-DD in the person's own time zone */
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const at = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
const plus = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d) };
const today = () => iso(new Date());
const gap = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const nice = (s, o) => at(s).toLocaleDateString('en-US', o || { month: 'short', day: 'numeric', ...(s.slice(0, 4) !== today().slice(0, 4) && Math.abs(gap(today(), s)) > 180 && { year: 'numeric' }) });
const when = (s) => { if (!s) return 'No date'; const n = gap(today(), s); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : nice(s) };
const hrs = (m) => m < 60 ? m + ' min' : (Math.round(m / 6) / 10).toFixed(1) + ' h';
const money = (n, c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: CUR.includes(c) ? c : 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);

/* ---------- data: one map of path to document, whichever store is used ---------- */
const DB = new Map(), INV = new Map(), LKEY = 'gawaflow-v1';
const CFG = window.GAWAFLOW_CONFIG?.firebase, CAN = !!CFG?.apiKey && !/^PASTE/.test(CFG.apiKey);
let user = null, auth, fs, store, ready = false, pend = 0, syncBad = '', X;
const uid = () => user ? user.uid : 'me';
const email = () => (user?.email || '').toLowerCase();
const myName = () => user ? (user.displayName || email().split('@')[0] || 'Me') : 'Me';
const U = () => 'users/' + uid() + '/';

function index() {
  X = { spaces: [], projects: [], tasks: [], time: [], clients: [], timer: null };
  for (const [path, d] of DB) {
    const p = path.split('/');
    if (p[0] === 'spaces' && p.length === 2) { if (d.uids?.includes(uid())) X.spaces.push({ ...d, id: p[1], path }) }
    else if (p[0] === 'spaces' && X[p[2]]) X[p[2]].push({ ...d, id: p[3], sid: p[1], path });
    else if (p[2] === 'clients') X.clients.push({ ...d, id: p[3], path });
    else if (path === U() + 'private/timer') X.timer = d;
  }
  const by = (a, b) => (a.created || 0) - (b.created || 0);
  X.spaces.sort(by); X.projects.sort(by); X.clients.sort(by);
  X.tasks.sort((a, b) => (b.pri - a.pri) || (a.due || '9').localeCompare(b.due || '9') || by(a, b));
  X.time.sort((a, b) => b.at - a.at);
}
const spaceOf = (id) => X.spaces.find((s) => s.id === id);
const projOf = (t) => X.projects.find((p) => p.sid === t.sid && p.id === (t.project ?? t.id));
const person = (sid, u) => { if (!u) return 'Anyone'; if (u === uid()) return 'You'; return spaceOf(sid)?.people?.[u]?.name || 'Former teammate' };
const initials = (sid, u) => u ? (u === uid() ? myName() : person(sid, u)).split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '?';
const hue = (u) => TINTS[[...(u || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
const av = (sid, u) => `<span class="av" aria-hidden="true" style="background:${tint(hue(u))}">${esc(initials(sid, u))}</span>`;

const put = (path, d) => { DB.set(path, d); store.set(path, d); changed() };
const patch = (path, f) => { if (!DB.has(path)) return; DB.set(path, { ...DB.get(path), ...f }); store.patch(path, f); changed() };
const del = (path) => { DB.delete(path); store.del(path); changed() };
let queued = false;
function changed() { index(); if (queued) return; queued = true; queueMicrotask(() => { queued = false; draw() }) }

/* saved on this device only */
function localStore() {
  const read = () => { let o = {}; try { o = JSON.parse(ls.get(LKEY) || '{}') } catch {} DB.clear(); for (const k in o) DB.set(k, o[k]) };
  const save = () => { if (!ls.set(LKEY, JSON.stringify(Object.fromEntries(DB)))) say('This browser could not save that. Its storage may be full or blocked.') };
  addEventListener('storage', (e) => { if (e.key === LKEY && !user) { read(); changed() } });
  read(); ready = true;
  return { set: save, patch: save, del: save };
}

/* saved in Firebase, live for everyone in a workspace */
function cloudStore() {
  const subs = new Map(), tries = new Map();
  const fail = (e) => { syncBad = e?.code === 'permission-denied' ? 'A change was refused. You may no longer have access, or the security rules are not published yet.' : 'A change could not be saved.'; say(syncBad); draw() };
  const send = (p) => { pend++; p.catch(fail).finally(() => { pend--; paintSync() }); paintSync() };
  const take = (prefix, s) => { s.docChanges().forEach((c) => c.type === 'removed' ? DB.delete(prefix + c.doc.id) : DB.set(prefix + c.doc.id, c.doc.data())); changed() };
  const purge = (sid) => { subs.get(sid)?.forEach((f) => f()); subs.delete(sid); for (const k of [...DB.keys()]) if (k === 'spaces/' + sid || k.startsWith('spaces/' + sid + '/')) DB.delete(k) };
  const attach = (sid) => {
    if (subs.has(sid)) return;
    subs.set(sid, ['projects', 'tasks', 'time'].map((c) => fs.collection(`spaces/${sid}/${c}`).onSnapshot((s) => take(`spaces/${sid}/${c}/`, s), () => {
      // A workspace made a moment ago may not be on the server yet, so try a few times.
      const n = (tries.get(sid) || 0) + 1; tries.set(sid, n); subs.get(sid)?.forEach((f) => f()); subs.delete(sid);
      if (n < 5) setTimeout(() => DB.has('spaces/' + sid) && attach(sid), 1500 * n);
    })));
  };
  const lost = (e) => { syncBad = e.code === 'permission-denied' ? 'Your work could not be opened. The security rules may not be published yet.' : 'Your work could not be loaded.'; ready = true; draw() };
  fs.collection('spaces').where('uids', 'array-contains', user.uid).onSnapshot({ includeMetadataChanges: true }, (s) => {
    s.docChanges({ includeMetadataChanges: true }).forEach((c) => {
      if (c.type === 'removed') return purge(c.doc.id);
      DB.set('spaces/' + c.doc.id, c.doc.data());
      if (!c.doc.metadata.hasPendingWrites || !navigator.onLine) attach(c.doc.id);
    });
    if (!s.metadata.fromCache || s.docs.length || !navigator.onLine) ready = true;
    changed(); if (!s.metadata.fromCache) offerMove();
  }, lost);
  if (email()) fs.collection('spaces').where('invites', 'array-contains', email()).onSnapshot((s) => { INV.clear(); s.docs.forEach((d) => INV.set(d.id, d.data())); draw() }, () => {});
  fs.collection(U() + 'clients').onSnapshot((s) => take(U() + 'clients/', s), lost);
  fs.collection(U() + 'private').onSnapshot((s) => take(U() + 'private/', s), () => {});
  send(fs.waitForPendingWrites?.() || Promise.resolve());
  setTimeout(() => { if (!ready) { ready = true; draw() } }, 9000);
  return { set: (p, d) => send(fs.doc(p).set(d)), patch: (p, f) => send(fs.doc(p).update(f)), del: (p) => send(fs.doc(p).delete()), raw: (p, f) => { pend++; return fs.doc(p).update(f).finally(() => { pend--; paintSync() }) } };
}
const syncText = () => syncBad || (!navigator.onLine ? (pend ? 'You are offline. Your changes will sync when you reconnect.' : 'You are offline. Showing your saved work.') : pend ? 'Syncing' : 'All changes are saved to your account.');
const paintSync = () => { const e = $('sync'); if (e) e.textContent = syncText() };
addEventListener('online', () => paintSync()); addEventListener('offline', () => paintSync());

/* ---------- screens ---------- */
let filter = 'All', col = 'To do', tab = 'Board', mineAll = false, from = '', month = '', day = '', quick = '', installer = null;
const route = () => { const [a, b, c] = (location.hash.slice(1) || 'home').split('/'); return { a, sid: b, pid: c } };
const go = (h) => { if (location.hash === '#' + h) draw(); else location.hash = h };
const cur = () => { const r = route(); return r.a === 'p' ? X.projects.find((p) => p.sid === r.sid && p.id === r.pid) : null };
const btn = (a, label, cls = 'sec', x = '') => `<button type="button" class="${cls}" data-a="${a}" ${x}>${label}</button>`;
const empty = (h, p, b = '') => `<div class="empty"><h2>${h}</h2><p>${p}</p>${b}</div>`;
const lateDue = (t) => t.due && t.due < today() && t.status !== 'Done';

function item(t) {
  const d = t.status === 'Done', p = projOf(t);
  return `<div class="item ${d ? 'done' : ''}"><button type="button" class="ck" data-a="tick" data-id="${esc(t.path)}" aria-pressed="${d}" aria-label="${d ? 'Reopen' : 'Finish'} ${esc(t.title)}">${ic('check')}</button>
  <button type="button" class="go" data-a="task" data-id="${esc(t.path)}"><b>${esc(t.title)}</b><span>${esc(p?.name || 'No project')}, <span class="${lateDue(t) ? 'late' : ''}">${esc(when(t.due))}</span></span></button>${t.pri === 3 ? '<span class="tag p3">High</span>' : ''}</div>`;
}
function timerCard() {
  let t, run = X.timer;
  if (run) t = X.tasks.find((k) => k.sid === run.sid && k.id === run.task);
  else { const last = X.time.find((k) => k.uid === uid()); t = X.tasks.find((k) => last && k.sid === last.sid && k.id === last.task && k.status !== 'Done') || X.tasks.find((k) => k.who === uid() && k.status === 'Doing') || X.tasks.find((k) => k.who === uid() && k.status !== 'Done') }
  if (!run && !t) return '';
  return `<section class="timer" aria-label="Timer"><div class="grow"><p>${esc(t?.title || 'A deleted task')}</p><b id="clock">${clock()}</b></div>${run ? btn('stop', 'Stop', '') : btn('start', 'Start', '', `data-id="${esc(t.path)}"`)}</section>`;
}
const clock = () => { const s = X.timer ? Math.max(0, Math.floor((Date.now() - X.timer.at) / 1000)) : 0, z = (n) => String(n).padStart(2, '0'); return Math.floor(s / 3600) + ':' + z(Math.floor(s / 60) % 60) + ':' + z(s % 60) };
setInterval(() => { const c = $('clock'); if (c && X?.timer) c.textContent = clock() }, 1000);

const inviteCards = () => [...INV].filter(([id, s]) => !s.uids.includes(uid())).map(([id, s]) => `<div class="card stack"><p><b>${esc(s.people?.[s.owner]?.name || 'Someone')}</b> invited you to the workspace <b>${esc(s.name)}</b>.</p><div class="row">${btn('join', 'Join', 'pri', `data-id="${esc(id)}"`)}${btn('decline', 'Decline', 'sec', `data-id="${esc(id)}"`)}</div></div>`).join('');

function home() {
  const T = today(), mine = X.tasks.filter((t) => t.who === uid()), open = mine.filter((t) => t.status !== 'Done');
  const list = (mineAll ? open : mine.filter((t) => t.status === 'Done' ? t.doneAt && iso(new Date(t.doneAt)) === T : t.status === 'Doing' || (t.due && t.due <= plus(T, 1)))).sort((a, b) => ((a.status === 'Done') - (b.status === 'Done')) || (a.due || '9').localeCompare(b.due || '9') || b.pri - a.pri);
  const mon = plus(T, -((at(T).getDay() + 6) % 7)), days = Array.from({ length: 7 }, (_, i) => plus(mon, i)), logs = X.time.filter((x) => x.uid === uid());
  const m = days.map((d) => logs.filter((x) => x.day === d).reduce((a, x) => a + x.mins, 0)), top = Math.max(60, ...m), sum = m.reduce((a, b) => a + b, 0);
  return `<div class="row between"><div><p class="soft">${esc(nice(T, { weekday: 'long', month: 'long', day: 'numeric' }))}</p><h1>My work today</h1></div><button type="button" class="ibtn" data-a="account" aria-label="Account and team" style="background:var(--blue);color:#fff;border-radius:50%;font-weight:800;font-size:18px">${user ? esc(initials('', uid())) : ic('team')}</button></div>
  ${inviteCards()}
  <div class="trio"><div style="background:${tint('blue')}"><b>${open.filter((t) => t.due && t.due <= T).length}</b>Due now</div><div style="background:${tint('amber')}"><b>${open.filter((t) => t.status === 'Doing').length}</b>Doing</div><div style="background:${tint('coral')}"><b>${open.filter((t) => t.status === 'Waiting').length}</b>Waiting</div></div>
  <div class="home"><div class="stack" style="gap:14px"><div class="row between wrap"><h2>From all my projects</h2><div class="seg"><button type="button" data-a="mine" data-v="" aria-pressed="${!mineAll}">Now</button><button type="button" data-a="mine" data-v="1" aria-pressed="${mineAll}">All mine</button></div></div>
  ${list.length ? `<div class="stack">${list.map(item).join('')}</div>` : open.length ? empty('Nothing due today or tomorrow', `You have ${open.length} open ${open.length === 1 ? 'task' : 'tasks'}. Tap All mine to see ${open.length === 1 ? 'it' : 'them'}.`) : empty('A clear day', 'Tasks you add or are given show up here.', btn('add', 'Add a task', 'pri'))}</div>
  ${timerCard()}<section class="card"><div class="row between"><h2>Hours this week</h2><b>${hrs(sum)}</b></div><div class="week">${days.map((d, i) => `<div class="${d === T ? 'now' : ''}" title="${hrs(m[i])}"><i style="height:${Math.round(m[i] / top * 70)}px"></i>${esc(nice(d, { weekday: 'short' }))}</div>`).join('')}</div></section></div>`;
}

const progress = (p) => { const l = X.tasks.filter((t) => t.sid === p.sid && t.project === p.id), n = l.filter((t) => t.status === 'Done').length; return { n, all: l.length, pct: l.length ? n / l.length * 100 : 0, text: l.length ? `${n} of ${l.length} tasks done` : 'No tasks yet' } };
function welcome() {
  return `<h1>Welcome to Gawaflow</h1>${inviteCards()}<div class="card stack" style="gap:14px"><p>Workspaces keep different kinds of work apart. Teammates see only the ones you invite them to. Which do you need?</p>
  <div class="chips" style="background:var(--bg);border-radius:18px;padding:12px">${['Freelance', 'My apps', 'Plant work', 'Personal'].map((n) => `<button type="button" data-a="starter" data-v="${n}" aria-pressed="${starters.has(n)}">${n}</button>`).join('')}</div>
  <p class="soft">You can rename them or add more later.</p>${btn('begin', 'Start', 'pri', starters.size ? '' : 'disabled')}</div>${!user && CAN ? `<div class="row wrap"><p class="soft grow">Already use Gawaflow?</p>${btn('signin', 'Continue with Google')}</div>` : ''}`;
}
const starters = new Set(['Freelance', 'My apps', 'Plant work']);

function projects() {
  if (filter !== 'All' && !spaceOf(filter)) filter = 'All';
  const s = spaceOf(filter), l = X.projects.filter((p) => !s || p.sid === s.id);
  const others = s ? s.uids.length - 1 : 0;
  return `<div class="row between"><h1>Projects</h1>${btn('newproj', 'New project', 'pri')}</div>
  <div class="chips"><button type="button" data-a="filter" data-v="All" aria-pressed="${!s}">All</button>${X.spaces.map((k) => `<button type="button" data-a="filter" data-v="${esc(k.id)}" aria-pressed="${s === k}">${esc(k.name)}</button>`).join('')}${btn('newspace', '+ Workspace', 'sec')}</div>
  ${s ? `<div class="row between"><p class="soft">${others ? `You and ${others} ${others === 1 ? 'teammate' : 'teammates'}` : 'Only you'}</p>${btn('space', 'People and settings', 'sec', `data-id="${esc(s.id)}"`)}</div>` : ''}
  ${l.length ? `<div class="projs">${l.map((p) => { const g = progress(p); return `<button type="button" class="proj" data-a="open" data-id="${esc(p.sid + '/' + p.id)}" style="background:${tint(p.color)}"><span class="row between" style="width:100%;align-items:flex-start"><b>${esc(p.name)}</b><span style="font-size:14px;padding-top:3px;text-align:end">${esc(spaceOf(p.sid)?.name)}</span></span><span class="prog"><i style="width:${g.pct}%"></i></span><span style="font-size:15px">${g.text}</span></button>` }).join('')}</div>` : empty('No projects here yet', 'A project holds the tasks, timeline and hours for one piece of work.', btn('newproj', 'Make the first one', 'pri'))}`;
}

function tcard(t) {
  const i = COLS.indexOf(t.status), sub = t.subs || [], n = (t.links || []).length;
  return `<article class="tk" draggable="true" data-drag="${esc(t.path)}"><button type="button" class="go" data-a="task" data-id="${esc(t.path)}">${esc(t.title)}</button>
  <div class="meta">${av(t.sid, t.who)}<span>${esc(person(t.sid, t.who))}</span>${t.pri > 1 ? `<span class="tag p${t.pri}">${PRI[t.pri]}</span>` : ''}${sub.length ? `<span>${ic('list')} ${sub.filter((s) => s.done).length}/${sub.length}</span>` : ''}${n ? `<span aria-label="${n} files and links">${ic('clip')} ${n}</span>` : ''}<span class="end ${lateDue(t) ? 'late' : ''}">${esc(when(t.due))}</span></div>
  ${i < 3 ? `<button type="button" class="mv" data-a="move" data-id="${esc(t.path)}" data-v="${COLS[i + 1]}" aria-label="Move ${esc(t.title)} to ${COLS[i + 1]}">Move to ${COLS[i + 1]}</button>` : ''}</article>`;
}
function board(l) {
  return `<div class="pick">${COLS.map((c) => `<button type="button" data-a="col" data-v="${c}" aria-pressed="${col === c}" style="background:${tint(COLT[c])}"><b>${l.filter((t) => t.status === c).length}</b>${c}</button>`).join('')}</div>
  <div class="board">${COLS.map((c) => { const k = l.filter((t) => t.status === c); return `<section class="col ${col === c ? 'on' : ''}" data-col="${c}" aria-label="${c}" style="--k:${tint(COLT[c])}"><header><span>${c}</span><span>${k.length}</span></header>${k.map(tcard).join('') || `<p class="soft" style="text-align:center;padding:24px 0">Nothing here</p>`}</section>` }).join('')}</div>`;
}
function timeline(l) {
  const T = today(); from = from || plus(T, -((at(T).getDay() + 6) % 7));
  const days = Array.from({ length: 14 }, (_, i) => plus(from, i)), end = days[13], now = gap(from, T);
  const dated = l.filter((t) => t.due || t.start).map((t) => { let a = t.start || t.due, b = t.due || t.start; if (a > b) [a, b] = [b, a]; return { t, a, b } }).sort((x, y) => x.a.localeCompare(y.a)), seen = dated.filter((x) => x.a <= end && x.b >= from), un = l.filter((t) => !t.due && !t.start && t.status !== 'Done');
  return `<section class="card tl"><div class="row between" style="padding-bottom:10px">${btn('span', ic('back'), 'ibtn sec', 'data-v="-7" aria-label="One week earlier"')}<b>${esc(nice(from))} to ${esc(nice(end))}</b>${btn('span', ic('next'), 'ibtn sec', 'data-v="7" aria-label="One week later"')}</div>
  <div class="hd">${days.map((d) => `<span class="${d === T ? 'now' : ''}">${at(d).getDate()}</span>`).join('')}</div>
  ${seen.map(({ t, a, b }) => { const x = Math.max(0, gap(from, a)), y = Math.min(13, gap(from, b)); return `<div class="ln"><button type="button" data-a="task" data-id="${esc(t.path)}">${esc(t.title)}</button><div class="lane"><i style="left:${x / 14 * 100}%;width:${(y - x + 1) / 14 * 100}%;background:${t.status === 'Done' ? 'var(--mint)' : t.status === 'To do' ? 'var(--bar)' : 'var(--blue)'}"></i>${now >= 0 && now < 14 ? `<u style="left:${(now + .5) / 14 * 100}%"></u>` : ''}</div></div>` }).join('') || '<p class="soft" style="padding:24px 0;text-align:center">No dated tasks in these two weeks.</p>'}
  <p class="soft" style="padding-top:14px">Red is today, green is done, dark blue is under way.</p></section>
  ${un.length ? `<h2>No dates yet</h2><div class="stack">${un.map(item).join('')}</div>` : ''}`;
}
function hours(p) {
  const l = X.time.filter((x) => x.sid === p.sid && x.project === p.id), sum = l.reduce((a, x) => a + x.mins, 0), who = [...new Set(l.map((x) => x.uid))];
  return `<section class="timer" style="display:block"><p>Total on this project</p><b style="font-size:34px">${hrs(sum)}</b>${who.length > 1 ? `<p style="white-space:normal">${who.map((u) => esc(person(p.sid, u)) + ' ' + hrs(l.filter((x) => x.uid === u).reduce((a, x) => a + x.mins, 0))).join(', ')}</p>` : ''}</section>
  ${btn('addtime', 'Add hours by hand', 'sec')}
  ${l.length ? `<section class="card list" style="padding-block:2px">${l.map((x) => `<div class="row between"><span class="any grow">${esc(X.tasks.find((t) => t.sid === x.sid && t.id === x.task)?.title || 'Deleted task')}<br><span class="soft">${esc(person(x.sid, x.uid))}, ${esc(when(x.day))}</span></span><b>${hrs(x.mins)}</b>${x.uid === uid() ? btn('deltime', ic('x'), 'ibtn bad', `data-id="${esc(x.path)}" aria-label="Remove this entry"`) : ''}</div>`).join('')}</section>` : empty('No hours yet', 'Open a task and start its timer, or add hours by hand.')}`;
}
function project(p) {
  if (!p) return ready ? empty('This project is not available', 'It may have been deleted, or you may no longer be in its workspace.', btn('nav', 'See my projects', 'pri', 'data-v="projects"')) : '';
  const l = X.tasks.filter((t) => t.sid === p.sid && t.project === p.id), g = progress(p);
  return `<div class="row"><button type="button" class="ibtn" data-a="nav" data-v="projects" aria-label="Back to projects" style="background:var(--card)">${ic('back')}</button><div class="grow"><h1 style="font-size:26px">${esc(p.name)}</h1><p class="soft">${esc(spaceOf(p.sid)?.name)}, ${g.text}</p></div>${btn('editproj', ic('gear'), 'ibtn sec', 'aria-label="Project settings"')}</div>
  <div class="seg fit">${['Board', 'Timeline', 'Hours'].map((n) => `<button type="button" data-a="tab" data-v="${n}" aria-pressed="${tab === n}">${n}</button>`).join('')}</div>
  ${tab !== 'Hours' ? `<form data-f="quick" class="row" style="gap:8px"><input id="quick" maxlength="300" autocomplete="off" aria-label="New task" placeholder="Add a task" value="${esc(quick)}"><button class="pri" style="min-height:50px;padding:0 22px">Add</button></form>` : ''}
  ${tab === 'Board' ? board(l) : tab === 'Timeline' ? timeline(l) : hours(p)}`;
}
function calendar() {
  const T = today(); day = day || T; month = month || T.slice(0, 7);
  const first = at(month + '-01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), due = X.tasks.filter((t) => t.due), dots = new Set(due.filter((t) => t.status !== 'Done').map((t) => t.due)), l = due.filter((t) => t.due === day);
  return `<div class="row between"><h1>${esc(first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))}</h1><div class="row" style="gap:6px">${btn('month', ic('back'), 'ibtn sec', 'data-v="-1" aria-label="Earlier month"')}${btn('month', ic('next'), 'ibtn sec', 'data-v="1" aria-label="Later month"')}</div></div>
  <div class="calpage"><section class="card cal" style="padding:12px 8px">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => `<span class="w">${w}</span>`).join('')}${first.getDay() ? `<span style="grid-column:span ${first.getDay()}"></span>` : ''}${Array.from({ length: n }, (_, i) => { const d = month + '-' + String(i + 1).padStart(2, '0'); return `<button type="button" data-a="day" data-v="${d}" class="${d === T ? 'now' : ''}" aria-pressed="${d === day}" aria-label="${esc(nice(d, { month: 'long', day: 'numeric' }))}${dots.has(d) ? ', has tasks' : ''}">${i + 1}<i class="${dots.has(d) ? 'has' : ''}"></i></button>` }).join('')}</section>
  <div class="stack"><div class="row between"><h2>Due ${esc(when(day) === nice(day) ? nice(day, { month: 'long', day: 'numeric' }) : when(day).toLowerCase())}</h2>${btn('add', 'Add', 'sec', `data-v="${day}"`)}</div>${l.map(item).join('') || '<p class="soft">Nothing due. Days with a red dot have open tasks.</p>'}</div></div>`;
}
function clients() {
  const tot = (f) => { const o = {}; X.clients.forEach((c) => { const v = f(c); if (v) o[c.cur] = (o[c.cur] || 0) + v }); const k = Object.keys(o); return k.length ? k.map((c) => esc(money(o[c], c))).join('<br>') : esc(money(0, X.clients[0]?.cur || 'USD')) };
  const st = (c) => c.price > 0 && c.paid >= c.price ? ['Paid', 'mint'] : c.paid > 0 ? ['Part paid', 'sky'] : ['Unpaid', 'amber'];
  return `<div class="row between"><div><h1>Clients</h1><p class="soft">Only you can see this page, not your team.</p></div>${btn('client', 'Add client', 'pri')}</div>
  ${X.clients.length ? `<div class="duo"><div style="background:${tint('mint')}">Paid<b>${tot((c) => c.paid)}</b></div><div style="background:${tint('amber')}">Still to collect<b>${tot((c) => Math.max(0, c.price - c.paid))}</b></div></div>
  <div class="cards stack">${X.clients.map((c) => { const [w, k] = st(c), late = c.due && c.due < today() && w !== 'Paid'; return `<article class="card stack"><div class="row between" style="align-items:flex-start"><div><h2>${esc(c.name)}</h2><p class="soft any">${esc(c.job || 'No job described')}</p></div><b style="font-size:20px">${esc(money(c.price, c.cur))}</b></div>${c.due && w !== 'Paid' ? `<p class="soft ${late ? 'late' : ''}">Payment due ${esc(when(c.due))}</p>` : ''}<div class="row between wrap"><span class="tag" style="background:${tint(k)};color:var(--on-t);font-size:14px">${w === 'Part paid' ? esc(money(c.paid, c.cur)) + ' paid' : w}</span><span class="row" style="gap:8px">${btn('client', 'Edit', 'sec', `data-id="${esc(c.path)}" aria-label="Edit ${esc(c.name)}"`)}${c.price > 0 ? btn('pay', w === 'Paid' ? 'Mark as unpaid' : 'Mark as paid', 'sec', `data-id="${esc(c.path)}"`) : ''}</span></div></article>` }).join('')}</div>` : empty('No clients yet', 'Keep each client’s contact, price and payments here.', btn('client', 'Add your first client', 'pri'))}`;
}

function draw() {
  if (!X) return;
  const r = route(), main = $('main'), f = document.activeElement, keep = f && f !== document.body && !$('dlg').contains(f) ? (f.id ? '#' + CSS.escape(f.id) : f.dataset.a ? `[data-a="${f.dataset.a}"]` + ['id', 'v'].map((k) => f.dataset[k] !== undefined ? `[data-${k}="${CSS.escape(f.dataset[k])}"]` : '').join('') : '') : '', pos = f?.selectionStart;
  const fresh = ready && !X.spaces.length;
  main.innerHTML = !ready ? '<p class="soft">Opening your work</p>' : fresh && r.a !== 'clients' ? welcome() : r.a === 'projects' ? projects() : r.a === 'p' ? project(cur()) : r.a === 'calendar' ? calendar() : r.a === 'clients' ? clients() : home();
  const here = (a) => (r.a === a || (a === 'projects' && r.a === 'p')) ? 'aria-current="page"' : '';
  const nb = (a, i, n) => `<button type="button" data-a="nav" data-v="${a}" ${here(a)}>${ic(i)}${n}</button>`;
  $('nav').innerHTML = nb('home', 'home', 'Home') + nb('projects', 'board', 'Projects') + `<button type="button" class="plus" data-a="add" aria-label="Add a task">${ic('plus')}</button>` + nb('calendar', 'cal', 'Calendar') + nb('clients', 'bag', 'Clients');
  $('side').innerHTML = `<div class="brand">Gawaflow</div><button type="button" class="add" data-a="add">${ic('plus')}Add a task</button><div>${nb('home', 'home', 'Home') + nb('projects', 'board', 'Projects').replace(r.a === 'p' ? 'aria-current="page"' : '\0', '') + nb('calendar', 'cal', 'Calendar') + nb('clients', 'bag', 'Clients')}</div>${X.spaces.map((s) => `<div><h3>${esc(s.name)}</h3>${X.projects.filter((p) => p.sid === s.id).map((p) => `<button type="button" data-a="open" data-id="${esc(p.sid + '/' + p.id)}" ${r.a === 'p' && r.pid === p.id ? 'aria-current="page"' : ''}><span class="dot" style="background:${tint(p.color)}"></span>${esc(p.name)}</button>`).join('')}</div>`).join('')}<button type="button" class="me" data-a="account">${ic('team')}${user ? esc(myName()) : 'Account and team'}</button>`;
  const b = $('bar'); b.hidden = !(syncBad || (CAN && !user && X.spaces.length)); b.innerHTML = syncBad ? `<div><span>${esc(syncBad)}</span>${btn('hush', 'Hide', '')}</div>` : '<div><span>Not signed in. Your work stays in this browser only.</span><button type="button" data-a="signin">Sign in</button></div>';
  if (keep && document.activeElement !== f) { const e = [...document.querySelectorAll(keep)].find((x) => x.offsetParent); if (e) { e.focus({ preventScroll: true }); if (e.id === 'quick') try { e.setSelectionRange(pos, pos) } catch {} } }
  if ($('dlg').open && sheet?.live && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) fill();
  document.title = (r.a === 'p' && cur() ? cur().name + ' - ' : '') + 'Gawaflow';
}

/* ---------- messages ---------- */
let tt; function say(m, label, fn) {
  const t = $('toast'); t.classList.toggle('up', $('dlg').open); t.innerHTML = `<span>${esc(m)}</span>${label ? `<button type="button">${esc(label)}</button>` : ''}`; const b = t.querySelector('button'); if (b) b.onclick = () => { hush(); fn() };
  try { t.hidePopover() } catch {} try { t.showPopover() } catch {} clearTimeout(tt); tt = setTimeout(hush, label ? 8000 : 5000);
}
const hush = () => { try { $('toast').hidePopover() } catch {} };
const twice = (el, words) => { if (el.dataset.armed) return true; const old = el.innerHTML; el.dataset.armed = 1; el.textContent = words; setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.innerHTML = old } }, 5000); return false };

/* ---------- sheets ---------- */
let sheet = null;
function openSheet(s) { sheet = s; fill(); const d = $('dlg'); if (!d.open) d.showModal(); d.scrollTop = 0 }
function closeSheet(force) {
  if (!force && sheet?.ed && dirty()) { $('leave').hidden = false; $('leave').scrollIntoView({ block: 'nearest' }); return }
  sheet = null; if ($('dlg').open) $('dlg').close();
}
const shell = (title, body) => `<div class="sh"><header><h2>${title}</h2>${btn('close', 'Close', '')}</header>${body}</div>`;
const field = (label, html) => `<label class="f">${label}${html}</label>`;
const options = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
const projOptions = (v, none) => (none ? `<option value="">${none}</option>` : '') + X.spaces.map((s) => { const l = X.projects.filter((p) => p.sid === s.id); return l.length ? `<optgroup label="${esc(s.name)}">${options(l.map((p) => [p.sid + '/' + p.id, p.name]), v)}</optgroup>` : '' }).join('');
const whoOptions = (sid, v) => { const s = spaceOf(sid), l = (s?.uids || []).map((u) => [u, person(sid, u)]); if (v && !s?.uids.includes(v)) l.push([v, person(sid, v)]); return options([['', 'Anyone'], ...l], v) };

function fill() {
  const s = sheet, d = $('dlg'); if (!s) return;
  const F = { task: taskSheet, project: projSheet, space: spaceSheet, newspace: () => shell('New workspace', `<form data-f="newspace" class="stack" style="gap:16px">${field('Name', '<input id="n-name" maxlength="60" required autocomplete="off" placeholder="Such as Freelance">')}<p class="soft">Only you can see it until you invite someone.</p><button class="pri" style="min-height:52px">Make workspace</button></form>`), client: clientSheet, time: timeSheet, account: accountSheet, claude: claudeSheet, move: moveSheet, install: installSheet };
  d.innerHTML = F[s.type](s); d.setAttribute('aria-label', d.querySelector('h2')?.textContent || '');
}

/* task editor */
const blank = () => ({ title: '', status: 'To do', who: uid(), start: '', due: '', pri: 0, note: '', subs: [], links: [] });
function openTask(path, preset = {}) {
  if (!X.projects.length) { say('Make a project first, then add tasks to it.'); return openSheet({ type: 'project', ed: false, color: 'blue', sid: X.spaces[0]?.id }) }
  const t = path && DB.get(path), p = path?.split('/'), here = cur() || X.projects.find((k) => k.sid + '/' + k.id === ls.get('gawaflow-last')) || X.projects[0];
  const base = t ? { ...blank(), ...t, where: p[1] + '/' + t.project } : { ...blank(), where: here.sid + '/' + here.id, ...preset };
  openSheet({ type: 'task', path, ed: true, base: JSON.stringify(pickTask(base)), v: { ...base, subs: (base.subs || []).map((x) => ({ ...x })), links: (base.links || []).map((x) => ({ ...x })) } });
  if (!t) $('t-title').focus();
}
const pickTask = (v) => ({ where: v.where, title: v.title, status: v.status, who: v.who, start: v.start, due: v.due, pri: v.pri, note: v.note, subs: v.subs, links: v.links });
const readTask = () => { const v = sheet.v; for (const k of ['title', 'status', 'who', 'start', 'due', 'note']) v[k] = $('t-' + k).value; v.pri = +$('t-pri').value; v.where = $('t-where').value; return v };
const dirty = () => sheet.type === 'task' && (JSON.stringify(pickTask(readTask())) !== sheet.base || !!$('s-new').value.trim() || !!$('l-new').value.trim());
const okLink = (u) => /^https?:\/\//i.test(u);
const subRows = () => sheet.v.subs.map((s, i) => `<div class="lrow"><input type="checkbox" data-sub="${i}" ${s.done ? 'checked' : ''} aria-label="${esc(s.title)}"><span>${esc(s.title)}</span>${btn('subdel', ic('x'), 'ibtn', `data-id="${i}" aria-label="Remove ${esc(s.title)}"`)}</div>`).join('');
const linkRows = () => sheet.v.links.map((l, i) => `<div class="lrow">${ic('clip')}${okLink(l.url) ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.name || l.url)}</a>` : `<span>${esc(l.name || l.url)}</span>`}${btn('linkdel', ic('x'), 'ibtn', `data-id="${i}" aria-label="Remove ${esc(l.name || l.url)}"`)}</div>`).join('');
const upWord = () => user && Date.now() >= dExp ? 'Connect Google Drive to upload files' : 'Upload files';
function taskSheet(s) {
  const v = s.v, t = s.path && DB.get(s.path), [sid] = v.where.split('/'), on = X.timer && t && X.timer.sid === sid && s.path.endsWith('/' + X.timer.task), many = (spaceOf(sid)?.uids.length || 1) > 1;
  const spent = t ? X.time.filter((x) => x.sid === sid && s.path.endsWith('/' + x.task)).reduce((a, x) => a + x.mins, 0) : 0;
  return shell(t ? 'Edit task' : 'New task', `<form data-f="task" class="stack" style="gap:16px">
  ${field('What needs doing?', `<input id="t-title" maxlength="300" required autocomplete="off" value="${esc(v.title)}">`)}
  ${field('Project', `<select id="t-where">${projOptions(v.where)}</select>`)}
  <div class="two">${field('Who does it?', `<select id="t-who">${whoOptions(sid, v.who)}</select>`)}${field('Status', `<select id="t-status">${options(COLS.map((c) => [c, c]), v.status)}</select>`)}
  ${field('Start', `<input type="date" id="t-start" value="${esc(v.start)}">`)}${field('Due', `<input type="date" id="t-due" value="${esc(v.due)}">`)}</div>
  ${field('Priority', `<select id="t-pri">${options(PRI.map((n, i) => [String(i), n]), String(v.pri))}</select>`)}
  ${t ? `<div class="card row between wrap"><span><b>${spent ? hrs(spent) : 'No hours yet'}</b><br><span class="soft">spent on this task</span></span>${on ? btn('stop', 'Stop timer', 'pri') : btn('start', 'Start timer', 'sec', `data-id="${esc(s.path)}"`)}</div>` : ''}
  <fieldset><legend>Checklist</legend><div id="subs" class="stack" style="gap:8px">${subRows()}</div><div class="row" style="gap:8px"><input id="s-new" maxlength="300" placeholder="Add a step" aria-label="New checklist step" autocomplete="off">${btn('subadd', 'Add')}</div></fieldset>
  <fieldset><legend>Files and links</legend><div id="links" class="stack" style="gap:8px">${linkRows()}</div>${btn('upload', `<span id="up-word">${upWord()}</span>`)}<input type="file" id="files" multiple hidden><p class="soft">${many ? 'Files are saved in your Google Drive and shared, to view only, with the people in this workspace.' : 'Files are saved in your own Google Drive, in a folder called Gawaflow.'}</p><div class="row" style="gap:8px"><input id="l-new" maxlength="2000" placeholder="Paste a link" aria-label="New link" autocomplete="off">${btn('linkadd', 'Add')}</div></fieldset>
  ${field('Notes', `<textarea id="t-note" maxlength="5000">${esc(v.note)}</textarea>`)}
  <div class="foot"><div id="leave" class="warn" hidden><p>Close without saving your changes?</p>${btn('discard', 'Discard changes', '')}${btn('stay', 'Keep editing', '')}</div><button class="pri">${t ? 'Save' : 'Add task'}</button></div>
  ${t ? btn('deltask', 'Delete task', 'bad') : ''}</form>`);
}
function saveTask() {
  const s = sheet; if ($('s-new').value.trim()) A.subadd(); if ($('l-new').value.trim() && A.linkadd() === false) return;
  const v = readTask(), title = v.title.trim(); if (!title) return $('t-title').focus();
  if (v.start && v.due && v.start > v.due) return say('The start date is after the due date.');
  const [sid, pid] = v.where.split('/'), old = s.path && DB.get(s.path); ls.set('gawaflow-last', v.where);
  const d = { title, project: pid, status: v.status, who: v.who, start: v.start, due: v.due, pri: v.pri, note: v.note, subs: v.subs, links: v.links };
  d.doneAt = d.status === 'Done' ? old?.doneAt || Date.now() : 0;
  if (s.path && !old) return say('Someone deleted this task while you were editing it.');
  if (old && s.path.split('/')[1] === sid) {
    // Send only what this person changed, so a teammate's other edits are kept.
    const was = JSON.parse(s.base), f = {}; was.project = was.where.split('/')[1]; was.doneAt = old.doneAt; for (const k in d) if (JSON.stringify(d[k]) !== JSON.stringify(was[k])) f[k] = d[k];
    if (Object.keys(f).length) patch(s.path, f);
    if (f.project) X.time.filter((x) => x.sid === sid && x.task === s.path.split('/')[3] && x.uid === uid()).forEach((x) => { const { id, path, sid: _, ...e } = x, n = newId(); del(path); put(`spaces/${sid}/time/${n}`, { ...e, project: f.project }) });
  } else {
    if (d.who && !spaceOf(sid)?.uids.includes(d.who)) d.who = '';
    put(`spaces/${sid}/tasks/${newId()}`, { ...d, created: old?.created || Date.now(), by: uid() }); if (old) { if (X.timer && s.path.endsWith('/' + X.timer.task)) stopTimer(); del(s.path) }
  }
  closeSheet(true); say(old ? 'Saved' : 'Task added');
}

function projSheet(s) {
  const p = s.path && DB.get(s.path), mine = p && (p.by === uid() || spaceOf(s.sid)?.owner === uid());
  return shell(p ? 'Project settings' : 'New project', `<form data-f="project" class="stack" style="gap:16px">${field('Name', `<input id="p-name" maxlength="80" required autocomplete="off" value="${esc(s.name ?? p?.name ?? '')}">`)}
  ${p ? '' : field('Workspace', `<select id="p-space">${options(X.spaces.map((k) => [k.id, k.name]), s.sid)}</select>`)}
  <fieldset><legend>Color</legend><div class="sw">${TINTS.map((c) => `<button type="button" data-a="color" data-v="${c}" aria-label="${c}" aria-pressed="${s.color === c}" style="background:${tint(c)}"></button>`).join('')}</div></fieldset>
  <button class="pri" style="min-height:52px">${p ? 'Save' : 'Make project'}</button>${mine ? btn('delproj', 'Delete project and its tasks', 'bad') : ''}</form>`);
}

function spaceSheet(s) {
  const k = spaceOf(s.id); if (!k) return shell('Workspace', '<p>This workspace is no longer available to you.</p>');
  const own = k.owner === uid();
  return shell(esc(k.name), `${own ? `<form data-f="rename" class="row" style="gap:8px"><input id="r-name" maxlength="60" required aria-label="Workspace name" value="${esc(k.name)}"><button class="sec" style="min-height:50px">Rename</button></form>` : ''}
  <section class="card list" style="padding-block:2px">${k.uids.map((u) => `<div class="row">${av(k.id, u)}<span class="grow any">${esc(u === uid() ? myName() + ' (you)' : person(k.id, u))}${u === k.owner ? ', owner' : ''}<br><span class="soft">${esc(k.people?.[u]?.email || '')}</span></span>${own && u !== k.owner ? btn('kick', 'Remove', 'bad', `data-id="${esc(u)}"`) : ''}</div>`).join('')}${own ? k.invites.map((m) => `<div class="row"><span class="grow any">${esc(m)}<br><span class="soft">Invited, not joined yet</span></span>${btn('uninvite', 'Cancel', 'bad', `data-id="${esc(m)}"`)}</div>`).join('') : ''}</section>
  ${own ? user ? `<form data-f="invite" class="stack"><label class="f">Invite a teammate by Gmail<input id="i-mail" type="email" maxlength="200" required autocomplete="off" placeholder="name@gmail.com"></label><button class="pri">Add invite</button><p class="soft">Gawaflow does not send an email. After you add someone, send them the message yourself. Everyone here can see and change all projects in this workspace.</p></form>${k.invites.length ? btn('copyinvite', 'Copy invite message', 'sec') : ''}` : `<p class="soft">${CAN ? 'Sign in with Google to invite teammates.' : 'Inviting teammates turns on once Google sign-in is set up.'}</p>` : ''}
  ${own ? btn('delspace', 'Delete workspace and everything in it', 'bad') : btn('leavespace', 'Leave workspace', 'bad')}`);
}

function clientSheet(s) {
  const c = (s.path && DB.get(s.path)) || { name: '', contact: '', job: '', project: '', price: 0, paid: 0, cur: X.clients.at(-1)?.cur || 'USD', due: '', note: '' };
  return shell(s.path ? 'Edit client' : 'New client', `<form data-f="client" class="stack" style="gap:16px">${field('Client name', `<input id="c-name" maxlength="100" required autocomplete="off" value="${esc(c.name)}">`)}${field('Email or phone', `<input id="c-contact" maxlength="200" autocomplete="off" value="${esc(c.contact)}">`)}${field('What you are doing for them', `<input id="c-job" maxlength="200" autocomplete="off" value="${esc(c.job)}">`)}${field('Project', `<select id="c-project">${projOptions(c.project, 'Not linked')}</select>`)}
  <div class="two">${field('Price', `<input id="c-price" type="number" inputmode="decimal" min="0" max="999999999" step="0.01" value="${c.price || ''}">`)}${field('Currency', `<select id="c-cur">${options(CUR.map((k) => [k, k]), c.cur)}</select>`)}${field('Received so far', `<input id="c-paid" type="number" inputmode="decimal" min="0" max="999999999" step="0.01" value="${c.paid || ''}">`)}${field('Payment due', `<input id="c-due" type="date" value="${esc(c.due)}">`)}</div>
  ${field('Notes', `<textarea id="c-note" maxlength="2000">${esc(c.note)}</textarea>`)}<p class="soft">This is only a record. Gawaflow does not send invoices or move money.</p><div class="foot"><button class="pri">Save</button></div>${s.path ? btn('delclient', 'Delete client', 'bad') : ''}</form>`);
}
function timeSheet(s) {
  const l = X.tasks.filter((t) => t.sid === s.p.sid && t.project === s.p.id);
  return shell('Add hours', l.length ? `<form data-f="time" class="stack" style="gap:16px">${field('Task', `<select id="h-task">${options(l.map((t) => [t.id, t.title]))}</select>`)}<div class="two">${field('Hours', '<input id="h-h" type="number" inputmode="numeric" min="0" max="24" step="1" value="1">')}${field('Minutes', '<input id="h-m" type="number" inputmode="numeric" min="0" max="59" step="1" value="0">')}</div>${field('Day', `<input id="h-day" type="date" required max="${today()}" value="${today()}">`)}<button class="pri" style="min-height:52px">Add hours</button></form>` : '<p>Add a task to this project first. Hours are recorded on a task.</p>');
}

function accountSheet() {
  return shell('Account and team', `${user ? `<div class="card row">${av('', uid())}<span class="grow any"><b>${esc(myName())}</b><br><span class="soft">${esc(user.email)}</span></span></div><p class="soft" id="sync">${esc(syncText())}</p>` : CAN ? `<div class="card stack"><p>Sign in to see your work on every device and share workspaces with your team.</p>${btn('signin', 'Continue with Google', 'pri')}</div>` : '<p class="card">Google sign-in is not set up yet, so your work is kept in this browser only. The steps are in SETUP.md on GitHub.</p>'}
  <section class="card list" style="padding-block:2px">${X.spaces.map((s) => `<div class="row between"><span class="any"><b>${esc(s.name)}</b><br><span class="soft">${s.uids.length > 1 ? s.uids.length + ' people' : 'Only you'}</span></span>${btn('space', 'Open', 'sec', `data-id="${esc(s.id)}" aria-label="Open ${esc(s.name)} settings"`)}</div>`).join('')}<div>${btn('newspace', '+ New workspace', 'sec')}</div></section>
  ${btn('claude', 'Connect to Claude')}${btn('install', 'Put Gawaflow on my home screen')}${btn('download', 'Download a copy of my work')}
  <a href="privacy.html" style="padding:10px 14px">Privacy</a>${user ? btn('signout', 'Sign out', 'bad') + btn('wipe', 'Delete my account', 'bad') : ''}`);
}
function claudeSheet() {
  if (!user) return shell('Connect to Claude', '<p>Sign in with Google first. Then Claude can add tasks, notes and files for you when you ask it to.</p>');
  let k = ls.get('gawaflow-key') || ''; if (k.length < 40) { k = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join(''); ls.set('gawaflow-key', k) }
  const row = (n, id, v) => `<label class="f">${n}<input id="${id}" type="password" readonly value="${esc(v)}" autocomplete="off"></label>${btn('copy', 'Copy ' + n, 'sec', `data-v="${id}"`)}`;
  return shell('Connect to Claude', `<p>Follow CLAUDE-SETUP.md on GitHub. It takes about 10 minutes. These two codes go into Cloudflare.</p><p class="warn">Treat them like passwords. Never paste them in a chat or a screenshot.</p>${row('GAWA_TOKEN', 'k-tok', user.refreshToken || '')}${row('GAWA_KEY', 'k-key', k)}
  ${field('Your worker address', `<input id="k-url" type="url" placeholder="https://gawaflow-claude.yourname.workers.dev" value="${esc(ls.get('gawaflow-worker') || '')}">`)}${btn('connector', 'Copy the connector address for Claude', 'pri')}`);
}
function installSheet() {
  const u = navigator.userAgent;
  return shell('Home screen', inApp() ? '<p>You opened this inside another app. Open this page in Chrome or Safari first, then come back here.</p>' : installer ? `<p>Gawaflow will open like a normal app and work offline.</p>${btn('doinstall', 'Install', 'pri')}` : /iPhone|iPad|Macintosh/.test(u) && navigator.maxTouchPoints > 1 ? '<p>1. Open this page in Safari.</p><p>2. Tap the Share button.</p><p>3. Choose Add to Home Screen, then Add.</p>' : '<p>1. Open this page in Chrome.</p><p>2. Open the menu with three dots.</p><p>3. Choose Install app or Add to Home screen.</p>');
}
const localData = () => { try { return JSON.parse(ls.get(LKEY) || '{}') } catch { return {} } };
let offered = false; function offerMove() { if (offered) return; offered = true; if (Object.keys(localData()).some((k) => k.startsWith('spaces/')) && !$('dlg').open) openSheet({ type: 'move' }) }
const moveSheet = () => shell('Bring your work along?', `<p>This browser has work you made before signing in. Add it to your account?</p>${btn('moveyes', 'Add it to my account', 'pri')}${btn('close', 'Not now')}<p class="soft">If you choose Not now, it stays in this browser and you will be asked again next time.</p>`);

/* ---------- timer ---------- */
function stopTimer() {
  const r = X.timer; if (!r) return; const t = DB.get(`spaces/${r.sid}/tasks/${r.task}`), real = Math.round((Date.now() - r.at) / 6e4), mins = Math.min(1440, Math.max(1, real)); del(U() + 'private/timer');
  if (!t) return say('That task was deleted, so its time was not saved.');
  const path = `spaces/${r.sid}/time/${newId()}`; put(path, { task: r.task, project: t.project, uid: uid(), mins, day: iso(new Date(r.at)), at: Date.now() });
  say(real > 1440 ? 'The timer ran over a day. Saved 24 hours.' : `Saved ${hrs(mins)}`, 'Undo', () => del(path));
}

/* ---------- Google Drive: the app can see only files it uploaded itself ---------- */
let dTok = '', dExp = 0, folder = '';
async function driveOn() { const p = new firebase.auth.GoogleAuthProvider(); p.addScope('https://www.googleapis.com/auth/drive.file'); p.setCustomParameters({ login_hint: user.email || '' }); const c = await user.reauthenticateWithPopup(p); dTok = c.credential?.accessToken || ''; if (!dTok) throw Error(); dExp = Date.now() + 50 * 6e4 }
async function gd(url, o = {}) {
  const x = await fetch(url.startsWith('http') ? url : 'https://www.googleapis.com/drive/v3/' + url, { ...o, headers: { Authorization: 'Bearer ' + dTok, ...o.headers } }); if (x.ok) return x; const t = await x.text().catch(() => '');
  if (x.status === 401) { dExp = 0; throw Error('Your Google Drive connection ended. Connect it again, then upload.') }
  throw Error(/storageQuota/i.test(t) ? 'Your Google Drive is full.' : /accessNotConfigured|has not been used|SERVICE_DISABLED/i.test(t) ? 'Google Drive is not turned on for this app yet. The step is in SETUP.md.' : x.status === 403 ? 'Google Drive refused. Connect again and tick the Drive permission box.' : 'The upload did not work. Please try again.');
}
const J = { 'Content-Type': 'application/json; charset=UTF-8' };
async function driveFolder() {
  if (folder) return folder; const q = encodeURIComponent("appProperties has { key='gawaflowFolder' and value='1' } and mimeType='application/vnd.google-apps.folder' and trashed=false"), l = (await (await gd('files?q=' + q + '&fields=files(id)')).json()).files;
  return folder = l?.[0]?.id || (await (await gd('files?fields=id', { method: 'POST', headers: J, body: JSON.stringify({ name: 'Gawaflow', mimeType: 'application/vnd.google-apps.folder', appProperties: { gawaflowFolder: '1' } }) })).json()).id;
}
async function putFile(f, mails) {
  const type = f.type || 'application/octet-stream', a = await gd('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', { method: 'POST', headers: { ...J, 'X-Upload-Content-Type': type }, body: JSON.stringify({ name: f.name, parents: [await driveFolder()] }) }), to = a.headers.get('Location'); if (!to) throw Error('The upload did not start. Please try again.');
  const z = await fetch(to, { method: 'PUT', headers: { 'Content-Type': type }, body: f }); if (!z.ok) throw Error('The upload stopped partway. Please try again.'); const j = await z.json(); let missed = 0;
  for (const m of mails) await gd(`files/${j.id}/permissions?sendNotificationEmail=false`, { method: 'POST', headers: J, body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: m }) }).catch(() => missed++);
  return { url: j.webViewLink || `https://drive.google.com/file/d/${j.id}/view`, name: f.name.slice(0, 120), missed };
}
async function sendFiles(files) {
  const s = sheet, sid = $('t-where').value.split('/')[0], k = spaceOf(sid), mails = (k?.uids || []).filter((u) => u !== uid()).map((u) => k.people?.[u]?.email).filter(Boolean); let missed = 0;
  for (const [i, f] of files.entries()) {
    if (s.v.links.length >= 30) { say('A task can have up to 30 files and links.'); break }
    if ($('up-word')) $('up-word').textContent = `Uploading ${i + 1} of ${files.length}`;
    try { const { missed: n, ...l } = await putFile(f, mails); missed += n; s.v.links.push(l); if (sheet === s) $('links').innerHTML = linkRows() } catch (e) { say(e.message || 'The upload did not work. Please try again.'); break }
  }
  if (sheet === s) $('up-word').textContent = upWord(); if (missed) say('Uploaded, but a file could not be shared with everyone. Share it from Google Drive.');
}

/* ---------- sign-in ---------- */
let leaving = false;
const inApp = () => /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|Viber|Twitter|TikTok|musical_ly|Snapchat/i.test(navigator.userAgent);
const errs = { 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.', 'auth/unauthorized-domain': 'This web address is not allowed to sign in yet. Add it in Firebase under Authentication, Settings, Authorized domains.', 'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet.', 'auth/network-request-failed': 'You need an internet connection to sign in.', 'auth/user-mismatch': 'Choose the same Google account you signed in with.' };
async function signIn() {
  if (!auth) return say(navigator.onLine ? 'Sign-in is still loading. Try again in a moment.' : 'You need an internet connection to sign in.');
  if (inApp()) return say('Google does not allow sign-in inside this app. Open this page in Chrome or Safari instead.');
  try { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); leaving = true; await auth.signInWithPopup(p); location.reload() } catch (e) { leaving = false; if (!/popup-closed|cancelled-popup/.test(e?.code)) say(errs[e?.code] || 'Sign-in did not work. Please try again.') }
}
async function signOut() { leaving = true; ls.del('gawaflow-key'); ls.del('gawaflow-worker'); ls.del('gawaflow-last'); try { await auth.signOut(); await fs.terminate(); await fs.clearPersistence() } catch {} location.href = location.pathname }
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s) });
async function firebaseUp() {
  for (const n of ['app', 'auth', 'firestore']) await script('vendor/firebase-' + n + '-compat.js'); firebase.initializeApp(CFG); auth = firebase.auth(); fs = firebase.firestore();
  try { await fs.enablePersistence({ synchronizeTabs: true }) } catch {}
  return new Promise((ok) => { let first = true; auth.onAuthStateChanged((u) => { if (first) { first = false; ok(u) } else if ((u?.uid || '') !== (user?.uid || '') && !leaving) location.reload() }) });
}
const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); say(m || 'Copied') } catch { say('Copying was blocked. Select the text and copy it yourself.') } };
const newSpace = (name) => { const id = newId(); put('spaces/' + id, { name, owner: uid(), uids: [uid()], people: { [uid()]: { name: myName(), email: email() } }, invites: [], created: Date.now() }); return id };
function dropSpace(sid) { for (const k of [...DB.keys()]) if (k.startsWith(`spaces/${sid}/`)) del(k); del('spaces/' + sid) }
const setStatus = (path, st) => patch(path, { status: st, doneAt: st === 'Done' ? Date.now() : 0 });

/* ---------- what buttons do ---------- */
const A = {
  nav: (d) => go(d.v), open: (d) => { tab = 'Board'; col = 'To do'; from = ''; quick = ''; ls.set('gawaflow-last', d.id); go('p/' + d.id) }, hush: () => { syncBad = ''; draw() },
  mine: (d) => { mineAll = !!d.v; draw() }, filter: (d) => { filter = d.v; draw() }, col: (d) => { col = d.v; draw() }, tab: (d) => { tab = d.v; draw() },
  span: (d) => { from = plus(from, +d.v); draw() }, month: (d) => { const m = at(month + '-01'); m.setMonth(m.getMonth() + +d.v); month = iso(m).slice(0, 7); day = month === today().slice(0, 7) ? today() : month + '-01'; draw() }, day: (d) => { day = d.v; draw() },
  tick: (d) => { const t = DB.get(d.id); if (!t) return; const was = { status: t.status, doneAt: t.doneAt }; if (t.status === 'Done') return setStatus(d.id, 'To do'); setStatus(d.id, 'Done'); say('Task finished', 'Undo', () => patch(d.id, was)) },
  move: (d) => { const t = DB.get(d.id), was = t.status; setStatus(d.id, d.v); say('Moved to ' + d.v, 'Undo', () => setStatus(d.id, was)) },
  task: (d) => openTask(d.id), add: (d) => { if (!X.spaces.length) return say('Choose your workspaces first, then tap Start.'); openTask(null, d.v ? { due: d.v } : {}) },
  close: () => closeSheet(), discard: () => closeSheet(true), stay: () => { $('leave').hidden = true },
  subadd: () => { const e = $('s-new'), v = e.value.trim(); if (!v) return e.focus(); if (sheet.v.subs.length >= 100) return say('A task can have up to 100 steps.'); sheet.v.subs.push({ title: v, done: false }); e.value = ''; $('subs').innerHTML = subRows(); e.focus() }, subdel: (d) => { sheet.v.subs.splice(+d.id, 1); $('subs').innerHTML = subRows() },
  linkadd: () => { const e = $('l-new'); let v = e.value.trim(); if (!v) return e.focus(); if (!okLink(v)) v = 'https://' + v; let u; try { u = new URL(v) } catch {} if (!u || !u.hostname.includes('.') || /\s/.test(v)) { say('That does not look like a web link.'); return false } if (sheet.v.links.length >= 30) { say('A task can have up to 30 files and links.'); return false } sheet.v.links.push({ url: u.href, name: (u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname : '')).slice(0, 80) }); e.value = ''; $('links').innerHTML = linkRows() }, linkdel: (d) => { sheet.v.links.splice(+d.id, 1); $('links').innerHTML = linkRows() },
  upload: () => { if (!user) return say(CAN ? 'Sign in with Google first. Files are saved in your Google Drive.' : 'File uploads turn on once Google sign-in is set up. You can add links now.'); if (Date.now() < dExp) return $('files').click(); driveOn().then(() => { if ($('up-word')) $('up-word').textContent = upWord(); say('Google Drive is connected. Tap Upload files to choose them.') }).catch((e) => say(errs[e?.code] || 'Google Drive was not connected.')) },
  deltask: (d, el) => { if (!twice(el, 'Tap again to delete')) return; const p = sheet.path, t = DB.get(p); closeSheet(true); if (!t) return; if (X.timer && p.endsWith('/' + X.timer.task)) stopTimer(); del(p); say('Task deleted', 'Undo', () => put(p, user && t.by !== uid() ? { ...t, by: uid() } : t)) },
  start: (d) => { const p = d.id.split('/'); if (X.timer) stopTimer(); put(U() + 'private/timer', { sid: p[1], task: p[3], at: Date.now() }); const t = DB.get(d.id); if (t?.status === 'To do') setStatus(d.id, 'Doing'); if (sheet?.type === 'task') { sheet.v = readTask(); if (sheet.v.status === 'To do') { sheet.v.status = 'Doing'; const b = JSON.parse(sheet.base); b.status = 'Doing'; sheet.base = JSON.stringify(b) } fill() } say('Timer started') }, stop: () => { stopTimer(); if (sheet?.type === 'task') { sheet.v = readTask(); fill() } },
  addtime: () => openSheet({ type: 'time', p: cur() }), deltime: (d) => { const x = DB.get(d.id); del(d.id); say('Hours removed', 'Undo', () => put(d.id, x)) },
  newproj: () => { if (!X.spaces.length) return A.newspace(); openSheet({ type: 'project', color: TINTS[X.projects.length % TINTS.length], sid: spaceOf(filter)?.id || X.spaces[0].id }); $('p-name').focus() }, editproj: () => { const p = cur(); openSheet({ type: 'project', path: p.path, sid: p.sid, color: p.color }) },
  color: (d) => { sheet.color = d.v; document.querySelectorAll('.sw button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === d.v)) },
  delproj: (d, el) => { if (!twice(el, 'Tap again to delete it for everyone')) return; const { path, sid } = sheet, pid = path.split('/')[3]; closeSheet(true); X.tasks.filter((t) => t.sid === sid && t.project === pid).forEach((t) => del(t.path)); const own = spaceOf(sid)?.owner === uid(); X.time.filter((t) => t.sid === sid && t.project === pid && (own || t.uid === uid())).forEach((t) => del(t.path)); del(path); go('projects'); say('Project deleted') },
  newspace: () => { openSheet({ type: 'newspace' }); $('n-name').focus() }, space: (d) => openSheet({ type: 'space', id: d.id, live: true }),
  kick: (d, el) => { if (!twice(el, 'Tap again')) return; const k = spaceOf(sheet.id), people = { ...k.people }; delete people[d.id]; patch(k.path, { uids: k.uids.filter((u) => u !== d.id), people }); fill(); say('Removed. Files already shared from Drive stay shared until you unshare them there.') },
  uninvite: (d) => { const k = spaceOf(sheet.id); patch(k.path, { invites: k.invites.filter((m) => m !== d.id) }); fill() },
  copyinvite: () => { const k = spaceOf(sheet.id); copy(`You're invited to the "${k.name}" workspace on Gawaflow. Open ${location.origin + location.pathname} and choose Continue with Google, using the Gmail address I invited. Then tap Join.`, 'Invite message copied') },
  leavespace: (d, el) => { if (!twice(el, 'Tap again to leave')) return; const id = sheet.id; closeSheet(true); store.raw('spaces/' + id, { uids: firebase.firestore.FieldValue.arrayRemove(uid()), ['people.' + uid()]: firebase.firestore.FieldValue.delete() }).then(() => { go('projects'); say('You left the workspace') }).catch(() => say('That did not work. Check your connection and try again.')) },
  delspace: (d, el) => { if (!twice(el, 'Tap again to delete everything in it')) return; const id = sheet.id; closeSheet(true); if (X.timer?.sid === id) del(U() + 'private/timer'); dropSpace(id); go('projects'); say('Workspace deleted') },
  join: (d) => { store.raw('spaces/' + d.id, { uids: firebase.firestore.FieldValue.arrayUnion(uid()), invites: firebase.firestore.FieldValue.arrayRemove(email()), ['people.' + uid()]: { name: myName(), email: email() } }).then(() => { filter = d.id; go('projects'); say('You joined the workspace') }).catch(() => say('That did not work. The invite may have been cancelled.')) },
  decline: (d) => store.raw('spaces/' + d.id, { invites: firebase.firestore.FieldValue.arrayRemove(email()) }).catch(() => say('That did not work. Please try again.')),
  starter: (d) => { starters.has(d.v) ? starters.delete(d.v) : starters.add(d.v); draw() }, begin: () => { let n = Date.now(); [...starters].forEach((s) => { const id = newSpace(s); patch('spaces/' + id, { created: n++ }) }); go('projects'); draw() },
  client: (d) => openSheet({ type: 'client', path: d.id }), pay: (d) => { const c = DB.get(d.id), was = c.paid; patch(d.id, { paid: c.paid >= c.price ? 0 : c.price }); say(c.paid >= c.price ? 'Marked as unpaid' : 'Marked as paid', 'Undo', () => patch(d.id, { paid: was })) }, delclient: (d, el) => { if (!twice(el, 'Tap again to delete')) return; const p = sheet.path, c = DB.get(p); closeSheet(true); del(p); say('Client deleted', 'Undo', () => put(p, c)) },
  account: () => openSheet({ type: 'account', live: true }), claude: () => openSheet({ type: 'claude' }), install: () => openSheet({ type: 'install' }), doinstall: async () => { const i = installer; installer = null; closeSheet(true); await i.prompt() }, signin: () => { signIn() },
  signout: (d, el) => { if (pend && !twice(el, 'Some changes have not synced. Tap again to lose them')) return; signOut() },
  copy: (d) => copy($(d.v).value), connector: () => { const u = $('k-url').value.trim().replace(/\/+$/, ''); if (!/^https:\/\/[\w.-]+$/.test(u)) return say('Paste the worker address first. It starts with https://'); ls.set('gawaflow-worker', u); copy(u + '/' + $('k-key').value + '/mcp', 'Connector address copied. Paste it only into Claude.') },
  download: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'gawaflow', version: 1, saved: new Date().toISOString(), docs: Object.fromEntries(DB) }, null, 1)], { type: 'application/json' })); a.download = 'gawaflow-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) },
  moveyes: () => {
    const o = localData(), me = (u) => u === 'me' ? uid() : u;
    for (const [k, d] of Object.entries(o).sort((a, b) => a[0].split('/').length - b[0].split('/').length)) {
      const p = k.split('/');
      if (p[0] === 'spaces' && p.length === 2) put(k, { ...d, owner: uid(), uids: [uid()], people: { [uid()]: { name: myName(), email: email() } }, invites: [] });
      else if (p[0] === 'spaces') put(k, { ...d, ...('by' in d && { by: uid() }), ...('who' in d && { who: me(d.who) }), ...('uid' in d && { uid: uid() }) });
      else if (p[2] === 'clients') put(U() + 'clients/' + p[3], d);
    }
    ls.del(LKEY); closeSheet(true); say('Your work is now in your account');
  },
  wipe: async (d, el) => {
    const own = X.spaces.filter((s) => s.owner === uid()), shared = own.some((s) => s.uids.length > 1);
    if (!twice(el, shared ? 'Tap again. This also deletes your shared workspaces for your team' : 'Tap again to delete everything for good')) return;
    try { await user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider()) } catch (e) { return say(errs[e?.code] || 'Nothing was deleted. Confirm with the same Google account to delete it.') }
    try {
      for (const s of X.spaces.filter((k) => k.owner !== uid())) await fs.doc('spaces/' + s.id).update({ uids: firebase.firestore.FieldValue.arrayRemove(uid()), ['people.' + uid()]: firebase.firestore.FieldValue.delete() });
      for (const s of own) { for (const c of ['tasks', 'time', 'projects']) for (const x of (await fs.collection(`spaces/${s.id}/${c}`).get()).docs) await x.ref.delete(); await fs.doc('spaces/' + s.id).delete() }
      for (const c of ['clients', 'private']) for (const x of (await fs.collection(U() + c).get()).docs) await x.ref.delete();
      leaving = true; await user.delete(); await signOut();
    } catch { leaving = false; say('Not everything could be deleted. Check your connection and try again.') }
  }
};
const forms = {
  quick: () => { const e = $('quick'), v = e.value.trim(), p = cur(); if (!v || !p) return; quick = ''; e.value = ''; col = 'To do'; put(`spaces/${p.sid}/tasks/${newId()}`, { ...blank(), title: v, project: p.id, created: Date.now(), by: uid(), doneAt: 0 }) },
  task: saveTask,
  project: () => { const name = $('p-name').value.trim(); if (!name) return; if (sheet.path) { patch(sheet.path, { name, color: sheet.color }); return closeSheet(true) } const sid = $('p-space').value, id = newId(); put(`spaces/${sid}/projects/${id}`, { name, color: sheet.color, created: Date.now(), by: uid() }); closeSheet(true); A.open({ id: sid + '/' + id }) },
  newspace: () => { const n = $('n-name').value.trim(); if (!n) return; filter = newSpace(n); closeSheet(true); go('projects'); draw() },
  rename: () => { const n = $('r-name').value.trim(); if (!n) return; patch('spaces/' + sheet.id, { name: n }); fill(); say('Renamed') },
  invite: () => { const m = $('i-mail').value.trim().toLowerCase(), k = spaceOf(sheet.id); if (!m) return; if (k.invites.includes(m) || Object.values(k.people).some((p) => p.email === m)) return say('That person is already on the list.'); if (k.invites.length >= 50) return say('That is the most invites you can have open.'); patch(k.path, { invites: [...k.invites, m] }); fill(); say('Added. Now copy the invite message and send it to them.') },
  client: () => { const g = (k) => $('c-' + k).value.trim(), name = g('name'); if (!name) return; const n = (k) => Math.max(0, Math.round((+g(k) || 0) * 100) / 100), d = { name, contact: g('contact'), job: g('job'), project: g('project'), price: n('price'), paid: n('paid'), cur: g('cur'), due: g('due'), note: g('note') }; if (sheet.path) patch(sheet.path, d); else put(U() + 'clients/' + newId(), { ...d, created: Date.now() }); closeSheet(true); say('Client saved') },
  time: () => { const m = Math.round((+$('h-h').value || 0) * 60 + (+$('h-m').value || 0)), p = sheet.p; if (m < 1 || m > 1440) return say('Enter between 1 minute and 24 hours.'); put(`spaces/${p.sid}/time/${newId()}`, { task: $('h-task').value, project: p.id, uid: uid(), mins: m, day: $('h-day').value, at: Date.now() }); closeSheet(true); say('Added ' + hrs(m)) }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset, b) });
document.addEventListener('submit', (e) => { const f = e.target.dataset.f; if (f) { e.preventDefault(); forms[f]() } });
document.addEventListener('input', (e) => { if (e.target.id === 'quick') quick = e.target.value });
document.addEventListener('change', (e) => {
  const t = e.target; if (t.dataset.sub !== undefined) sheet.v.subs[+t.dataset.sub].done = t.checked;
  if (t.id === 't-where') { sheet.v = readTask(); const s = spaceOf(t.value.split('/')[0]); if (sheet.v.who && !s?.uids.includes(sheet.v.who)) sheet.v.who = uid(); const y = $('dlg').scrollTop; fill(); $('dlg').scrollTop = y; $('t-where').focus() }
  if (t.id === 'files') { const l = [...t.files]; t.value = ''; if (l.length) sendFiles(l) }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target.id === 's-new' || e.target.id === 'l-new')) { e.preventDefault(); A[e.target.id === 's-new' ? 'subadd' : 'linkadd']() } });
$('dlg').addEventListener('cancel', (e) => { e.preventDefault(); closeSheet() });
$('dlg').addEventListener('mousedown', (e) => { if (e.target === $('dlg')) closeSheet() });
/* drag between columns on a computer */
let held = null; const colAt = (e) => e.target.closest?.('[data-col]'), clear = () => document.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('[data-drag]'); if (!c) return; held = c.dataset.drag; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.effectAllowed = 'move' });
document.addEventListener('dragover', (e) => { const c = held && colAt(e); if (!c) return; e.preventDefault(); if (!c.classList.contains('over')) { clear(); c.classList.add('over') } });
document.addEventListener('drop', (e) => { const c = held && colAt(e); if (!c) return; e.preventDefault(); const p = held; held = null; if (DB.get(p) && DB.get(p).status !== c.dataset.col) A.move({ id: p, v: c.dataset.col }); else clear() });
document.addEventListener('dragend', () => { held = null; clear() });
addEventListener('hashchange', () => { if ($('dlg').open) closeSheet(true); draw(); scrollTo(0, 0) });
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e });
document.addEventListener('visibilitychange', () => { if (!document.hidden && X) draw() });

/* ---------- start ---------- */
(async () => {
  index(); draw();
  if (CAN) { try { user = await firebaseUp() } catch { say('Sign-in could not load. Check your connection, then reload.') } }
  store = user ? cloudStore() : localStore(); index(); draw();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
