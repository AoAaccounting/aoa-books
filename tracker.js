'use strict';
/* AoA Books - T1 returns, T2 jobs, combined Clients tracker and the Google link */
const T1_STAGES = ['New', 'Docs complete', 'Slips pulled', 'Prepared', 'Client informed', 'Paid', 'T183 signed', 'Filed', 'Package sent'];
const T2_STAGES = ['Engagement letter', 'Docs received', 'Bookkeeping', 'Reconciled', 'Year-end review', 'Return prepared', 'Client informed', 'T183 signed', 'Fees paid', 'Filed', 'Package sent'];
const TRACKER_ROUTES = ['week', 'outreach', 'invoices', 'find', 'todo', 'payments', 'deadlines', 'clients', 't1', 't2jobs', 'corps', 'hst', 'payroll', 'engage', 'glink', 'buildfiles', 'cra'];
const tc = (m, ...a) => trk.call(m, ...a);
const shortDate = s => s ? niceDate(String(s).slice(0, 10)) : '';
function daysUntil(d) { if (!d) return null; return Math.round((new Date(d + 'T00:00:00Z') - new Date(today() + 'T00:00:00Z')) / 86400000); }
function dueCell(due, done) {
  if (!due) return '<span class="muted">-</span>';
  const n = daysUntil(due);
  if (done) return `<span class="muted">${shortDate(due)}</span>`;
  if (n < 0) return `<span class="tag err" title="${due}">${-n} day${n === -1 ? '' : 's'} overdue</span>`;
  if (n <= 14) return `<span class="tag warn" title="${due}">due in ${n} day${n === 1 ? '' : 's'}</span>`;
  return shortDate(due);
}
function stageSelect(stages, value, extra = '') { return `<select ${extra}>${stages.map(s => `<option ${s === value ? 'selected' : ''}>${s}</option>`).join('')}</select>`; }

// ---------- tracker gate ----------
// AoA's Microsoft 365 app registration (identifiers, not secrets)
const MS_DEFAULT = { tenant: 'b3046989-47ea-4cdd-81a1-99735fff7170', client: '0e52434a-2e31-4ff0-9d7c-97ce527186ca' };
async function trackerGate(el) {
  const info = await api.call('trk:info');
  S.tracker = info;
  if (info.open) return true;
  if (info.web) { // phone / browser: sign in to Microsoft 365, then the shared tracker opens from OneDrive
    if (!info.signedIn) {
      el.innerHTML = `<div class="welcome"><h1>AoA Books</h1><div class="banner" style="margin:12px 0">Sign in with the firm's Microsoft account to open the client tracker. Client details stay in OneDrive; nothing is kept on this phone.</div><button class="btn primary" id="msweb">Sign in with Microsoft</button></div>`;
      $('#msweb', el).onclick = () => run(() => api.call('ms:signIn'));
      return false;
    }
    el.innerHTML = '<div class="welcome"><div class="muted">Opening the tracker from OneDrive…</div></div>';
    try { S.tracker = await api.call('trk:open'); } catch (e) { el.innerHTML = `<div class="welcome"><div class="banner err">${esc(e.message)}</div><button class="btn" id="retry">Try again</button></div>`; $('#retry', el).onclick = () => go(S.route, S.params); return false; }
    return !!S.tracker.open;
  }
  if (info.encrypted) { // shared + encrypted tracker: this PC needs the Microsoft 365 sign-in first
    el.innerHTML = `<div class="welcome"><div class="banner" style="margin-bottom:12px">The tracker is shared through Microsoft 365 and encrypted. Sign in once on this PC with the firm's Microsoft account to open it.</div>
      <div class="grid g2" style="max-width:700px"><label class="f">Directory (tenant) ID<input id="mtn" value="${esc(MS_DEFAULT.tenant)}"></label><label class="f">Application (client) ID<input id="mcl" value="${esc(MS_DEFAULT.client)}"></label></div>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="msin">Sign in to Microsoft 365…</button></div></div>`;
    $('#msin', el).onclick = () => run(async () => { await api.call('ms:signIn', $('#mtn', el).value, $('#mcl', el).value); const r = await api.call('trk:open', 'edit'); S.tracker = r; if (r.open) go(S.route, S.params); });
    return false;
  }
  const what = { todo: 'The to-do list', deadlines: 'Other deadlines', engage: 'The engagement letter builder', corps: 'Corporations', hst: 'The GST/HST tracker', payroll: 'The payroll tracker', find: 'Find a client', clients: 'The Clients tracker', t1: 'T1 returns', t2jobs: 'T2 jobs', glink: 'The Google link' }[S.route] || 'This screen';
  el.innerHTML = `<div class="welcome"><div class="banner" style="margin-bottom:12px">${what} needs the tracker file. Click <b>Create the tracker…</b> once (or <b>Open an existing tracker…</b> on your other PCs) and this screen opens.</div><div class="hero">${S.info.logo ? `<img src="${S.info.logo}">` : ''}<h1>Client tracker</h1>
    <div style="opacity:.85">T1 returns from your Google Forms, T2 jobs and one combined tracker, saved in OneDrive so every PC sees the same thing.</div>
    <div class="row" style="margin-top:18px"><button class="btn primary" id="tcreate">Create the tracker…</button><button class="btn" id="topen">Open an existing tracker…</button></div></div>
    <div class="card small"><b>Suggested location:</b> ${esc(info.path)}<br><span class="muted">Create it once on one PC (in OneDrive). The other PCs open the same file.</span></div></div>`;
  $('#tcreate', el).onclick = () => run(async () => { const r = await api.call('trk:open', 'create'); if (r && r.open) { toast('Tracker created. Next: set up the Google link.'); go('glink'); } });
  $('#topen', el).onclick = () => run(async () => { const r = await api.call('trk:open', 'pick'); if (r && r.open) go(S.route, S.params); });
  return false;
}
function trackerBanner() {
  const t = S.tracker;
  if (!t || !t.open || !t.readOnly) return '';
  if (t.sharedRO) return `<div class="banner ro">Read-only on this PC: the tracker is shared through Microsoft 365 (phones and other PCs edit it at the same time). Sign in to Microsoft 365 on Connections & settings to edit here.${t.cloudError ? ' (' + esc(t.cloudError) + ')' : ''}</div>`;
  return `<div class="banner ro">Tracker is read-only: it is open for editing on ${esc(t.lock ? t.lock.machine + ' (' + t.lock.user + ')' : 'another PC')}. That PC collects new form responses. <button class="btn sm" id="trkedit">Try to edit</button></div>`;
}
function wireBanner(el) { const b = $('#trkedit', el); if (b) b.onclick = () => run(async () => { const r = await api.call('trk:open', 'edit'); S.tracker = r; toast(r.readOnly ? 'Still open on the other PC.' : 'You are editing the tracker now.'); go(S.route, S.params); }); }
function syncLine() {
  const st = S.tracker && S.tracker.settings;
  if (!st) return '';
  if (!st.url) return '<span class="tag warn">Google link not set up</span>';
  const dq = DOCQ.running ? ` <span class="tag" data-docq title="Reading uploaded documents to work out what each one is">Reading documents ${DOCQ.done}${DOCQ.total ? ' of ' + DOCQ.total : ''}…</span>` : '';
  return dq + `<span class="muted small">${S.tracker.syncing ? 'Checking Google Forms…' : st.lastSync ? 'Checked ' + new Date(st.lastSync).toLocaleString() : 'Not checked yet'}</span>${st.syncError ? ` <span class="tag err" title="${esc(st.syncError)}">sync problem</span>` : ''}`;
}

const T1F = {}; // T1 filters, kept while the app is open

// ================= FIND A CLIENT =================
let FINDQ = '';
SCREENS.find = async (el, p) => {
  if (!await trackerGate(el)) return;
  if (p.q !== undefined) FINDQ = p.q;
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Find a client</h1><span class="muted small">Shortcut: Ctrl+K</span></div>
    <div class="card"><input id="fq" type="search" placeholder="Name, phone, email, city or last 3 of SIN – T1 clients (all years), spouses and T2 corporations" style="width:100%;font-size:17px;padding:10px 12px" value="${esc(FINDQ)}" autocomplete="off"></div>
    <div id="fres"></div>`;
  wireBanner(el);
  const inp = $('#fq', el), res = $('#fres', el);
  let tmr = null, seq = 0;
  const copyBtn = (v, l) => v ? `<button class="btn sm" data-copy="${esc(v)}" title="Copy ${l}">Copy</button>` : '';
  const line = (l, v, copy, flag) => v ? `<tr><td class="muted" style="width:110px">${l}</td><td>${esc(v)}${flag ? `<div class="small neg" title="What the filed TaxCycle return says">${esc(flag)}</div>` : ''}</td><td style="width:60px">${copy ? copyBtn(v, l.toLowerCase()) : ''}</td></tr>` : '';
  const vs = (c, f) => { const d = c.details && c.details.vsFiled ? c.details.vsFiled.find(x => x.field === f) : null; return d ? `Filed ${d.filedYear} return (TaxCycle): ${d.filed}` : ''; };
  const stageTag = r => `<span class="tag ${r.done ? 'ok' : r.due && r.due < today() ? 'err' : ''}">${esc(r.stage)}</span>`;
  async function find() {
    const my = ++seq; FINDQ = inp.value;
    if (inp.value.trim().length < 2) { res.innerHTML = '<div class="muted small" style="padding:8px">Type at least 2 letters or 4 digits.</div>'; return; }
    const list = await tc('search', inp.value);
    if (my !== seq) return;
    if (!list.length) { res.innerHTML = '<div class="card muted">No client matches. Check the spelling, or search by phone number or email.</div>'; return; }
    res.innerHTML = `<div class="muted small" style="margin:4px 0 8px">${list.length} match${list.length > 1 ? 'es' : ''}${list.length >= 30 ? ' (first 30 – type more to narrow)' : ''}</div><div class="grid g2">${list.map((c, i) => `<div class="card">
      <div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(c.name)} <span class="tag">${c.kind === 'T2' ? 'Corporation' : 'T1'}</span>${c.matchedSpouse ? ' <span class="tag warn">matched spouse</span>' : ''}</h3></div>
      <table class="t small" style="margin-top:6px">${c.kind === 'T2' ? line('Contact', c.contact) + line('Phone', c.phone, 1) + line('Email', c.email, 1) + line('BN', c.bn, 1)
        : line('Phone', c.phone, 1, vs(c, 'phone')) + line('Email', c.email, 1, vs(c, 'email')) + line('Address', c.address, 1, vs(c, 'address')) + line('Date of birth', c.dob, 0, vs(c, 'dob')) + line('SIN', c.sin || (c.sinTail ? '••• ••• ' + c.sinTail : ''), !!c.sin, [c.sinOld ? 'was ' + c.sinOld : '', c.sinTemp ? 'Temporary SIN (starts with 9) – if the client has PR now, record the new one' : '', vs(c, 'sin')].filter(Boolean).join(' · ')) + (c.sin ? `<tr><td></td><td colspan="2"><a href="#" data-newsin="${i}" class="small">${c.sinOld ? 'Change SIN again…' : 'SIN changed? Record the new one…'}</a></td></tr>` : '') + line('Marital', c.marital, 0, vs(c, 'marital')) + line('Spouse', c.spouse) + line('Dependants', c.deps)}</table>
      <div class="small" style="margin-top:8px"><b>${c.kind === 'T2' ? 'T2 returns' : 'T1 returns'}</b></div>
      <table class="t small">${c.returns.map((r, k) => `<tr class="click" data-open="${i}:${k}" style="cursor:pointer"><td style="width:60px"><b>${r.year || '-'}</b></td><td>${stageTag(r)}${r.tracked === false ? ' <span class="muted">past season</span>' : ''}</td><td class="muted">${r.done ? '' : r.due ? 'due ' + shortDate(r.due) : ''}</td><td class="muted" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.note || '')}</td><td style="width:86px;text-align:right">${r.tcFile ? `<button class="btn sm" data-tcf="${i}:${k}" title="${esc(r.tcFile)}">TaxCycle</button>` : ''}</td></tr>`).join('')}</table>
      ${c.kind !== 'T2' ? detailsHtml(c.details) : ''}
      ${(c.possible || []).length ? `<div class="hint" style="margin-top:8px"><b>Same name, not linked:</b> these records share the name but no SIN, date of birth, email or phone matches, so they are kept apart.
        <table class="t small">${c.possible.map((x, k) => `<tr><td>${esc(x.name)}</td><td>${x.year}</td><td class="muted">${x.source}</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-same="${i}:${k}" data-kind="same">Same person</button> <button class="btn sm" data-same="${i}:${k}" data-kind="different">Different</button></td></tr>`).join('')}</table></div>` : ''}
    </div>`).join('')}</div>`;
    $$('[data-copy]', res).forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy); toast('Copied.'); });
    $$('[data-newsin]', res).forEach(a => a.onclick = e => { e.preventDefault(); const c = list[Number(a.dataset.newsin)];
      const m = modal('New SIN – ' + esc(c.name), `<div class="small">Current: <b>${esc(c.sin)}</b>${c.sinOld ? ' (was ' + esc(c.sinOld) + ')' : ''}. Records with the old SIN stay this same person; the new SIN shows everywhere.</div>
        <label class="f" style="margin-top:8px">New SIN<input name="s" inputmode="numeric" placeholder="9 digits"></label>
        <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`, 'narrow');
      m.el.querySelector('[data-c]').onclick = m.close;
      m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc('personSinSet', c.keys, m.el.querySelector('[name=s]').value); m.close(); toast('New SIN saved.'); inp.dispatchEvent(new Event('input')); }); });
    $$('[data-tcf]', res).forEach(b => b.onclick = e => { e.stopPropagation(); const [i, k] = b.dataset.tcf.split(':').map(Number); run(() => api.call('path:open', list[i].returns[k].tcFile)); });
    $$('[data-same]', res).forEach(b => b.onclick = () => run(async () => { const [i, k] = b.dataset.same.split(':').map(Number); const x = list[i].possible[k]; await tc('personLink', x.from, x.key, b.dataset.kind); toast(b.dataset.kind === 'same' ? 'Linked as the same person.' : 'Kept apart.'); find(); }));
    $$('[data-open]', res).forEach(tr => tr.onclick = () => { const [i, k] = tr.dataset.open.split(':').map(Number); const c = list[i], r = c.returns[k]; c.kind === 'T2' ? openT2Job(r.id, find) : openT1(r.key, find); });
  }
  inp.oninput = () => { clearTimeout(tmr); tmr = setTimeout(() => run(find), 200); };
  inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  run(find);
};

// ================= CLIENTS (combined tracker) =================
SCREENS.clients = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { type: p.type || '', year: p.year || '', stage: p.stage || '', view: p.view || 'open', text: p.text || '' };
  const d = await tc('items', f);
  const s = d.summary;
  const stages = f.type === 'T1' ? T1_STAGES : f.type === 'T2' ? T2_STAGES : [...new Set([...T1_STAGES, ...T2_STAGES])];
  el.innerHTML = `${trackerBanner()}
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Clients</h1><div class="row">${syncLine()}<button class="btn" id="sync" ${S.tracker.readOnly ? 'disabled' : ''}>Check Google Forms now</button><button class="btn" id="newt2">+ T2 job</button></div></div>
    <div class="grid g4" style="grid-template-columns:repeat(5,minmax(0,1fr))">
      ${[['open', 'Open returns', s.open, ''], ['overdue', 'Overdue', s.overdue, 'err'], ['stuck', `Stuck > ${s.stuckDays} days`, s.stuck, 'warn'], ['missing', 'Missing docs / CRA access', s.missing, 'warn'], ['paid', 'Paid, not filed', s.paidNotFiled, 'warn']]
        .map(([k, l, n, c]) => `<div class="card kpi click" data-k="${k}" style="cursor:pointer;${(f.view === 'missed' && f.focus === k) ? 'outline:2px solid var(--accent)' : ''}"><div class="l">${l}</div><div class="v ${n && c ? (c === 'err' ? 'neg' : '') : ''}">${n}</div></div>`).join('')}
    </div>
    <div class="card row">
      <div class="tabs" style="margin:0">${[['open', 'Open'], ['missed', 'Nothing missed'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <label class="f">Type<select name="type"><option value="">T1 and T2</option><option ${f.type === 'T1' ? 'selected' : ''}>T1</option><option ${f.type === 'T2' ? 'selected' : ''}>T2</option></select></label>
      <label class="f">Year<select name="year"><option value="">All years</option>${d.years.map(y => `<option ${String(y) === String(f.year) ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      <label class="f">Stage<select name="stage"><option value="">Any stage</option>${stages.map(x => `<option ${x === f.stage ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="f" style="flex:1">Search<input name="text" value="${esc(f.text)}" placeholder="Client, spouse or corporation"></label>
    </div>
    ${f.view === 'missed' ? `<div class="hint">Nothing missed: overdue returns, anything stuck at one stage for more than ${s.stuckDays} days, missing documents or CRA access, T2 jobs without a company file, and returns paid but not filed yet.</div>` : ''}
    <div class="scroll"><table class="t"><thead><tr><th>Type</th><th>Client</th><th>Year</th><th>Stage</th><th>Due</th><th class="n">Days at stage</th><th>Needs attention</th></tr></thead><tbody>
    ${d.items.map(x => `<tr class="click" data-t="${x.type}" data-r="${esc(x.ref)}"><td><span class="tag ${x.type === 'T2' ? 'rule' : ''}">${x.type}</span></td><td><b>${esc(x.name)}</b>${x.sub ? `<div class="muted small">${esc(x.sub)}</div>` : ''}</td><td>${x.year || ''}</td>
      <td>${esc(x.stage)}<div style="height:4px;background:#e3ebf8;border-radius:3px;margin-top:4px;width:120px"><div style="height:4px;border-radius:3px;background:var(--accent);width:${Math.round(100 * (x.stageIndex + 1) / x.stages)}%"></div></div></td>
      <td>${dueCell(x.due, x.done)}</td><td class="n">${x.daysAtStage ?? ''}${x.stuck ? ' <span class="tag warn">stuck</span>' : ''}</td>
      <td>${[...(x.overdue ? ['<span class="tag err">overdue</span>'] : []), ...(x.paidNotFiled ? ['<span class="tag warn">paid, not filed</span>'] : []), ...x.missing.map(m => `<span class="tag warn">${esc(m)}</span>`), ...x.flags.filter(fl => !x.missing.includes(fl)).map(fl => `<span class="tag">${esc(fl)}</span>`)].join(' ')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nothing here.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = extra => go('clients', { ...f, ...extra });
  $$('.card select, .card input', el).forEach(i => i.onchange = () => reload({ [i.name]: i.value, ...(i.name === 'type' ? { stage: '' } : {}) }));
  $$('[data-v]', el).forEach(t => t.onclick = () => reload({ view: t.dataset.v }));
  $$('.kpi[data-k]', el).forEach(c => c.onclick = () => reload({ view: c.dataset.k === 'open' ? 'open' : 'missed' }));
  $$('tbody tr[data-t]', el).forEach(tr => tr.onclick = () => tr.dataset.t === 'T1' ? openT1(tr.dataset.r, () => reload({})) : openT2Job(Number(tr.dataset.r), () => reload({})));
  $('#sync', el).onclick = () => run(async () => { const r = await api.call('trk:sync'); syncToast(r); reload({}); });
  $('#newt2', el).onclick = () => openT2Job(null, () => reload({}));
};
function syncToast(r) {
  if (!r) return;
  if (r.busy) return toast('Already checking - one moment.');
  if (r.errors && r.errors.length) toast('Some forms could not be read:\n' + r.errors.join('\n'), true);
  toast(r.added && r.added.length ? `${r.added.length} new submission(s): ${r.added.slice(0, 4).map(a => a.name).join(', ')}` : 'Up to date - no new submissions.');
}

// ================= T1 RETURNS =================
SCREENS.t1 = async (el, p) => {
  if (!await trackerGate(el)) return;
  const st = S.tracker.settings;
  const years = st.forms.filter(f => f.kind === 'T1').map(f => f.year).sort((a, b) => b - a);
  const year = Number(p.year || years[0] || new Date().getFullYear());
  const list = await tc('t1List', year);
  const form = st.forms.find(f => f.kind === 'T1' && f.year === year);
  const done = ['Filed', 'Package sent'];
  const tagsOf = c => [c.tracked ? '' : 'Past season', c.isNew ? 'New client' : c.returning ? 'Returning' : '', !c.isNew && c.changed === 1 ? 'Details changed' : '', c.selfEmployed ? 'T2125' : ''].filter(Boolean).concat(c.flags.map(f => f.t));
  const notFiled = list.filter(c => c.tracked && !done.includes(c.stage)).length;
  el.innerHTML = `${trackerBanner()}
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>T1 returns</h1><div class="row">${syncLine()}<button class="btn" id="sync" ${S.tracker.readOnly ? 'disabled' : ''}>Check Google Forms now</button></div></div>
    <div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="tabs" style="margin:0">${years.map(y => `<div class="tab ${y === year ? 'on' : ''}" data-y="${y}">${y} tax year</div>`).join('')}</div>
      <div class="small"><b>${list.length}</b> clients · <a href="#" data-nf>${notFiled} not filed yet</a></div></div>
    <div class="tabs" id="t1pills"></div>
    <input id="t1q" placeholder="Search name, spouse, phone or email" style="width:100%;margin-bottom:8px">
    <div class="muted small" style="margin:0 0 8px">Click ▾ on any column to filter and click a column name to sort. ${list.some(c => !c.tracked) ? `${list.filter(c => !c.tracked).length} past-season response(s) kept for reference. ` : ''}${esc(form ? form.name : '')}</div>
    <div class="scroll"><table class="t" id="t1t"><thead><tr><th>Client</th><th style="width:110px">Submitted</th><th style="width:170px">Stage</th><th style="width:120px">Due</th><th class="n" style="width:60px">Docs</th><th style="width:170px">Tags</th></tr></thead><tbody>
    ${list.map(c => { const tg = tagsOf(c); return `<tr class="click" data-k="${esc(c.key)}" data-live="${c.tracked ? 1 : 0}"><td data-v="${esc([c.name, c.spouse, c.email, c.phone, (c.phone || '').replace(/\D/g, '')].filter(Boolean).join(' '))}" data-s="${esc((c.last || '') + ' ' + (c.first || ''))}"><b>${esc(c.name)}</b><div class="muted small">${c.spouse ? 'Spouse ' + esc(c.spouse) : ''}${c.deps ? ` · ${c.deps} dependant${c.deps > 1 ? 's' : ''}` : ''}</div></td>
      <td class="d" data-v="${esc((c.ts || '').slice(0, 10))}">${shortDate(c.ts)}</td>
      <td data-v="${esc(c.stage)}" data-s="${T1_STAGES.indexOf(c.stage)}">${stageSelect(T1_STAGES, c.stage, `data-stage ${S.tracker.readOnly ? 'disabled' : ''}`)}</td>
      <td data-v="${c.tracked && !done.includes(c.stage) ? esc(c.due || '') : ''}" data-s="${esc(c.due || '')}">${c.tracked ? dueCell(c.due, done.includes(c.stage)) : '<span class="muted">-</span>'}</td>
      <td class="n" data-v="${c.uploads || 0}">${c.uploads || ''}</td>
      <td data-v="${esc(tg.join('|'))}" class="tagcell" title="${esc(tg.join(' · '))}">${tg.slice(0, 2).map(t => `<span class="tag">${esc(t.length > 18 ? t.slice(0, 17) + '…' : t)}</span>`).join(' ')}${tg.length > 2 ? ` <span class="muted small">+${tg.length - 2}</span>` : ''}</td></tr>`; }).join('')
      || `<tr><td colspan="6" class="empty">${st.url ? 'No responses for this year yet.' : 'Set up the Google link to pull in the form responses.'}</td></tr>`}
    </tbody></table></div>`;
  wireBanner(el);
  const back = () => go('t1', { year });
  const cf = colFilters($('#t1t', el), 't1', [
    { type: 'text' }, { type: 'date', presets: ['last7', 'last30', 'month'] },
    { type: 'list', order: T1_STAGES, shortcuts: [{ label: 'Not filed yet', test: (v, tr) => !done.includes(v) && tr.dataset.live === '1' }, { label: 'Filed / sent', test: v => done.includes(v) }] },
    { type: 'date', presets: ['over', 'week', 'next30', 'none'] }, { type: 'list', shortcuts: [{ label: 'None uploaded', test: v => !Number(v) }, { label: 'Some uploaded', test: v => Number(v) > 0 }] }, { type: 'list' }]);
  const counts1 = {}; list.forEach(c => counts1[c.stage] = (counts1[c.stage] || 0) + 1);
  const redraw1 = stagePills($('#t1pills', el), T1_STAGES, counts1, list.length, notFiled, cf, 2);
  $('#t1t', el)._onFilter = () => redraw1 && redraw1();
  { const q = $('#t1q', el); q.value = (cf.state.f[0] || {}).text || ''; q.oninput = () => { cf.state.f[0] = { text: q.value }; cf.apply(); }; }
  $('[data-nf]', el).onclick = e => { e.preventDefault(); cf.state.f[2] = { sc: 0 }; cf.apply(); };
  $$('tbody tr[data-k]', el).forEach(tr => {
    tr.onclick = e => { if (e.target.closest('select')) return; openT1(tr.dataset.k, back); };
    const sel = tr.querySelector('[data-stage]');
    sel.onchange = () => run(async () => { await tc('t1Update', tr.dataset.k, { stage: sel.value }); toast('Stage saved.'); go(S.route, S.params); });
  });
  $$('[data-y]', el).forEach(t => t.onclick = () => go('t1', { year: Number(t.dataset.y) }));
  $('#sync', el).onclick = () => run(async () => { const r = await api.call('trk:sync'); syncToast(r); go('t1', { year }); });
  if (p.open) openT1(p.open, back);
};
function dl(pairs) { return '<dl class="kv">' + pairs.filter(x => x[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>'; }
async function openT1(key, after) {
  const c = await tc('t1Get', key);
  if (!c) return toast('Client not found.', true);
  const ro = S.tracker.readOnly;
  const prov = c.prov || '';
  const noChange = !c.isNew && c.changed === 2;
  const m = modal(esc(c.name) + ` <span class="muted small">${c.year} · submitted ${shortDate(c.ts)}</span>`, `
    <div class="row" style="justify-content:space-between">
      <div class="row">${c.files.map(f => `<button class="btn ${f.kind === 'info' ? 'primary' : ''}" data-file="${f.kind}" title="${f.rows} line(s)">${f.kind === 'info' ? 'TaxCycle Info file' : f.kind === 'spouse' ? "Spouse's Info file" : 'Dependants file'}</button>`).join('')}${c.files.length > 1 ? '<button class="btn" data-file="all">Save all…</button>' : ''}<span style="width:12px"></span><button class="btn" data-mail>Email…</button><button class="btn" data-sign ${ro ? 'disabled' : ''}>Send for signature…</button>${c.tcFile ? `<button class="btn" data-tcopen title="${esc(c.tcFile)}">Open in TaxCycle</button>` : ''}</div>
      <div class="row"><label class="f">Stage${stageSelect(T1_STAGES, c.stage, `name="stage" ${ro ? 'disabled' : ''}`)}</label>
        <label class="f">Due${`<input type="date" name="due" value="${esc(c.dueAuto ? '' : c.due)}" placeholder="${c.due}" ${ro ? 'disabled' : ''} title="Empty = automatic (${c.due})">`}</label>
        <label class="row small" style="margin-top:16px" title="Self-employed (T2125): filing due June 15"><input type="checkbox" name="se" ${c.selfEmployed ? 'checked' : ''} ${ro ? 'disabled' : ''}> Self-employed</label></div></div>
    <p class="muted small">${noChange ? 'Returning client with no changes: the Info file only carries what they answered, so carried-forward details stay untouched. ' : ''}Only answered fields go into the files (TaxCycle clears a listed blank field). In TaxCycle: open the matching form › Data › Excel Import › Import Excel® Worksheet. Due ${shortDate(c.due)}${c.dueAuto ? ' (automatic)' : ''}.</p>
    ${c.manual.length ? `<div class="card" style="background:#fff8ec;border-color:#ffd699"><h3 style="color:#7a4a00">Enter by hand in TaxCycle</h3><ul class="small" style="margin:0;padding-left:18px">${c.manual.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${c.flags.length ? `<div class="row" style="margin-bottom:10px">${c.flags.map(f => `<span class="tag warn">${esc(f.t)}</span>`).join(' ')}</div>` : ''}
    <div class="grid g2">
      <div class="card"><h3>Client</h3>${dl([['SIN', c.sinMasked], ['Date of birth', c.dob], ['Gender', c.gender], ['Phone', c.phone], ['Email', c.email], ['Address', [c.apt && c.apt + ' -', c.street, c.city, prov, c.postal].filter(Boolean).join(' ') || c.oldAddr], ['Canadian citizen', c.citizen], ['Marital status', c.marital], ['Status changed', c.mChanged && (c.mChanged + (c.mDate ? ' on ' + c.mDate : '') + (c.mPrev ? ' (was ' + c.mPrev + ')' : ''))], ['Immigrated', c.immig && (c.immig + (c.arrival ? ' - ' + c.arrival : ''))], ['New / returning', c.isNew ? 'New client' : c.returning ? 'Returning' : '']])}</div>
      <div class="card"><h3>Tax year</h3>${dl([['Sold property', c.sold], ['Foreign property', c.foreign], ['FHSA', c.fhsa], ['Rent / property tax', c.rent], ['Household', c.household], ['Income slips', c.slips], ['Deductions', c.deds], ['CRA access', [c.cra, c.craGiven].filter(Boolean).join(' / ')]])}</div>
      ${c.sp.first || c.sp.sin || c.sp.old ? `<div class="card"><h3>Spouse</h3>${dl([['Name', `${c.sp.first} ${c.sp.last}`.trim()], ['SIN', c.sp.sinMasked], ['Date of birth', c.sp.dob], ['Email', c.sp.email], ['Same address', c.sp.same], ['Other address', c.sp.addr], ['Details (old form)', c.sp.old]])}</div>` : ''}
      ${c.deps.length || c.depsOld ? `<div class="card"><h3>Dependants</h3>${dl(c.deps.map(d => [`${d.first} ${d.last}`, [d.dob, d.rel, d.sin ? 'SIN ••' + d.sin.slice(-3) : ''].filter(Boolean).join(' · ')]).concat([['Old form', c.depsOld], ['Child care', c.childcare]]))}</div>` : ''}
    </div>
    <div data-family></div>
    ${typeof hubSlot === 'function' ? hubSlot('T1', key) : ''}
    ${officeCard(c, ro)}
    ${typeof receiptsCard === 'function' ? receiptsCard(c.receipts, (c.office || {}).fee) : ''}
    ${c.prior && (c.prior.missing.length || c.prior.year) ? `<div class="card" ${c.prior.missing.length ? 'style="border-color:#ffd699"' : ''}><h3>Compared with last year${c.prior.year ? ' (' + c.prior.year + ')' : ''}</h3>${c.prior.missing.length ? `<div class="small">Sent last year, not received yet:</div><ul class="small" style="margin:4px 0;padding-left:18px">${c.prior.missing.map(m => `<li><b>${esc(m.label)}</b>${m.last > 1 ? ` – ${m.last} last year, ${m.now} now` : ''}</li>`).join('')}</ul><div class="muted small">Included in the “Missing documents” email and the documents reminder.${c.prior.unread ? ` ${c.prior.unread} upload(s) not read yet – read them first.` : ''}</div>` : '<div class="small">Everything sent last year has arrived. <span class="tag ok">✓</span></div>'}</div>` : ''}
    ${c.corpSlips && c.corpSlips.length ? `<div class="card" style="border-color:#ffd699"><h3>Slips from their own corporation – ${c.year}</h3><table class="t small">${c.corpSlips.map(s => `<tr><td>${s.for === 'spouse' ? '<span class="tag">Spouse</span> ' : ''}<b>${s.kind}</b> from ${esc(s.corp)}</td><td class="n">${cents(s.amount) || '<span class="tag warn">amount?</span>'}</td><td>${s.sinKnown ? '<span class="muted">matched by SIN</span>' : '<span class="tag warn" title="Confirm the owner SIN in the corporation window">matched by name</span>'}</td><td><label class="row small"><input type="checkbox" data-slipent="${s.id}" ${s.status !== 'Expected' ? 'checked' : ''} ${ro ? 'disabled' : ''}> Entered in TaxCycle</label></td></tr>${s.note ? `<tr><td colspan="4" class="muted" style="font-size:11px">${esc(s.note)}</td></tr>` : ''}`).join('')}</table></div>` : ''}
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Documents (${c.uploads.length})</h3>${c.uploads.length && !ro ? `<button class="btn sm" data-readdocs>${c.docs.some(d => d.analyzed_at) ? 'Read again' : 'Read documents now'}</button>` : ''}</div>
      ${c.uploads.length ? docTable(c.docs, c.year) + (c.docMissing && c.docMissing.length ? `<div class="banner" style="margin-top:8px">Ticked on the form but no matching upload: <b>${c.docMissing.map(esc).join(', ')}</b></div>` : '') + (!c.docsDone ? `<div class="muted small" style="margin-top:6px">${ro ? 'Documents are read on the PC that edits the tracker.' : c.tracked ? 'Documents are read in the background after each check of the forms.' : 'Past-season client: click “Read documents now” to check these files.'}</div>` : '')
        : `<div class="muted small">${c.year <= 2024 ? 'The ' + c.year + ' form had no upload questions.' : 'No documents uploaded through the form.'}</div>`}</div>
    ${(c.esign || []).length ? `<div class="card"><h3>Signatures</h3>${esignRows(c.esign)}</div>` : ''}
    ${(c.emails || []).length ? `<details class="card"><summary><b>Emails (${c.emails.length})</b></summary><table class="t small">${c.emails.map(e => `<tr><td>${new Date(e.at).toLocaleString()}</td><td>${esc(e.to_addr)}</td><td>${esc(e.subject)}</td><td class="muted">${esc(e.template || '')}</td></tr>`).join('')}</table></details>` : ''}
    <div class="card"><h3>Short note (shows in the lists)</h3><textarea name="note" rows="2" style="width:100%" placeholder="One line that shows next to the client in the lists – use Notes & follow-ups above for call notes" ${ro ? 'disabled' : ''}>${esc(c.note)}</textarea></div>
    <details class="card"><summary><b>All answers on the form (${c.answers.length})</b></summary><table class="t small" style="margin-top:8px">${c.answers.map(a => `<tr><td style="width:40%" class="muted">${esc(a.q)}</td><td style="white-space:pre-wrap">${esc(/^sin\b|'s sin|sin \(/i.test(a.q) && /\d{6,}/.test(a.a.replace(/\D/g, '')) ? '••• ••• ' + a.a.replace(/\D/g, '').slice(-3) : a.a)}</td></tr>`).join('')}</table></details>
    ${c.history.length ? `<div class="muted small">History: ${c.history.map(h => `${new Date(h.at).toLocaleDateString()} ${esc(h.from_stage)} → ${esc(h.to_stage)} (${esc(h.by)})`).join(' · ')}</div>` : ''}
    <div class="foot"><span class="muted small">${c.updated_by ? 'Last change ' + new Date(c.updated_at).toLocaleString() + ' by ' + esc(c.updated_by) : ''}</span><button class="btn" data-c>Close</button></div>`, 'wide');
  const save = patch => run(async () => { await tc('t1Update', key, patch); toast('Saved.'); });
  const g = n => m.el.querySelector(`[name=${n}]`);
  g('stage').onchange = () => save({ stage: g('stage').value });
  g('due').onchange = () => save({ due: g('due').value || null });
  g('se').onchange = () => save({ self_employed: g('se').checked });
  g('note').addEventListener('change', () => save({ note: g('note').value }));
  $$('[data-file]', m.el).forEach(b => b.onclick = () => run(async () => { const r = await api.call('t1:saveFiles', key, b.dataset.file === 'all' ? null : b.dataset.file); if (r) toast(`Saved ${r.length} file(s).`); }));
  $$('[data-doc]', m.el).forEach(b => b.onclick = () => openViewer(c.name, c.uploads, Number(b.dataset.doc)));
  $$('[data-slipent]', m.el).forEach(b => b.onchange = () => run(async () => { await tc('oslipEntered', Number(b.dataset.slipent), b.checked, key); toast(b.checked ? 'Marked as entered.' : 'Marked as still to enter.'); }));
  wireEsignRows(m.el); wireOffice(m.el, key);
  Promise.all([typeof loadHub === 'function' ? loadHub(m.el, 'T1', key, c, () => { m.close(); openT1(key, after); }) : null, typeof loadFamily === 'function' ? loadFamily(m.el, key, () => { m.close(); openT1(key, after); }) : null]).catch(e => console.error(e)).then(() => jumpBar(m.el));
  m.el.querySelector('[data-mail]').onclick = () => emailBox('T1', key, { ...c, name: c.name }, [c.email, c.sp && c.sp.email].filter(Boolean).join('; '), () => { m.close(); openT1(key, after); });
  { const b = m.el.querySelector('[data-tcopen]'); if (b) b.onclick = () => run(() => api.call('path:open', c.tcFile)); }
  m.el.querySelector('[data-sign]').onclick = () => signBox('T1', key, c, [c.email, c.sp && c.sp.email].filter(Boolean), () => { m.close(); openT1(key, after); });
  const rd = m.el.querySelector('[data-readdocs]');
  if (rd) rd.onclick = () => run(async () => {
    if (DOCQ.running) { toast('Documents are already being read in the background - try again in a minute.'); return; }
    rd.disabled = true; rd.textContent = 'Reading…';
    await docQueue(c.uploads.map(u => ({ fileId: u.id, kind: 'T1', ref: key, who: c.name, label: u.label })));
    m.close(); openT1(key, after);
  });
  const close = () => { m.close(); if (after) after(); };
  m.el.querySelector('[data-c]').onclick = close;
  m.el.querySelector('[data-x]').onclick = close;
}

// ---------- document viewer ----------
let PDFJS = null;
async function pdfjs() {
  if (!PDFJS) { PDFJS = await import('../../node_modules/pdfjs-dist/legacy/build/pdf.mjs'); PDFJS.GlobalWorkerOptions.workerSrc = new URL('../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', location.href).href; }
  return PDFJS;
}
function b64bytes(b64) { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; }
function sniff(u8) { const h = String.fromCharCode(...u8.slice(0, 8)); if (h.startsWith('%PDF')) return 'application/pdf'; if (u8[0] === 0xFF && u8[1] === 0xD8) return 'image/jpeg'; if (h.slice(1, 4) === 'PNG') return 'image/png'; if (h.startsWith('GIF')) return 'image/gif'; if (h.startsWith('RIFF')) return 'image/webp'; return ''; }
function openViewer(name, docs, start) {
  let i = start, token = 0, urls = [];
  const bg = document.createElement('div'); bg.className = 'viewer';
  bg.innerHTML = `<div class="vwin"><div class="vhd"><b data-t></b><button class="btn" data-p>‹ Prev</button><button class="btn" data-n>Next ›</button><button class="btn" data-o>Open in Drive</button><button class="btn" data-zo title="Zoom out">−</button><button class="btn" data-zi title="Zoom in">+</button><button class="btn primary" data-c>Close</button></div><div class="vbody" data-b></div></div>`;
  document.body.appendChild(bg);
  let zoom = 1;
  const B = bg.querySelector('[data-b]');
  const cleanup = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
  const close = () => { cleanup(); bg.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); };
  document.addEventListener('keydown', key);
  const next = () => { if (i < docs.length - 1) { i++; show(); } };
  const prev = () => { if (i > 0) { i--; show(); } };
  async function show() {
    const my = ++token; cleanup();
    const d = docs[i];
    bg.querySelector('[data-t]').textContent = `${name} · ${d.label} (${i + 1} of ${docs.length})`;
    bg.querySelector('[data-p]').disabled = i === 0; bg.querySelector('[data-n]').disabled = i === docs.length - 1;
    B.innerHTML = '<p>Loading document…</p>';
    try {
      const f = await api.call('gdrive:file', d.id);
      if (my !== token) return;
      if (f.tooLarge || !f.b64) { B.innerHTML = `<p>${esc(f.name || 'This file')} is too large to show here (${Math.round((f.size || 0) / 1048576)} MB). Use “Open in Drive”.</p>`; return; }
      const u8 = b64bytes(f.b64);
      const mime = sniff(u8) || f.mimeType || '';
      bg.querySelector('[data-t]').textContent = `${name} · ${d.label} · ${f.name} (${i + 1} of ${docs.length})`;
      if (mime.startsWith('image/')) {
        const url = URL.createObjectURL(new Blob([u8], { type: mime })); urls.push(url);
        B.innerHTML = ''; const img = new Image(); img.src = url; img.style.width = Math.round(zoom * 100) + '%'; B.appendChild(img);
      } else if (mime === 'application/pdf') {
        const lib = await pdfjs();
        const pdf = await lib.getDocument({ data: u8, isEvalSupported: false }).promise;
        if (my !== token) return;
        B.innerHTML = '';
        const w = Math.min(B.clientWidth - 40, 1100) * zoom;
        for (let p = 1; p <= pdf.numPages; p++) {
          const pg = await pdf.getPage(p);
          if (my !== token) return;
          const v0 = pg.getViewport({ scale: 1 }); const sc = w / v0.width * (window.devicePixelRatio || 1); const vp = pg.getViewport({ scale: sc });
          const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; cv.style.width = w + 'px'; B.appendChild(cv);
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        }
      } else B.innerHTML = `<p>${esc(f.name)} (${esc(mime || 'unknown type')}) can't be previewed here. Use “Open in Drive”.</p>`;
    } catch (e) { if (my === token) B.innerHTML = `<p>Could not load this document: ${esc(e.message)}<br>Use “Open in Drive”.</p>`; }
  }
  bg.querySelector('[data-p]').onclick = prev; bg.querySelector('[data-n]').onclick = next; bg.querySelector('[data-c]').onclick = close;
  bg.querySelector('[data-o]').onclick = () => api.call('gdrive:open', docs[i].id);
  bg.querySelector('[data-zi]').onclick = () => { zoom = Math.min(3, zoom * 1.25); show(); };
  bg.querySelector('[data-zo]').onclick = () => { zoom = Math.max(0.4, zoom / 1.25); show(); };
  show();
}

// ---------- document recognition queue ----------
// Reads each uploaded file once (on the PC that edits the tracker) and stores what it is. Scanned PDFs are
// drawn here (the window has a canvas) and sent back for text recognition.
const DOCQ = { running: false, done: 0, total: 0, stop: false };
async function renderPdfPngs(u8, pages) {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: u8, isEvalSupported: false }).promise;
  const out = [];
  for (let p = 1; p <= Math.min(pages || 2, pdf.numPages); p++) {
    const pg = await pdf.getPage(p);
    const v0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: Math.min(3, 2200 / v0.width) });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    out.push(new Uint8Array(await blob.arrayBuffer()));
  }
  await pdf.destroy();
  return out;
}
async function analyzeOne(job) {
  let r = await api.call('doc:analyze', job);
  if (r && r.needRender) {
    const f = await api.call('gdrive:file', job.fileId);
    const pngs = await renderPdfPngs(b64bytes(f.b64), r.pages);
    r = await api.call('doc:analyze', job, pngs);
  }
  return r;
}
async function docQueue(jobs) {
  if (DOCQ.running || !S.tracker || !S.tracker.open || S.tracker.readOnly) return;
  DOCQ.running = true; DOCQ.done = 0; DOCQ.total = 0; DOCQ.stop = false;
  try {
    for (let guard = 0; guard < 400 && !DOCQ.stop; guard++) {
      const list = jobs || await tc('docsPending', 25);
      if (!list.length) break;
      DOCQ.total = jobs ? list.length : DOCQ.done + list.length;
      for (const j of list) {
        if (DOCQ.stop) break;
        try { await analyzeOne(j); } catch (e) { console.warn('document', j.fileId, e.message); }
        await new Promise(r => setTimeout(r, 250)); // keep the window responsive while documents are read
        DOCQ.done++;
        const sl = document.querySelector('[data-docq]'); if (sl) sl.textContent = `Reading documents ${DOCQ.done}${DOCQ.total ? ' of ' + DOCQ.total : ''}…`;
      }
      if (jobs) break;
    }
  } finally {
    DOCQ.running = false;
    if (DOCQ.done && TRACKER_ROUTES.includes(S.route) && !document.querySelector('.mbg,.viewer')) go(S.route, S.params);
  }
}
const docIcon = d => !d.analyzed_at ? '<span class="muted">not read yet</span>' : d.error ? `<span class="tag err" title="${esc(d.error)}">could not read</span>` : d.type === 'UNKNOWN' ? '<span class="tag warn">not recognized</span>' : `<b>${esc(d.label)}</b>`;
function docTable(docs, taxYear) {
  return `<table class="t small"><thead><tr><th>Upload</th><th>What it is</th><th>Year</th><th>Name on it</th><th>Checks</th><th></th></tr></thead><tbody>${docs.map((d, i) => {
    const notes = (d.notes || []).concat(d.dup ? ['Same document uploaded twice'] : []);
    const who = (d.people || []).map(p => p === 'client' ? 'Client' : p === 'spouse' ? 'Spouse' : p.replace('dependant:', 'Dependant ')).join(', ');
    return `<tr><td><button class="btn sm" data-doc="${i}" title="${esc(d.name || '')}">${esc(d.upload || d.label)}</button><div class="muted" style="font-size:11px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.name || '')}</div></td>
      <td>${docIcon(d)}${d.method ? `<div class="muted" style="font-size:11px">${esc(d.method)}</div>` : ''}</td>
      <td>${d.year ? `<span class="${d.year !== taxYear && notes.some(n => /year|NOA|Dated/i.test(n)) ? 'tag warn' : ''}" title="${esc(d.year_how || '')}">${d.year}</span>` : '<span class="muted">-</span>'}</td>
      <td>${who || '<span class="muted">-</span>'}</td>
      <td>${notes.map(n => `<span class="tag ${/^Wrong|^Old NOA|twice/.test(n) ? 'err' : 'warn'}">${esc(n)}</span>`).join(' ')}</td><td></td></tr>`;
  }).join('')}</tbody></table>`;
}

// ================= T2 JOBS =================
// stage pills with counts above a list; clicking one sets the Stage column filter
function stagePills(host, stages, counts, total, notFiled, cf, col) {
  const cur = () => { const f = cf.state.f[col] || {}; return f.sc === 0 ? '__nf' : (f.vals && f.vals.length === 1 ? f.vals[0] : (!f.sc && !(f.vals || []).length ? '__all' : '')); };
  const draw = () => {
    const c = cur();
    host.innerHTML = [['__all', 'All', total], ['__nf', 'Not filed yet', notFiled], ...stages.map(s => [s, s, counts[s] || 0])].map(([k, l, n]) => `<div class="tab ${c === k ? 'on' : ''}" data-st="${esc(k)}">${esc(l)}<small>${n}</small></div>`).join('');
    host.querySelectorAll('[data-st]').forEach(t => t.onclick = () => { const k = t.dataset.st; cf.state.f[col] = k === '__all' ? {} : k === '__nf' ? { sc: 0 } : { vals: [k] }; cf.apply(); draw(); });
  };
  draw();
  const tb = host.closest('[data-tab]') || document; tb._redrawPills = draw;
  return draw;
}
const BN_OK = s => /^\d{9}([A-Z]{2}\d{4})?$/i.test(String(s || '').replace(/[\s-]/g, ''));
const MONTHS_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
SCREENS.t2jobs = async (el, p) => {
  if (!await trackerGate(el)) return;
  const jobs = await tc('t2List', null);
  const ro = S.tracker.readOnly, done = ['Filed', 'Package sent'];
  const notFiled = jobs.filter(j => j.past !== 1 && !done.includes(j.stage)).length;
  el.innerHTML = `${trackerBanner()}
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>T2 jobs</h1><div class="row">${syncLine()}<button class="btn primary" id="newjob" ${ro ? 'disabled' : ''}>+ New T2 job</button></div></div>
    <div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="muted small">One job per corporation per year-end. Click ▾ on a column to filter (year, month, stage, due…), click a column name to sort. Filing is due six months after the year-end.</div>
      <div class="small"><b>${jobs.length}</b> jobs · <a href="#" data-nf>${notFiled} not filed yet</a></div></div>
    <div class="tabs" id="t2pills"></div>
    <input id="t2q" placeholder="Search corporation, BN, contact or email" style="width:100%;margin-bottom:8px">
    <div class="scroll"><table class="t" id="t2t"><thead><tr><th>Corporation</th><th style="width:120px">Year-end</th><th style="width:170px">Stage</th><th style="width:130px">Due</th><th style="width:130px">Company file</th><th>Contact</th></tr></thead><tbody>
    ${jobs.map(j => { const ye = j.year_end || ''; const bnBad = j.bn && !BN_OK(j.bn); return `<tr class="click" data-id="${j.id}" data-past="${j.past === 1 ? 1 : 0}">
      <td data-v="${esc([j.corp, j.bn, j.contact, j.email, j.response_key ? 'form' : ''].filter(Boolean).join(' '))}" data-s="${esc(j.corp)}"><b>${esc(j.corp)}</b>${j.bn ? `<div class="muted small">BN ${esc(j.bn)}${bnBad ? ' <span class="tag warn" title="A CRA business number has 9 digits (e.g. 123456789 or 123456789RC0001). This looks like an Ontario corporation number – it is left out of the TaxCycle Info file.">not a 9-digit BN</span>' : ''}</div>` : ''}${j.response_key ? ' <span class="tag rule" title="From the corporate checklist">form</span>' : ''}</td>
      <td class="d" data-v="${ye ? esc(ye.slice(0, 4) + '|' + MONTHS_L[Number(ye.slice(5, 7)) - 1] + ' year-ends') : '(not set)'}" data-s="${esc(ye)}">${ye ? shortDate(ye) : '<span class="tag warn">not set</span>'}</td>
      <td data-v="${esc(j.stage)}" data-s="${T2_STAGES.indexOf(j.stage)}">${stageSelect(T2_STAGES, j.stage, `data-stage ${ro ? 'disabled' : ''}`)}</td>
      <td data-v="${done.includes(j.stage) ? '' : esc(j.due || '')}" data-s="${esc(j.due || '')}">${j.past === 1 && !done.includes(j.stage) ? `<span class="muted small" title="Due before AoA Books tracking started – not chased">${shortDate(j.due)}<br>before tracking</span>` : dueCell(j.due, done.includes(j.stage))}</td>
      <td data-v="${j.company_file ? 'Linked' : 'Not linked'}">${j.company_file ? `<button class="btn sm" data-books="${esc(j.company_file)}" title="${esc(j.company_file)}">Open books</button>` : `<button class="btn sm" data-link ${ro ? 'disabled' : ''}>Link file…</button>`}</td>
      <td class="small" data-v="${esc([j.contact, j.email].filter(Boolean).join(' '))}">${esc(j.contact || '')}${j.email ? `<div class="muted">${esc(j.email)}</div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No T2 jobs yet.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = () => go('t2jobs', {});
  const cf = colFilters($('#t2t', el), 't2jobs', [
    { type: 'text' }, { type: 'list', shortcuts: [{ label: 'Year-end passed', test: (v, tr) => { const ye = tr.children[1].dataset.s; return ye && ye < today(); } }, { label: 'Upcoming year-end', test: (v, tr) => { const ye = tr.children[1].dataset.s; return ye && ye >= today(); } }] },
    { type: 'list', order: T2_STAGES, shortcuts: [{ label: 'Not filed yet', test: (v, tr) => !done.includes(v) && tr.dataset.past !== '1' }, { label: 'Filed / sent', test: v => done.includes(v) }] },
    { type: 'date', presets: ['over', 'month', 'next90', 'none'] }, { type: 'list' }, { type: 'text' }]);
  // before-tracking jobs: a shortcut on the Due column
  const counts2 = {}; jobs.forEach(j => counts2[j.stage] = (counts2[j.stage] || 0) + 1);
  const redraw2 = stagePills($('#t2pills', el), T2_STAGES, counts2, jobs.length, notFiled, cf, 2);
  $('#t2t', el)._onFilter = () => redraw2 && redraw2();
  { const q = $('#t2q', el); q.value = (cf.state.f[0] || {}).text || ''; q.oninput = () => { cf.state.f[0] = { text: q.value }; cf.apply(); }; }
  $('[data-nf]', el).onclick = e => { e.preventDefault(); cf.state.f[2] = { sc: 0 }; cf.apply(); };
  $('#newjob', el).onclick = () => openT2Job(null, reload);
  $$('tbody tr[data-id]', el).forEach(tr => {
    const id = Number(tr.dataset.id);
    tr.onclick = e => { if (e.target.closest('select,button')) return; openT2Job(id, reload); };
    const sel = tr.querySelector('[data-stage]'); sel.onchange = () => run(async () => { const j0 = jobs.find(x => x.id === id); const before = j0 ? j0.stage : ''; await tc('t2Update', id, { stage: sel.value }); toast('Stage saved.');
      if (j0 && j0.corp_id && T2_STAGES.indexOf(sel.value) >= T2_STAGES.indexOf('Return prepared') && T2_STAGES.indexOf(before) < T2_STAGES.indexOf('Return prepared')) return askOwnerSlips(j0.corp_id, j0.year, reload);
      reload(); });
    const lk = tr.querySelector('[data-link]'); if (lk) lk.onclick = () => run(async () => { const f = await api.call('trk:pickCompany'); if (f) { await tc('t2Update', id, { company_file: f }); reload(); } });
    const bk = tr.querySelector('[data-books]'); if (bk) bk.onclick = () => { S.returnTo = { job: id }; openCompany(bk.dataset.books); };
  });
};
async function openT2Job(id, after) {
  const j = id ? await tc('t2Get', id) : { corp: '', year_end: '', stage: 'Engagement letter', answers: [], uploads: [], history: [] };
  const ro = S.tracker.readOnly;
  const m = modal(id ? esc(j.corp) : 'New T2 job', `
    <div class="grid g3">
      <label class="f">Corporation<input name="corp" value="${esc(j.corp)}"></label>
      <label class="f">Fiscal year-end<input type="date" name="year_end" value="${esc(j.year_end || '')}"></label>
      <label class="f">Stage${stageSelect(T2_STAGES, j.stage, 'name="stage"')}</label>
      <label class="f">Business number<input name="bn" value="${esc(j.bn || '')}">${j.bn && !BN_OK(j.bn) ? '<span class="tag warn" style="margin-top:3px">not a 9-digit CRA BN – left out of the TaxCycle file</span>' : ''}</label>
      <label class="f">Contact<input name="contact" value="${esc(j.contact || '')}"></label>
      <label class="f">Email<input name="email" value="${esc(j.email || '')}"></label>
      <label class="f">Phone<input name="phone" value="${esc(j.phone || '')}"></label>
      <label class="f">Due date (empty = 6 months after year-end)<input type="date" name="due" value="${esc(j.dueAuto === false ? j.due : '')}"></label>
    </div>
    ${id ? `<div class="row" style="margin-top:10px"><button class="btn" data-mail>Email…</button><button class="btn" data-sign ${ro ? 'disabled' : ''}>Send for signature…</button>${j.corpInfo ? '<button class="btn" data-eng>Engagement letter…</button>' : ''}${j.tcFile ? `<button class="btn" data-tcopen title="${esc(j.tcFile)}">Open in TaxCycle</button>` : ''}<button class="btn primary" data-t2info title="Corporation name, BN, tax year, incorporation date, head office and signing officer – only fields we have">TaxCycle T2 Info file</button>${j.corpInfo ? `<button class="btn" data-corp>Corporation: ${esc(j.corpInfo.name)}</button>` : '<span class="muted small">Not linked to a corporation in the register (same name or BN links it).</span>'}</div>` : ''}
    ${j.corpInfo ? `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Paid to owners in ${j.year} (goes onto their T1)</h3><button class="btn sm" data-slips ${ro ? 'disabled' : ''}>+ Slip</button></div>${(j.slips || []).length ? `<table class="t small">${j.slips.map(s => `<tr><td>${esc(s.owner)}</td><td>${s.kind}</td><td class="n">${cents(s.amount) || '?'}</td><td>${s.status === 'Expected' ? '<span class="tag warn">to enter on T1</span>' : '<span class="tag ok">entered on T1</span>'}${s.sinKnown ? '' : ' <span class="tag warn">SIN not confirmed</span>'}</td></tr>`).join('')}</table>` : '<div class="muted small">None recorded. When the return is prepared you will be asked about dividends and salary paid to the owners.</div>'}</div>` : ''}
    <div class="card" style="margin-top:12px"><h3>Company file</h3><div class="row"><span class="small">${j.company_file ? esc(j.company_file) : '<span class="muted">Not linked</span>'}</span><span style="flex:1"></span>
      <button class="btn" data-link ${ro ? 'disabled' : ''}>${j.company_file ? 'Change…' : 'Link company file…'}</button>${j.company_file ? '<button class="btn primary" data-books>Open books</button>' : ''}</div></div>
    ${j.uploads.length ? `<div class="card"><h3>Documents from the corporate checklist (${j.uploads.length})</h3>${docTable(j.docs || j.uploads, j.year)}</div>` : ''}
    ${j.answers.length ? `<details class="card"><summary><b>Corporate checklist answers (${j.answers.length})</b>${j.formTs ? ` <span class="muted small">submitted ${shortDate(j.formTs)}</span>` : ''}</summary><table class="t small" style="margin-top:8px">${j.answers.map(a => `<tr><td style="width:40%" class="muted">${esc(a.q)}</td><td style="white-space:pre-wrap">${esc(a.a)}</td></tr>`).join('')}</table></details>` : ''}
    ${id && typeof hubSlot === 'function' ? hubSlot('T2', id) : ''}
    ${(j.esign || []).length ? `<div class="card"><h3>Signatures</h3>${esignRows(j.esign)}</div>` : ''}
    ${(j.emails || []).length ? `<details class="card"><summary><b>Emails (${j.emails.length})</b></summary><table class="t small">${j.emails.map(e => `<tr><td>${new Date(e.at).toLocaleString()}</td><td>${esc(e.to_addr)}</td><td>${esc(e.subject)}</td></tr>`).join('')}</table></details>` : ''}
    <label class="f">Notes<textarea name="note" rows="3">${esc(j.note || '')}</textarea></label>
    ${j.history && j.history.length ? `<div class="muted small" style="margin-top:8px">History: ${j.history.map(h => `${new Date(h.at).toLocaleDateString()} ${esc(h.from_stage)} → ${esc(h.to_stage)} (${esc(h.by)})`).join(' · ')}</div>` : ''}
    <div class="foot"><div>${id ? `<button class="btn danger" data-del ${ro ? 'disabled' : ''}>Remove job</button>` : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s ${ro ? 'disabled' : ''}>Save</button></div></div>`, 'wide');
  let file = j.company_file || null;
  const g = n => m.el.querySelector(`[name=${n}]`);
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-link]').onclick = () => run(async () => { const f = await api.call('trk:pickCompany'); if (f) { file = f; m.el.querySelector('[data-link]').previousElementSibling.previousElementSibling.textContent = f; } });
  const bk = m.el.querySelector('[data-books]'); if (bk) bk.onclick = () => { m.close(); S.returnTo = { job: id }; openCompany(j.company_file); };
  $$('[data-doc]', m.el).forEach(b => b.onclick = () => openViewer(j.corp, j.uploads, Number(b.dataset.doc)));
  wireEsignRows(m.el);
  if (id && typeof loadHub === 'function') loadHub(m.el, 'T2', id, j, () => { m.close(); openT2Job(id, after); }).catch(e => console.error(e)).then(() => jumpBar(m.el));
  const mb = m.el.querySelector('[data-mail]'); if (mb) mb.onclick = () => emailBox('T2', id, j, j.email || (j.corpInfo && j.corpInfo.email) || '', () => { m.close(); openT2Job(id, after); });
  { const b = m.el.querySelector('[data-tcopen]'); if (b) b.onclick = () => run(() => api.call('path:open', j.tcFile)); }
  const sg = m.el.querySelector('[data-sign]'); if (sg) sg.onclick = () => signBox('T2', id, j, [j.email || (j.corpInfo && j.corpInfo.email) || ''].filter(Boolean), () => { m.close(); openT2Job(id, after); });
  const ti = m.el.querySelector('[data-t2info]'); if (ti) ti.onclick = () => run(async () => { const r = await api.call('t2:infoFile', id); if (r) toast(`Saved (${r.rows} fields). In TaxCycle T2: open Info › Data › Excel Import › Import Excel® Worksheet.`); });
  const eb = m.el.querySelector('[data-eng]'); if (eb) eb.onclick = () => { m.close(); go('engage', { corp: j.corpInfo.id, job: id }); };
  const cb = m.el.querySelector('[data-corp]'); if (cb) cb.onclick = () => { m.close(); openCorp(j.corpInfo.id, () => openT2Job(id, after)); };
  const sb = m.el.querySelector('[data-slips]'); if (sb) sb.onclick = () => { m.close(); if (!j.corpInfo.owners.length) ownerBox(j.corpInfo, null, () => openT2Job(id, after)); else slipBox(j.corpInfo, null, () => openT2Job(id, after), j.year); };
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const was = j.stage, now = g('stage').value;
    if (id && j.corpInfo && T2_STAGES.indexOf(now) >= T2_STAGES.indexOf('Return prepared') && T2_STAGES.indexOf(was) < T2_STAGES.indexOf('Return prepared')) {
      await tc('t2Save', { id, corp: g('corp').value, year_end: g('year_end').value, stage: now, bn: g('bn').value, contact: g('contact').value, email: g('email').value, phone: g('phone').value, due: g('due').value || null, note: g('note').value, company_file: file });
      m.close(); toast('T2 job saved.'); return askOwnerSlips(j.corpInfo.id, j.year, after);
    }
    await tc('t2Save', { id: id || undefined, corp: g('corp').value, year_end: g('year_end').value, stage: g('stage').value, bn: g('bn').value, contact: g('contact').value, email: g('email').value, phone: g('phone').value, due: g('due').value || null, note: g('note').value, company_file: file });
    m.close(); toast('T2 job saved.'); if (after) after();
  });
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { if (!await confirmBox(`Remove the ${j.year} job for ${j.corp} from the tracker? (The company file is not touched.)`, 'Remove', true)) return; await tc('t2Update', id, { removed: true }); m.close(); if (after) after(); });
}

// ================= GOOGLE LINK =================
SCREENS.glink = async (el) => {
  if (!await trackerGate(el)) return;
  const st = S.tracker.settings;
  const ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<h1>Connections &amp; settings</h1><div class="hint">Google Forms, TaxCycle files, Outlook (Microsoft 365), Adobe Sign and the old spreadsheets – set up once here.</div>
    ${typeof lockCard === 'function' ? lockCard() : ''}
    <div class="card"><h2>TaxCycle files</h2>
      <div class="small">AoA Books reads the TaxCycle return files in <b data-tcf>…</b> (every 30 minutes and at start, on the PC that edits the tracker). Each file moves its client forward: e-filed or in a <i>Completed</i> folder → Filed; T183 signed → T183 signed; otherwise → Prepared. T2 files also give the year-end, the transmission date and dividends declared (GIFI 3700), which become a T5 to put on the owner's T1. Returns with no checklist on record are added as past-season clients so their history is complete. Stages only ever move forward.</div>
      <div class="row" style="margin-top:8px"><button class="btn primary" id="tcscan" ${ro ? 'disabled' : ''}>Check TaxCycle files now</button><button class="btn" id="tcpick">Change folder…</button><span class="muted small" data-tclast></span></div>
      <div id="tcout" class="small" style="margin-top:8px"></div>
      <details style="margin-top:6px"><summary class="small"><b>What was read from each file</b></summary><div data-tclist class="small">Loading…</div></details></div>
    ${oldSheetsCard(ro)}
    <div class="grid g2">
      <div class="card"><h2>Outlook (Microsoft 365)</h2><div data-ms class="small">…</div>
        <details class="small" style="margin-top:6px"><summary><b>One-time setup (about 5 minutes, as the Microsoft 365 admin)</b></summary><ol style="line-height:1.8">
          <li>Open <b>entra.microsoft.com</b> › Identity › Applications › <b>App registrations</b> › New registration.</li>
          <li>Name <b>AoA Books</b>; Supported account types: <b>this organizational directory only</b>; Redirect URI: platform <b>Public client/native (mobile &amp; desktop)</b>, value <b>http://localhost/aoabooks</b>. Register.</li>
          <li>API permissions › Add › Microsoft Graph › Delegated: <b>Mail.Send</b>, <b>Mail.Read</b>, <b>Mail.Read.Shared</b> (to read signatures@ and payments@), <b>Calendars.Read</b> (your meetings on This week), <b>Files.ReadWrite</b> (secure links to tax packages) and <b>User.Read</b> (offline_access is included). Then click <b>Grant admin consent for AoA</b>. No client secret is needed.</li>
          <li>Copy the <b>Application (client) ID</b> and <b>Directory (tenant) ID</b> from Overview into the boxes here and click Sign in.</li>
          <li>Already signed in before Mail.Read.Shared was added? Add it, grant consent, then <b>Sign out</b> and <b>Sign in</b> here once.</li></ol></details>
        <div data-boxes class="small" style="margin-top:8px"></div></div>
      <div class="card"><h2>Adobe Sign</h2><div data-adobe class="small">…</div>
        <details class="small" style="margin-top:6px"><summary><b>Where to find the Integration Key</b></summary><ol style="line-height:1.8">
          <li>Sign in to Adobe Acrobat Sign as the account admin › <b>Account</b> › <b>Acrobat Sign API</b> › <b>API Information</b> › <b>Integration Key</b>. (If you don't see it, Adobe support can enable it for your plan.)</li>
          <li>Name it <b>AoA Books</b> and tick the scopes <b>user_read, agreement_read, agreement_write, agreement_send</b> (all “self”). Save.</li>
          <li>Personal Preferences › Access Tokens › AoA Books › <b>Integration Key</b> – copy it into the box here.</li></ol></details></div>
    </div>
    <div class="hint">AoA Books reads the checklist forms through a small Google Apps Script in <b>jasmeetaoa23798@gmail.com</b> (the account that owns the forms). Every request carries a secret key, so only AoA Books can use it. It checks for new submissions every 5 minutes while the program is open (on the PC that is editing the tracker), and shows a Windows notification for new ones.</div>
    <div class="card"><h2>Connection</h2>
      <div class="row"><label class="f" style="flex:1">Web app address (ends in /exec)<input name="url" value="${esc(st.url)}" placeholder="https://script.google.com/macros/s/…/exec" ${ro ? 'disabled' : ''}></label>
      <button class="btn primary" id="save" style="margin-top:18px" ${ro ? 'disabled' : ''}>Save</button><button class="btn" id="test" style="margin-top:18px">Test connection</button><button class="btn" id="sync" style="margin-top:18px" ${ro ? 'disabled' : ''}>Check forms now</button></div>
      <div id="testout" class="small" style="margin-top:10px"></div>
      <div class="muted small">Secret key ends in …${esc(st.keyTail)}. ${st.lastSync ? 'Last check ' + new Date(st.lastSync).toLocaleString() + '.' : ''} ${st.syncError ? `<span class="tag err">${esc(st.syncError)}</span>` : ''}</div></div>
    <div class="card"><h2>Set up (once)</h2><ol class="small" style="line-height:1.9">
      <li>In Chrome, signed in as jasmeetaoa23798@gmail.com, open <b>script.google.com</b> › New project. Name it <b>AoA Books link</b>.</li>
      <li>Click <b>Copy script</b> below and paste it over everything in Code.gs. Save.</li>
      <li>Click <b>Deploy › New deployment</b> › type <b>Web app</b>. Execute as: <b>Me</b>. Who has access: <b>Anyone</b>. Click Deploy.</li>
      <li>Google asks for permission: <b>Review permissions</b> › choose jasmeetaoa23798@gmail.com › <b>Advanced › Go to AoA Books link (unsafe)</b> › <b>Allow</b>. (It's your own script; Google shows this for every unpublished script.)</li>
      <li>Copy the <b>Web app URL</b>, paste it above, Save, then Test connection.</li></ol>
      <div class="row"><button class="btn primary" id="copy">Copy script</button><button class="btn danger" id="rekey" ${ro ? 'disabled' : ''}>Make a new secret key…</button><button class="btn" id="pastekey" ${ro ? 'disabled' : ''}>Use the key from an existing script…</button></div>
      <p class="muted small">"Anyone" access is needed so AoA Books can reach it without a Google sign-in; the script refuses every request without the secret key. If you make a new key, paste the script again and create a new deployment version.</p></div>
    <div class="card"><h2>Forms</h2><table class="t"><tr><th>Use</th><th>Form</th><th>Feeds</th><th>Tax year</th><th>Form ID</th><th>Last check</th></tr>
      ${st.forms.map((f, i) => `<tr><td><input type="checkbox" data-on="${i}" ${f.on ? 'checked' : ''} ${ro ? 'disabled' : ''}></td><td>${esc(f.name)}</td><td>${f.kind}</td><td>${f.year || ''}</td><td class="small muted">${esc(f.id)}</td><td class="small" data-last="${esc(f.id)}"></td></tr>`).join('')}
      <tr><td></td><td colspan="5"><button class="btn sm" id="addform" ${ro ? 'disabled' : ''}>+ Add a form (next year's checklist)</button></td></tr></table></div>
    <div class="card row"><label class="f">Flag returns stuck at one stage for more than (days)<input name="stuck" class="num" style="width:90px" value="${st.stuckDays}" ${ro ? 'disabled' : ''}></label><button class="btn" id="savestuck" style="margin-top:18px" ${ro ? 'disabled' : ''}>Save</button></div>`;
  wireBanner(el);
  for (const f of st.forms) { const s = await tc('syncState', f.id); const td = $(`[data-last="${CSS.escape(f.id)}"]`, el); if (td) td.textContent = s ? `${new Date(s.last_run).toLocaleString()} · ${s.count ?? ''} responses` : 'never'; }
  wireOldSheets(el);
  const msInfo = async () => { const i = await api.call('ms:info'); const box = $('[data-ms]', el);
    box.innerHTML = i.connected ? `<span class="tag ok">Connected</span> Emails are sent from <b>${esc(i.email)}</b> and saved in Sent Items. <button class="btn sm" data-msout>Disconnect</button>` : `<div class="row"><label class="f" style="flex:1">Directory (tenant) ID<input data-mst value="${esc(i.tenant || MS_DEFAULT.tenant)}"></label><label class="f" style="flex:1">Application (client) ID<input data-msc value="${esc(i.clientId || MS_DEFAULT.client)}"></label></div><button class="btn primary" data-msin>Sign in to Microsoft 365…</button>`;
    const si = $('[data-msin]', box); if (si) si.onclick = () => run(async () => { const r = await api.call('ms:signIn', $('[data-mst]', box).value, $('[data-msc]', box).value); toast('Connected as ' + r.email + (r.shared ? ' – the tracker is now shared: phones and other PCs can edit at the same time.' : '')); msInfo(); if (r.shared) { S.tracker = await api.call('trk:info'); } });
    const so = $('[data-msout]', box); if (so) so.onclick = () => run(async () => { await api.call('ms:signOut'); msInfo(); }); if (typeof inboxBoxes === 'function') inboxBoxes($('[data-boxes]', el)); };
  const adInfo = async () => { const i = await api.call('esign:info'); const box = $('[data-adobe]', el);
    box.innerHTML = !i.configured && i.mailWatch ? `<div class="small" style="margin-bottom:6px">No Integration Key (free Adobe account): <b>Send for signature</b> opens the PDF in the Acrobat app; Adobe's completed emails are read through Outlook to mark documents signed. <button class="btn sm" data-adcheck>Check now</button></div><label class="f">Integration Key (if you get Acrobat Sign Solo / Business)<input data-adkey type="password" autocomplete="off"></label><button class="btn primary" data-adin>Connect</button><div data-adlist style="margin-top:6px"></div>` : i.configured ? `<span class="tag ok">Connected</span> Sending from <b>${esc(i.email)}</b>. Signed copies are checked every 10 minutes. <div class="row" style="margin-top:6px"><button class="btn sm" data-adcheck>Check signatures now</button><button class="btn sm" data-adout>Disconnect</button></div><div data-adlist style="margin-top:6px"></div>` : `<label class="f">Integration Key<input data-adkey type="password" autocomplete="off"></label><button class="btn primary" data-adin>Connect</button>`;
    const ai = $('[data-adin]', box); if (ai) ai.onclick = () => run(async () => { const r = await api.call('esign:setKey', $('[data-adkey]', box).value); toast('Adobe Sign connected: ' + r.email); adInfo(); });
    const ao = $('[data-adout]', box); if (ao) ao.onclick = () => run(async () => { await api.call('esign:setKey', null); adInfo(); });
    const ac = $('[data-adcheck]', box); if (ac) ac.onclick = () => run(async () => { const r = await api.call('esign:check'); toast(`Checked ${r.checked || 0}; ${r.signed || 0} newly signed.`); adInfo(); });
    const L = await api.call('esign:list');
    const lb = $('[data-adlist]', box); if (lb) { lb.innerHTML = L.length ? `<b>Recent signature requests</b>` + esignRows(L.slice(0, 15).map(e => ({ ...e, doc_kind: (e.who ? e.who + ' – ' : '') + e.doc_kind }))) : '<span class="muted">No signature requests yet.</span>'; wireEsignRows(lb); } };
  run(msInfo); run(adInfo);
  const tcInfo = async () => { const f = await api.call('tc:folder', false); $('[data-tcf]', el).textContent = f.folder + (f.exists ? '' : ' (not found on this PC)'); $('[data-tclast]', el).textContent = f.last ? 'Last read ' + new Date(f.last).toLocaleString() : 'Not read yet';
    const L = await api.call('tc:files', {}); $('[data-tclist]', el).innerHTML = L.length ? `<table class="t small"><thead><tr><th>File</th><th>Year</th><th>Status given</th><th>Details</th><th>Field names seen</th></tr></thead><tbody>${L.map(r => `<tr><td>${esc(r.name)}<div class="muted" style="font-size:11px">${esc(r.folder || '')}</div></td><td>${r.year}</td><td>${r.ref ? esc(r.stage) : '<span class="tag warn">no match</span>'}</td><td>${esc(r.note || '')}</td><td class="muted" style="font-size:11px;max-width:320px">${esc((r.keys || []).join(', '))}</td></tr>`).join('')}</tbody></table>` : 'No TaxCycle files read yet.'; };
  run(tcInfo);
  if (typeof wireLockCard === 'function') wireLockCard(el).catch(e => console.error(e));
  $('#tcpick', el).onclick = () => run(async () => { await api.call('tc:folder', true); await tcInfo(); });
  $('#tcscan', el).onclick = () => run(async () => { $('#tcout', el).textContent = 'Reading TaxCycle files…'; const r = await api.call('tc:scan'); if (r && !r.busy) $('#tcout', el).innerHTML = `Read ${r.files} file(s): ${r.t1} T1 client(s) moved forward, ${r.t1new} older return(s) added, ${r.t2} T2 job(s) moved forward, ${r.t2new} T2 job(s) added, ${r.slips} dividend slip(s) for owners.${r.unmatched.length ? ` <span class="tag warn">${r.unmatched.length} not matched</span>` : ''}`; await tcInfo(); });
  $('#save', el).onclick = () => run(async () => { await tc('saveSettings', { url: $('[name=url]', el).value.trim() }); toast('Saved.'); go('glink'); });
  $('#test', el).onclick = () => run(async () => {
    $('#testout', el).innerHTML = 'Testing…';
    try {
      const r = await api.call('gas:test');
      $('#testout', el).innerHTML = `<span class="tag rule">Connected as ${esc(r.user)}</span> ${r.found.map(f => `<span class="tag ${f.found ? 'rule' : 'err'}">${esc(f.name)}: ${f.found ? 'found' : 'not found'}</span>`).join(' ')}`;
    } catch (e) { $('#testout', el).innerHTML = `<span class="tag err">${esc(e.message)}</span>`; }
  });
  $('#sync', el).onclick = () => run(async () => { const r = await api.call('trk:sync'); syncToast(r); go('glink'); });
  $('#copy', el).onclick = () => run(async () => { const src = await api.call('gas:script'); await navigator.clipboard.writeText(src); toast('Script copied - paste it into Code.gs.'); });
  $('#rekey', el).onclick = () => run(async () => { if (!await confirmBox('Make a new secret key? The current script stops working until you paste the new script and deploy a new version.', 'New key', true)) return; const src = await api.call('gas:newKey'); await navigator.clipboard.writeText(src); toast('New key made and the new script copied.'); go('glink'); });
  $('#pastekey', el).onclick = () => {
    const mm = modal('Use an existing secret key', `<p class="small">If the script is already deployed, copy the value of <b>AOA_KEY</b> from its Code.gs (the long code between the quotes) and paste it here.</p><input name="k" style="width:100%" placeholder="64 letters and numbers"><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save key</button></div></div>`, 'narrow');
    mm.el.querySelector('[data-c]').onclick = mm.close;
    mm.el.querySelector('[data-s]').onclick = () => run(async () => {
      const k = mm.el.querySelector('[name=k]').value.trim().replace(/^['"]|['"]$/g, '');
      if (!/^[0-9a-f]{32,128}$/i.test(k)) return toast('That does not look like the key (letters a-f and numbers only).', true);
      await tc('saveSettings', { newKey: k }); mm.close(); toast('Key saved. Test the connection.'); go('glink');
    });
  };
  $$('[data-on]', el).forEach(c => c.onchange = () => run(async () => { const forms = st.forms.map((f, i) => i === Number(c.dataset.on) ? { ...f, on: c.checked } : f); await tc('saveSettings', { forms }); toast('Saved.'); }));
  $('#savestuck', el).onclick = () => run(async () => { await tc('saveSettings', { stuckDays: Number($('[name=stuck]', el).value) }); toast('Saved.'); });
  $('#addform', el).onclick = () => {
    const mm = modal('Add a checklist form', `<div class="grid g2"><label class="f">Form ID (from the form's edit link: /forms/d/<b>ID</b>/edit)<input name="id"></label><label class="f">Name<input name="name" value="AoA Personal Tax Checklist ${new Date().getFullYear() + 1}"></label>
      <label class="f">Feeds<select name="kind"><option>T1</option><option>T2</option></select></label><label class="f">Tax year (T1)<input name="year" type="number" value="${new Date().getFullYear()}"></label></div>
      <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Add</button></div></div>`, 'narrow');
    mm.el.querySelector('[data-c]').onclick = mm.close;
    mm.el.querySelector('[data-s]').onclick = () => run(async () => {
      const g = n => mm.el.querySelector(`[name=${n}]`).value.trim();
      if (!/^[\w-]{20,}$/.test(g('id'))) return toast('That does not look like a form ID.', true);
      const f = { id: g('id'), name: g('name'), kind: g('kind'), on: true }; if (f.kind === 'T1') f.year = Number(g('year'));
      await tc('saveSettings', { forms: [...st.forms, f] }); mm.close(); go('glink');
    });
  };
};

// details of one person across years: every checklist and every filed TaxCycle return, changes marked
function detailsHtml(d) {
  if (!d || !d.rows || d.rows.length < 1) return '';
  const F = [['sin', 'SIN'], ['dob', 'Birth date'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Address'], ['marital', 'Marital']];
  const ch = new Set(d.differs || []);
  const head = d.differs && d.differs.length ? `<b class="neg">${d.differs.length} detail(s) changed</b> – ${d.differs.map(f => F.find(x => x[0] === f)[1]).join(', ')}` : 'same everywhere';
  return `<details class="small" style="margin-top:8px" ${d.vsFiled && d.vsFiled.length ? 'open' : ''}><summary><b>Details by year</b> (${d.rows.length} record${d.rows.length > 1 ? 's' : ''}: checklists and filed TaxCycle returns) · ${head}</summary>
    <div class="scroll" style="max-height:260px"><table class="t small"><thead><tr><th>Year</th><th>From</th>${F.map(f => `<th>${f[1]}</th>`).join('')}</tr></thead><tbody>
    ${d.rows.map(r => `<tr><td>${r.year}</td><td>${r.source === 'TaxCycle' ? `<span class="tag ok" title="${esc(r.file || '')}">Filed (TaxCycle)</span>` : `<span class="tag">Checklist</span>${r.when ? ` <span class="muted">${esc(r.when)}</span>` : ''}`}</td>${F.map(f => `<td${ch.has(f[0]) && r[f[0]] ? ' style="background:#fff4e5"' : ''}>${esc(r[f[0]] || '')}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div><div class="muted">The filed TaxCycle return is what CRA has. Shaded = this detail is not the same in every record.</div></details>`;
}
