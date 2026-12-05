'use strict';
// CRA authorizations (Represent a Client): list of current clients and whether AoA is authorized for them,
// plus a card inside each client / corporation window.
const CRA_STATUS = ['Authorized', 'Requested', 'Not authorized', 'Removed'];
const craTag = (s, expired) => expired ? '<span class="tag err">Expired</span>' : s === 'Authorized' ? '<span class="tag ok">Authorized</span>' : s === 'Requested' ? '<span class="tag warn">Requested</span>' : s === 'Not recorded' ? '<span class="tag">Not recorded</span>' : `<span class="tag err">${esc(s)}</span>`;

SCREENS.cra = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'missing', kind: p.kind || '', text: p.text || '' };
  const d = await tc('craAuthList', f); const s = d.summary, ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<h1>CRA authorizations</h1>
    <div class="hint">Is AoA authorized on CRA (Represent a Client) for each current client? Needed to pull T1 slips (Auto-fill my return) and to deal with CRA for corporations. Current clients = a T1 in the last two tax years, or an Active corporation.</div>
    <div class="grid g4">${[['missing', 'Missing / expired', s.missing, 'err'], ['requested', 'Requested', s.requested, 'warn'], ['authorized', 'Authorized', s.authorized, ''], ['all', 'All clients', s.total, '']].map(([k, l, n, c]) => `<div class="card kpi" data-k="${k}" style="cursor:pointer"><div class="l">${l}</div><div class="v ${n && c === 'err' ? 'neg' : ''}">${n}</div></div>`).join('')}</div>
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['missing', 'Missing'], ['requested', 'Requested'], ['authorized', 'Authorized'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <select id="kind"><option value="">T1 and corporations</option><option value="T1" ${f.kind === 'T1' ? 'selected' : ''}>T1 clients</option><option value="CORP" ${f.kind === 'CORP' ? 'selected' : ''}>Corporations</option></select>
      <input id="q" placeholder="Search client" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>Client</th><th>Status</th><th>Level / programs</th><th>Since</th><th></th></tr></thead><tbody>
    ${d.items.map((o, i) => `<tr><td><b>${esc(o.name)}</b><div class="muted small">${esc(o.sub)}</div></td><td>${craTag(o.status, o.expired)}</td>
      <td class="small">${o.auth ? esc([o.auth.level && 'Level ' + o.auth.level, o.auth.programs].filter(Boolean).join(' · ')) : ''}</td><td class="small">${o.auth && o.auth.auth_date ? shortDate(o.auth.auth_date) : ''}${o.auth && o.auth.expires ? `<div class="muted">expires ${shortDate(o.auth.expires)}</div>` : ''}</td>
      <td style="text-align:right"><button class="btn sm" data-set="${i}" ${ro ? 'disabled' : ''}>Update…</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nothing here.</td></tr>'}
    </tbody></table></div>`;
  const reload = () => go('cra', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('cra', { ...f, view: x.dataset.v }));
  $$('[data-k]', el).forEach(x => x.onclick = () => go('cra', { ...f, view: x.dataset.k }));
  $('#kind', el).onchange = e => go('cra', { ...f, kind: e.target.value });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-set]', el).forEach(b => b.onclick = () => { const o = d.items[Number(b.dataset.set)]; craAuthBox(o.kind, o.ref, o.name, o.auth, reload); });
};

function craAuthBox(kind, ref, name, cur, after) {
  const a = cur || {}; const t = today();
  const m = modal('CRA authorization – ' + esc(name), `<div class="grid g2">
    <label class="f">Status<select name="status">${CRA_STATUS.map(x => `<option ${(a.status || 'Authorized') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f">Level<select name="level">${['', '1', '2'].map(x => `<option value="${x}" ${(a.level || (kind === 'T1' ? '2' : '2')) === x ? 'selected' : ''}>${x ? 'Level ' + x : '—'}</option>`).join('')}</select></label>
    <label class="f">Date<input type="date" name="auth_date" value="${esc(a.auth_date || t)}"></label>
    <label class="f">Expires (if any)<input type="date" name="expires" value="${esc(a.expires || '')}"></label>
    ${kind === 'CORP' ? `<label class="f" style="grid-column:1/-1">Program accounts<input name="programs" placeholder="e.g. RC (corporate tax), RT (GST/HST), RP (payroll)" value="${esc(a.programs || '')}"></label>` : ''}
    <label class="f" style="grid-column:1/-1">Note<input name="note" value="${esc(a.note || '')}" placeholder="e.g. requested through Represent a Client, client to confirm in My Account"></label></div>
    <div class="foot"><div>${a.id ? '<button class="btn danger" data-del>Delete</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => { const x = m.el.querySelector(`[name=${n}]`); return x ? x.value : ''; };
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc('craAuthSave', { id: a.id, kind, ref, name, status: g('status'), level: g('level'), programs: g('programs'), auth_date: g('auth_date'), expires: g('expires'), note: g('note') }); m.close(); toast('Saved.'); if (after) after(); });
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { if (!await confirmBox('Delete this authorization record?', 'Delete', true)) return; await tc('craAuthRemove', a.id); m.close(); if (after) after(); });
}

// card inside a client / corporation / T2 window
async function loadCraCard(root, kind, ref, name, reopen) {
  const box = root.querySelector('[data-cra]'); if (!box) return;
  const r = await tc('craAuthFor', kind, ref); if (!r.ref) { box.innerHTML = ''; return; }
  const a = r.current, ro = S.tracker.readOnly;
  const expired = a && a.expires && a.expires < today() && a.status === 'Authorized';
  box.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">CRA authorization</h3><button class="btn sm" data-craup ${ro ? 'disabled' : ''}>Update…</button></div>
    <div class="small" style="margin-top:6px">${craTag(a ? a.status : 'Not recorded', expired)} ${a ? esc([a.level && 'Level ' + a.level, a.programs, a.auth_date && 'since ' + shortDate(a.auth_date), a.expires && 'expires ' + shortDate(a.expires)].filter(Boolean).join(' · ')) : '<span class="muted">Not recorded yet.</span>'}${a && a.note ? `<div class="muted">${esc(a.note)}</div>` : ''}</div></div>`;
  box.querySelector('[data-craup]').onclick = () => craAuthBox(r.kind, r.ref, name, a, () => loadCraCard(root, kind, ref, name, reopen));
}

// ---------- Returns: the client's filed returns year beside year (figures read from the TaxCycle files) ----------
async function loadReturnsCard(root, kind, ref) {
  const box = root.querySelector('[data-returns]'); if (!box) return;
  let r; try { r = await tc('returnsFor', kind, ref); } catch (e) { box.innerHTML = ''; return; }
  const $d = n => n == null ? '' : (n < 0 ? '(' : '') + '$' + Math.abs(Number(n)).toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + (n < 0 ? ')' : '');
  const ch = (a, b) => (a == null || b == null || !b) ? '' : Math.abs((a - b) / Math.abs(b)) >= 0.2 ? `<span class="tag ${a > b ? 'ok' : 'warn'}" title="vs the year before">${a > b ? '▲' : '▼'} ${Math.round(Math.abs((a - b) / Math.abs(b)) * 100)}%</span>` : '';
  const open = (row) => row.path && !(S.info && S.info.web) ? `<a href="#" title="Open in TaxCycle" data-rf="${esc(row.path)}" data-t="${esc(row.file || '')}">${row.year}</a>` : row.year;
  let body;
  if (!r.rows.length) body = '<div class="small muted">No filed returns read yet. They appear here once the TaxCycle files are read (PC app, every 30 minutes).</div>';
  else if (r.kind === 'T1') body = `<div class="scroll"><table class="t small"><thead><tr><th>Year</th><th class="n">Total income</th><th class="n">Net income</th><th class="n">Taxable</th><th class="n">Refund / (owing)</th></tr></thead><tbody>${r.rows.map((x, i) => { const p = r.rows[i + 1] || {}; return `<tr><td>${open(x)}</td><td class="n">${$d(x.total)} ${ch(x.total, p.total)}</td><td class="n">${$d(x.net)}</td><td class="n">${$d(x.taxable)}</td><td class="n"><b class="${x.refund < 0 ? 'neg' : ''}">${$d(x.refund)}</b> ${ch(x.refund, p.refund)}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="small muted" style="margin-top:4px">From the filed TaxCycle files (matched on ${esc(r.matchedOn)}). ▲▼ = changed 20% or more from the year before.</div>`;
  else body = `<div class="scroll"><table class="t small"><thead><tr><th>Year-end</th><th class="n">Revenue</th><th class="n">Expenses</th><th class="n">Before tax</th><th class="n">Tax</th><th class="n">Net income</th><th class="n">Assets</th><th class="n">Dividends</th><th class="n">Salaries</th></tr></thead><tbody>${r.rows.map((x, i) => { const p = r.rows[i + 1] || {}; const c = v => v == null ? null : v / 100; return `<tr><td>${open({ ...x, year: x.yearEnd || x.year })}</td><td class="n">${$d(c(x.revenue))} ${ch(x.revenue, p.revenue)}</td><td class="n">${$d(c(x.expenses))}</td><td class="n">${$d(c(x.beforeTax))}</td><td class="n">${$d(c(x.tax))}</td><td class="n"><b>${$d(c(x.netIncome))}</b> ${ch(x.netIncome, p.netIncome)}</td><td class="n">${$d(c(x.assets))}</td><td class="n">${$d(c(x.dividends))}</td><td class="n">${$d(c(x.salaries))}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="small muted" style="margin-top:4px">From the filed T2 (TaxCycle file; only returns whose statements tie). ▲▼ = changed 20% or more.</div>`;
  box.innerHTML = `<div class="card"><h3>Returns</h3>${body}</div>`;
  $$('[data-rf]', box).forEach(a => a.onclick = e => { e.preventDefault(); run(() => api.call('path:open', a.dataset.rf)); });
}
