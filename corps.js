'use strict';
/* AoA Books - Corporations register, HST tracker, Payroll tracker, owner slips (T1 <-> T2 link) */
const cents = v => (v === null || v === undefined || v === '') ? '' : '$' + (v / 100).toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const statusTag = (r, t) => r.status !== 'Open' ? `<span class="tag ok">${esc(r.status)}${r.filed_on ? ' ' + shortDate(r.filed_on) : ''}</span>` : r.due < t ? `<span class="tag err">Overdue ${Math.abs(r.daysLeft ?? 0)} d</span>` : `<span class="tag ${r.daysLeft <= 14 ? 'warn' : ''}">Open</span>`;

// ================= CORPORATIONS =================
SCREENS.corps = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { status: p.status ?? 'Active', text: p.text || '' };
  const L = await tc('corpList', f);
  const ro = S.tracker.readOnly, t = today();
  el.innerHTML = `${trackerBanner()}
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Corporations</h1><div class="row">
      <button class="btn" id="dups" ${ro ? 'disabled' : ''} title="Corporations entered twice (same BN, or same name ignoring Inc./Ltd.)">Find duplicates…</button><button class="btn" id="imp" ${ro ? 'disabled' : ''} title="Re-import any time after correcting the Corporate Clients Master List – what it says wins">Import master list…</button><button class="btn primary" id="newc" ${ro ? 'disabled' : ''}>+ Corporation</button></div></div>
    <div class="hint"><b>Clients</b> = corporations with a TaxCycle T2 file, a corporate checklist in the last 2 months, or marked Active by you (or in your master list). Others are under <b>Not in TaxCycle</b> – nothing is lost. GST/HST and payroll are tracked only where you switch them on (Edit). Click a corporation for everything about it.</div>
    <div class="row" style="margin-bottom:10px"><div class="tabs" style="margin:0">${[['Active', 'Clients'], ['Not in TaxCycle', 'Not in TaxCycle'], ['Inactive', 'Inactive'], ['', 'All']].map(([k, l]) => `<div class="tab ${f.status === k ? 'on' : ''}" data-st="${k}">${l}</div>`).join('')}</div>
      <input id="q" placeholder="Search name, owner, BN, phone or email" style="flex:1" value="${esc(f.text)}"><span class="muted small">${L.length} corporation${L.length === 1 ? '' : 's'}</span></div>
    <div class="scroll"><table class="t"><thead><tr><th>Corporation</th><th>Owner</th><th>BN</th><th>Year-end</th><th>T2</th><th>GST/HST</th><th>Payroll</th></tr></thead><tbody>
    ${L.map(c => `<tr class="click" data-id="${c.id}"><td><b>${esc(c.name)}</b>${c.status === 'Inactive' ? ' <span class="tag">inactive</span>' : c.status === 'Not in TaxCycle' ? ' <span class="tag">not in TaxCycle</span>' : ''}<div class="muted small">${esc(c.phone || '')}${c.email ? ' · ' + esc(c.email) : ''}</div></td>
      <td class="small">${esc(c.owner || '')}</td><td class="small">${esc(c.bn || '')}</td><td class="small">${c.year_end ? niceDate('2000-' + c.year_end).replace(/,? 2000/, '') : '-'}</td>
      <td class="small">${c.t2Open ? `${c.t2Open.year}: <b>${esc(c.t2Open.stage)}</b><br>${dueCell(c.t2Open.due || c.nextT2Due, false)}` : c.t2Last ? `<span class="tag ok">${c.t2Last.year} filed</span>${c.nextT2Due ? `<div class="muted">next due ${shortDate(c.nextT2Due)}</div>` : ''}` : '<span class="muted">-</span>'}</td>
      <td class="small">${c.hst_on ? (c.hst_freq ? esc(c.hst_freq) : '<span class="tag warn">set up</span>') : '<span class="muted">not tracked</span>'}${c.hst.overdue ? ` <span class="tag err">${c.hst.overdue} overdue</span>` : c.hst.next_due ? `<div class="muted">next due ${shortDate(c.hst.next_due)}</div>` : ''}</td>
      <td class="small">${c.payroll_on ? (c.payroll.overdue ? `<span class="tag err">${c.payroll.overdue} overdue</span>` : c.payroll.next_due ? `next ${shortDate(c.payroll.next_due)}` : 'on') : '<span class="muted">-</span>'}</td></tr>`).join('') || `<tr><td colspan="7" class="empty">${f.text ? 'No corporation matches.' : 'No corporations yet. Use “Import master list…” to bring in the Corporate Clients Master List.'}</td></tr>`}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = () => go('corps', { ...f, text: $('#q', el).value });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(() => go('corps', { ...f, text: $('#q', el).value }), 300); };
  $('#q', el).focus(); $('#q', el).setSelectionRange(f.text.length, f.text.length);
  $$('[data-st]', el).forEach(x => x.onclick = () => go('corps', { ...f, status: x.dataset.st }));
  $$('tr[data-id]', el).forEach(tr => tr.onclick = () => openCorp(Number(tr.dataset.id), reload));
  { const b = $('#dups', el); if (b) b.onclick = () => run(() => dupBox(() => go('corps', p))); }
  $('#newc', el).onclick = () => editCorp(null, id => { if (id) openCorp(id, reload); });
  $('#imp', el).onclick = () => run(async () => {
    const r = await api.call('corps:importMaster'); if (!r) return;
    await alertBox(`Imported from the master list:<br>• ${r.corps} new corporation(s), ${r.updated} already here (updated from the list)<br>• ${r.jobs} T2 job(s) from the filing history<br>• ${r.hst} GST/HST period(s)<br>• ${r.payroll} payroll item(s)<br>• ${r.slips} dividend slip(s) to owners${r.skipped.length ? `<br><br><span class="muted">Not matched: ${r.skipped.map(esc).join('; ')}</span>` : ''}`);
    reload();
  });
};
function alertBox(html) { return new Promise(res => { const m = modal('Done', `<div>${html}</div><div class="foot"><span></span><button class="btn primary" data-c>OK</button></div>`); m.el.querySelector('[data-c]').onclick = () => { m.close(); res(); }; }); }

function editCorp(c, after) {
  c = c || { status: 'Active', hst_on: 0 };
  const ro = S.tracker.readOnly;
  const m = modal(c.id ? 'Edit ' + esc(c.name) : 'New corporation', `<div class="grid g3">
    <label class="f">Corporation name<input name="name" value="${esc(c.name || '')}"></label>
    <label class="f">Business number (9 digits)<input name="bn" value="${esc(c.bn || '')}"></label>
    <label class="f">Fiscal year-end (month and day)<input name="year_end" placeholder="Dec 31" value="${c.year_end ? niceDate('2000-' + c.year_end).replace(/,? 2000/, '') : ''}"></label>
    <label class="f">Owner / director(s)<input name="owner" value="${esc(c.owner || '')}"></label>
    <label class="f">Phone<input name="phone" value="${esc(c.phone || '')}"></label>
    <label class="f">Email<input name="email" value="${esc(c.email || '')}"></label>
    <label class="f">Head office street<input name="address" value="${esc(c.address || '')}"></label>
    <label class="f">City<input name="city" value="${esc(c.city || '')}"></label>
    <label class="f">Postal code<input name="postal" value="${esc(c.postal || '')}"></label>
    <label class="f">Incorporation date<input type="date" name="inc_date" value="${esc(c.inc_date || '')}"></label>
    <label class="f">Status<select name="status"><option value="Active" ${!['Inactive', 'Not in TaxCycle'].includes(c.status) ? 'selected' : ''}>Active client</option><option value="Not in TaxCycle" ${c.status === 'Not in TaxCycle' ? 'selected' : ''}>Not a current client</option><option ${c.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></label>
    <label class="f">Client folder<input name="folder" value="${esc(c.folder || '')}"></label>
    <label class="f">GST/HST – do we file it?<select name="hst_on"><option value="0" ${!c.hst_on ? 'selected' : ''}>No – don't track</option><option value="1" ${c.hst_on ? 'selected' : ''}>Yes – track and remind me</option></select></label>
    <label class="f">GST/HST filing<select name="hst_freq">${['', 'Monthly', 'Quarterly', 'Annual'].map(x => `<option value="${x}" ${c.hst_freq === x ? 'selected' : ''}>${x || 'Not registered / unknown'}</option>`).join('')}</select></label>
    <label class="f">Payroll – do we run it?<select name="payroll">${[['', 'No payroll'], ['Monthly', 'Monthly (regular)'], ['Quarterly', 'Quarterly']].map(([v, l]) => `<option value="${v}" ${(c.payroll_on ? c.payroll_freq || 'Monthly' : '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div><label class="f">Notes<textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
    <div class="foot"><div>${c.id ? `<button class="btn danger" data-cdel ${ro ? 'disabled' : ''}>Delete corporation</button>` : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s ${ro ? 'disabled' : ''}>Save</button></div></div>`, 'wide');
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[data-c]').onclick = m.close;
  { const d = m.el.querySelector('[data-cdel]'); if (d) d.onclick = () => run(async () => { if (!await confirmBox(`Delete ${c.name}? Its GST/HST, payroll, owners, slips and T2 jobs in the tracker go too. This can't be undone. (A corporation with filed TaxCycle returns can't be deleted – set it Inactive.)`, 'Delete', true)) return; await tc('corpRemove', c.id); m.close(); toast(`${c.name} deleted.`); go(S.route || 'corps', S.params || {}); }); }
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const id = await tc('corpSave', { ...c, name: g('name'), bn: g('bn'), year_end: g('year_end'), owner: g('owner'), phone: g('phone'), email: g('email'), address: g('address'), city: g('city'), postal: g('postal'), inc_date: g('inc_date'), status: g('status'), folder: g('folder'), notes: g('notes'),
      hst_freq: g('hst_freq'), hst_on: g('hst_on') === '1' ? 1 : 0, manual: g('status') === 'Active', payroll_on: g('payroll') ? 1 : 0, payroll_freq: g('payroll') || c.payroll_freq || '' });
    m.close(); toast('Saved.'); if (after) after(id);
  });
}

async function openCorp(id, after) {
  const c = await tc('corpGet', id);
  const ro = S.tracker.readOnly, t = today();
  const yeTxt = c.year_end ? niceDate('2000-' + c.year_end).replace(/,? 2000/, '') : '-';
  const m = modal(esc(c.name), `
    <div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="small">${c.bn ? 'BN ' + esc(c.bn) + ' · ' : ''}Year-end ${yeTxt}${c.nextYearEnd ? ` · next T2 year-end ${shortDate(c.nextYearEnd)}, due ${shortDate(c.nextYearEnd ? addMonthsUi(c.nextYearEnd) : '')}` : ''}${c.status === 'Inactive' ? ' · <span class="tag">inactive</span>' : ''}</div>
      <div class="row"><button class="btn sm" data-eng>Engagement letter…</button><button class="btn sm" data-mail>Email…</button><button class="btn sm" data-edit ${ro ? 'disabled' : ''}>Edit details</button>${c.company_file ? '<button class="btn sm primary" data-books>Open books</button>' : ''}</div></div>
    <div class="grid g2">
      <div class="card"><h3>Contact</h3>${dlCorp([['Estimated T2 fee', c.fee ? '$' + c.fee : ''], ['Owner / director', c.owner], ['Phone', c.phone], ['Email', c.email], ['Address', [c.address, c.city, c.postal].filter(Boolean).join(' ')], ['Incorporated', c.inc_date], ['Folder', c.folder], ['Notes', c.notes]])}</div>
      <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Owners</h3><button class="btn sm" data-addowner ${ro ? 'disabled' : ''}>+ Owner</button></div>
        <table class="t small">${c.owners.map(o => `<tr><td><b>${esc(o.name)}</b>${o.pct ? ` <span class="muted">${o.pct}%</span>` : ''}</td><td>${o.sin ? `SIN ${o.sinMasked} <span class="tag ok" title="Confirmed ${o.sin_confirmed_at ? new Date(o.sin_confirmed_at).toLocaleDateString() : ''} by ${esc(o.sin_confirmed_by || '')}">confirmed</span>` : '<span class="tag warn">SIN not confirmed</span>'}</td><td style="text-align:right"><button class="btn sm" data-owner="${o.id}" ${ro ? 'disabled' : ''}>${o.sin ? 'Change' : 'Confirm SIN…'}</button></td></tr>`).join('') || '<tr><td class="muted">No owners recorded.</td></tr>'}</table>
        <div class="muted small">The owner's SIN links dividends (T5) and salary (T4) paid by this corporation to the owner's personal return.</div><div data-ownfam></div></div>
    </div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Paid to owners (T5 dividends / T4 salary)</h3><button class="btn sm" data-addslip ${ro || !c.owners.length ? 'disabled' : ''}>+ Slip</button></div>
      <table class="t small"><thead><tr><th>Year</th><th>Owner</th><th>Slip</th><th class="n">Amount</th><th>On the owner's T1</th><th></th></tr></thead><tbody>${c.slips.map(s => `<tr><td>${s.year}</td><td>${esc(s.owner)}${s.sinKnown ? '' : ' <span class="tag warn" title="Matched to T1 returns by name until the SIN is confirmed">no SIN</span>'}</td><td>${s.kind}</td><td class="n">${cents(s.amount) || '<span class="tag warn">amount?</span>'}</td>
        <td>${s.status === 'Expected' ? '<span class="tag warn">to enter</span>' : `<span class="tag ok">entered</span>`}</td><td style="text-align:right"><button class="btn sm" data-editslip="${s.id}" ${ro ? 'disabled' : ''}>Edit</button></td></tr>${s.note ? `<tr><td></td><td colspan="5" class="muted" style="font-size:11px">${esc(s.note)}</td></tr>` : ''}`).join('') || '<tr><td colspan="6" class="muted">None recorded.</td></tr>'}</tbody></table></div>
    ${c.deadlines && c.deadlines.length ? `<div class="card"><h3>Other deadlines</h3><table class="t small">${c.deadlines.map(r => `<tr><td>${esc(r.item)}</td><td>${esc(r.period || '')}</td><td>${r.status === 'Open' ? dueCell(r.due, false) : shortDate(r.due)}</td><td>${r.status === 'Open' ? '' : `<span class="tag ok">${esc(r.status)}</span>`}</td></tr>`).join('')}</table></div>` : ''}
    <div class="card"><h3>T2 returns</h3><table class="t small"><thead><tr><th>Year-end</th><th>Stage</th><th>Due</th><th>Notes</th></tr></thead><tbody>${c.jobs.map(j => `<tr class="click" data-job="${j.id}"><td>${shortDate(j.year_end) || j.year}</td><td>${['Filed', 'Package sent'].includes(j.stage) ? `<span class="tag ok">${esc(j.stage)}</span>` : esc(j.stage)}</td><td>${dueCell(j.due, ['Filed', 'Package sent'].includes(j.stage))}</td><td class="muted">${esc(j.note || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No T2 jobs yet.</td></tr>'}</tbody></table></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">GST/HST ${c.hst_freq ? '· ' + esc(c.hst_freq) : ''}</h3><div class="row"><button class="btn sm" data-addhst ${ro ? 'disabled' : ''}>+ Period</button>${c.hst.some(h => h.status === 'Open' && h.end < t) ? `<button class="btn sm" data-hstbulk ${ro ? 'disabled' : ''}>Mark ended periods filed…</button>` : ''}</div></div>
      ${c.hst_note ? `<div class="muted small">${esc(c.hst_note)}</div>` : ''}
      <table class="t small"><thead><tr><th>Period</th><th>Due</th><th>Status</th><th>Confirmation</th><th></th></tr></thead><tbody>${c.hst.map(h => `<tr><td>${shortDate(h.start)} – ${shortDate(h.end)}</td><td>${shortDate(h.due)}</td><td>${statusTag({ ...h, daysLeft: Math.round((Date.parse(h.due) - Date.parse(t)) / 86400000) }, t)}</td><td class="muted">${esc(h.conf || '')}</td><td style="text-align:right"><button class="btn sm" data-hst="${h.id}" ${ro ? 'disabled' : ''}>${h.status === 'Open' ? 'Mark filed…' : 'Edit'}</button></td></tr>`).join('') || `<tr><td colspan="5" class="muted">${c.hst_freq ? 'No periods yet – add the first one (or the last one filed) and the rest follow automatically.' : 'Set the filing frequency in “Edit details”, then add the first period.'}</td></tr>`}</tbody></table></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Payroll ${c.payroll_on ? '· ' + esc(c.payroll_freq || 'Monthly') + ' remittances' : ''}</h3><div class="row"><button class="btn sm" data-addpay ${ro ? 'disabled' : ''}>+ Item</button>${c.payroll.some(h => h.status === 'Open' && h.kind === 'Remittance' && h.period_end < t) ? `<button class="btn sm" data-paybulk ${ro ? 'disabled' : ''}>Mark ended remittances filed…</button>` : ''}</div></div>
      ${c.payroll_note ? `<div class="muted small">${esc(c.payroll_note)}</div>` : ''}
      <table class="t small"><thead><tr><th>Item</th><th>Period</th><th>Due</th><th>Status</th><th>Confirmation</th><th></th></tr></thead><tbody>${c.payroll.map(h => `<tr><td>${esc(h.kind)}</td><td>${h.kind === 'Remittance' ? shortDate(h.period_end) : h.period_end.slice(0, 4)}</td><td>${shortDate(h.due)}</td><td>${statusTag({ ...h, daysLeft: Math.round((Date.parse(h.due) - Date.parse(t)) / 86400000) }, t)}</td><td class="muted">${esc(h.conf || '')}${h.amount ? ' · ' + cents(h.amount) : ''}</td><td style="text-align:right"><button class="btn sm" data-pay="${h.id}" ${ro ? 'disabled' : ''}>${h.status === 'Open' ? 'Mark filed…' : 'Edit'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No payroll items.</td></tr>'}</tbody></table></div>
    ${typeof receiptsCard === 'function' ? receiptsCard(c.receipts, c.fee) : ''}
    ${typeof hubSlot === 'function' ? hubSlot('CORP', id) : ''}
    ${(c.emails || []).length ? `<details class="card"><summary><b>Emails (${c.emails.length})</b></summary><table class="t small">${c.emails.map(e => `<tr><td>${new Date(e.at).toLocaleString()}</td><td>${esc(e.to_addr)}</td><td>${esc(e.subject)}</td></tr>`).join('')}</table></details>` : ''}
    <div class="foot"><span class="muted small">${c.updated_by ? 'Last change by ' + esc(c.updated_by) : ''}</span><button class="btn" data-c>Close</button></div>`, 'wide');
  const reopen = () => { m.close(); openCorp(id, after); };
  m.el.querySelector('[data-c]').onclick = () => { m.close(); if (after) after(); };
  m.el.querySelector('[data-x]') && (m.el.querySelector('[data-x]').onclick = () => { m.close(); if (after) after(); });
  m.el.querySelector('[data-mail]').onclick = () => emailBox('CORP', id, c, c.email || '', reopen);
  Promise.all([typeof loadHub === 'function' ? loadHub(m.el, 'CORP', String(id), c, reopen) : null, typeof loadOwnersFamily === 'function' ? loadOwnersFamily(m.el, id) : null]).catch(e => console.error(e)).then(() => jumpBar(m.el));
  m.el.querySelector('[data-eng]').onclick = () => { m.close(); go('engage', { corp: id }); };
  m.el.querySelector('[data-edit]').onclick = () => { m.close(); editCorp(c, () => openCorp(id, after)); };
  const bk = m.el.querySelector('[data-books]'); if (bk) bk.onclick = () => { m.close(); S.returnTo = { corp: id }; openCompany(c.company_file); };
  $$('[data-job]', m.el).forEach(tr => tr.onclick = () => { m.close(); openT2Job(Number(tr.dataset.job), () => openCorp(id, after)); });
  m.el.querySelector('[data-addowner]').onclick = () => ownerBox(c, null, reopen);
  $$('[data-owner]', m.el).forEach(b => b.onclick = () => ownerBox(c, c.owners.find(o => o.id === Number(b.dataset.owner)), reopen));
  const as = m.el.querySelector('[data-addslip]'); if (as) as.onclick = () => slipBox(c, null, reopen);
  $$('[data-editslip]', m.el).forEach(b => b.onclick = () => slipBox(c, c.slips.find(s => s.id === Number(b.dataset.editslip)), reopen));
  $$('[data-hst]', m.el).forEach(b => b.onclick = () => fileBox('hst', c.hst.find(h => h.id === Number(b.dataset.hst)), reopen));
  $$('[data-pay]', m.el).forEach(b => b.onclick = () => fileBox('pay', c.payroll.find(h => h.id === Number(b.dataset.pay)), reopen));
  m.el.querySelector('[data-addhst]').onclick = () => periodBox(c, 'hst', reopen);
  m.el.querySelector('[data-addpay]').onclick = () => periodBox(c, 'pay', reopen);
  const hb = m.el.querySelector('[data-hstbulk]'); if (hb) hb.onclick = () => bulkBox(c, 'hst', reopen);
  const pb = m.el.querySelector('[data-paybulk]'); if (pb) pb.onclick = () => bulkBox(c, 'pay', reopen);
}
function addMonthsUi(ye) { const [y, mo, d] = ye.split('-').map(Number); const last = new Date(Date.UTC(y, mo, 0)).getUTCDate(); return d === last ? new Date(Date.UTC(y, mo + 6, 0)).toISOString().slice(0, 10) : new Date(Date.UTC(y, mo + 5, d)).toISOString().slice(0, 10); }
function dlCorp(rows) { return `<dl class="kv">${rows.filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`; }

function ownerBox(c, o, after) {
  o = o || { corp_id: c.id, name: '' };
  const m = modal(o.id ? 'Owner: ' + esc(o.name) : 'Add owner', `
    <div class="grid g3"><label class="f">Name<input name="name" value="${esc(o.name)}"></label><label class="f">Ownership %<input name="pct" type="number" value="${o.pct ?? ''}"></label>
    <label class="f">SIN${o.sin ? ` (now ${esc(o.sinMasked)})` : ''}<input name="sin" placeholder="9 digits" autocomplete="off"></label></div>
    <div data-cands class="small muted" style="margin-top:6px">${o.id ? 'Looking for matching personal returns…' : ''}</div>
    <p class="small muted">Confirm the SIN with the owner (or from their T1 checklist below). It is how slips from this corporation find the owner's personal return.</p>
    <div class="foot"><div>${o.id ? '<button class="btn danger" data-del>Remove owner</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[data-c]').onclick = m.close;
  if (o.id) run(async () => {
    const cs = await tc('ownerCandidates', o.id);
    const box = m.el.querySelector('[data-cands]');
    box.innerHTML = cs.length ? `<b>Personal returns that look like this owner:</b><table class="t small">${cs.map((x, i) => `<tr><td>${esc(x.name)}${x.role === 'spouse' ? ' <span class="muted">(as spouse)</span>' : ''}</td><td>${x.sinTail ? 'SIN ••• ••• ' + x.sinTail : '<span class="muted">no SIN on checklist</span>'}${x.sinMatch ? ' <span class="tag ok">matches</span>' : ''}</td><td>${[...new Set(x.years)].join(', ')}</td><td>${x.sinTail && !x.sinMatch ? `<button class="btn sm" data-use="${i}">Use this SIN</button>` : ''}</td></tr>`).join('')}</table>` : 'No personal return with this name yet.';
    $$('[data-use]', box).forEach(b => b.onclick = () => run(async () => { const x = cs[Number(b.dataset.use)]; if (!await confirmBox(`Use the SIN ending ${x.sinTail} from ${x.name}'s checklist for owner ${o.name}?`, 'Use SIN')) return; await tc('ownerUseT1Sin', o.id, x.sinTail, x.name); m.close(); toast('SIN confirmed.'); after(); }));
  });
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { if (!await confirmBox(`Remove ${o.name} as an owner? Slips not yet entered on a T1 are removed too.`, 'Remove', true)) return; await tc('ownerRemove', o.id); m.close(); after(); });
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const sin = g('sin').replace(/\D/g, '');
    if (sin && !sinOk(sin)) { if (!await confirmBox('That SIN fails the check-digit test. Save it anyway?', 'Save anyway', true)) return; }
    await tc('ownerSave', { id: o.id, corp_id: c.id, name: g('name') || o.name, pct: g('pct') ? Number(g('pct')) : null, sin: sin || undefined });
    m.close(); toast('Owner saved.'); after();
  });
}
function sinOk(s) { if (!/^\d{9}$/.test(s)) return false; let t = 0; for (let i = 0; i < 9; i++) { let d = Number(s[i]) * (i % 2 ? 2 : 1); t += d > 9 ? d - 9 : d; } return t % 10 === 0; }

function slipBox(c, s, after, year) {
  s = s || { year: year || Number(today().slice(0, 4)) - 1, kind: 'T5', owner_id: c.owners[0] && c.owners[0].id };
  const m = modal(s.id ? 'Edit slip' : 'Slip paid to an owner', `
    <div class="grid g3"><label class="f">Owner<select name="owner">${c.owners.map(o => `<option value="${o.id}" ${o.id === s.owner_id ? 'selected' : ''}>${esc(o.name)}${o.sin ? '' : ' (SIN not confirmed)'}</option>`).join('')}</select></label>
    <label class="f">Slip<select name="kind">${[['T5', 'T5 – dividends'], ['T4', 'T4 – salary'], ['T4A', 'T4A – other']].map(([v, l]) => `<option value="${v}" ${s.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f">Calendar year paid<input name="year" type="number" value="${s.year}"></label>
    <label class="f">Amount<input name="amount" value="${s.amount ? (s.amount / 100).toFixed(2) : ''}" placeholder="e.g. 25000"></label></div>
    <label class="f">Notes<input name="note" value="${esc(s.note || '')}" placeholder="eligible / non-eligible, paid on…"></label>
    <div class="foot"><div>${s.id ? '<button class="btn danger" data-del>Remove</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[data-c]').onclick = m.close;
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { await tc('oslipRemove', s.id); m.close(); after(); });
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const o = c.owners.find(x => x.id === Number(g('owner')));
    await tc('oslipSave', { id: s.id, corp_id: c.id, owner_id: Number(g('owner')), year: Number(g('year')), kind: g('kind'), amount: g('amount') ? Math.round(Number(g('amount').replace(/[^\d.]/g, '')) * 100) : null, note: g('note') });
    m.close(); toast(o && !o.sin ? 'Saved. Confirm the owner’s SIN so it links to the right T1.' : 'Saved – it will show on the owner’s T1.'); after();
  });
}
// After a T2 return is prepared: were dividends or salary paid to the owners?
async function askOwnerSlips(corpId, year, after) {
  if (await tc('oslipAsked', corpId, year)) return after && after();
  const c = await tc('corpGet', corpId);
  const m = modal(`${esc(c.name)} – paid to owners in ${year}?`, `<p>Did ${esc(c.name)} pay <b>dividends (T5)</b> or <b>salary (T4)</b> to its owner(s) in ${year}? Recording them here puts them on the owner's personal return so they are not missed.</p>
    <div class="foot"><span></span><div class="row"><button class="btn" data-later>Ask me later</button><button class="btn" data-none>No – nothing paid</button><button class="btn primary" data-yes>Yes – record slips</button></div></div>`);
  m.el.querySelector('[data-later]').onclick = () => { m.close(); after && after(); };
  m.el.querySelector('[data-none]').onclick = () => run(async () => { await tc('oslipNone', corpId, year); m.close(); after && after(); });
  m.el.querySelector('[data-yes]').onclick = () => { m.close(); if (!c.owners.length) { ownerBox(c, null, () => askOwnerSlips(corpId, year, after)); return; } slipBox(c, null, () => { if (c.owners.some(o => !o.sin)) toast('Confirm the owner’s SIN in the corporation window so the slip links to the right T1.'); after && after(); }, year); };
}

function fileBox(which, r, after) {
  const isPay = which === 'pay';
  const m = modal(`${isPay ? esc(r.kind) : 'GST/HST'} – ${isPay && r.kind !== 'Remittance' ? r.period_end.slice(0, 4) : shortDate(r.start || r.period_end) + (r.start ? ' – ' + shortDate(r.end) : '')}`, `
    <div class="grid g3"><label class="f">Status<select name="status">${['Open', 'Filed', isPay ? 'Nil remittance' : 'Nil return'].map(x => `<option ${r.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f">Filed on<input type="date" name="filed_on" value="${esc(r.filed_on || today())}"></label>
    <label class="f">Confirmation #<input name="conf" value="${esc(r.conf || '')}"></label>
    <label class="f">Amount ${isPay ? 'remitted' : 'owing / (refund)'}<input name="amount" value="${r.amount ? (r.amount / 100).toFixed(2) : ''}"></label>
    <label class="f">Due date<input type="date" name="due" value="${esc(r.due)}"></label></div>
    <label class="f">Notes<input name="note" value="${esc(r.note || '')}"></label>
    <div class="foot"><div><button class="btn danger" data-del>Remove</button></div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[name=status]').value = r.status === 'Open' ? 'Filed' : r.status;
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-del]').onclick = () => run(async () => { if (!await confirmBox('Remove this item?', 'Remove', true)) return; await tc(isPay ? 'payUpdate' : 'hstUpdate', r.id, { remove: true }); m.close(); after(); });
  m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc(isPay ? 'payUpdate' : 'hstUpdate', r.id, { status: g('status'), filed_on: g('filed_on'), conf: g('conf'), amount: g('amount'), due: g('due'), note: g('note') }); m.close(); toast('Saved.'); after(); });
}
function periodBox(c, which, after) {
  const isPay = which === 'pay';
  const m = modal(isPay ? 'Add payroll item' : 'Add GST/HST period', isPay ? `<div class="grid g3"><label class="f">Item<select name="kind">${['Remittance', 'T4', 'T4A', 'T5', 'ROE'].map(x => `<option>${x}</option>`).join('')}</select></label><label class="f">Period end (for slips: any date in the year)<input type="date" name="end"></label></div>
    <p class="small muted">Remittances are due the 15th of the next month; T4/T4A/T5 slips by the end of February. New monthly remittances are added automatically while payroll is on.</p>`
    : `<div class="grid g3"><label class="f">Period start<input type="date" name="start"></label><label class="f">Period end<input type="date" name="end"></label><label class="f">Status<select name="status"><option>Open</option><option>Filed</option></select></label></div>
    <p class="small muted">Add the first period (or the last one already filed); the following periods are added automatically from the ${esc(c.hst_freq || 'filing')} frequency. Due: 1 month after the period (monthly/quarterly), 3 months after the year-end (annual).</p>`
    + `<div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Add</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => { if (isPay) await tc('payAdd', c.id, g('kind'), g('end')); else await tc('hstAddPeriod', c.id, g('start'), g('end'), g('status')); m.close(); after(); });
}
function bulkBox(c, which, after) {
  const m = modal('Catch up', `<p>Mark every open ${which === 'hst' ? 'GST/HST period' : 'remittance'} of ${esc(c.name)} that ended on or before this date as filed (use when they were filed but are not on record here):</p>
    <label class="f">Up to<input type="date" name="upto" value="${today()}"></label><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Mark filed</button></div></div>`);
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => { const d = m.el.querySelector('[name=upto]').value; await tc(which === 'hst' ? 'hstBulk' : 'payBulk', c.id, d); m.close(); after(); });
}

// ================= HST TRACKER =================
// pick the client corporations whose GST/HST or payroll we handle
async function chooseTracked(kind, after) {
  const L = await tc('corpList', { status: 'Active' });
  const on = kind === 'hst' ? 'hst_on' : 'payroll_on', fq = kind === 'hst' ? 'hst_freq' : 'payroll_freq';
  const opts = kind === 'hst' ? ['Monthly', 'Quarterly', 'Annual'] : ['Monthly', 'Quarterly'];
  const m = modal(kind === 'hst' ? 'GST/HST – which corporations do we file for?' : 'Payroll – which corporations do we run it for?', `<div class="small muted" style="margin-bottom:6px">Tick the ones you handle and pick how often. Untick to stop tracking (filed history is kept).</div>
    <input data-f placeholder="Filter" style="width:100%;margin-bottom:6px"><div class="scroll" style="max-height:55vh"><table class="t small">${L.map(c => `<tr data-n="${esc(c.name.toLowerCase())}"><td style="width:28px"><input type="checkbox" data-id="${c.id}" ${c[on] ? 'checked' : ''}></td><td><b>${esc(c.name)}</b><div class="muted">${esc(c.owner || '')}</div></td>
      <td><select data-fq="${c.id}">${opts.map(o => `<option ${(c[fq] || (kind === 'hst' ? 'Annual' : 'Monthly')) === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td></tr>`).join('')}</table></div>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`, 'wide');
  $('[data-f]', m.el).oninput = e => { const q = e.target.value.toLowerCase(); $$('tr[data-n]', m.el).forEach(r => r.style.display = r.dataset.n.includes(q) ? '' : 'none'); };
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    let n = 0;
    for (const c of L) {
      const want = $(`[data-id="${c.id}"]`, m.el).checked ? 1 : 0, f = $(`[data-fq="${c.id}"]`, m.el).value;
      if (want !== (c[on] ? 1 : 0) || (want && f !== c[fq])) { const full = await tc('corpGet', c.id); await tc('corpSave', { ...full, [on]: want, [fq]: want ? f : full[fq], manual: true }); n++; }
    }
    m.close(); toast(n ? `${n} corporation${n > 1 ? 's' : ''} updated.` : 'No changes.'); after();
  });
}
SCREENS.hst = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'open', freq: p.freq || '', text: p.text || '' };
  const d = await tc('hstList', f); const s = d.summary, t = today();
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>GST/HST returns</h1><div class="row"><button class="btn" data-bench="hst" ${S.tracker.readOnly ? 'disabled' : ''} title="Suggestions from last year's returns, documents in the client folders and the T2">Check against last year…</button><button class="btn" data-choose="hst" ${S.tracker.readOnly ? 'disabled' : ''}>Which corporations do we file for?</button></div></div>
    <div class="hint">Only corporations you switch on are tracked. Periods start from the first one still due when tracking started; older periods are history.</div>
    <div class="grid g4">${[['overdue', 'Overdue', s.overdue, 'err'], ['prepare', 'Period ended – to file', s.toPrepare, 'warn'], ['upcoming', 'Upcoming periods', s.upcoming, ''], ['filed', 'Filed', s.filed, '']].map(([k, l, n, c]) => `<div class="card kpi" data-v="${k}" style="cursor:pointer;${f.view === k ? 'outline:2px solid var(--accent)' : ''}"><div class="l">${l}</div><div class="v ${n && c === 'err' ? 'neg' : ''}">${n}</div></div>`).join('')}</div>
    ${s.noSetup.length ? `<div class="banner">GST/HST not set up for ${s.noSetup.length} active corporation(s): ${s.noSetup.slice(0, 12).map(x => `<a href="#" data-corp="${x.id}">${esc(x.name)}</a>`).join(', ')}${s.noSetup.length > 12 ? '…' : ''}. Open one to set its frequency and first period (or untick GST/HST if not registered).</div>` : ''}
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['open', 'All open'], ['overdue', 'Overdue'], ['prepare', 'To file'], ['upcoming', 'Upcoming'], ['filed', 'Filed'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <select id="freq"><option value="">All frequencies</option>${['Monthly', 'Quarterly', 'Annual'].map(x => `<option ${f.freq === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <input id="q" placeholder="Search corporation or owner" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>Corporation</th><th>Frequency</th><th>Period</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
    ${d.items.map(r => `<tr><td><a href="#" data-corp="${r.corp_id}"><b>${esc(r.corp)}</b></a><div class="muted small">${esc(r.owner || '')}</div></td><td class="small">${esc(r.freq || '')}</td><td class="small">${shortDate(r.start)} – ${shortDate(r.end)}</td><td>${r.status === 'Open' ? dueCell(r.due, false) : shortDate(r.due)}</td><td>${statusTag(r, t)}${r.conf ? ` <span class="muted small">${esc(r.conf)}</span>` : ''}</td><td style="text-align:right"><button class="btn sm" data-id="${r.id}" ${S.tracker.readOnly ? 'disabled' : ''}>${r.status === 'Open' ? 'Mark filed…' : 'Edit'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nothing here.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  { const ch = $('[data-choose]', el); if (ch) ch.onclick = () => run(() => chooseTracked(ch.dataset.choose, () => go('hst', p))); }
  { const b = $('[data-bench]', el); if (b) b.onclick = () => run(() => benchBox('hst', () => go('hst', p))); }
  const reload = () => go('hst', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('hst', { ...f, view: x.dataset.v }));
  $('#freq', el).onchange = e => go('hst', { ...f, freq: e.target.value });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-corp]', el).forEach(a => a.onclick = e => { e.preventDefault(); openCorp(Number(a.dataset.corp), reload); });
  $$('[data-id]', el).forEach(b => b.onclick = () => fileBox('hst', d.items.find(r => r.id === Number(b.dataset.id)), reload));
};

// ================= PAYROLL TRACKER =================
SCREENS.payroll = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'open', kind: p.kind || '', text: p.text || '' };
  const d = await tc('payList', f); const s = d.summary, t = today();
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Payroll</h1><div class="row"><button class="btn" data-bench="payroll" ${S.tracker.readOnly ? 'disabled' : ''} title="Suggestions from last year's remittances, T4/T5, PD7A documents and the T2">Check against last year…</button><button class="btn" data-choose="payroll" ${S.tracker.readOnly ? 'disabled' : ''}>Which corporations do we run payroll for?</button></div></div>
    <div class="hint">Only corporations you switch on are tracked: remittances (15th of the next month) and T4/T4A/T5 slips (end of February). Older periods are history.</div>
    <div class="hint">Source-deduction remittances (due the 15th of the following month) and year-end slips – T4, T4A, T5 (due the last day of February). Turn payroll on for a corporation in its window (Edit details).</div>
    <div class="grid g4">${[['overdue', 'Overdue', s.overdue, 'err'], ['open', 'Open items', s.open, ''], ['slips', 'Slips to file', s.slipsOpen, 'warn']].map(([k, l, n, c]) => `<div class="card kpi" data-k="${k}" style="cursor:pointer"><div class="l">${l}</div><div class="v ${n && c === 'err' ? 'neg' : ''}">${n}</div></div>`).join('')}</div>
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['open', 'Open'], ['overdue', 'Overdue'], ['filed', 'Filed'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <select id="kind"><option value="">Remittances and slips</option>${[['Remittance', 'Remittances'], ['slips', 'Slips (T4/T4A/T5)'], ['T4', 'T4'], ['T5', 'T5'], ['ROE', 'ROE']].map(([v, l]) => `<option value="${v}" ${f.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input id="q" placeholder="Search corporation or owner" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>Corporation</th><th>Item</th><th>Period</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
    ${d.items.map(r => `<tr><td><a href="#" data-corp="${r.corp_id}"><b>${esc(r.corp)}</b></a><div class="muted small">${esc(r.owner || '')}</div></td><td>${esc(r.kind)}</td><td class="small">${r.kind === 'Remittance' || r.kind === 'ROE' ? shortDate(r.period_end) : r.period_end.slice(0, 4)}</td><td>${r.status === 'Open' ? dueCell(r.due, false) : shortDate(r.due)}</td><td>${statusTag(r, t)}${r.conf ? ` <span class="muted small">${esc(r.conf)}</span>` : ''}</td><td style="text-align:right"><button class="btn sm" data-id="${r.id}" ${S.tracker.readOnly ? 'disabled' : ''}>${r.status === 'Open' ? 'Mark filed…' : 'Edit'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nothing here.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  { const ch = $('[data-choose]', el); if (ch) ch.onclick = () => run(() => chooseTracked(ch.dataset.choose, () => go('payroll', p))); }
  { const b = $('[data-bench]', el); if (b) b.onclick = () => run(() => benchBox('payroll', () => go('payroll', p))); }
  const reload = () => go('payroll', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('payroll', { ...f, view: x.dataset.v }));
  $$('[data-k]', el).forEach(x => x.onclick = () => go('payroll', x.dataset.k === 'slips' ? { view: 'open', kind: 'slips' } : { view: x.dataset.k }));
  $('#kind', el).onchange = e => go('payroll', { ...f, kind: e.target.value });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-corp]', el).forEach(a => a.onclick = e => { e.preventDefault(); openCorp(Number(a.dataset.corp), reload); });
  $$('[data-id]', el).forEach(b => b.onclick = () => fileBox('pay', d.items.find(r => r.id === Number(b.dataset.id)), reload));
};

// last year as the benchmark: corporations whose GST/HST, payroll or T5 was done last year, with the evidence;
// the ones not tracked yet are ticked - Save switches them on with the frequency shown
async function benchBox(kind, after) {
  const m = modal(kind === 'hst' ? 'GST/HST – check against last year' : 'Payroll & T5 – check against last year', `<div class="muted" id="bprog">Reading last year's T2 returns and the client folders… (a minute or two)</div>`, 'wide');
  const L = await api.call('bench:scan');
  const rows = L.filter(x => kind === 'hst' ? x.hst.evidence.length : (x.pay.evidence.length || x.t5.evidence.length));
  const opts = kind === 'hst' ? ['Monthly', 'Quarterly', 'Annual'] : ['Monthly', 'Quarterly'];
  const cur = x => kind === 'hst' ? (x.cur.hst_on ? `on · ${x.cur.hst_freq || 'no frequency'}` : 'not tracked') : (x.cur.payroll_on ? `on · ${x.cur.payroll_freq || 'Monthly'}` : 'not tracked');
  const sug = x => kind === 'hst' ? x.hst : x.pay;
  m.el.querySelector('#bprog').outerHTML = `<div class="small muted" style="margin-bottom:6px">Corporations with ${kind === 'hst' ? 'GST/HST' : 'payroll or dividends'} last year. Ticked = switch on for this year (already tracked ones stay as they are). Evidence from: periods marked filed here, documents in the client folder, the master list, last year's T2.</div>
    <div class="scroll" style="max-height:60vh"><table class="t small"><thead><tr><th style="width:28px"></th><th>Corporation</th><th>Last year</th><th>Now</th><th>${kind === 'hst' ? 'Frequency' : 'Remittances'}</th>${kind === 'payroll' ? '<th>T5 slips</th>' : ''}</tr></thead><tbody>
    ${rows.map((x, i) => { const sg = sug(x); const on = kind === 'hst' ? x.cur.hst_on : x.cur.payroll_on; return `<tr><td><input type="checkbox" data-i="${i}" ${on ? 'checked disabled' : sg.suggest && sg.evidence.length ? 'checked' : ''}></td><td><b>${esc(x.name)}</b>${x.folder ? `<div class="muted">${esc(x.folder)}</div>` : ''}</td>
      <td>${sg.evidence.map(e => `<div>${esc(e)}</div>`).join('') || '<span class="muted">–</span>'}</td><td>${esc(cur(x))}</td>
      <td><select data-f="${i}">${opts.map(o => `<option ${sg.freq === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
      ${kind === 'payroll' ? `<td>${x.t5.evidence.length ? `<label><input type="checkbox" data-t5="${i}" ${x.t5.has ? 'checked disabled' : 'checked'}> ${esc(x.t5.evidence.join('; '))}</label>` : '<span class="muted">–</span>'}</td>` : ''}</tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nothing found for last year.</td></tr>'}
    </tbody></table></div>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`;
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    let n = 0, t5 = 0; const yr = Number(today().slice(0, 4));
    for (const [i, x] of rows.entries()) {
      const box = m.el.querySelector(`[data-i="${i}"]`); const f = m.el.querySelector(`[data-f="${i}"]`).value;
      if (box && box.checked && !box.disabled) {
        const full = await tc('corpGet', x.id);
        await tc('corpSave', kind === 'hst' ? { ...full, hst_on: 1, hst_freq: f, manual: true } : { ...full, payroll_on: 1, payroll_freq: f, manual: true }); n++;
      }
      const t = m.el.querySelector(`[data-t5="${i}"]`); if (t && t.checked && !t.disabled) { await tc('payAdd', x.id, 'T5', `${yr}-12-31`); t5++; }
    }
    m.close(); toast(`${n} corporation(s) switched on${t5 ? `, ${t5} T5 slip(s) added` : ''}.`); if (after) after();
  });
}

// corporations entered twice: merge into the one with more history (company file, T2 jobs, details) or mark as different
async function dupBox(after) {
  const D = await tc('corpDuplicates');
  const row = c => `<b>${esc(c.name)}</b><div class="muted small">${[c.bn && 'BN ' + c.bn, c.year_end && 'YE ' + c.year_end, c.status, c.company_file && 'company file'].filter(Boolean).map(esc).join(' · ')}</div>`;
  const m = modal('Possible duplicate corporations', D.length ? `<div class="small muted" style="margin-bottom:6px">Merge keeps the first one and moves everything of the second onto it (GST/HST, payroll, owners, notes, invoices, payments, T2 jobs); empty details are filled from the second. "Not the same" hides the pair.</div>
    <div class="scroll" style="max-height:60vh"><table class="t small"><thead><tr><th>Why</th><th>Keep</th><th>Merge into it</th><th></th></tr></thead><tbody>
    ${D.map((x, i) => `<tr><td><span class="tag">${esc(x.why)}</span></td><td>${row(x.keep)}</td><td>${row(x.drop)}</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-sw="${i}" title="Keep the other one instead">⇄</button> <button class="btn sm primary" data-mg="${i}">Merge</button> <button class="btn sm" data-ns="${i}">Not the same</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">No duplicates found.</div>');
  const redo = () => { m.close(); dupBox(after); };
  $$('[data-sw]', m.el).forEach(b => b.onclick = () => { const x = D[Number(b.dataset.sw)]; [x.keep, x.drop] = [x.drop, x.keep]; b.closest('tr').children[1].innerHTML = row(x.keep); b.closest('tr').children[2].innerHTML = row(x.drop); });
  $$('[data-mg]', m.el).forEach(b => b.onclick = () => run(async () => { const x = D[Number(b.dataset.mg)]; if (!await confirmBox(`Merge "${x.drop.name}" into "${x.keep.name}"? This can't be undone.`, 'Merge', true)) return; await tc('corpMerge', x.keep.id, x.drop.id); toast('Merged.'); if (after) after(); redo(); }));
  $$('[data-ns]', m.el).forEach(b => b.onclick = () => run(async () => { const x = D[Number(b.dataset.ns)]; await tc('corpNotSame', x.keep.id, x.drop.id); redo(); }));
}
