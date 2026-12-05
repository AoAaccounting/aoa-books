'use strict';
/* AoA Books - user interface */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { info: null, file: null, accounts: [], byId: {}, byName: {}, taxcodes: [], settings: {}, route: 'home', params: {} };
const BS_TYPES = ['Bank', 'Current Asset', 'Inventory', 'Fixed Asset', 'Accumulated Amortization', 'Long-term Asset', 'Transfer', 'Credit Card', 'Current Liability', 'HST Control', 'Payroll Liability', 'Shareholder Loan', 'Long-term Liability', 'Equity', 'Retained Earnings', 'Dividends'];
const DEBIT_TYPES = ['Bank', 'Current Asset', 'Inventory', 'Fixed Asset', 'Accumulated Amortization', 'Long-term Asset', 'Transfer'];
const isBS = t => BS_TYPES.includes(t);

// ---------- formatting ----------
function fmt(c, blankZero) {
  if (c === null || c === undefined || c === '') return '';
  if (blankZero && !c) return '';
  const n = Math.abs(c) / 100;
  const s = n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return c < 0 ? '-' + s : s;
}
function fmtP(c) { if (!c) return '-'; const s = fmt(Math.abs(c)); return c < 0 ? `(${s})` : s; }
function money(c, blankZero) { const s = fmt(c, blankZero); return c < 0 ? `<span class="neg">${s}</span>` : s; }
function parseMoney(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim(); if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[$,\s]/g, '');
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  if (/^[\d.+\-*/() ]+$/.test(s) && /[+*/]/.test(s)) { try { const r = Function(`"use strict";return (${s})`)(); if (Number.isFinite(r)) s = String(r); } catch { return null; } }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const c = Math.round(parseFloat(s) * 100);
  return neg ? -c : c;
}
const today = () => new Date().toISOString().slice(0, 10);
function addDays(s, n) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function addMonths(s, n) { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(d, last)); return t.toISOString().slice(0, 10); }
function niceDate(s) { if (!s) return ''; const d = new Date(s + 'T00:00:00Z'); return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }); }

// ---------- plumbing ----------
function toast(msg, err) {
  const d = document.createElement('div'); d.textContent = msg; if (err) d.className = 'err';
  $('#toast').appendChild(d); setTimeout(() => d.remove(), err ? 9000 : 3500);
}
async function run(fn) {
  try { return await fn(); }
  catch (e) { console.error(e); toast(e.message || String(e), true); return undefined; }
}
const db = (m, ...a) => api.db(m, ...a);
async function loadCache() {
  S.accounts = await db('accounts');
  S.byId = Object.fromEntries(S.accounts.map(a => [a.id, a]));
  S.byName = Object.fromEntries(S.accounts.map(a => [a.name.toLowerCase(), a]));
  S.taxcodes = await db('taxcodes');
  S.settings = await db('settings');
  const last = await db('searchTxns', { limit: 1 });
  S.latest = last.length ? last[0].date : null;
  let dl = $('#dl-acct');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'dl-acct'; document.body.appendChild(dl); }
  dl.innerHTML = S.accounts.filter(a => a.active).map(a => `<option value="${esc(a.name)}">${esc(a.type)}${a.gifi ? ' · ' + a.gifi : ''}</option>`).join('');
}
const acctByName = n => S.byName[String(n || '').trim().toLowerCase()];
function acctInput(name, value, extra = '') { return `<input class="acct" autocomplete="off" spellcheck="false" name="${name}" value="${esc(value || '')}" placeholder="Type to search accounts" ${extra}>`; }

// ---------- searchable account picker (scrolls; replaces the browser's datalist) ----------
let PICK = null, PICK_SILENT = false;
function pickerList(q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return S.accounts.filter(a => a.active && words.every(w => `${a.name} ${a.type} ${a.gifi || ''}`.toLowerCase().includes(w)));
}
function openPicker(input) {
  closePicker();
  const box = document.createElement('div'); box.className = 'picker';
  document.body.appendChild(box);
  PICK = { input, box, idx: 0, list: [] };
  box.addEventListener('mousedown', e => { e.preventDefault(); const o = e.target.closest('[data-i]'); if (o) choosePick(Number(o.dataset.i)); });
  renderPicker(true);
}
function renderPicker(showAll) {
  if (!PICK) return;
  const { input, box } = PICK;
  const exact = acctByName(input.value);
  PICK.list = pickerList(showAll || exact ? '' : input.value);
  if (exact && showAll) PICK.idx = Math.max(0, PICK.list.indexOf(exact));
  box.innerHTML = PICK.list.map((a, i) => `<div class="opt ${i === PICK.idx ? 'on' : ''}" data-i="${i}"><b>${esc(a.name)}</b><span>${esc(a.type)}${a.gifi ? ' · ' + a.gifi : ''}</span></div>`).join('') || '<div class="none">No account matches. Add one in the Chart of accounts.</div>';
  const r = input.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
  const h = Math.min(360, Math.max(below, above));
  box.style.maxHeight = h + 'px';
  box.style.width = Math.max(r.width, 430) + 'px';
  box.style.left = Math.min(r.left, window.innerWidth - Math.max(r.width, 430) - 8) + 'px';
  if (below >= 200 || below >= above) { box.style.top = (r.bottom + 2) + 'px'; box.style.bottom = ''; }
  else { box.style.top = ''; box.style.bottom = (window.innerHeight - r.top + 2) + 'px'; }
  const on = box.querySelector('.opt.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function choosePick(i) {
  if (!PICK) return;
  const a = PICK.list[i]; if (!a) return;
  const inp = PICK.input;
  inp.value = a.name;
  closePicker();
  PICK_SILENT = true;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  PICK_SILENT = false;
}
function closePicker() { if (PICK) { PICK.box.remove(); PICK = null; } }
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input.acct')) { openPicker(e.target); setTimeout(() => e.target.select(), 0); } });
document.addEventListener('focusout', e => { if (PICK && e.target === PICK.input) setTimeout(() => { if (PICK && document.activeElement !== PICK.input) closePicker(); }, 120); });
document.addEventListener('input', e => {
  if (PICK_SILENT || !e.target.matches || !e.target.matches('input.acct')) return;
  if (!PICK || PICK.input !== e.target) openPicker(e.target);
  PICK.idx = 0; renderPicker(false);
}, true);
document.addEventListener('keydown', e => {
  if (!PICK || e.target !== PICK.input) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); PICK.idx = Math.min(PICK.idx + 1, PICK.list.length - 1); renderPicker(false); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); PICK.idx = Math.max(PICK.idx - 1, 0); renderPicker(false); }
  else if (e.key === 'Enter') { if (PICK.list.length) { e.preventDefault(); choosePick(PICK.idx); } }
  else if (e.key === 'Escape') { e.stopPropagation(); closePicker(); }
  else if (e.key === 'Tab') { if (PICK.input.value && !acctByName(PICK.input.value) && PICK.list.length) choosePick(PICK.idx); else closePicker(); }
}, true);
document.addEventListener('scroll', e => { if (PICK && !PICK.box.contains(e.target)) renderPicker(false); }, true);
window.addEventListener('resize', closePicker);
function taxSelect(name, value, extra = '') { return `<select name="${name}" ${extra}>${S.taxcodes.map(t => `<option value="${t.code}" ${t.code === value ? 'selected' : ''} title="${esc(t.descr)}">${t.code}</option>`).join('')}</select>`; }
function acctSelect(name, value, filter = () => true, extra = '', blank) {
  return `<select name="${name}" ${extra}>${blank ? `<option value="">${blank}</option>` : ''}${S.accounts.filter(a => (a.active || a.id === Number(value)) && filter(a)).map(a => `<option value="${a.id}" ${a.id === Number(value) ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`;
}
function fy(date) {
  const start = S.settings.fy_start || `${new Date().getFullYear()}-01-01`;
  const [, m, d] = start.split('-');
  const y = Number(date.slice(0, 4));
  let s = `${y}-${m}-${d}`; if (s > date) s = `${y - 1}-${m}-${d}`;
  return { start: s, end: addDays(addMonths(s, 12), -1) };
}
// the date screens default to: inside the working year chosen on Years (prior years' books), else the latest entry
function workDate() {
  const w = S.settings && S.settings.work_fy;
  const base = S.lastDate || S.latest || today();
  if (!w) return base;
  const y = fy(w); const t = today();
  if (base >= y.start && base <= y.end) return base;
  return t >= y.start && t <= y.end ? t : y.end;
}

// ---------- modal ----------
// long client windows: a sticky row of section links at the top
function jumpBar(modalEl) {
  const body = modalEl && modalEl.querySelector('.mbody'); if (!body || body.querySelector('.jump')) return;
  const heads = [...body.querySelectorAll('.card > h3, .card > .row > h3, details.card > summary b')].filter(h => h.innerText.trim());
  if (heads.length < 4) return;
  const bar = document.createElement('div'); bar.className = 'jump';
  heads.forEach((h, i) => { const card = h.closest('.card'); const a = document.createElement('a'); a.textContent = h.innerText.replace(/\s*\(.*$/, '').replace(/ – .*$/, '').slice(0, 28); a.onclick = () => { if (card.tagName === 'DETAILS') card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; bar.appendChild(a); });
  body.insertBefore(bar, body.firstChild);
}
function modal(title, html, cls = '') {
  const bg = document.createElement('div'); bg.className = 'mbg';
  bg.innerHTML = `<div class="modal ${cls}"><h2><span>${title}</span><button class="x" data-x>&times;</button></h2><div class="mbody">${html}</div></div>`;
  $('#modal-root').appendChild(bg);
  const close = () => bg.remove();
  bg.querySelector('[data-x]').onclick = close;
  bg.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  const first = bg.querySelector('input,select,textarea'); if (first) setTimeout(() => first.focus(), 30);
  return { el: bg.querySelector('.modal'), close };
}
function confirmBox(text, okLabel = 'OK', danger) {
  return new Promise(res => {
    const m = modal('Please confirm', `<p style="white-space:pre-wrap">${esc(text)}</p><div class="foot"><span></span><div class="row"><button class="btn" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button></div></div>`, 'narrow');
    m.el.querySelector('[data-no]').onclick = () => { m.close(); res(false); };
    m.el.querySelector('[data-ok]').onclick = () => { m.close(); res(true); };
    m.el.querySelector('[data-x]').onclick = () => { m.close(); res(false); };
  });
}

// ---------- shell ----------
const NAV = [
  ['', [['home', 'Home'], ['review', 'Bank feeds / For Review'], ['register', 'Registers']]],
  ['Enter', [['txn:Expense', 'Expense / cheque'], ['txn:Deposit', 'Deposit / sale'], ['txn:Transfer', 'Transfer'], ['txn:Personal', 'Paid personally'], ['txn:Journal', 'Journal entry'], ['findtx', 'Find transactions']]],
  ['Month & year end', [['reconcile', 'Reconcile'], ['fixed', 'Fixed assets & CCA'], ['reports', 'Reports'], ['yearend', 'Year-end review'], ['years', 'Years & filed returns']]],
  ['Setup', [['coa', 'Chart of accounts'], ['rules', 'Vendor rules'], ['opening', 'Opening balances'], ['quickbooks', 'Import from QuickBooks'], ['settings', 'Company settings']]]
];
function renderShell() {
  const open = S.file && S.file.open;
  $('#logo').src = S.info.logo || ''; if (!S.info.logo) $('#logo').removeAttribute('src');
  const navItems = ([g, items]) => (g ? `<div class="grp">${g}</div>` : '') + items.map(([r, l]) => `<a data-r="${r}" class="${S.route === r || (S.route === 'txn' && r === 'txn:' + S.params.type) ? 'on' : ''}">${l}${r === 'review' && S.reviewCount ? `<span class="badge">${S.reviewCount}</span>` : ''}</a>`).join('');
  const top = [['', [['week', 'This week'], ['find', 'Find a client'], ['todo', 'To-do']]]];
  let navHtml;
  const booksMode = open && S.mode !== 'firm';
  // with a company open: a two-way switch at the top – all firm work, or this company – without closing anything
  const sw = open ? `<div class="modesw"><a data-mode="firm" class="${booksMode ? '' : 'on'}">All work</a><a data-mode="books" class="${booksMode ? 'on' : ''}" title="${esc(S.settings.name || '')}">${esc((S.settings.name || 'Company').slice(0, 22))}</a></div>` : '';
  if (booksMode) {
    // inside a company file: the firm-wide shortcuts on top, then this corporation's own work, then its books, then Exit company
    const bc = S.bookClient;
    const badge = t => t ? `<span class="badge soft">${esc(t)}</span>` : '';
    const client = bc && bc.corp ? `<div class="grp">This client</div>
      <a data-bc="corp">Corporation file</a>
      <a data-bc="t2">T2 return${badge(bc.t2 ? (bc.t2.done ? bc.t2.year + ' filed' : 'due ' + shortDate(bc.t2.due)) : '')}</a>
      <a data-bc="hst">GST/HST${badge(bc.hst ? (bc.hst.overdue ? bc.hst.overdue + ' overdue' : bc.hst.next ? 'due ' + shortDate(bc.hst.next) : '') : 'not tracked')}</a>
      <a data-bc="payroll">Payroll${badge(bc.payroll ? (bc.payroll.overdue ? bc.payroll.overdue + ' overdue' : bc.payroll.next ? 'due ' + shortDate(bc.payroll.next) : '') : 'not tracked')}</a>
      <a data-bc="deadlines">Other deadlines${badge(bc.deadline ? 'due ' + shortDate(bc.deadline) : '')}</a>
      <a data-bc="mail">Email the client</a>`
      : `<div class="grp">This client</div><a data-bc="link">Link to a corporation…</a>`;
    const wins = ''; // the "Open windows" list was removed (Jasmeet, Dec 4: confusing); screens still keep half-done work when you come back
    navHtml = wins + top.map(navItems).join('') + client + `<div class="grp" style="margin-top:14px">Books · ${esc(S.settings.name || '')}</div>` + NAV.map(navItems).join('')
      + `<a data-bc="exit" style="margin-top:14px;border-top:1px solid rgba(255,255,255,.15);padding-top:10px">⟵ Exit company</a>`;
  } else {
    navHtml = (open ? `<div class="grp">Open company</div><a data-mode="books">${esc(S.settings.name || 'Company')} – back to the books${S.tabs.length ? ` <span class="badge soft">${S.tabs.length} open</span>` : ''}</a>` : '') + [...top, ['Returns', [['t1', 'T1 returns'], ['t2jobs', 'T2 jobs'], ['corps', 'Corporations'], ['clients', 'All returns (tracker)'], ['cra', 'CRA authorizations']]], ['Money', [['invoices', 'Invoices'], ['payments', 'Payments received']]], ['Deadlines', [['hst', 'GST/HST'], ['payroll', 'Payroll'], ['deadlines', 'Other deadlines']]], ['Talk to clients', [['outreach', 'Client emails'], ['engage', 'Engagement letters']]], ['Setup', [['buildfiles', 'Build company files'], ['glink', 'Connections & settings']]]].map(navItems).join('')
      + (open ? '' : `<div class="grp">Books (T2 bookkeeping)</div><a data-r="welcome" class="${S.route === 'welcome' ? 'on' : ''}">Open a company file</a>`);
  }
  $('#nav').innerHTML = sw + navHtml;
  $$('#nav [data-mode]').forEach(a => a.onclick = () => setMode(a.dataset.mode));
  $$('#nav a[data-bc]').forEach(a => a.onclick = () => run(() => bookClientGo(a.dataset.bc)));
  $$('#nav a[data-tab]').forEach(a => a.onclick = e => { if (e.target.dataset.tabx) { e.stopPropagation(); closeTab(e.target.dataset.tabx); } else switchTab(a.dataset.tab); });
  $$('#nav a[data-r]').forEach(a => a.onclick = () => { const [r, t] = a.dataset.r.split(':'); go(r, t ? { type: t } : {}); });
  $('#sidefoot').innerHTML = `${esc(S.info.me.user)} on ${esc(S.info.me.machine)}<br>Version ${esc(S.info.version)}`;
  if (open) {
    const lock = S.file.readOnly ? `<span class="pill ro" title="Another PC has this file open">Read-only${S.file.lock ? ' · open on ' + esc(S.file.lock.machine) + ' (' + esc(S.file.lock.user) + ')' : ''}</span>`
      : `<span class="pill ok" title="Other PCs can only open it read-only while you have it">Editing · locked to this PC</span>`;
    $('#top').innerHTML = `<span class="co">${esc(S.settings.name)}</span><span class="muted small">${S.settings.bn ? 'BN ' + esc(S.settings.bn) + ' · ' : ''}FY starts ${esc(S.settings.fy_start)}</span><a class="pill" id="wyear" title="Change the year you work in, see filed returns, start a new year" style="cursor:pointer">Year ${esc(fy(workDate()).start.slice(0, 4) === fy(workDate()).end.slice(0, 4) ? fy(workDate()).end.slice(0, 4) : fy(workDate()).start.slice(0, 4) + '–' + fy(workDate()).end.slice(2, 4))}${S.settings.closed_through ? ` · closed to ${esc(S.settings.closed_through)}` : ''}</a><span class="sp"></span>${lock}
      ${S.file.readOnly ? '<button class="btn sm" id="tryedit">Try to edit</button>' : ''}<button class="btn sm" id="newwin" title="Open another company – or this one read-only – side by side">New window</button><button class="btn sm" id="closeco">Exit company</button>`;
    $('#closeco').onclick = closeCompany;
    if ($('#wyear')) $('#wyear').onclick = () => go('years');
    $('#newwin').onclick = () => run(async () => { await api.call('win:new'); toast('Opening a new AoA Books window – choose the company there. The same company opens read-only in the second window.'); });
    if ($('#tryedit')) $('#tryedit').onclick = () => run(async () => { const r = await api.call('file:reopenEdit'); await afterOpen(r); });
  } else $('#top').innerHTML = '<span class="co">AoA Books</span>';
  if (TRACKER_ROUTES.includes(S.route) && S.tracker && S.tracker.open) {
    const t = S.tracker;
    $('#top').innerHTML = `<span class="co">Clients &amp; returns</span><span class="muted small">${esc(t.path || '')}</span><span class="sp"></span>${t.readOnly ? `<span class="pill ro">Tracker read-only · open on ${esc(t.lock ? t.lock.machine : 'another PC')}</span>` : '<span class="pill ok">Tracker · editing on this PC</span>'}${open ? `<button class="btn sm" id="tobooks">Books: ${esc(S.settings.name)}</button>` : ''}`;
    if ($('#tobooks')) $('#tobooks').onclick = () => setMode('books');
  }
}
async function refreshBadge() {
  if (!S.file || !S.file.open) return;
  const f = await db('feedAccounts');
  S.reviewCount = f.reduce((s, a) => s + (a.review || 0), 0);
}
// While a company file is open, every screen you visit stays open as an "Open window" (like QuickBooks):
// listed on the left, one click switches back, × closes it. Screens are kept as they were; lists and reports refresh when you come back.
S.tabs = [];
const KEEP = ['reconcile', 'opening', 'quickbooks', 'settings']; // half-done work: never re-drawn on switch
function tabKey(route, params) { const sub = params.report || params.type || params.account || params.account_id || params.corp || ''; return route + (sub ? ':' + sub : ''); }
function tabTitle(route, params) {
  if (route === 'reports') { const r = (typeof REPORTS !== 'undefined' ? REPORTS : []).find(x => x[0] === (params.report || 'pl')); return r ? r[1] : 'Reports'; }
  if (route === 'register' && params.account) { const a = S.byId && S.byId[params.account]; return 'Register' + (a ? ' – ' + a.name : ''); }
  if (route === 'reconcile' && params.account) { const a = S.byId && S.byId[params.account]; return 'Reconcile' + (a ? ' – ' + a.name : ''); }
  const all = NAV.flatMap(g => g[1]).concat([['week', 'This week'], ['find', 'Find a client'], ['todo', 'To-do'], ['t1', 'T1 returns'], ['t2jobs', 'T2 jobs'], ['corps', 'Corporations'], ['clients', 'All returns'], ['invoices', 'Invoices'], ['payments', 'Payments received'], ['hst', 'GST/HST (tracker)'], ['payroll', 'Payroll (tracker)'], ['deadlines', 'Other deadlines'], ['outreach', 'Client emails'], ['engage', 'Engagement letters'], ['glink', 'Connections & settings'], ['buildfiles', 'Build company files'], ['years', 'Years & filed returns']]);
  const hit = all.find(([r]) => r === route); return hit ? hit[1] : route;
}
async function go(route, params = {}) {
  S.route = route; S.params = params;
  if (S.file && S.file.open) { await run(loadCache); await run(refreshBadge); }
  if (TRACKER_ROUTES.includes(route)) { const t = await run(() => api.call('trk:info')); if (t) S.tracker = t; }
  if (S.file && S.file.open && !S.bookClient) { try { S.bookClient = await api.call('books:client'); } catch (_) { S.bookClient = {}; } }
  if (S.file && S.file.open && !TRACKER_ROUTES.includes(route) && route !== 'welcome') S.mode = 'books'; // a books screen always shows the company menu
  const tabbed = S.file && S.file.open && route !== 'welcome' && S.mode !== 'firm';
  if (!(S.file && S.file.open) && S.tabs.length) S.tabs = [];
  let tab = null;
  if (tabbed) {
    const key = tabKey(route, params);
    tab = S.tabs.find(t => t.key === key);
    if (!tab) { tab = { key, route, params, title: tabTitle(route, params), holder: null }; S.tabs.push(tab); if (S.tabs.length > 14) { const drop = S.tabs.find(t => t !== tab); S.tabs.splice(S.tabs.indexOf(drop), 1); if (drop.holder) drop.holder.remove(); } }
    tab.params = params; tab.title = tabTitle(route, params); S.activeTab = key;
  }
  renderShell();
  const main = $('#main');
  const fn = SCREENS[route];
  if (!tabbed) {
    [...main.children].forEach(c => { if (c.dataset.tab) c.style.display = 'none'; else c.remove(); }); main.scrollTop = 0;
    const holder = document.createElement('div'); main.appendChild(holder);
    await run(() => fn(holder, params));
    addExportButton(holder, route); autoColFilters(holder, route);
    return;
  }
  // tabbed: one holder per open window, the others hidden
  [...main.children].forEach(c => { if (!c.dataset.tab) c.remove(); else c.style.display = 'none'; });
  if (!main.querySelector('.banner.ro') && S.file.readOnly) main.insertAdjacentHTML('afterbegin', `<div class="banner ro">Read-only: this company file is open for editing on ${esc(S.file.lock ? S.file.lock.machine + ' (' + S.file.lock.user + ')' : 'another PC')}. You can view and run reports. It refreshes automatically when they save.</div>`);
  if (!tab.holder) { tab.holder = document.createElement('div'); tab.holder.dataset.tab = tab.key; main.appendChild(tab.holder); }
  tab.holder.style.display = '';
  if (tab.fresh && KEEP.includes(route)) { main.scrollTop = tab.scroll || 0; return; }
  tab.holder.innerHTML = '';
  await run(() => fn(tab.holder, params));
  addExportButton(tab.holder, route); autoColFilters(tab.holder, route);
  tab.fresh = true;
  main.scrollTop = 0;
}
function setMode(m) {
  if (m === 'firm') { S.mode = 'firm'; return go('week'); }
  S.mode = 'books';
  const t = S.tabs.find(x => x.key === S.activeTab) || S.tabs[S.tabs.length - 1];
  return t ? switchTab(t.key) : go('home');
}
function switchTab(key) {
  const t = S.tabs.find(x => x.key === key); if (!t) return;
  const cur = S.tabs.find(x => x.key === S.activeTab); if (cur) cur.scroll = $('#main').scrollTop;
  go(t.route, t.params);
}
function closeTab(key) {
  const i = S.tabs.findIndex(x => x.key === key); if (i < 0) return;
  const [t] = S.tabs.splice(i, 1); if (t.holder) t.holder.remove();
  if (S.activeTab === key) { const n = S.tabs[Math.max(0, i - 1)]; if (n) switchTab(n.key); else go('home'); } else renderShell();
}
// "Export to Excel" on every list screen: the table as shown (with the current filters)
const EXPORT_NAMES = { t1: 'T1 returns', t2jobs: 'T2 jobs', clients: 'Clients tracker', corps: 'Corporations', hst: 'GST-HST', payroll: 'Payroll', deadlines: 'Other deadlines', todo: 'To-do', payments: 'Payments received', invoices: 'Invoices', outreach: 'Client email list', week: 'This week' };
function tableRows(tb) {
  const cell = c => { const sel = c.querySelector('select'); if (sel) return sel.value; const inp = c.querySelector('input:not([type=checkbox])'); if (inp && !c.innerText.trim()) return inp.value; const cb = c.querySelector('input[type=checkbox]'); if (cb && !c.innerText.trim()) return cb.checked ? 'Yes' : ''; return c.innerText.replace(/\s*\n\s*/g, ' – ').trim(); };
  return [...tb.querySelectorAll('tr')].filter(tr => tr.style.display !== 'none').map(tr => [...tr.children].map(c => c.dataset && c.dataset.label ? c.dataset.label : cell(c))).filter(r => r.some(x => x));
}
function addExportButton(holder, route) {
  if (!EXPORT_NAMES[route]) return;
  const tables = [...holder.querySelectorAll('table.t')].filter(t => t.querySelectorAll('tr').length > 1);
  if (!tables.length || holder.querySelector('[data-export]')) return;
  const h1 = holder.querySelector('h1'); if (!h1) return;
  const b = document.createElement('button'); b.className = 'btn sm'; b.dataset.export = '1'; b.textContent = 'Export to Excel'; b.style.marginLeft = '10px'; b.style.verticalAlign = 'middle';
  h1.appendChild(b);
  b.onclick = () => run(async () => {
    const sheets = tables.map((t, i) => ({ name: (t.closest('.card') && t.closest('.card').querySelector('h3') ? t.closest('.card').querySelector('h3').innerText : EXPORT_NAMES[route] + (i ? ' ' + (i + 1) : '')).replace(/[\\/?*\[\]:]/g, '').slice(0, 31), rows: tableRows(t) }));
    const f = await api.call('list:xlsx', { name: EXPORT_NAMES[route], sheets });
    if (f) toast('Saved ' + f.split(/[\\/]/).pop());
  });
}

// ---------- open / close ----------
async function afterOpen(r) {
  if (!r) return;
  if (r.status === 'locked') {
    const l = r.lock || {};
    const who = `${l.user || '?'} on ${l.machine || '?'}`;
    const html = `<p>This company file is open on <b>${esc(who)}</b>${l.opened ? ' since ' + new Date(l.opened).toLocaleString() : ''}.</p>
      ${r.stale ? `<p class="hint">That PC hasn't checked in for ${r.minutes} minutes - it may have crashed, gone to sleep or lost internet. Only take over if you're sure nobody is working in it there.</p>` : '<p class="muted">To protect the books, only one PC can edit at a time. You can open it read-only to look at it and run reports.</p>'}
      <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn" data-ro>Open read-only</button>${r.stale ? '<button class="btn danger" data-take>Take over editing</button>' : ''}</div></div>`;
    const m = modal('Company file in use', html, 'narrow');
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-ro]').onclick = () => run(async () => { m.close(); await afterOpen(await api.call('file:open', S.pendingPath || r.path || S.lastTried, 'readonly')); });
    if (r.stale) m.el.querySelector('[data-take]').onclick = () => run(async () => { m.close(); await afterOpen(await api.call('file:open', S.lastTried, 'takeover')); });
    return;
  }
  S.file = await api.call('file:info');
  await loadCache();
  go('home');
}
async function openCompany(p) {
  S.lastTried = p;
  const r = await run(() => api.call('file:open', p || null));
  if (r && r.status === 'locked' && !p) S.lastTried = r.path;
  if (r && r.path) S.lastTried = r.path;
  await afterOpen(r);
}
async function closeCompany() {
  await run(() => api.call('file:close'));
  S.file = { open: false }; S.info = await api.call('app:info'); S.bookClient = null; S.tabs.forEach(t => t.holder && t.holder.remove()); S.tabs = []; S.mode = null;
  const back = S.returnTo; S.returnTo = null;
  if (back && back.job) { await go('t2jobs'); openT2Job(back.job); } else if (back && back.corp) { await go('corps'); openCorp(back.corp); } else go('week');
}
// "This client" links while a company file is open
async function bookClientGo(what) {
  const bc = S.bookClient || {};
  if (what === 'exit') return closeCompany();
  if (what === 'link') {
    const L = await tc('corpList', {});
    const m = modal('Which corporation is this company file?', `<label class="f">Corporation<select name="c">${L.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Link</button></div></div>`, 'narrow');
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => { await api.call('books:link', Number(m.el.querySelector('[name=c]').value)); m.close(); S.bookClient = await api.call('books:client'); renderShell(); });
    return;
  }
  if (!bc.corp) return;
  if (what === 'corp') return openCorp(bc.corp.id);
  if (what === 't2') return bc.t2 ? openT2Job(bc.t2.id) : openCorp(bc.corp.id);
  if (what === 'mail') { const c = await tc('corpGet', bc.corp.id); return emailBox('CORP', bc.corp.id, c, c.email || ''); }
  return go(what, { text: bc.corp.name, view: 'all' });
}

const SCREENS = {};
// ================= WELCOME =================
SCREENS.welcome = async (el) => {
  el.innerHTML = `<div class="welcome">
    <div class="hero">${S.info.logo ? `<img src="${S.info.logo}">` : ''}<h1>AoA Books</h1><div style="opacity:.85">Year-end bookkeeping for AoA Accounting clients - one company file per corporation, saved in OneDrive.</div>
      <div class="row" style="margin-top:18px"><button class="btn primary" id="new">New company</button><button class="btn" id="open">Open company file…</button><button class="btn" id="newwin2" title="Two companies side by side">Open in a new window</button></div></div>
    <div class="card"><h2>Recent company files</h2><div class="recent">${S.info.recent.length ? S.info.recent.map(f => `<a data-f="${esc(f)}"><b>${esc(f.split(/[\\/]/).pop().replace(/\.aoabooks$/, ''))}</b><br><span class="muted small">${esc(f)}</span></a>`).join('') : '<div class="muted">None yet.</div>'}</div></div>
    ${!S.info.logo ? `<div class="hint">The AoA logo wasn't found at OneDrive › AOA Office Work › Logo. Once a company is open, pick it in Company settings.</div>` : ''}
  </div>`;
  $('#new', el).onclick = newCompany;
  $('#open', el).onclick = () => openCompany();
  if ($('#newwin2', el)) $('#newwin2', el).onclick = () => run(() => api.call('win:new'));
  $$('.recent a[data-f]', el).forEach(a => a.onclick = () => openCompany(a.dataset.f));
};
function newCompany() {
  const y = new Date().getFullYear() - 1;
  const m = modal('New company', `
    <div class="grid g2">
      <label class="f">Corporation name<input name="name" placeholder="e.g. 12345678 Canada Inc."></label>
      <label class="f">Business number (BN)<input name="bn"></label>
      <label class="f">Fiscal year start (first day of a fiscal year)<input name="fyStart" type="date" value="${y}-01-01"></label>
      <label class="f">Province<select name="province">${['ON', 'BC', 'AB', 'SK', 'MB', 'QC', 'NS', 'NB', 'NL', 'PE', 'YT', 'NT', 'NU'].map(p => `<option>${p}</option>`).join('')}</select></label>
      <label class="f">HST filing frequency<select name="hstFreq"><option>Quarterly</option><option>Monthly</option><option>Annual</option></select></label>
      <label class="f">Bookkeeping by<input name="bookkeeper" value="${esc(S.info.me.user)}"></label>
    </div>
    <p class="muted small">It starts with the AoA chart of accounts (GIFI-mapped), the HST codes and the ${'~1,000'} AoA vendor rules. You choose where to save it next - save it in the client's OneDrive folder.</p>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-ok>Create and save…</button></div></div>`, 'narrow');
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-ok]').onclick = () => run(async () => {
    const v = Object.fromEntries($$('input,select', m.el).map(i => [i.name, i.value]));
    if (!v.name.trim()) return toast('Enter the corporation name.', true);
    const r = await api.call('file:new', v);
    if (!r) return;
    m.close(); await afterOpen(r);
    go('opening');
    toast('Company created. Enter last year\'s closing balances next (or skip if it is a new corporation).');
  });
}

// ================= HOME =================
SCREENS.home = async (el) => {
  const d = await db('dashboard');
  const flags = (await db('reviewFlags', d.fy.end)).flags;
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:12px"><h1>${esc(d.settings.name)}</h1>
      <div class="row"><button class="btn primary" data-go="review">Import / review statements</button><button class="btn" data-go="reports">Reports</button></div></div>
    <div class="grid g4">
      <div class="card kpi"><div class="l">Fiscal year</div><div class="v" style="font-size:16px">${niceDate(d.fy.start)} – ${niceDate(d.fy.end)}</div></div>
      <div class="card kpi"><div class="l">Revenue (FY)</div><div class="v">${fmt(d.pl.revenue)}</div></div>
      <div class="card kpi"><div class="l">Expenses incl. cost of sales (FY)</div><div class="v">${fmt(d.pl.expenses)}</div></div>
      <div class="card kpi"><div class="l">Net income (FY)</div><div class="v ${d.pl.net < 0 ? 'neg' : ''}">${fmt(d.pl.net)}</div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>Bank & card accounts</h2>
        <table class="t"><tr><th>Account</th><th class="n">Book balance</th><th class="n">For review</th><th class="n">Added</th><th></th></tr>
        ${d.feeds.map(f => `<tr><td>${esc(f.name)} <span class="muted small">${esc(f.type)}</span></td><td class="n">${money(f.type === 'Credit Card' || !DEBIT_TYPES.includes(f.type) ? -f.book_balance : f.book_balance)}</td><td class="n">${f.review ? `<b>${f.review}</b>` : 0}</td><td class="n">${f.posted || 0}</td><td><button class="btn sm" data-rv="${f.id}">Open</button></td></tr>`).join('')}
        </table><p class="muted small">Credit cards and liabilities show the amount owing as a positive number.</p></div>
      <div class="card"><h2>Year-end review (FY ${d.fy.end.slice(0, 4)})</h2>
        ${flags.length ? flags.slice(0, 10).map(f => `<div class="flag"><span class="dot ${f.level}"></span><div><b>${esc(f.text)}</b>${f.detail ? `<div class="muted small">${esc(f.detail)}</div>` : ''}</div></div>`).join('') : '<div class="muted">No issues found.</div>'}
        <div style="margin-top:10px"><button class="btn sm" data-go="yearend">Open year-end review</button></div></div>
    </div>
    <div class="card"><h2>Company</h2><div class="grid g4 small">
      <div><span class="muted">Business number</span><br>${esc(d.settings.bn) || '-'}</div><div><span class="muted">HST</span><br>${esc(d.settings.hst_freq)}, ${esc(d.settings.province)}</div>
      <div><span class="muted">Books closed through</span><br>${esc(d.settings.closed_through) || 'Not closed'}</div><div><span class="muted">Transactions</span><br>${d.txnCount}</div></div>
      <div class="muted small" style="margin-top:8px">${esc(S.file.path)}</div></div>`;
  $$('[data-go]', el).forEach(b => b.onclick = () => go(b.dataset.go));
  $$('[data-rv]', el).forEach(b => b.onclick = () => go('review', { account: Number(b.dataset.rv) }));
};

// ================= BANK FEEDS / FOR REVIEW =================
SCREENS.review = async (el, p) => {
  const accts = await db('feedAccounts');
  const acc = p.account || (accts.find(a => a.review) || accts[0] || {}).id;
  const status = p.status || 'review';
  if (!acc) { el.innerHTML = '<div class="empty">Add a bank or credit card account in the Chart of accounts first.</div>'; return; }
  const items = await db('feedItems', acc, status);
  const account = S.byId[acc];
  const ro = S.file.readOnly;
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Bank feeds</h1>
      <div class="row"><button class="btn primary" id="imp" ${ro ? 'disabled' : ''}>Import statement…</button><button class="btn" id="hist">Import history</button><button class="btn" id="newacct">+ Bank / card account</button></div></div>
    <div class="tabs">${accts.map(a => `<div class="tab ${a.id === acc ? 'on' : ''}" data-a="${a.id}">${esc(a.name)}<small>${a.review || 0} to review</small></div>`).join('')}</div>
    <div class="row" style="margin-bottom:10px">
      <div class="tabs" style="margin:0">${[['review', 'For review'], ['posted', 'Added'], ['excluded', 'Excluded']].map(([k, l]) => `<div class="tab ${status === k ? 'on' : ''}" data-s="${k}">${l}</div>`).join('')}</div>
      <span class="sp" style="flex:1"></span>
      <input id="filter" placeholder="Filter description or amount" style="width:240px">
      ${status === 'review' ? `<button class="btn" id="selall" title="Tick every line that has an account filled in (from a rule or chosen by you)">Select all with an account</button><button class="btn primary" id="addsel" ${ro ? 'disabled' : ''}>Add selected</button><button class="btn" id="exsel" ${ro ? 'disabled' : ''}>Exclude selected</button>` : status === 'posted' ? `<button class="btn" id="undosel" ${ro ? 'disabled' : ''}>Undo selected</button>` : `<button class="btn" id="undosel" ${ro ? 'disabled' : ''}>Restore selected</button>`}
    </div>
    ${status === 'review' ? `<div class="hint"><b>Nothing here is booked yet.</b> Each line shows a suggested account; it only goes into the books when you click <b>Add</b> (one line) or tick lines and click <b>Add selected</b>. Use <b>Split</b> to divide one line over several accounts. Account suggestions come from the vendor rules (<span class="tag rule">rule</span>). <span class="tag pers">possibly personal</span> items are still booked as business - confirm them with the client. Use <b>Business %</b> for mixed-use items: the rest goes to the Shareholder Loan. Pick another bank or card account to record a transfer or card payment; the matching line on the other statement is ticked off automatically.</div>` : ''}
    <div class="scroll"><table class="t" id="ft"><thead><tr><th style="width:28px"><input type="checkbox" id="chkall"></th><th>Date</th><th>Description</th><th class="n">Money out</th><th class="n">Money in</th>
      ${status === 'review' ? '<th style="width:260px">Account</th><th style="width:78px">HST</th><th style="width:70px">Bus. %</th><th style="width:160px">Memo</th><th>Action</th>' : '<th>Booked to</th><th></th>'}</tr></thead><tbody></tbody></table></div>
    <div class="muted small" style="margin-top:6px" id="cnt"></div>`;
  const state = new Map();
  for (const it of items) {
    const s = it.suggestion;
    state.set(it.id, { account: s ? s.account : '', tax: s ? s.tax_code : 'E', pct: '', memo: '', checked: false, fromRule: !!s });
  }
  const tbody = $('#ft tbody', el);
  const draw = () => {
    const q = $('#filter', el).value.trim().toLowerCase();
    const list = items.filter(it => !q || it.description.toLowerCase().includes(q) || fmt(Math.abs(it.amount)).includes(q) || String(Math.abs(it.amount) / 100).includes(q));
    tbody.innerHTML = list.map(it => {
      const st = state.get(it.id) || {};
      const out = it.amount < 0 ? fmt(-it.amount) : '', inn = it.amount > 0 ? fmt(it.amount) : '';
      const desc = `${esc(it.description)}${it.suggestion && it.suggestion.personal ? ' <span class="tag pers">possibly personal</span>' : ''}`;
      if (status !== 'review') return `<tr data-id="${it.id}"><td><input type="checkbox" class="chk"></td><td>${it.date}</td><td>${desc}</td><td class="n">${out}</td><td class="n">${inn}</td><td>${esc(it.accounts || '')}</td><td>${it.txn_id ? `<button class="btn sm" data-open="${it.txn_id}">Open</button>` : ''}</td></tr>`;
      return `<tr data-id="${it.id}" class="${st.checked ? 'sel' : ''}"><td><input type="checkbox" class="chk" ${st.checked ? 'checked' : ''}></td><td>${it.date}</td><td>${desc}</td><td class="n">${out}</td><td class="n">${inn}</td>
        <td>${acctInput('a', st.account, `class="acct ${st.account && !acctByName(st.account) ? 'bad' : ''}"`)}${st.fromRule && st.account ? '<span class="tag rule" style="margin-left:4px">rule</span>' : ''}</td>
        <td>${taxSelect('t', st.tax)}</td><td><input name="p" class="num" placeholder="100" value="${esc(st.pct)}"></td><td><input name="m" value="${esc(st.memo)}"></td>
        <td style="white-space:nowrap"><button class="btn sm primary" data-add ${ro ? 'disabled' : ''} title="Book this line to the account shown and move it to Added">Add</button> <button class="btn sm" data-split ${ro ? 'disabled' : ''} title="Divide this line over several accounts (e.g. a Costco bill that is part supplies, part meals)">Split</button> <button class="btn sm" data-more title="Make a rule / match an existing transaction">⋯</button></td></tr>`;
    }).join('') || `<tr><td colspan="10" class="empty">${status === 'review' ? 'Nothing to review. Import a statement to get started.' : 'Nothing here.'}</td></tr>`;
    $('#cnt', el).textContent = `${list.length} line(s) · out ${fmt(list.reduce((s, i) => s + (i.amount < 0 ? -i.amount : 0), 0))} · in ${fmt(list.reduce((s, i) => s + (i.amount > 0 ? i.amount : 0), 0))}`;
  };
  draw();
  const item = id => items.find(i => i.id === id);
  tbody.addEventListener('input', e => {
    const tr = e.target.closest('tr'); if (!tr || !tr.dataset.id) return;
    const st = state.get(Number(tr.dataset.id)); if (!st) return;
    if (e.target.name === 'a') { st.account = e.target.value; st.fromRule = false; const a = acctByName(st.account); e.target.classList.toggle('bad', !!st.account && !a); if (a) { st.tax = a.tax_code || 'E'; tr.querySelector('[name=t]').value = st.tax; if (!st.checked) { st.checked = true; tr.querySelector('.chk').checked = true; tr.classList.add('sel'); } } }
    if (e.target.name === 't') st.tax = e.target.value;
    if (e.target.name === 'p') st.pct = e.target.value;
    if (e.target.name === 'm') st.memo = e.target.value;
  });
  tbody.addEventListener('change', e => {
    if (!e.target.classList.contains('chk')) return;
    const tr = e.target.closest('tr'); const st = state.get(Number(tr.dataset.id)); if (st) st.checked = e.target.checked; tr.classList.toggle('sel', e.target.checked);
  });
  const payload = ids => ids.map(id => {
    const st = state.get(id); const a = acctByName(st.account);
    if (!a) throw new Error(`Pick a valid account for "${item(id).description}" (${item(id).date}).`);
    const pct = st.pct === '' ? 100 : Number(st.pct);
    if (!(pct >= 0 && pct <= 100)) throw new Error(`Business % for "${item(id).description}" must be 0-100.`);
    return { feed_id: id, account_id: a.id, tax_code: st.tax, bus_pct: pct, memo: st.memo };
  });
  const reload = () => go('review', { account: acc, status });
  tbody.addEventListener('click', e => run(async () => {
    const tr = e.target.closest('tr'); if (!tr || !tr.dataset.id) return;
    const id = Number(tr.dataset.id), it = item(id);
    if (e.target.dataset.open) return openTxn(Number(e.target.dataset.open), reload);
    if (e.target.hasAttribute('data-add')) { const n = await db('acceptFeed', payload([id])); if (n) { items.splice(items.indexOf(it), 1); state.delete(id); draw(); await refreshBadge(); renderShell(); } return; }
    if (e.target.hasAttribute('data-split')) {
      const st = state.get(id); const a = acctByName(st.account);
      return openTxn({ kind: 'money', date: it.date, account_id: acc, direction: it.amount < 0 ? 'out' : 'in', payee: it.description, splits: [{ account_id: a ? a.id : '', amount: Math.abs(it.amount), tax_code: st.tax, bus_pct: st.pct || 100, memo: st.memo }] }, reload, { feed: it });
    }
    if (e.target.hasAttribute('data-more')) return feedMore(it, state.get(id), reload);
  }));
  $('#filter', el).oninput = draw;
  $('#chkall', el).onchange = e => { $$('.chk', tbody).forEach(c => { c.checked = e.target.checked; c.dispatchEvent(new Event('change', { bubbles: true })); }); };
  $$('.tab[data-a]', el).forEach(t => t.onclick = () => go('review', { account: Number(t.dataset.a), status }));
  $$('.tab[data-s]', el).forEach(t => t.onclick = () => go('review', { account: acc, status: t.dataset.s }));
  $('#imp', el).onclick = () => importWizard(acc);
  $('#hist', el).onclick = () => importHistory(acc);
  $('#newacct', el).onclick = () => editAccount({ type: 'Bank', tax_code: 'E' }, () => go('review', p));
  if ($('#selall', el)) $('#selall', el).onclick = () => { $$('#ft tbody tr[data-id]', el).forEach(tr => { const st = state.get(Number(tr.dataset.id)); if (st && acctByName(st.account)) { st.checked = true; tr.querySelector('.chk').checked = true; tr.classList.add('sel'); } }); };
  if ($('#addsel', el)) $('#addsel', el).onclick = () => run(async () => {
    const ids = [...state.entries()].filter(([, s]) => s.checked).map(([id]) => id);
    if (!ids.length) return toast('Tick the lines to add first.');
    const n = await db('acceptFeed', payload(ids)); toast(`${n} transaction(s) added.`); reload();
  });
  if ($('#exsel', el)) $('#exsel', el).onclick = () => run(async () => {
    const ids = [...state.entries()].filter(([, s]) => s.checked).map(([id]) => id);
    if (!ids.length) return toast('Tick the lines to exclude first.');
    if (!await confirmBox(`Exclude ${ids.length} line(s)? Excluded lines are not booked (use for duplicates or lines that are not real transactions).`, 'Exclude')) return;
    await db('excludeFeed', ids, false); reload();
  });
  if ($('#undosel', el)) $('#undosel', el).onclick = () => run(async () => {
    const ids = $$('.chk', tbody).filter(c => c.checked).map(c => Number(c.closest('tr').dataset.id));
    if (!ids.length) return toast('Tick the lines first.');
    if (status === 'posted' && !await confirmBox(`Undo ${ids.length} line(s)? Their transactions are deleted and the lines go back to For Review.`, 'Undo', true)) return;
    await db('excludeFeed', ids, true); reload();
  });
};
async function feedMore(it, st, reload) {
  const cands = await db('matchCandidates', it.id);
  const words = it.description.replace(/[#*]\s*\d+.*$/, '').replace(/\d{3,}.*$/, '').trim().split(/\s+/).slice(0, 3).join(' ');
  const m = modal('Statement line', `
    <p><b>${esc(it.description)}</b> · ${it.date} · ${money(it.amount)}</p>
    <div class="card"><h3>Create a vendor rule</h3>
      <div class="grid g4"><label class="f">Keyword (found anywhere in the description)<input name="kw" value="${esc(words)}"></label>
      <label class="f">Account${acctInput('acct', st && st.account)}</label><label class="f">HST override${`<select name="tax"><option value="">Account default</option>${S.taxcodes.map(t => `<option>${t.code}</option>`).join('')}</select>`}</label>
      <label class="f">Applies to<select name="dir"><option value="">Money in and out</option><option ${it.amount < 0 ? 'selected' : ''}>Out</option><option ${it.amount > 0 ? 'selected' : ''}>In</option></select></label></div>
      <label class="row small" style="margin-top:8px"><input type="checkbox" name="pers"> Flag as possibly personal</label>
      <div class="row end"><button class="btn primary" data-rule>Save rule</button></div></div>
    <div class="card"><h3>Match to a transaction already entered</h3>
      ${cands.length ? `<table class="t">${cands.map(c => `<tr><td>${c.date}</td><td>${esc(c.type)}</td><td>${esc(c.payee || c.memo || '')}</td><td><button class="btn sm" data-m="${c.id}">Match</button></td></tr>`).join('')}</table>` : '<div class="muted">No entered transaction in this account has the same amount within 10 days.</div>'}</div>`, 'narrow');
  m.el.querySelector('[data-rule]').onclick = () => run(async () => {
    const a = acctByName(m.el.querySelector('[name=acct]').value); if (!a) return toast('Pick an account.', true);
    await db('saveRule', { keyword: m.el.querySelector('[name=kw]').value, account_id: a.id, tax_code: m.el.querySelector('[name=tax]').value, direction: m.el.querySelector('[name=dir]').value, personal: m.el.querySelector('[name=pers]').checked });
    m.close(); toast('Rule saved. Suggestions refreshed.'); reload();
  });
  $$('[data-m]', m.el).forEach(b => b.onclick = () => run(async () => { await db('matchFeed', it.id, Number(b.dataset.m)); m.close(); reload(); }));
}
async function importHistory(acc) {
  const list = await db('imports', acc);
  const m = modal('Import history', list.length ? `<table class="t"><tr><th>When</th><th>File</th><th>By</th><th class="n">Lines added</th><th class="n">Duplicates skipped</th><th></th></tr>
    ${list.map(i => `<tr><td>${new Date(i.at).toLocaleString()}</td><td>${esc(i.file)}</td><td>${esc(i.by)}</td><td class="n">${i.rows}</td><td class="n">${i.skipped}</td><td><button class="btn sm danger" data-u="${i.id}" ${S.file.readOnly ? 'disabled' : ''}>Undo import</button></td></tr>`).join('')}</table>` : '<div class="muted">No imports yet.</div>');
  $$('[data-u]', m.el).forEach(b => b.onclick = () => run(async () => {
    if (!await confirmBox('Undo this import? Its statement lines are removed, and transactions added from them are deleted.', 'Undo import', true)) return;
    await db('undoImport', Number(b.dataset.u)); m.close(); go('review', { account: acc });
  }));
}

// ---------- import wizard ----------
async function importWizard(defaultAcc) {
  const accts = S.accounts.filter(a => a.active && isBS(a.type));
  const m = modal('Import a statement', `
    <div class="row"><label class="f" style="min-width:300px">Statement for account<select name="acct">${accts.map(a => `<option value="${a.id}" ${a.id === defaultAcc ? 'selected' : ''}>${esc(a.name)} (${esc(a.type)})</option>`).join('')}</select></label>
    <button class="btn primary" data-file style="margin-top:18px">Choose file (CSV, Excel or PDF)…</button><span class="muted small" data-fname style="margin-top:18px"></span></div>
    <div data-step2></div>`, 'wide');
  let T = null, rows = [];
  m.el.querySelector('[data-file]').onclick = () => run(async () => {
    const t = await api.call('stmt:read'); if (!t) return;
    T = t; T.sheet = 0; T.year = t.year || Number(workDate().slice(0, 4));
    m.el.querySelector('[data-fname]').textContent = t.file;
    const acct = S.byId[Number(m.el.querySelector('[name=acct]').value)];
    T.mapping = t.mapping;
    // credit cards: most single-amount exports list purchases as positive
    if (acct.type === 'Credit Card' && T.mapping.amount >= 0 && t.kind !== 'pdf') {
      const b = await api.call('stmt:build', T.sheets[0].rows, T.mapping, { year: T.year });
      if (b.filter(r => r.amount > 0).length > b.length / 2) T.mapping.sign = 'out+';
    }
    drawMap();
  });
  const colSel = (name, val, allowNone = true) => {
    const head = T.mapping.headerRow >= 0 ? T.sheets[T.sheet].rows[T.mapping.headerRow] || [] : [];
    const w = Math.max(...T.sheets[T.sheet].rows.slice(0, 40).map(r => r.length));
    return `<select name="${name}">${allowNone ? '<option value="-1">(none)</option>' : ''}${Array.from({ length: w }, (_, i) => `<option value="${i}" ${i === val ? 'selected' : ''}>${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}${head[i] ? ': ' + esc(String(head[i]).slice(0, 24)) : ''}</option>`).join('')}</select>`;
  };
  async function drawMap() {
    const mp = T.mapping;
    const s2 = m.el.querySelector('[data-step2]');
    s2.innerHTML = `
      ${T.kind === 'pdf' ? '<div class="hint">PDF statements are read from the text in the file. <b>Check every line in the preview</b> against the statement - the running-balance check below flags lines that don\'t tie. Scanned (image) PDFs can\'t be read; ask the bank for CSV or Excel.</div>' : ''}
      <div class="grid g4" style="margin-top:10px">
        ${T.sheets.length > 1 ? `<label class="f">Sheet<select name="sheet">${T.sheets.map((s, i) => `<option value="${i}" ${i === T.sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <label class="f">Header row (0 = none)<input name="hdr" type="number" min="0" value="${mp.headerRow + 1}"></label>
        <label class="f">Date column${colSel('date', mp.date, false)}</label>
        <label class="f">Description column${colSel('desc1', mp.desc[0] ?? -1)}</label>
        <label class="f">More description${colSel('desc2', mp.desc[1] ?? -1)}</label>
        <label class="f">Withdrawals / debits${colSel('debit', mp.debit)}</label>
        <label class="f">Deposits / credits${colSel('credit', mp.credit)}</label>
        <label class="f">Single amount column${colSel('amount', mp.amount)}</label>
        <label class="f">Amount sign<select name="sign"><option value="in+" ${mp.sign === 'in+' ? 'selected' : ''}>Positive = money in</option><option value="out+" ${mp.sign === 'out+' ? 'selected' : ''}>Positive = money out (card purchases)</option></select></label>
        <label class="f">Running balance column${colSel('balance', mp.balance)}</label>
        <label class="f">Date format<select name="fmt">${[['MDY', 'Month/Day/Year'], ['DMY', 'Day/Month/Year'], ['YMD', 'Year-Month-Day']].map(([k, l]) => `<option value="${k}" ${mp.dateFmt === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f">Year (for dates without a year)<input name="year" type="number" value="${T.year}"></label>
      </div>
      <div class="row" style="margin-top:8px"><label class="row small"><input type="checkbox" name="flip" ${T.flip ? 'checked' : ''}> Reverse all signs (money in ⇄ out)</label>
        <span style="flex:1"></span>
        <label class="f">Statement opening balance<input name="ob" class="num" style="width:130px" placeholder="optional"></label>
        <label class="f">Statement closing balance<input name="cb" class="num" style="width:130px" placeholder="optional"></label></div>
      <div data-prev style="margin-top:10px"></div>`;
    $$('select,input', s2).forEach(i => i.onchange = () => run(readMap));
    await readMap(true);
  }
  async function readMap(first) {
    const g = n => m.el.querySelector(`[name=${n}]`);
    const mp = T.mapping;
    if (!first) {
      if (g('sheet')) T.sheet = Number(g('sheet').value);
      mp.headerRow = Number(g('hdr').value) - 1; mp.date = Number(g('date').value);
      mp.desc = [Number(g('desc1').value), Number(g('desc2').value)].filter(x => x >= 0);
      mp.debit = Number(g('debit').value); mp.credit = Number(g('credit').value); mp.amount = Number(g('amount').value);
      mp.balance = Number(g('balance').value); mp.sign = g('sign').value; mp.dateFmt = g('fmt').value;
      T.year = Number(g('year').value); T.flip = g('flip').checked;
    }
    rows = await api.call('stmt:build', T.sheets[T.sheet].rows, mp, { year: T.year, flip: T.flip, allowContinuation: T.kind === 'pdf' });
    rows.forEach(r => { r.include = !r.skip; });
    drawPrev();
  }
  function drawPrev() {
    const acct = S.byId[Number(m.el.querySelector('[name=acct]').value)];
    const inc = rows.filter(r => r.include);
    const tin = inc.reduce((s, r) => s + (r.amount > 0 ? r.amount : 0), 0), tout = inc.reduce((s, r) => s + (r.amount < 0 ? -r.amount : 0), 0);
    const warns = rows.filter(r => r.warn).length, errs = rows.filter(r => r.error).length;
    const ob = parseMoney(m.el.querySelector('[name=ob]').value), cb = parseMoney(m.el.querySelector('[name=cb]').value);
    let check = '';
    if (ob !== null && cb !== null) {
      const liab = !DEBIT_TYPES.includes(acct.type);
      const expect = liab ? ob - (tin - tout) : ob + (tin - tout);
      check = expect === cb ? `<span class="tag rule">Ties to the statement: ${fmt(ob)} → ${fmt(cb)}</span>` : `<span class="tag err">Does not tie: opening ${fmt(ob)} ${liab ? '− in + out' : '+ in − out'} = ${fmt(expect)}, statement says ${fmt(cb)} (difference ${fmt(cb - expect)})</span>`;
    }
    const prev = m.el.querySelector('[data-prev]');
    prev.innerHTML = `
      <div class="row" style="margin-bottom:6px"><b>${inc.length} line(s) to import</b><span class="muted">money in ${fmt(tin)} · money out ${fmt(tout)} · net ${fmt(tin - tout)}</span>
        ${warns ? `<span class="tag warn">${warns} running-balance mismatch(es)</span>` : rows.some(r => r.balance !== null && r.balance !== undefined) ? '<span class="tag rule">Running balance ties on every line</span>' : ''}
        ${errs ? `<span class="tag err">${errs} line(s) without a date or amount - not imported</span>` : ''} ${check}</div>
      <div class="scroll" style="max-height:46vh"><table class="t"><thead><tr><th></th><th>Date</th><th>Description</th><th class="n">Money out</th><th class="n">Money in</th><th class="n">Balance</th><th>Check</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr data-i="${i}"><td><input type="checkbox" ${r.include ? 'checked' : ''} ${r.error ? 'disabled' : ''}></td><td><input name="d" value="${esc(r.date)}" style="width:105px" class="${r.date ? '' : 'bad'}"></td><td><input name="s" value="${esc(r.description)}"></td>
        <td class="n">${r.amount < 0 ? fmt(-r.amount) : ''}</td><td class="n">${r.amount > 0 ? fmt(r.amount) : ''}</td><td class="n muted">${r.balance !== null && r.balance !== undefined ? fmt(r.balance) : ''}</td>
        <td>${r.error ? `<span class="tag err">${esc(r.error)}</span>` : r.warn ? `<span class="tag warn" title="${esc(r.warn)}">doesn't tie</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="foot"><span class="muted small">Lines already imported (same date, amount and description) are skipped automatically.</span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-go ${S.file.readOnly ? 'disabled' : ''}>Import ${inc.length} line(s)</button></div></div>`;
    prev.querySelector('[data-c]').onclick = m.close;
    $$('tbody tr', prev).forEach(tr => {
      const r = rows[Number(tr.dataset.i)];
      tr.querySelector('input[type=checkbox]').onchange = e => { r.include = e.target.checked; drawPrev(); };
      tr.querySelector('[name=d]').onchange = e => { r.date = e.target.value.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.error && r.amount) { delete r.error; r.include = true; } drawPrev(); };
      tr.querySelector('[name=s]').onchange = e => { r.description = e.target.value; };
    });
    prev.querySelector('[data-go]').onclick = () => run(async () => {
      const accId = Number(m.el.querySelector('[name=acct]').value);
      const list = rows.filter(r => r.include).map(r => ({ date: r.date, description: r.description, amount: r.amount, balance: r.balance }));
      if (!list.length) return toast('Nothing to import.', true);
      const res = await db('importFeed', accId, list, T.file);
      m.close();
      toast(`Imported ${res.added} line(s)${res.skipped ? `, skipped ${res.skipped} duplicate(s)` : ''}${res.matched ? `, ${res.matched} matched to transfers already booked` : ''}.`);
      go('review', { account: accId });
    });
  }
  ['ob', 'cb'].forEach(() => 0);
  m.el.addEventListener('change', e => { if (['ob', 'cb'].includes(e.target.name) && rows.length) drawPrev(); });
}

// ================= TRANSACTION FORMS =================
async function openTxn(src, after, opts = {}) {
  let form, txn = null;
  if (typeof src === 'number') { txn = await db('getTxn', src); if (!txn) return toast('Transaction not found.', true); form = txn.form; if (!form) form = legacyForm(txn); }
  else form = src;
  if (txn && txn.type === 'Opening Balance') { go('opening'); return; }
  const isJ = form.kind === 'journal';
  const type = txn ? txn.type : (form.type || (isJ ? 'Journal' : form.direction === 'out' ? 'Expense' : 'Deposit'));
  const ro = S.file.readOnly;
  const title = `${txn ? 'Edit' : 'New'} ${isJ ? 'journal entry' : type === 'Transfer' ? 'transfer' : form.direction === 'out' ? 'expense / money out' : 'deposit / money in'}${opts.feed ? ' from statement line' : ''}`;
  const moneyAccts = a => isBS(a.type);
  const m = modal(title, `
    ${txn && txn.reconciled ? '<div class="banner ro">This transaction is reconciled. You can change categories, but not the amount in the reconciled account.</div>' : ''}
    ${opts.feed ? `<div class="hint">Statement line: <b>${esc(opts.feed.description)}</b> · ${opts.feed.date} · ${money(opts.feed.amount)}. The lines must add up to ${fmt(Math.abs(opts.feed.amount))}.</div>` : ''}
    <div class="grid g4">
      ${isJ ? '' : `<label class="f">${form.direction === 'out' ? 'Paid from' : 'Deposited to'}${acctSelect('account_id', form.account_id, moneyAccts, opts.feed ? 'disabled' : '')}</label>
      <label class="f">Direction<select name="direction" ${opts.feed ? 'disabled' : ''}><option value="out" ${form.direction === 'out' ? 'selected' : ''}>Money out (expense / payment)</option><option value="in" ${form.direction === 'in' ? 'selected' : ''}>Money in (deposit / sale)</option></select></label>`}
      <label class="f">Date<input type="date" name="date" value="${esc(form.date || workDate())}" ${opts.feed ? 'disabled' : ''}></label>
      <label class="f">${isJ ? 'Entry no. / ref' : 'Payee / received from'}${isJ ? `<input name="ref" value="${esc(form.ref || '')}">` : `<input name="payee" value="${esc(form.payee || '')}">`}</label>
      ${isJ ? '' : `<label class="f">Ref / cheque no.<input name="ref" value="${esc(form.ref || '')}"></label>`}
      <label class="f" style="grid-column:span ${isJ ? 2 : 3}">Memo<input name="memo" value="${esc(form.memo || '')}"></label>
    </div>
    <table class="t" style="margin-top:12px" data-lines><thead>${isJ ? '<tr><th style="width:34%">Account</th><th class="n">Debit</th><th class="n">Credit</th><th>HST code</th><th>Memo</th><th></th></tr>'
      : '<tr><th style="width:32%">Account / category</th><th class="n">Amount incl. HST</th><th>HST code</th><th class="n">Business %</th><th class="n">HST</th><th>Memo</th><th></th></tr>'}</thead><tbody></tbody></table>
    <div class="row" style="margin-top:6px"><button class="btn sm" data-addline>+ Line</button><span style="flex:1"></span><b data-total></b></div>
    <details style="margin-top:10px" open><summary class="muted small">How this posts (debits / credits)</summary><div data-prev class="small"></div></details>
    <div class="foot"><div class="row">${txn && !ro ? '<button class="btn danger" data-del>Delete</button>' : ''}${txn ? `<span class="muted small">Entered ${esc(txn.created_by || '')} ${txn.created_at ? new Date(txn.created_at).toLocaleString() : ''}${txn.updated_at && txn.updated_at !== txn.created_at ? ' · changed ' + new Date(txn.updated_at).toLocaleString() + ' by ' + esc(txn.updated_by) : ''}</span>` : ''}</div>
      <div class="row"><button class="btn" data-c>Cancel</button>${!txn && !opts.feed ? `<button class="btn" data-savenew ${ro ? 'disabled' : ''}>Save & new</button>` : ''}<button class="btn primary" data-save ${ro ? 'disabled' : ''}>Save</button></div></div>`, 'wide');
  const tb = m.el.querySelector('[data-lines] tbody');
  const lines = isJ ? (form.lines || []).map(l => ({ ...l })) : (form.splits || []).map(s => ({ ...s }));
  while (lines.length < 2) lines.push(isJ ? {} : (lines.length ? null : {})) ;
  const L = lines.filter(Boolean);
  const drawLines = () => {
    tb.innerHTML = L.map((l, i) => {
      const a = S.byId[l.account_id];
      if (isJ) return `<tr data-i="${i}"><td>${acctInput('a', a ? a.name : '')}</td><td><input name="dr" class="num" value="${l.debit ? (l.debit / 100).toFixed(2) : ''}"></td><td><input name="cr" class="num" value="${l.credit ? (l.credit / 100).toFixed(2) : ''}"></td><td><select name="t"><option value="">-</option>${S.taxcodes.map(t => `<option ${t.code === l.tax_code ? 'selected' : ''}>${t.code}</option>`).join('')}</select></td><td><input name="m" value="${esc(l.memo || '')}"></td><td><button class="btn sm" data-rm>✕</button></td></tr>`;
      return `<tr data-i="${i}"><td>${acctInput('a', a ? a.name : '')}</td><td><input name="amt" class="num" value="${l.amount ? (l.amount / 100).toFixed(2) : ''}"></td><td>${taxSelect('t', l.tax_code || (a && a.tax_code) || 'E')}</td><td><input name="p" class="num" value="${l.bus_pct ?? 100}"></td><td class="n" data-hst></td><td><input name="m" value="${esc(l.memo || '')}"></td><td><button class="btn sm" data-rm>✕</button></td></tr>`;
    }).join('');
    recalc();
  };
  const readHead = () => {
    const g = n => m.el.querySelector(`[name=${n}]`);
    const f = { kind: form.kind, date: g('date').value, memo: g('memo').value, ref: g('ref') ? g('ref').value : '' };
    if (txn) f.id = txn.id;
    if (form.type) f.type = form.type;
    if (isJ) f.lines = L.filter(l => l.account_id || l.debit || l.credit).map(l => ({ account_id: l.account_id, debit: l.debit || 0, credit: l.credit || 0, tax_code: l.tax_code || '', memo: l.memo || '' }));
    else {
      f.account_id = Number(g('account_id').value); f.direction = g('direction').value; f.payee = g('payee').value;
      f.splits = L.filter(l => l.account_id || l.amount).map(l => ({ account_id: l.account_id, amount: l.amount || 0, tax_code: l.tax_code || (S.byId[l.account_id] || {}).tax_code || 'E', bus_pct: l.bus_pct === '' || l.bus_pct === undefined ? 100 : Number(l.bus_pct), memo: l.memo || '' }));
      const tgt = f.splits[0] && S.byId[f.splits[0].account_id];
      if (f.splits.length === 1 && tgt && ['Bank', 'Credit Card', 'Transfer'].includes(tgt.type)) f.type = 'Transfer';
      else if (form.type === 'Transfer') delete f.type;
      if (form.type === 'Paid personally') f.type = 'Paid personally';
    }
    return f;
  };
  let pt;
  const recalc = () => {
    if (isJ) {
      const dr = L.reduce((s, l) => s + (l.debit || 0), 0), cr = L.reduce((s, l) => s + (l.credit || 0), 0);
      m.el.querySelector('[data-total]').innerHTML = `Debits ${fmt(dr)} · Credits ${fmt(cr)} ${dr === cr ? '<span class="tag rule">balanced</span>' : `<span class="tag err">out by ${fmt(dr - cr)}</span>`}`;
    } else {
      const tot = L.reduce((s, l) => s + (l.amount || 0), 0);
      m.el.querySelector('[data-total]').innerHTML = `Total ${fmt(tot)}${opts.feed ? (tot === Math.abs(opts.feed.amount) ? ' <span class="tag rule">matches the statement</span>' : ` <span class="tag err">statement ${fmt(Math.abs(opts.feed.amount))}</span>`) : ''}`;
      $$('tr', tb).forEach(tr => {
        const l = L[Number(tr.dataset.i)]; const t = S.taxcodes.find(x => x.code === (l.tax_code || (S.byId[l.account_id] || {}).tax_code));
        const bus = Math.round((l.amount || 0) * (l.bus_pct === '' || l.bus_pct === undefined ? 100 : Number(l.bus_pct)) / 100);
        const tax = t && t.rate ? Math.round(bus * t.rate / (1 + t.rate)) : 0;
        tr.querySelector('[data-hst]').textContent = tax ? fmt(tax) + (t.itc < 1 && form.direction !== 'in' ? ` (ITC ${fmt(Math.round(tax * t.itc))})` : '') : '';
      });
    }
    clearTimeout(pt); pt = setTimeout(preview, 250);
  };
  const preview = async () => {
    const box = m.el.querySelector('[data-prev]');
    try {
      const f = readHead();
      const ls = await db('buildLines', f);
      box.innerHTML = `<table class="t"><tr><th>Account</th><th class="n">Debit</th><th class="n">Credit</th><th>Note</th></tr>${ls.map(l => `<tr><td>${esc((S.byId[l.account_id] || {}).name)}</td><td class="n">${l.amount > 0 ? fmt(l.amount) : ''}</td><td class="n">${l.amount < 0 ? fmt(-l.amount) : ''}</td><td class="muted">${esc(l.tax_role === 'itc' ? 'Input tax credit' : l.tax_role === 'collected' ? 'HST collected' : l.personal ? 'Personal portion to shareholder loan' : '')}</td></tr>`).join('')}</table>`;
    } catch (e) { box.innerHTML = `<span class="muted">${esc(e.message)}</span>`; }
  };
  tb.addEventListener('input', e => {
    const tr = e.target.closest('tr'); const l = L[Number(tr.dataset.i)];
    const n = e.target.name;
    if (n === 'a') { const a = acctByName(e.target.value); l.account_id = a ? a.id : null; e.target.classList.toggle('bad', !!e.target.value && !a); if (a && !isJ) { l.tax_code = a.tax_code; tr.querySelector('[name=t]').value = a.tax_code || 'E'; } }
    if (n === 'amt') { l.amount = Math.abs(parseMoney(e.target.value) || 0); }
    if (n === 'dr') { l.debit = Math.abs(parseMoney(e.target.value) || 0); if (l.debit) { l.credit = 0; tr.querySelector('[name=cr]').value = ''; } }
    if (n === 'cr') { l.credit = Math.abs(parseMoney(e.target.value) || 0); if (l.credit) { l.debit = 0; tr.querySelector('[name=dr]').value = ''; } }
    if (n === 't') l.tax_code = e.target.value;
    if (n === 'p') l.bus_pct = e.target.value;
    if (n === 'm') l.memo = e.target.value;
    recalc();
  });
  tb.addEventListener('change', e => { if (['amt', 'dr', 'cr'].includes(e.target.name)) { const v = parseMoney(e.target.value); if (v !== null) e.target.value = (Math.abs(v) / 100).toFixed(2); } });
  tb.addEventListener('click', e => { if (e.target.hasAttribute('data-rm')) { L.splice(Number(e.target.closest('tr').dataset.i), 1); if (!L.length) L.push({}); drawLines(); } });
  m.el.querySelector('[data-addline]').onclick = () => {
    const l = {};
    if (isJ) { const dr = L.reduce((s, x) => s + (x.debit || 0), 0), cr = L.reduce((s, x) => s + (x.credit || 0), 0); if (dr > cr) l.credit = dr - cr; else if (cr > dr) l.debit = cr - dr; }
    else if (opts.feed) { const rest = Math.abs(opts.feed.amount) - L.reduce((s, x) => s + (x.amount || 0), 0); if (rest > 0) l.amount = rest; }
    L.push(l); drawLines();
  };
  $$('.grid input,.grid select', m.el).forEach(i => i.addEventListener('change', recalc));
  m.el.querySelector('[data-c]').onclick = m.close;
  const save = async (andNew) => {
    const f = readHead();
    if (opts.feed) { f.account_id = opts.feed.account_id; f.date = opts.feed.date; f.direction = opts.feed.amount < 0 ? 'out' : 'in'; await db('postFeedForm', opts.feed.id, f); }
    else await db('postTxn', f);
    S.lastDate = f.date;
    toast('Saved.');
    if (andNew) { m.close(); openTxn({ ...form, id: undefined, date: f.date, payee: '', ref: '', memo: '', splits: [{}], lines: [{}, {}] }, after); }
    else { m.close(); if (after) after(); }
  };
  m.el.querySelector('[data-save]').onclick = () => run(() => save(false));
  if (m.el.querySelector('[data-savenew]')) m.el.querySelector('[data-savenew]').onclick = () => run(() => save(true));
  if (m.el.querySelector('[data-del]')) m.el.querySelector('[data-del]').onclick = () => run(async () => {
    if (!await confirmBox('Delete this transaction? If it came from a statement line, the line goes back to For Review.', 'Delete', true)) return;
    await db('deleteTxn', txn.id); m.close(); toast('Deleted.'); if (after) after();
  });
  drawLines();
}
function legacyForm(txn) {
  return { kind: 'journal', date: txn.date, ref: txn.ref, memo: txn.memo, lines: txn.lines.filter(l => !l.tax_role).map(l => ({ account_id: l.account_id, debit: l.amount > 0 ? l.amount : 0, credit: l.amount < 0 ? -l.amount : 0, memo: l.memo })) };
}
SCREENS.txn = async (el, p) => {
  const bank = S.accounts.find(a => a.type === 'Bank' && a.active);
  const sl = S.accounts.find(a => a.type === 'Shareholder Loan');
  const after = () => go('findtx', {});
  const t = p.type;
  el.innerHTML = '<div class="empty">Opening the form…</div>';
  if (t === 'Journal') return openTxn({ kind: 'journal', date: workDate(), lines: [{}, {}] }, after);
  if (t === 'Expense') return openTxn({ kind: 'money', direction: 'out', account_id: bank && bank.id, date: workDate(), splits: [{}] }, after);
  if (t === 'Deposit') return openTxn({ kind: 'money', direction: 'in', account_id: bank && bank.id, date: workDate(), splits: [{}] }, after);
  if (t === 'Transfer') return openTxn({ kind: 'money', type: 'Transfer', direction: 'out', account_id: bank && bank.id, date: workDate(), splits: [{ account_id: (S.accounts.find(a => a.type === 'Credit Card') || {}).id }] }, after);
  if (t === 'Personal') return openTxn({ kind: 'money', type: 'Paid personally', direction: 'out', account_id: sl && sl.id, date: workDate(), memo: 'Paid personally by shareholder', splits: [{}] }, after);
};

// ================= FIND / REGISTERS =================
SCREENS.findtx = async (el, p) => {
  const f = { from: p.from || '', to: p.to || '', text: p.text || '', account_id: p.account_id || '', amount: p.amount || '', type: p.type2 || '' };
  el.innerHTML = `<h1>Find transactions</h1>
    <div class="card row">
      <label class="f">From<input type="date" name="from" value="${f.from}"></label><label class="f">To<input type="date" name="to" value="${f.to}"></label>
      <label class="f">Text (payee, memo, ref)<input name="text" value="${esc(f.text)}"></label><label class="f">Amount<input name="amount" class="num" value="${esc(f.amount)}" style="width:110px"></label>
      <label class="f">Account${acctSelect('account_id', f.account_id, () => true, '', 'Any account')}</label>
      <label class="f">Type<select name="type2"><option value="">Any</option>${['Expense', 'Deposit', 'Transfer', 'Paid personally', 'Journal', 'Opening Balance'].map(x => `<option ${x === f.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <button class="btn primary" id="s" style="margin-top:18px">Search</button></div>
    <div class="scroll"><table class="t"><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Payee / memo</th><th>Accounts</th><th class="n">Amount</th></tr></thead><tbody></tbody></table></div>`;
  const doSearch = async () => {
    const q = Object.fromEntries($$('.card input,.card select', el).map(i => [i.name, i.value]));
    const rows = await db('searchTxns', { ...q, type: q.type2, account_id: q.account_id ? Number(q.account_id) : null });
    $('tbody', el).innerHTML = rows.map(r => `<tr class="click" data-id="${r.id}"><td>${r.date}</td><td>${esc(r.type)}</td><td>${esc(r.ref || '')}</td><td>${esc(r.payee || '')} <span class="muted">${esc(r.memo || '')}</span></td><td class="small">${esc(r.accounts || '')}</td><td class="n">${fmt(r.total)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No transactions found.</td></tr>';
    $$('tbody tr[data-id]', el).forEach(tr => tr.onclick = () => openTxn(Number(tr.dataset.id), () => doSearch()));
  };
  $('#s', el).onclick = () => run(doSearch);
  await doSearch();
};
SCREENS.register = async (el, p) => {
  const accts = S.accounts.filter(a => isBS(a.type));
  const acc = p.account || (accts[0] || {}).id;
  const fyr = fy(workDate());
  const from = p.from || fyr.start, to = p.to || fyr.end;
  const r = await db('register', acc, from, to);
  const liab = !DEBIT_TYPES.includes(r.account.type);
  const sg = liab ? -1 : 1;
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Register</h1><div class="row">
      <label class="f">Account${acctSelect('acc', acc, a => isBS(a.type))}</label><label class="f">From<input type="date" name="from" value="${from}"></label><label class="f">To<input type="date" name="to" value="${to}"></label>
      <button class="btn" id="exp" style="margin-top:18px">Excel</button></div></div>
    <div class="scroll"><table class="t"><thead><tr><th>Date</th><th>Type</th><th>Ref</th><th>Payee</th><th>Account (other side)</th><th>Memo</th><th class="n">${liab ? 'Increase' : 'Decrease / out'}</th><th class="n">${liab ? 'Decrease' : 'Increase / in'}</th><th class="n">Balance</th><th title="Cleared / reconciled">✓</th></tr></thead>
    <tbody><tr><td>${from}</td><td colspan="7" class="muted">Opening balance</td><td class="n">${money(sg * r.open)}</td><td></td></tr>
    ${r.rows.map(x => `<tr class="click" data-t="${x.txn_id}"><td>${x.date}</td><td>${esc(x.type)}</td><td>${esc(x.ref || '')}</td><td>${esc(x.payee || '')}</td><td class="small">${esc(x.split || '')}</td><td class="small muted">${esc(x.memo || '')}</td>
      <td class="n">${x.amount < 0 ? fmt(-x.amount) : ''}</td><td class="n">${x.amount > 0 ? fmt(x.amount) : ''}</td><td class="n">${money(sg * x.balance)}</td><td>${x.recon_id ? 'R' : x.cleared ? '✓' : ''}</td></tr>`).join('')}
    </tbody></table></div><p class="muted small">${liab ? 'Liability account: balance shown is the amount owing.' : ''} R = reconciled, ✓ = cleared. Click a line to open it.</p>`;
  $$('select,input', el).forEach(i => i.onchange = () => go('register', { account: Number($('[name=acc]', el).value), from: $('[name=from]', el).value, to: $('[name=to]', el).value }));
  $$('tr[data-t]', el).forEach(tr => tr.onclick = () => openTxn(Number(tr.dataset.t), () => go('register', { account: acc, from, to })));
  $('#exp', el).onclick = () => run(() => api.call('export:xlsx', { title: `${S.settings.name} - ${r.account.name} register`, sheets: [{ name: 'Register', widths: [11, 12, 8, 30, 30, 30, 12, 12, 13], rows: [['Date', 'Type', 'Ref', 'Payee', 'Other side', 'Memo', 'Out', 'In', 'Balance'], ['', '', '', 'Opening balance', '', '', '', '', sg * r.open / 100], ...r.rows.map(x => [x.date, x.type, x.ref || '', x.payee || '', x.split || '', x.memo || '', x.amount < 0 ? -x.amount / 100 : '', x.amount > 0 ? x.amount / 100 : '', sg * x.balance / 100])] }] }));
};

// ================= RECONCILE =================
SCREENS.reconcile = async (el, p) => {
  const accts = S.accounts.filter(a => a.active && ['Bank', 'Credit Card', 'Current Asset', 'Current Liability', 'Shareholder Loan', 'Long-term Liability', 'Payroll Liability', 'HST Control'].includes(a.type));
  const acc = p.account || (accts[0] || {}).id;
  if (!acc) { el.innerHTML = '<div class="empty">No accounts to reconcile.</div>'; return; }
  const stmtDate = p.date || '';
  const d = await db('reconData', acc, stmtDate || '9999-12-31');
  const liab = !DEBIT_TYPES.includes(d.account.type);
  const sg = liab ? -1 : 1;
  const sel = new Set(d.items.filter(i => i.cleared).map(i => i.id));
  el.innerHTML = `<h1>Reconcile</h1>
    <div class="card row">
      <label class="f">Account${acctSelect('acc', acc, a => accts.includes(a))}</label>
      <label class="f">Statement ending date<input type="date" name="date" value="${stmtDate}"></label>
      <label class="f">Statement ending balance ${liab ? '(amount owing)' : ''}<input name="bal" class="num" value="${p.bal || ''}" style="width:150px"></label>
      <span class="muted small" style="margin-top:18px">Last reconciled: ${d.last ? `${d.last.stmt_date} at ${fmt(d.last.stmt_balance)}` : 'never'}</span>
    </div>
    ${stmtDate ? `<div class="card"><div class="sumbox" id="sum"></div></div>
    <div class="row" style="margin-bottom:8px"><button class="btn sm" id="all">Tick all</button><button class="btn sm" id="none">Untick all</button><span class="muted small">Items added from imported statements are ticked already.</span><span style="flex:1"></span>
      <button class="btn primary" id="finish" ${S.file.readOnly ? 'disabled' : ''}>Finish reconciliation</button></div>
    <div class="scroll"><table class="t"><thead><tr><th style="width:28px"></th><th>Date</th><th>Type</th><th>Ref</th><th>Payee</th><th>Memo</th><th class="n">${liab ? 'Charges / increases' : 'Payments / out'}</th><th class="n">${liab ? 'Payments / decreases' : 'Deposits / in'}</th></tr></thead>
    <tbody>${d.items.map(i => `<tr data-id="${i.id}"><td><input type="checkbox" ${sel.has(i.id) ? 'checked' : ''}></td><td>${i.date}</td><td>${esc(i.type)}</td><td>${esc(i.ref || '')}</td><td>${esc(i.payee || '')}</td><td class="small muted">${esc(i.memo || '')}</td><td class="n">${i.amount < 0 ? fmt(-i.amount) : ''}</td><td class="n">${i.amount > 0 ? fmt(i.amount) : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No unreconciled items up to this date.</td></tr>'}</tbody></table></div>`
    : '<div class="hint">Enter the statement ending date and balance to start.</div>'}
    <div class="card" style="margin-top:16px"><h2>Reconciliation history</h2>${d.history.length ? `<table class="t"><tr><th>Statement date</th><th class="n">Statement balance</th><th>Done</th><th></th></tr>${d.history.map((h, i) => `<tr><td>${h.stmt_date}</td><td class="n">${fmt(h.stmt_balance)}</td><td class="small">${new Date(h.done_at).toLocaleString()} · ${esc(h.by)}</td><td><button class="btn sm" data-rep="${h.id}">Report</button>${i === 0 && !S.file.readOnly ? ` <button class="btn sm danger" data-undo>Undo</button>` : ''}</td></tr>`).join('')}</table>` : '<div class="muted">None yet.</div>'}</div>`;
  const reload = extra => go('reconcile', { account: Number($('[name=acc]', el).value), date: $('[name=date]', el).value, bal: $('[name=bal]', el).value, ...extra });
  $('[name=acc]', el).onchange = () => go('reconcile', { account: Number($('[name=acc]', el).value) });
  $('[name=date]', el).onchange = () => reload();
  const calc = () => {
    if (!stmtDate) return;
    const bal = parseMoney($('[name=bal]', el).value);
    const items = d.items.filter(i => sel.has(i.id));
    const inn = items.reduce((s, i) => s + (i.amount > 0 ? i.amount : 0), 0), out = items.reduce((s, i) => s + (i.amount < 0 ? -i.amount : 0), 0);
    const cleared = sg * (d.begin + inn - out);
    const diff = bal === null ? null : bal - cleared;
    $('#sum', el).innerHTML = `<div><span class="small muted">Beginning balance</span><b>${fmt(sg * d.begin)}</b></div><div><span class="small muted">${liab ? 'Payments' : 'Deposits'} ticked</span><b>${fmt(liab ? inn : inn)}</b></div><div><span class="small muted">${liab ? 'Charges' : 'Payments'} ticked</span><b>${fmt(out)}</b></div>
      <div><span class="small muted">Cleared balance</span><b>${fmt(cleared)}</b></div><div><span class="small muted">Statement balance</span><b>${bal === null ? '-' : fmt(bal)}</b></div><div class="${diff === 0 ? 'zero' : 'nz'}"><span class="small muted">Difference</span><b>${diff === null ? '-' : fmt(diff)}</b></div>`;
    $('#finish', el).disabled = diff !== 0 || S.file.readOnly;
  };
  if (stmtDate) {
    $('[name=bal]', el).oninput = calc;
    $$('tbody tr[data-id]', el).forEach(tr => tr.querySelector('input').onchange = e => { const id = Number(tr.dataset.id); e.target.checked ? sel.add(id) : sel.delete(id); calc(); });
    $('#all', el).onclick = () => { d.items.forEach(i => sel.add(i.id)); $$('tbody input', el).forEach(c => c.checked = true); calc(); };
    $('#none', el).onclick = () => { sel.clear(); $$('tbody input', el).forEach(c => c.checked = false); calc(); };
    $('#finish', el).onclick = () => run(async () => {
      const bal = parseMoney($('[name=bal]', el).value);
      const id = await db('finishRecon', acc, stmtDate, bal, [...sel]);
      toast('Reconciliation finished.'); go('reports', { report: 'recon', recon: id });
    });
    calc();
  }
  $$('[data-rep]', el).forEach(b => b.onclick = () => go('reports', { report: 'recon', recon: Number(b.dataset.rep) }));
  const u = $('[data-undo]', el); if (u) u.onclick = () => run(async () => { if (!await confirmBox('Undo the last reconciliation for this account? Its items become unreconciled.', 'Undo', true)) return; await db('undoLastRecon', acc); reload(); });
};

// ================= CHART OF ACCOUNTS =================
SCREENS.coa = async (el) => {
  const gifi = await db('gifiList');
  const types = await db('accountTypes');
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Chart of accounts</h1><div class="row"><input id="q" placeholder="Search" style="width:220px"><label class="row small"><input type="checkbox" id="inact"> Show inactive</label><button class="btn primary" id="add" ${S.file.readOnly ? 'disabled' : ''}>+ New account</button></div></div>
    <div class="scroll"><table class="t"><thead><tr><th>Account</th><th>Type</th><th>GIFI</th><th>HST code</th><th>Sch 1</th><th class="n">Balance</th><th></th></tr></thead><tbody></tbody></table></div>`;
  const draw = () => {
    const q = $('#q', el).value.toLowerCase(), ina = $('#inact', el).checked;
    $('tbody', el).innerHTML = S.accounts.filter(a => (ina || a.active) && (!q || a.name.toLowerCase().includes(q) || (a.gifi || '').includes(q) || a.type.toLowerCase().includes(q))).map(a => {
      const g = gifi.find(x => x.code === a.gifi);
      return `<tr class="click" data-id="${a.id}" style="${a.active ? '' : 'opacity:.5'}"><td><b>${esc(a.name)}</b>${a.system ? ' <span class="tag">built-in</span>' : ''}</td><td>${esc(a.type)}</td><td>${esc(a.gifi || '')} <span class="muted small">${esc(g ? g.desc : '')}</span></td><td>${esc(a.tax_code || '')}</td><td>${esc(a.sch1 || '')}</td><td class="n">${money(a.balance)}</td><td><button class="btn sm" data-reg="${a.id}">${isBS(a.type) ? 'Register' : 'Ledger'}</button></td></tr>`;
    }).join('');
    $$('tbody tr', el).forEach(tr => tr.onclick = e => { if (e.target.dataset.reg) { const a = S.byId[Number(e.target.dataset.reg)]; if (isBS(a.type)) go('register', { account: a.id }); else go('reports', { report: 'gl', accounts: [a.id] }); return; } editAccount(S.byId[Number(tr.dataset.id)], () => go('coa')); });
  };
  $('#q', el).oninput = draw; $('#inact', el).onchange = draw;
  $('#add', el).onclick = () => editAccount({ type: 'Expense', tax_code: 'H13' }, () => go('coa'));
  draw();
  SCREENS._gifi = gifi; SCREENS._types = types;
};
async function editAccount(a, after) {
  const gifi = SCREENS._gifi || await db('gifiList'); const types = SCREENS._types || await db('accountTypes');
  const m = modal(a.id ? 'Edit account' : 'New account', `<div class="grid g2">
    <label class="f">Name<input name="name" value="${esc(a.name || '')}"></label>
    <label class="f">Type<select name="type" ${a.system ? 'disabled' : ''}>${types.map(t => `<option ${t === a.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">GIFI code<select name="gifi"><option value="">(none)</option>${gifi.filter(g => g.sec !== 'T').map(g => `<option value="${g.code}" ${g.code === a.gifi ? 'selected' : ''}>${g.code} - ${esc(g.desc)}</option>`).join('')}</select></label>
    <label class="f">Default HST code${taxSelect('tax_code', a.tax_code || 'E')}</label>
    <label class="f">Schedule 1 line (add-back note)<input name="sch1" value="${esc(a.sch1 || '')}"></label>
    <label class="f">Account number (optional)<input name="number" value="${esc(a.number || '')}"></label>
    <label class="f" style="grid-column:span 2">Note<input name="note" value="${esc(a.note || '')}"></label>
    <label class="row small"><input type="checkbox" name="active" ${a.active === 0 ? '' : 'checked'}> Active</label></div>
    <div class="foot"><div>${a.id && !a.system ? '<button class="btn danger" data-del>Delete</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s ${S.file.readOnly ? 'disabled' : ''}>Save</button></div></div>`, 'narrow');
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const v = Object.fromEntries($$('input,select', m.el).map(i => [i.name, i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.value]));
    if (a.system) v.type = a.type;
    await db('saveAccount', { ...v, id: a.id }); m.close(); toast('Account saved.'); after && after();
  });
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { if (!await confirmBox(`Delete ${a.name}?`, 'Delete', true)) return; await db('deleteAccount', a.id); m.close(); after && after(); });
}

// ================= VENDOR RULES =================
SCREENS.rules = async (el) => {
  const rules = await db('rules');
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Vendor rules</h1><div class="row"><input id="q" placeholder="Search keyword or account" style="width:240px">
    <button class="btn" id="imp" ${S.file.readOnly ? 'disabled' : ''}>Import from a YEWP workbook…</button><button class="btn primary" id="add" ${S.file.readOnly ? 'disabled' : ''}>+ New rule</button></div></div>
    <div class="hint">A keyword found anywhere in a statement description suggests the account. The <b>lowest</b> matching rule wins, so specific names go below general words (new rules are added at the bottom). ${rules.length} rules.</div>
    <div class="scroll"><table class="t"><thead><tr><th>#</th><th>Keyword</th><th>Account</th><th>HST override</th><th>Applies to</th><th>Possibly personal</th></tr></thead><tbody></tbody></table></div>`;
  const draw = () => {
    const q = $('#q', el).value.toLowerCase();
    $('tbody', el).innerHTML = rules.filter(r => !q || r.keyword.toLowerCase().includes(q) || (r.account || '').toLowerCase().includes(q)).slice(0, 1500).map(r => `<tr class="click" data-id="${r.id}"><td class="muted">${r.seq / 10}</td><td><code>${esc(r.keyword)}</code></td><td>${esc(r.account)}</td><td>${esc(r.tax_code || '')}</td><td>${esc(r.direction || 'Both')}</td><td>${r.personal ? '<span class="tag pers">Y</span>' : ''}</td></tr>`).join('');
    $$('tbody tr', el).forEach(tr => tr.onclick = () => editRule(rules.find(r => r.id === Number(tr.dataset.id))));
  };
  const editRule = r => {
    const m = modal(r.id ? 'Edit rule' : 'New rule', `<div class="grid g2"><label class="f">Keyword<input name="keyword" value="${esc(r.keyword || '')}"></label><label class="f">Account${acctInput('acct', r.account)}</label>
      <label class="f">HST override<select name="tax_code"><option value="">Account default</option>${S.taxcodes.map(t => `<option ${t.code === r.tax_code ? 'selected' : ''}>${t.code}</option>`).join('')}</select></label>
      <label class="f">Applies to<select name="direction"><option value="">Money in and out</option><option ${r.direction === 'Out' ? 'selected' : ''}>Out</option><option ${r.direction === 'In' ? 'selected' : ''}>In</option></select></label>
      <label class="row small"><input type="checkbox" name="personal" ${r.personal ? 'checked' : ''}> Possibly personal (list for client review)</label></div>
      <div class="foot"><div>${r.id ? '<button class="btn danger" data-del>Delete</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s ${S.file.readOnly ? 'disabled' : ''}>Save</button></div></div>`, 'narrow');
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => {
      const a = acctByName(m.el.querySelector('[name=acct]').value); if (!a) return toast('Pick an account.', true);
      await db('saveRule', { id: r.id, keyword: m.el.querySelector('[name=keyword]').value, account_id: a.id, tax_code: m.el.querySelector('[name=tax_code]').value, direction: m.el.querySelector('[name=direction]').value, personal: m.el.querySelector('[name=personal]').checked });
      m.close(); go('rules');
    });
    const d = m.el.querySelector('[data-del]'); if (d) d.onclick = () => run(async () => { await db('deleteRule', r.id); m.close(); go('rules'); });
  };
  $('#q', el).oninput = draw;
  $('#add', el).onclick = () => editRule({});
  $('#imp', el).onclick = () => run(async () => {
    const replace = await confirmBox('Replace all current rules with the workbook\'s rules?\n\nOK = replace, Cancel = add them below the current rules.', 'Replace');
    const r = await api.call('rules:importYewp', replace); if (!r) return;
    toast(`Imported ${r.added} rule(s).${r.missingAccounts.length ? ' Skipped rules for accounts not in this company: ' + r.missingAccounts.slice(0, 8).join(', ') : ''}`); go('rules');
  });
  draw();
};

// ================= OPENING BALANCES =================
SCREENS.opening = async (el) => {
  const info = await db('openingInfo');
  const accts = S.accounts.filter(a => isBS(a.type) && a.active || info.balances[a.id]);
  const re = S.accounts.find(a => a.system === 're');
  const vals = { ...info.balances };
  el.innerHTML = `<h1>Opening balances</h1>
    <div class="hint">Enter last year's closing balance sheet (from last year's return / financial statements). Debit balances (assets) in the Debit column, credit balances (liabilities, shares) in the Credit column. Retained earnings is calculated so the entry balances - check it against last year's GIFI 3600. Or paste last year's GIFI below.</div>
    <div class="grid g2"><div class="card">
      <label class="f">Opening balance date (day before the first fiscal year in this file)<input type="date" name="date" value="${info.date}" style="width:180px"></label>
      <table class="t" style="margin-top:10px"><thead><tr><th>Account</th><th>GIFI</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>
      ${accts.filter(a => a.id !== re.id).map(a => `<tr data-id="${a.id}"><td>${esc(a.name)} <span class="muted small">${esc(a.type)}</span></td><td>${esc(a.gifi || '')}</td><td><input class="num" name="dr" value="${vals[a.id] > 0 ? (vals[a.id] / 100).toFixed(2) : ''}"></td><td><input class="num" name="cr" value="${vals[a.id] < 0 ? (-vals[a.id] / 100).toFixed(2) : ''}"></td></tr>`).join('')}
      <tr class="sel"><td><b>${esc(re.name)}</b> (calculated)</td><td>3600</td><td class="n" id="redr"></td><td class="n" id="recr"></td></tr>
      </tbody></table>
      <div class="row end" style="margin-top:10px"><button class="btn primary" id="save" ${S.file.readOnly ? 'disabled' : ''}>Save opening balances</button></div></div>
    <div class="card"><h3>Paste last year's GIFI (code and amount per line)</h3><p class="muted small">From the T2 summary workbook or the TaxCycle S100. Example: <code>1000 25548</code>. Amounts as shown on S100: assets and liabilities positive, accumulated amortization negative. Totals (1599, 2599, 3600...) are ignored.</p>
      <textarea id="paste" rows="16" style="width:100%"></textarea><div class="row end" style="margin-top:8px"><button class="btn" id="fill">Fill from GIFI</button></div></div></div>`;
  const recalc = () => {
    let sum = 0;
    $$('tbody tr[data-id]', el).forEach(tr => { const dr = parseMoney(tr.querySelector('[name=dr]').value) || 0, cr = parseMoney(tr.querySelector('[name=cr]').value) || 0; vals[tr.dataset.id] = dr - cr; sum += dr - cr; });
    $('#redr', el).textContent = sum < 0 ? fmt(-sum) : ''; $('#recr', el).textContent = sum > 0 ? fmt(sum) : '';
  };
  el.addEventListener('input', e => { if (e.target.name === 'dr' || e.target.name === 'cr') recalc(); });
  recalc();
  $('#fill', el).onclick = () => {
    const credit = ['Credit Card', 'Current Liability', 'HST Control', 'Payroll Liability', 'Shareholder Loan', 'Long-term Liability', 'Equity'];
    let n = 0; const miss = [];
    for (const line of $('#paste', el).value.split(/\n/)) {
      const m = line.trim().match(/^(\d{4})\D+(-?\(?[\d,]+(?:\.\d+)?\)?)/); if (!m) continue;
      const code = m[1]; let amt = parseMoney(m[2]); if (amt === null) continue;
      if (['1599', '2599', '3139', '3450', '3499', '3600', '3620', '3640', '3660', '3680', '3700', '3849'].includes(code) || Number(code) >= 8000) continue;
      let a;
      if (code === '1066' || code === '2680') a = S.accounts.find(x => x.type === 'HST Control');
      else if (code === '1300' || code === '2780') a = S.accounts.find(x => x.type === 'Shareholder Loan');
      else a = S.accounts.find(x => x.gifi === code && isBS(x.type) && x.active);
      if (!a) { miss.push(code); continue; }
      const isCr = ['2600', '2620', '2628', '2680', '2700', '2707', '2780', '2960', '3140', '3500'].includes(code) || (credit.includes(a.type) && !['1066', '1300'].includes(code));
      const ledger = isCr ? -amt : amt;
      const tr = $(`tbody tr[data-id="${a.id}"]`, el); if (!tr) continue;
      const prev = (parseMoney(tr.querySelector('[name=dr]').value) || 0) - (parseMoney(tr.querySelector('[name=cr]').value) || 0);
      const v = prev + ledger;
      tr.querySelector('[name=dr]').value = v > 0 ? (v / 100).toFixed(2) : ''; tr.querySelector('[name=cr]').value = v < 0 ? (-v / 100).toFixed(2) : ''; n++;
    }
    recalc(); toast(`Filled ${n} line(s).${miss.length ? ' No account for GIFI ' + miss.join(', ') + ' - add one in the Chart of accounts.' : ''}`);
  };
  $('#save', el).onclick = () => run(async () => {
    recalc(); const b = {}; for (const [k, v] of Object.entries(vals)) if (v) b[k] = v;
    await db('saveOpening', $('[name=date]', el).value, b); toast('Opening balances saved.'); go('opening');
  });
};

// ================= SETTINGS =================
SCREENS.settings = async (el) => {
  const s = S.settings;
  const f = (k, l, t = 'text') => `<label class="f">${l}<input name="${k}" type="${t}" value="${esc(s[k] || '')}"></label>`;
  el.innerHTML = `<h1>Company settings</h1>
    <div class="card"><div class="grid g3">${f('name', 'Corporation name')}${f('bn', 'Business number')}${f('fy_start', 'Fiscal year start (any year)', 'date')}
      <label class="f">Province<select name="province">${['ON', 'BC', 'AB', 'SK', 'MB', 'QC', 'NS', 'NB', 'NL', 'PE', 'YT', 'NT', 'NU'].map(p => `<option ${p === s.province ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="f">HST filing frequency<select name="hst_freq">${['Monthly', 'Quarterly', 'Annual'].map(p => `<option ${p === s.hst_freq ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="f">HST method<select name="hst_method">${['Regular', 'Quick Method'].map(p => `<option ${p === s.hst_method ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      ${f('contact', 'Contact person')}${f('email', 'Email')}${f('phone', 'Phone')}${f('bookkeeper', 'Bookkeeping by')}${f('reviewer', 'Reviewed by')}${f('closed_through', 'Books closed through (blocks changes on or before)', 'date')}
      <label class="f" style="grid-column:span 3">Notes<textarea name="notes" rows="3">${esc(s.notes || '')}</textarea></label></div>
      <div class="row end"><button class="btn primary" id="save" ${S.file.readOnly ? 'disabled' : ''}>Save settings</button></div></div>
    <div class="card"><h2>HST codes</h2><table class="t"><tr><th>Code</th><th>Description</th><th class="n">Rate %</th><th class="n">ITC claimable %</th><th></th></tr>
      ${S.taxcodes.map(t => `<tr data-c="${t.code}"><td><b>${t.code}</b></td><td><input name="descr" value="${esc(t.descr)}"></td><td><input name="rate" class="num" value="${+(t.rate * 100).toFixed(3)}"></td><td><input name="itc" class="num" value="${+(t.itc * 100).toFixed(3)}"></td><td><button class="btn sm" data-st ${S.file.readOnly ? 'disabled' : ''}>Save</button></td></tr>`).join('')}
      <tr data-c=""><td><input name="code" placeholder="New code" style="width:90px"></td><td><input name="descr"></td><td><input name="rate" class="num"></td><td><input name="itc" class="num" value="100"></td><td><button class="btn sm" data-st ${S.file.readOnly ? 'disabled' : ''}>Add</button></td></tr></table></div>
    <div class="card"><h2>Company file</h2><p class="small">${esc(S.file.path)}</p>
      <div class="row"><button class="btn" id="folder">Show in folder</button><button class="btn" id="bk">Back up now</button><button class="btn" id="bks">Open backups folder</button><button class="btn" id="copy">Save a copy…</button></div>
      <p class="muted small">A backup copy is made automatically the first time the file is opened for editing each day (kept 60 days) in "AoA Books Backups" next to the file. To restore, open the backup and use "Save a copy" back to the original name, or copy it in File Explorer.</p></div>
    <div class="card"><h2>AoA logo</h2><p class="muted small">Read from OneDrive › AOA Office Work › Logo. White logo for the app, black logo for printed reports.</p>
      <div class="row">${S.info.logo ? `<img src="${S.info.logo}" style="height:40px;background:#071634;padding:6px;border-radius:8px">` : '<span class="tag warn">White logo not found</span>'}${S.info.logoDark ? `<img src="${S.info.logoDark}" style="height:40px;border:1px solid #ddd;padding:6px;border-radius:8px">` : '<span class="tag warn">Black logo not found</span>'}
      <button class="btn" id="lw">Choose white logo…</button><button class="btn" id="lb">Choose black logo…</button></div></div>
    <div class="card"><h2>Audit trail</h2><div id="aud" class="scroll" style="max-height:300px"></div></div>`;
  $('#save', el).onclick = () => run(async () => { const v = Object.fromEntries($$('.card:first-of-type input,.card:first-of-type select,.card:first-of-type textarea', el).map(i => [i.name, i.value])); await db('saveSettings', v); toast('Settings saved.'); go('settings'); });
  $$('[data-st]', el).forEach(b => b.onclick = () => run(async () => {
    const tr = b.closest('tr'); const g = n => tr.querySelector(`[name=${n}]`);
    await db('saveTaxcode', { code: tr.dataset.c || g('code').value, descr: g('descr').value, rate: Number(g('rate').value) / 100, itc: Number(g('itc').value) / 100 }); toast('HST code saved.'); go('settings');
  }));
  $('#folder', el).onclick = () => api.call('file:showFolder');
  $('#bk', el).onclick = () => run(async () => toast('Backup saved: ' + await api.call('file:backupNow')));
  $('#bks', el).onclick = () => api.call('file:backups');
  $('#copy', el).onclick = () => run(async () => { const f = await api.call('file:saveAs'); if (f) toast('Saved copy: ' + f); });
  $('#lw', el).onclick = () => run(async () => { if (await api.call('logo:choose', 'white')) { S.info = await api.call('app:info'); go('settings'); } });
  $('#lb', el).onclick = () => run(async () => { if (await api.call('logo:choose', 'dark')) { S.info = await api.call('app:info'); go('settings'); } });
  const aud = await db('auditLog', 300);
  $('#aud', el).innerHTML = `<table class="t"><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr>${aud.map(a => `<tr><td class="small">${new Date(a.at).toLocaleString()}</td><td class="small">${esc(a.by)}</td><td>${esc(a.action)}</td><td class="small muted">${esc(a.detail).slice(0, 160)}</td></tr>`).join('')}</table>`;
};

// ================= YEAR-END =================
SCREENS.yearend = async (el, p) => {
  const date = p.date || fy(workDate()).end;
  const r = await db('reviewFlags', date);
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Year-end review</h1><label class="f">Fiscal year ending<input type="date" id="d" value="${r.fy.end}"></label></div>
    <div class="card">${r.flags.length ? r.flags.map(f => `<div class="flag"><span class="dot ${f.level}"></span><div style="flex:1"><b>${esc(f.text)}</b>${f.detail ? `<div class="muted small">${esc(f.detail)}</div>` : ''}</div>${f.link ? `<button class="btn sm" data-l='${esc(JSON.stringify(f.link))}'>Open</button>` : ''}</div>`).join('') : '<div class="empty">No issues found for this year.</div>'}</div>
    <div class="card"><h2>Year-end steps</h2><ol class="small" style="line-height:1.9">
      <li>Import every bank and card statement for the year; nothing left in For Review.</li><li>Reconcile each account to the year-end statement.</li>
      <li>Enter receipts paid personally (Paid personally) and items from personal statements (import them to the Shareholder Loan account).</li>
      <li>Fixed assets & CCA: put each addition in its class, check the UCC, post the amortization entry (= CCA).</li>
      <li>Journal entries: payroll (T4 totals), accounting fee accrual, income tax provision, dividends.</li>
      <li>Review the Possibly Personal report with the client; HST report vs. returns filed.</li><li>Run the GIFI report, check it balances, and save the TaxCycle GIFI file.</li>
      <li>Close the books through the year end in Company settings.</li></ol>
      <div class="row"><button class="btn" data-r="gifi">GIFI / TaxCycle</button><button class="btn" data-r="hst">HST report</button><button class="btn" data-r="personal">Possibly personal</button><button class="btn" data-r="bs">Balance sheet</button><button class="btn" data-r="pl">Profit & loss</button></div></div>`;
  $('#d', el).onchange = e => go('yearend', { date: e.target.value });
  $$('[data-r]', el).forEach(b => b.onclick = () => go('reports', { report: b.dataset.r, from: r.fy.start, to: r.fy.end }));
  $$('[data-l]', el).forEach(b => b.onclick = () => {
    const l = JSON.parse(b.dataset.l);
    if (l === 'review') go('review'); else if (l === 'fixed') go('fixed', { fy: r.fy.start }); else if (l === 'coa') go('coa'); else if (l === 'bs') go('reports', { report: 'bs', to: r.fy.end }); else if (l === 'personal') go('reports', { report: 'personal', from: r.fy.start, to: r.fy.end });
    else if (l.gl) go('reports', { report: 'gl', accounts: [l.gl], from: r.fy.start, to: r.fy.end }); else if (l.recon) go('reconcile', { account: l.recon });
    else if (l.gifiTx) go('reports', { report: 'gl', accounts: S.accounts.filter(a => a.gifi === l.gifiTx).map(a => a.id), from: r.fy.start, to: r.fy.end });
  });
};

// ================= START =================
window.addEventListener('DOMContentLoaded', () => run(async () => {
  if (typeof lockInit === 'function') lockInit();
  S.info = await api.call('app:info');
  S.file = S.info.file;
  api.on('lock:lost', d => { S.file.readOnly = true; toast(`Another PC (${d.by ? d.by.machine : '?'}) has taken over this company file. You are now read-only; your last change may not be saved.`, true); go(S.route, S.params); });
  api.on('lock:available', () => toast('The other PC has closed this company file. Click "Try to edit" to switch to editing.'));
  api.on('file:reloaded', () => { toast('Updated with the latest changes from the other PC.'); go(S.route, S.params); });
  api.on('open:file', f => openCompany(f));
  api.on('menu', a => { if (a === 'close') closeCompany(); });
  const q = new URLSearchParams(location.search).get('open');
  api.on('trk:lockLost', d => { toast(`Another PC (${d.by ? d.by.machine : '?'}) took over the tracker. It is read-only here now.`, true); if (TRACKER_ROUTES.includes(S.route)) go(S.route, S.params); });
  api.on('trk:reloaded', async () => { try { S.tracker = await api.call('trk:info'); } catch (_) { } if (TRACKER_ROUTES.includes(S.route) && !document.querySelector('.mbg,.viewer')) go(S.route, S.params); });
  api.on('trk:available', () => toast('The other PC closed the tracker. Use "Try to edit" on a tracker screen to edit here.'));
  api.on('trk:syncing', v => { if (S.tracker) S.tracker.syncing = v; });
  api.on('trk:synced', r => { setTimeout(() => docQueue(), 1500); const rem = (r.removed || []).length, kep = (r.kept || []).length; if (rem || kep) toast([rem ? `${rem} response(s) deleted in Google Forms were removed` : '', kep ? `${kep} deleted response(s) had work on them – see This week` : ''].filter(Boolean).join(' · ')); if ((r.added && r.added.length) || rem || kep) { if (r.added && r.added.length) toast(`${r.added.length} new checklist submission(s)`); if (!(S.file && S.file.open && S.mode === 'books') && !document.querySelector('.mbg,.viewer')) go(S.route, S.params); } });
  // TaxCycle files read again: lists show the new status / details
  api.on('tc:scanned', r => { if (r && (r.t1 || r.t1new || r.t2 || r.t2new || r.unlinked) && !(S.file && S.file.open && S.mode === 'books') && !document.querySelector('.mbg,.viewer') && TRACKER_ROUTES.includes(S.route)) go(S.route, S.params); });
  api.on('nav', d => go(d.route, d.params || {}));
  api.on('trk:saveError', d => toast(d.message, true));
  api.on('trk:notice', d => toast(d.message, true));
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.querySelectorAll('.mbg,.viewer').forEach(m => m.remove()); go('find'); } });
  S.tracker = S.info.tracker;
  setTimeout(() => docQueue(), 8000);
  if (q) { await openCompany(q); return; }
  go('week');
}));

// ================= QUICKBOOKS IMPORT =================
const QB_EXISTING = [
  [/opening bal.*equity|retained earnings/i, 're'], [/gst|hst|sales tax|tax payable/i, 'hst'], [/shareholder|due to (owner|director)|owner.*loan|director.*loan/i, 'sl'],
  [/accounts receivable|a\/r/i, 'Accounts Receivable'], [/accounts payable|a\/p|accrued/i, 'Accounts Payable & Accrued Liabilities'],
  [/meal|entertainment/i, 'Meals & Entertainment'], [/insurance/i, 'Insurance'], [/^rent|rent expense|lease expense/i, 'Rent'], [/telephone|phone|cell/i, 'Telephone'], [/internet/i, 'Internet'],
  [/bank (service )?charge|bank fee|service charge/i, 'Bank Charges'], [/interest (expense|paid)/i, 'Interest Expense'], [/interest (income|earned)/i, 'Interest Income'],
  [/office supplies|stationery/i, 'Office Supplies'], [/office/i, 'Office Expenses'], [/legal/i, 'Legal Fees'], [/accounting|bookkeeping/i, 'Accounting Fees'], [/professional|consult/i, 'Professional Fees'],
  [/advertis|marketing|promotion/i, 'Advertising & Promotion'], [/travel/i, 'Travel'], [/fuel|gas\b|gasoline/i, 'Vehicle - Fuel'], [/auto|vehicle|car /i, 'Vehicle - Repairs, Insurance & Lease'],
  [/repair|maintenance/i, 'Repairs & Maintenance'], [/wage|salar|payroll expense/i, 'Salaries & Wages'], [/subcontract/i, 'Subcontractors (Operating)'], [/software|subscription|computer exp/i, 'Software & Subscriptions'],
  [/utilit|hydro/i, 'Office Utilities'], [/licen|permit/i, 'Licences & Business Taxes'], [/membership|dues/i, 'Memberships'], [/deliver|shipping|freight|postage|courier/i, 'Delivery & Freight'],
  [/training|education/i, 'Training & Education'], [/depreciation|amortization expense/i, 'Amortization Expense'], [/cost of goods|cogs|purchases/i, 'Purchases / Cost of Goods'],
  [/income tax/i, 'Current Income Taxes'], [/sales|revenue|fees earned|service income|consulting income/i, 'Sales / Revenue'], [/dividend/i, 'Dividends Declared'], [/common share|capital stock|share capital/i, 'Common Shares'],
  [/uncategori[sz]ed (expense|asset|income)|ask my accountant|suspense/i, 'Suspense - Ask Client']
];
function qbGuessType(n) {
  if (/chequing|checking|savings|bank|cash on hand|petty cash/i.test(n)) return 'Bank';
  if (/visa|mastercard|amex|american express|credit card/i.test(n)) return 'Credit Card';
  if (/accum|depreciation/i.test(n) && !/expense/i.test(n)) return 'Accumulated Amortization';
  if (/equipment|vehicle|computer|furniture|leasehold|building/i.test(n)) return 'Fixed Asset';
  if (/receivable|undeposited|prepaid|deposit/i.test(n)) return 'Current Asset';
  if (/payable|accrued|wages payable/i.test(n)) return 'Current Liability';
  if (/loan|mortgage|cebas|ceba/i.test(n)) return 'Long-term Liability';
  if (/income|revenue|sales/i.test(n)) return 'Revenue';
  return 'Expense';
}
function qbGuess(name) {
  const ex = acctByName(name);
  if (ex) return { id: ex.id };
  for (const [re, target] of QB_EXISTING) if (re.test(name)) {
    const a = ['re', 'hst', 'sl'].includes(target) ? S.accounts.find(x => x.system === target) : acctByName(target);
    if (a) return { id: a.id };
  }
  const type = qbGuessType(name);
  return { create: true, type, gifi: { Bank: '1000', 'Credit Card': '2707', 'Current Asset': '1480', 'Current Liability': '2960', 'Long-term Liability': '3140', 'Fixed Asset': '1740', 'Accumulated Amortization': '1741', Revenue: '8000', Expense: '9270' }[type] || '' };
}
SCREENS.quickbooks = async (el) => {
  const hist = await db('qbImports');
  const gifi = await db('gifiList'); const types = await db('accountTypes');
  el.innerHTML = `<h1>Import from QuickBooks</h1>
    <div class="grid g2"><div class="card"><h3>1. Export the Journal from QuickBooks</h3><ol class="small" style="line-height:1.8">
      <li><b>QuickBooks Desktop:</b> Reports › Accountant &amp; Taxes › <b>Journal</b>. Dates: from the first day you want to the last. Click Customize Report and make sure Trans #, Type, Date, Num, Name, Memo, Account, Debit and Credit are shown. Then Excel › Create New Worksheet › save as .xlsx.</li>
      <li><b>QuickBooks Online</b> (client added you as accountant): Reports › search <b>Journal</b> › set the dates › Run report › Export › Export to Excel.</li>
      <li>One file can hold several years. Export each company separately.</li></ol></div>
    <div class="card"><h3>2. Choose how to bring it in</h3><div class="small" style="line-height:1.7">
      <b>All transactions</b> - every QuickBooks entry comes in as a journal entry (types like "QB Expense", "QB Invoice"). You get full prior-year P&amp;L, balance sheet, GL and comparatives.<br>
      <b>Closing balances only</b> - one opening balance entry at the date you pick (income and expenses roll into retained earnings). Use this when you only need last year's closing numbers.</div>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="pick" ${S.file.readOnly ? 'disabled' : ''}>Choose QuickBooks Journal file…</button></div></div></div>
    <div id="qbmap"></div>
    <div class="card"><h2>QuickBooks imports</h2>${hist.length ? `<table class="t"><tr><th>When</th><th>File</th><th>By</th><th class="n">Entries</th><th></th></tr>${hist.map(h => `<tr><td>${new Date(h.at).toLocaleString()}</td><td>${esc(h.file.replace(/^QuickBooks: /, ''))}</td><td>${esc(h.by)}</td><td class="n">${h.rows}</td><td><button class="btn sm danger" data-u="${h.id}" ${S.file.readOnly ? 'disabled' : ''}>Undo import</button></td></tr>`).join('')}</table>` : '<div class="muted">None yet.</div>'}</div>`;
  $$('[data-u]', el).forEach(b => b.onclick = () => run(async () => { if (!await confirmBox('Remove every transaction from this QuickBooks import?', 'Undo import', true)) return; await db('undoQbImport', Number(b.dataset.u)); toast('Import removed.'); go('quickbooks'); }));
  $('#pick', el).onclick = () => run(async () => {
    const q = await api.call('qb:read'); if (!q) return;
    const existing = await db('qbExistingCount', q.from, q.to);
    const map = Object.fromEntries(q.accounts.map(a => { const g = qbGuess(a.name); return [a.name, { gifi: '', ...g, name: a.name }]; }));
    const box = $('#qbmap', el);
    const draw = () => {
      box.innerHTML = `<div class="card"><h2>${esc(q.file)}</h2>
        <div class="row" style="margin-bottom:10px"><span class="tag rule">${q.txns.length} balanced entries</span><span class="muted">${q.from} to ${q.to}</span>
          ${q.bad.length ? `<span class="tag err">${q.bad.length} entr${q.bad.length === 1 ? 'y' : 'ies'} skipped - ${esc(q.bad.slice(0, 3).map(b => `row ${b.row}: ${b.reason}`).join('; '))}</span>` : ''}
          ${existing ? `<span class="tag warn">This company already has ${existing} transaction(s) in that period - importing could double count</span>` : ''}</div>
        <div class="row" style="margin-bottom:10px"><label class="row"><input type="radio" name="mode" value="detail" checked> All transactions</label>
          <label class="row"><input type="radio" name="mode" value="balances"> Closing balances only, as at <input type="date" name="asof" value="${q.to}"></label></div>
        <div class="hint">Match each QuickBooks account to an AoA account (that gives it the GIFI code), or create it. Guesses are filled in - check them, especially bank and card accounts.</div>
        <div class="scroll" style="max-height:52vh"><table class="t"><thead><tr><th>QuickBooks account</th><th class="n">Lines</th><th class="n">Net (Dr + / Cr -)</th><th>Map to AoA account</th><th>…or create as type</th><th>GIFI for new account</th></tr></thead><tbody>
        ${q.accounts.map(a => { const m = map[a.name]; const cur = m.id ? S.byId[m.id] : null; return `<tr data-n="${esc(a.name)}"><td><b>${esc(a.name)}</b></td><td class="n">${a.lines}</td><td class="n">${money(a.net)}</td>
          <td>${acctInput('a', cur ? cur.name : '', m.create ? 'placeholder="(create new)"' : '')}</td>
          <td><select name="t" ${m.create ? '' : 'disabled'}>${types.map(t => `<option ${t === m.type ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
          <td><select name="g" ${m.create ? '' : 'disabled'}><option value="">(none)</option>${gifi.filter(g => g.sec !== 'T').map(g => `<option value="${g.code}" ${g.code === m.gifi ? 'selected' : ''}>${g.code} ${esc(g.desc)}</option>`).join('')}</select></td></tr>`; }).join('')}
        </tbody></table></div>
        <div class="foot"><span class="muted small">Leave "Map to" empty to create the account. Undo is available below if anything looks wrong.</span><button class="btn primary" id="go">Import</button></div></div>`;
      $$('tbody tr', box).forEach(tr => {
        const m = map[tr.dataset.n];
        tr.querySelector('[name=a]').oninput = e => { const a = acctByName(e.target.value); if (a) { m.id = a.id; m.create = false; } else if (!e.target.value.trim()) { m.id = null; m.create = true; m.type = m.type || qbGuessType(tr.dataset.n); } tr.querySelector('[name=t]').disabled = !m.create; tr.querySelector('[name=g]').disabled = !m.create; e.target.classList.toggle('bad', !!e.target.value.trim() && !a); };
        tr.querySelector('[name=t]').onchange = e => { m.type = e.target.value; const d = { Bank: '1000', 'Credit Card': '2707', Revenue: '8000' }[m.type]; if (d) { m.gifi = d; tr.querySelector('[name=g]').value = d; } };
        tr.querySelector('[name=g]').onchange = e => { m.gifi = e.target.value; };
      });
      $('#go', box).onclick = () => run(async () => {
        const mode = $('[name=mode]:checked', box).value, asOf = $('[name=asof]', box).value;
        const payload = {};
        for (const [n, m] of Object.entries(map)) payload[n] = m.create ? { create: { name: n, type: m.type || qbGuessType(n), gifi: m.gifi || null, tax_code: ['Expense', 'Cost of Sales', 'Revenue'].includes(m.type) ? 'H13' : 'E' } } : m.id;
        const newOnes = Object.values(map).filter(m => m.create).length;
        if (!await confirmBox(`Import ${mode === 'detail' ? q.txns.length + ' entries' : 'closing balances as at ' + asOf}${newOnes ? ` and create ${newOnes} new account(s)` : ''}?`, 'Import')) return;
        const res = await db('importQuickBooks', q.txns, payload, { file: q.file, mode, asOf });
        toast(`QuickBooks import done (${res.txns} entries read).`);
        go('reports', { report: 'tb', to: mode === 'detail' ? q.to : asOf });
      });
    };
    draw();
  });
};

// ================= FIXED ASSETS & CCA =================
const CCA_DEFAULT_BY_GIFI = { '1740': ['8', 0.2, '1741'], '1742': ['10', 0.3, '1743'], '1774': ['50', 0.55, '1775'], '1900': ['13', 0.2, '1901'] };
SCREENS.fixed = async (el, p) => {
  const base = fy(p.fy || workDate());
  const s = await db('ccaSchedule', base.start);
  const ct = await db('assetContinuity', base.start);
  const ro = S.file.readOnly;
  const years = []; { let y = fy(S.settings.fy_start || base.start).start; const last = fy(addMonths(fy(workDate()).start, 12)).start; for (let i = 0; i < 15 && y <= last; i++) { years.push(y); y = addMonths(y, 12); } if (!years.includes(base.start)) years.push(base.start); }
  const cents = v => (v === null || v === undefined ? '' : (v / 100).toFixed(2));
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Fixed assets & CCA</h1>
      <div class="row"><label class="f">Fiscal year<select id="fy">${years.sort().map(y => `<option value="${y}" ${y === base.start ? 'selected' : ''}>${y} to ${fy(y).end}</option>`).join('')}</select></label>
      <button class="btn" id="xl" style="margin-top:18px">Excel</button><button class="btn" id="pdf" style="margin-top:18px">PDF</button></div></div>
    <div class="hint">AoA convention: book amortization = CCA claimed. Enter last year's closing UCC per class once (from Schedule 8) - later years carry forward. Additions fill in from the books when a class has its own fixed asset account. Leave a cell empty to use the automatic amount; type a number to override. TaxCycle's Schedule 8 has the final say on special rules (class 10.1 limits, immediate expensing, class 12/13/14.1).</div>
    <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">CCA schedule</h2>
      <div class="row"><label class="f">First-year factor this year (x rate on additions)<input id="fac" class="num" style="width:110px" value="${s.factorSaved || ''}" placeholder="${s.factor}" ${ro ? 'disabled' : ''}></label>
      <span class="muted small" style="max-width:360px;margin-top:14px">1.5 = accelerated investment incentive (property acquired 2025-2029), 1.0 = half-year rule suspended (2024), 0.5 = normal half-year rule.</span>
      <button class="btn" id="auto" style="margin-top:18px" ${ro ? 'disabled' : ''}>Set up classes from the chart</button><button class="btn primary" id="addcls" style="margin-top:18px" ${ro ? 'disabled' : ''}>+ Class</button></div></div>
      <div class="scroll" style="margin-top:10px;max-height:none"><table class="t" id="cca"><colgroup><col style="width:50px"><col style="width:18%"><col style="width:52px"><col><col><col><col style="width:70px"><col><col><col><col style="width:150px"></colgroup><thead><tr><th>Class</th><th>Description / accounts</th><th class="n">Rate</th><th class="n">Opening UCC</th><th class="n">Additions</th><th class="n">Disposals <span class="muted small">(lesser of cost or proceeds)</span></th><th class="n">First-year factor</th><th class="n">Maximum CCA</th><th class="n">CCA claimed</th><th class="n">Closing UCC</th><th></th></tr></thead><tbody>
      ${s.lines.map(x => `<tr data-r="${x.row.id}"><td><b>${esc(x.row.cls)}</b></td><td>${esc(x.row.descr)}<div class="muted small">${esc(x.row.asset_name || 'no asset account')} · ${esc(x.row.accum_name || 'no accum. account')}</div></td><td class="n">${+(x.row.rate * 100).toFixed(2)}%</td>
        <td><input class="num" name="open_ucc" value="${x.openSource === 'entered' ? cents(x.open) : ''}" placeholder="${cents(x.open)}" title="${x.openSource === 'carried' ? 'Carried from last year' : x.openSource === 'entered' ? 'Entered' : 'Enter last year\'s closing UCC'}" ${ro ? 'disabled' : ''}></td>
        <td><input class="num" name="additions" value="${x.additionsAuto ? '' : cents(x.additions)}" placeholder="${cents(x.additions)}" title="Books: ${fmt(x.glAdditions)}" ${ro ? 'disabled' : ''}></td>
        <td><input class="num" name="disposals" value="${x.disposals ? cents(x.disposals) : ''}" placeholder="0.00" ${ro ? 'disabled' : ''}></td>
        <td><input class="num" name="factor" style="width:70px" value="${x.factorAuto ? '' : x.factor}" placeholder="${x.factor}" ${ro ? 'disabled' : ''}></td>
        <td class="n">${fmt(x.max)}</td>
        <td><input class="num" name="claim" value="${x.claimAuto ? '' : cents(x.claim)}" placeholder="${cents(x.claim)}" ${ro ? 'disabled' : ''}></td>
        <td class="n"><b>${fmt(x.closing)}</b>${x.recapture ? `<div><span class="tag err">recapture ${fmt(x.recapture)}</span></div>` : ''}${x.terminal ? `<div><span class="tag warn">terminal loss ${fmt(x.terminal)}</span></div>` : ''}</td>
        <td style="white-space:nowrap"><label class="small" title="No assets left in the class at year end: the remaining UCC is a terminal loss"><input type="checkbox" name="terminal" ${x.terminal ? 'checked' : ''} ${ro ? 'disabled' : ''}> empty</label> <button class="btn sm" data-edit ${ro ? 'disabled' : ''}>Edit</button></td></tr>`).join('') || '<tr><td colspan="11" class="empty">No CCA classes yet. Click "Set up classes from the chart" or "+ Class".</td></tr>'}
      </tbody><tfoot><tr class="sel"><td colspan="3"><b>Total</b></td><td class="n"><b>${fmt(s.totals.open)}</b></td><td class="n"><b>${fmt(s.totals.additions)}</b></td><td class="n"><b>${fmt(s.totals.disposals)}</b></td><td></td><td class="n"><b>${fmt(s.totals.max)}</b></td><td class="n"><b>${fmt(s.totals.claim)}</b></td><td class="n"><b>${fmt(s.totals.closing)}</b></td><td></td></tr></tfoot></table></div></div>
    <div class="grid g2">
      <div class="card"><h2>Checks</h2>
        ${s.additionsCheck.length ? s.additionsCheck.map(a => `<div class="flag"><span class="dot ${a.diff ? 'warn' : 'info'}"></span><div style="flex:1"><b>${esc(a.name)}</b><div class="small muted">Additions in the books ${fmt(a.books)} · in the CCA schedule ${fmt(a.schedule)}${a.diff ? ` · <b>difference ${fmt(a.diff)}</b>` : ' · agree'}</div></div></div>`).join('') : '<div class="muted small">No fixed asset additions this year.</div>'}
        <div class="flag"><span class="dot ${s.bookedAmort === s.totals.claim ? 'info' : 'warn'}"></span><div style="flex:1"><b>Amortization booked ${fmt(s.bookedAmort)} · CCA claimed ${fmt(s.totals.claim)}</b><div class="small muted">${s.bookedAmort === s.totals.claim ? 'They agree.' : 'Post the amortization entry to make them agree.'} Schedule 1: add back amortization, deduct CCA.</div></div></div>
        ${s.totals.recapture ? `<div class="flag"><span class="dot warn"></span><div><b>Recapture ${fmt(s.totals.recapture)}</b><div class="small muted">Taxable - include on Schedule 1.</div></div></div>` : ''}
        ${s.totals.terminal ? `<div class="flag"><span class="dot warn"></span><div><b>Terminal loss ${fmt(s.totals.terminal)}</b><div class="small muted">Deductible - Schedule 1.</div></div></div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn primary" id="post" ${ro ? 'disabled' : ''}>${s.amortTxn ? 'Re-post' : 'Post'} amortization entry (${fmt(s.totals.claim)})</button>${s.amortTxn ? `<button class="btn" id="openam">Open entry</button>` : ''}</div>
        <p class="muted small">Dated ${s.fy.end}: debit Amortization Expense, credit each class's accumulated amortization account. Re-posting replaces the earlier entry.</p></div>
      <div class="card"><h2>Book continuity</h2><div id="cont"></div><p class="muted small">From the ledger. Disposals: record the sale by journal entry (remove cost and accumulated amortization, book the gain or loss), then enter the proceeds or cost, whichever is less, in the CCA schedule.</p></div>
    </div>`;
  const contModel = ccaContinuityModel(ct);
  $('#cont', el).innerHTML = renderReport(contModel).replace('<div class="rep">', '<div class="rep" style="border:none;padding:0">');
  $('#fy', el).onchange = e => go('fixed', { fy: e.target.value });
  $('#fac', el).onchange = e => run(async () => { await db('setCcaFactor', base.start, e.target.value.trim()); go('fixed', { fy: base.start }); });
  $$('#cca tbody tr[data-r]', el).forEach(tr => {
    const id = Number(tr.dataset.r);
    $$('input[name]', tr).forEach(inp => inp.onchange = () => run(async () => {
      const k = inp.name; let v;
      if (k === 'terminal') v = inp.checked ? 1 : 0;
      else if (k === 'factor') v = inp.value.trim() === '' ? '' : Number(inp.value);
      else { const c = parseMoney(inp.value); if (inp.value.trim() !== '' && c === null) return toast('Enter a number.', true); v = inp.value.trim() === '' ? '' : c; }
      await db('saveCcaYear', id, base.start, { [k]: v }); go('fixed', { fy: base.start });
    }));
    tr.querySelector('[data-edit]').onclick = () => editCcaRow(s.lines.find(x => x.row.id === id).row, base.start);
  });
  $('#addcls', el).onclick = () => editCcaRow({}, base.start);
  $('#auto', el).onclick = () => run(async () => {
    const have = new Set(s.lines.map(x => x.row.asset_acct));
    let n = 0;
    for (const a of S.accounts.filter(a => a.type === 'Fixed Asset' && a.active && !have.has(a.id))) {
      const d = CCA_DEFAULT_BY_GIFI[a.gifi]; if (!d) continue;
      const acc = S.accounts.find(x => x.type === 'Accumulated Amortization' && x.gifi === d[2]);
      await db('saveCcaRow', { descr: a.name, cls: d[0], rate: d[1], asset_acct: a.id, accum_acct: acc ? acc.id : null }); n++;
    }
    toast(n ? `Added ${n} class(es) - check the class and rate of each.` : 'Every fixed asset account already has a class.'); go('fixed', { fy: base.start });
  });
  $('#post', el).onclick = () => run(async () => {
    if (!await confirmBox(`Post the amortization entry for the year ending ${s.fy.end}: ${fmt(s.totals.claim)}?`, 'Post entry')) return;
    await db('postAmortization', base.start); toast('Amortization entry posted.'); go('fixed', { fy: base.start });
  });
  if ($('#openam', el)) $('#openam', el).onclick = () => openTxn(s.amortTxn, () => go('fixed', { fy: base.start }));
  const ccaModel = ccaScheduleModel(s);
  const title = `${S.settings.name} - Fixed assets and CCA - ${s.fy.end}`;
  $('#xl', el).onclick = () => run(() => api.call('export:xlsx', { title, sheets: [toSheet(ccaModel), toSheet(contModel)] }));
  $('#pdf', el).onclick = () => run(() => api.call('export:pdf', { title, landscape: true, html: printHtml({ ...ccaModel, printHtml: renderReport(ccaModel).replace(/^<div class="rep">/, '<div>') + '<div style="page-break-before:always"></div>' + renderReport(contModel).replace(/^<div class="rep">/, '<div>') }) }));
};
function ccaScheduleModel(s) {
  const rows = s.lines.map(x => ({ cells: [x.row.cls, x.row.descr, `${+(x.row.rate * 100).toFixed(2)}%`, N(x.open), N(x.additions), N(x.disposals), String(x.factor), N(x.claim), N(x.closing), x.recapture ? 'Recapture ' + fmt(x.recapture) : x.terminal ? 'Terminal loss ' + fmt(x.terminal) : ''] }));
  rows.push({ cls: 'gt', cells: ['Total', '', '', N(s.totals.open), N(s.totals.additions), N(s.totals.disposals), '', N(s.totals.claim), N(s.totals.closing), ''] });
  return { title: 'Capital cost allowance (CCA) schedule', period: `Fiscal year ${niceDate(s.fy.start)} to ${niceDate(s.fy.end)} · book amortization = CCA claimed`, plain: true, landscape: true, rows,
    cols: [{ t: 'Class', w: 7 }, { t: 'Description', l: 1, w: 34 }, { t: 'Rate' }, { t: 'Opening UCC' }, { t: 'Additions' }, { t: 'Disposals' }, { t: 'First-year factor' }, { t: 'CCA claimed' }, { t: 'Closing UCC' }, { t: 'Note', l: 1, w: 22 }] };
}
function ccaContinuityModel(ct) {
  const rows = [{ cls: 'h', cells: ['Cost', '', '', '', ''] }];
  for (const a of ct.cost) rows.push({ cls: 'ind', cells: [a.name, N(a.open), N(a.additions), N(-a.disposals), N(a.close)] });
  rows.push({ cls: 'st', cells: ['Total cost', N(ct.totals.costOpen), N(ct.totals.costAdd), N(-ct.totals.costDisp), N(ct.totals.costClose)] });
  rows.push({ cls: 'h', cells: ['Accumulated amortization', '', '', '', ''] });
  for (const a of ct.accum) rows.push({ cls: 'ind', cells: [a.name, N(a.open), N(a.amortization), N(-a.disposals), N(a.close)] });
  rows.push({ cls: 'st', cells: ['Total accumulated amortization', N(ct.totals.accOpen), N(ct.totals.accAmort), N(-ct.totals.accDisp), N(ct.totals.accClose)] });
  rows.push({ cls: 'gt', cells: ['Net book value', N(ct.totals.costOpen - ct.totals.accOpen), '', '', N(ct.totals.costClose - ct.totals.accClose)] });
  return { title: 'Fixed asset continuity', period: `Fiscal year ${niceDate(ct.fy.start)} to ${niceDate(ct.fy.end)}`, plain: true, rows,
    cols: [{ t: '', w: 38 }, { t: 'Opening' }, { t: 'Additions / amortization' }, { t: 'Disposals' }, { t: 'Closing' }] };
}
function editCcaRow(r, fyStart) {
  const classes = [['1', 'Buildings', 0.04], ['3', 'Buildings before 1988', 0.05], ['6', 'Frame buildings, fences', 0.10], ['8', 'Furniture, fixtures, equipment', 0.20], ['10', 'Vehicles', 0.30], ['10.1', 'Passenger vehicle over the cost limit', 0.30], ['12', 'Software, small tools', 1.00], ['13', 'Leasehold improvements (enter 1 / lease years)', 0.20], ['14.1', 'Goodwill, intangibles', 0.05], ['16', 'Taxis, heavy trucks', 0.40], ['17', 'Paving, parking lots', 0.08], ['43', 'M&P machinery', 0.30], ['46', 'Data network equipment', 0.30], ['50', 'Computers', 0.55], ['53', 'M&P machinery (2016-2025)', 0.50], ['54', 'Zero-emission vehicles', 0.30], ['55', 'Zero-emission vehicles (other)', 0.40]];
  const m = modal(r.id ? 'Edit CCA class' : 'New CCA class', `<div class="grid g2">
    <label class="f">CCA class<select name="pick"><option value="">Pick a common class…</option>${classes.map(c => `<option value="${c[0]}" ${c[0] === r.cls ? 'selected' : ''}>Class ${c[0]} - ${esc(c[1])} (${c[2] * 100}%)</option>`).join('')}</select></label>
    <label class="f">Class (as on Schedule 8)<input name="cls" value="${esc(r.cls || '')}"></label>
    <label class="f">Description<input name="descr" value="${esc(r.descr || '')}"></label>
    <label class="f">Rate %<input name="rate" class="num" value="${r.rate ? +(r.rate * 100).toFixed(3) : ''}"></label>
    <label class="f">Fixed asset account${acctSelect('asset_acct', r.asset_acct, a => ['Fixed Asset', 'Long-term Asset'].includes(a.type), '', '(none)')}</label>
    <label class="f">Accumulated amortization account${acctSelect('accum_acct', r.accum_acct, a => a.type === 'Accumulated Amortization', '', '(none)')}</label></div>
    <p class="muted small">Several classes can share one fixed asset account (e.g. equipment in class 8 and 50); then enter their additions by hand.</p>
    <div class="foot"><div>${r.id ? '<button class="btn danger" data-del>Delete class</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`, 'narrow');
  const g = n => m.el.querySelector(`[name=${n}]`);
  g('pick').onchange = () => { const c = classes.find(x => x[0] === g('pick').value); if (c) { g('cls').value = c[0]; g('rate').value = c[2] * 100; if (!g('descr').value) g('descr').value = c[1]; } };
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    await db('saveCcaRow', { id: r.id, cls: g('cls').value, descr: g('descr').value, rate: Number(g('rate').value) / 100, asset_acct: Number(g('asset_acct').value) || null, accum_acct: Number(g('accum_acct').value) || null });
    m.close(); go('fixed', { fy: fyStart });
  });
  const d = m.el.querySelector('[data-del]'); if (d) d.onclick = () => run(async () => { if (!await confirmBox('Delete this class and its entries for every year?', 'Delete', true)) return; await db('deleteCcaRow', r.id); m.close(); go('fixed', { fy: fyStart }); });
}

// ---------- "4 of 10 selected" under every list with tick boxes ----------
// Any table (or list) with three or more row tick boxes gets a line under it that counts what is ticked.
(function selCounts() {
  const rowBoxes = t => [...t.querySelectorAll('tbody input[type=checkbox], .apick-list input[data-a], .scroll input[type=checkbox]')].filter(c => !c.closest('thead'));
  const update = t => {
    const boxes = rowBoxes(t); let line = t._selLine;
    if (boxes.length < 3) { if (line) line.remove(); t._selLine = null; return; }
    if (!line || !line.isConnected) { line = document.createElement('div'); line.className = 'selcount small'; t.insertAdjacentElement('afterend', line); t._selLine = line; }
    const n = boxes.filter(c => c.checked).length;
    const html = `<b>${n}</b> of ${boxes.length} selected`; if (line.innerHTML !== html) line.innerHTML = html; // unchanged text = no DOM change (no observer loop)
  };
  const scan = () => document.querySelectorAll('table').forEach(t => { if (t.closest('.apick-panel')) return; if (rowBoxes(t).length >= 3 || t._selLine) update(t); });
  let tm = null; new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(scan, 120); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('change', e => { if (e.target && e.target.type === 'checkbox') { const t = e.target.closest('table'); if (t) setTimeout(() => update(t), 0); } }, true);
  document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('button')) setTimeout(scan, 150); }, true);
})();
