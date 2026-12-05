'use strict';
// Payments received: Interac e-Transfers read from payments@aoaaccounting.com, matched to the client.
const $m = n => '$' + (Number(n) || 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whenOf = iso => iso ? new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }) : '';

function receiptsCard(list, fee) {
  const L = list || [];
  const sum = L.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const f = Number(String(fee || '').replace(/[$,]/g, ''));
  const bal = isFinite(f) && f > 0 ? f - sum : null;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Payments received</h3>
    <span class="small">${L.length ? `<b>${$m(sum)}</b> received` : 'Nothing received yet'}${bal !== null ? ` · fee ${$m(f)} · ${bal > 0.009 ? `<span class="tag warn">${$m(bal)} owing</span>` : '<span class="tag ok">Paid in full</span>'}` : ''}</span></div>
    ${L.length ? `<table class="t small" style="margin-top:6px">${L.map(r => `<tr><td>${whenOf(r.received_at)}</td><td>${$m(r.amount)}</td><td>${esc(r.method || '')} from <b>${esc(r.payer)}</b>${r.memo ? ` · “${esc(r.memo)}”` : ''}</td><td>${r.year ? 'For ' + r.year : ''}</td><td class="muted">${r.matched_by === 'auto' ? 'matched by name' : esc(r.note || '')}</td></tr>`).join('')}</table>` : '<div class="muted small">e-Transfers to payments@aoaaccounting.com appear here on their own when the sender’s name matches this client. Others wait on the Payments screen for you to pick the client.</div>'}</div>`;
}

// pick who a payment is from: people with a T1, corporations, or just a name
async function pickPayer(r, after) {
  const [ppl, corps] = await Promise.all([tc('peopleList'), tc('corpList', {})]);
  const opts = [...ppl.map(c => ({ v: 'T1|' + c.key, l: c.name + ' (personal)' })), ...corps.map(c => ({ v: 'CORP|' + c.id, l: c.name + ' (corporation)' }))].sort((a, b) => a.l.localeCompare(b.l));
  const sug = (r.candidates || []).map(c => c.kind === 'CORP' ? 'CORP|' + c.id : c.key ? 'T1|' + c.key : '').filter(Boolean);
  const m = modal(`Who paid ${$m(r.amount)}?`, `<div class="small" style="margin-bottom:8px">${esc(r.method || 'e-Transfer')} from <b>${esc(r.payer)}</b> on ${whenOf(r.received_at)}${r.memo ? ` – “${esc(r.memo)}”` : ''}</div>
    <label class="f">Client (type to search)<input list="payer-opts" name="who" placeholder="Start typing a name"><datalist id="payer-opts">${opts.map(o => `<option value="${esc(o.l)}">`).join('')}</datalist></label>
    ${sug.length ? `<div class="small">Possible: ${sug.map(v => `<a href="#" data-sug="${esc(v)}">${esc((opts.find(o => o.v === v) || {}).l || v)}</a>`).join(' · ')}</div>` : ''}
    <div class="grid g2"><label class="f">Tax year (personal returns)<input name="year" type="number" placeholder="latest unpaid"></label><label class="f">Note<input name="note" value="${esc(r.note || '')}" placeholder="e.g. paid for spouse too"></label></div>
    <div class="foot"><button class="btn" data-none>Not a client payment</button><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  $$('[data-sug]', m.el).forEach(a => a.onclick = e => { e.preventDefault(); m.el.querySelector('[name=who]').value = (opts.find(o => o.v === a.dataset.sug) || {}).l || ''; });
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-none]').onclick = () => run(async () => { await tc('receiptAssign', r.id, { kind: 'OTHER', name: 'Not a client payment', note: g('note') }); m.close(); after(); });
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const o = opts.find(x => x.l === g('who')); if (!o) throw new Error('Pick a client from the list.');
    const [kind, ref] = o.v.split('|');
    await tc('receiptAssign', r.id, kind === 'T1' ? { kind, key: ref, year: g('year') || undefined, note: g('note') } : { kind, id: Number(ref), year: g('year') || undefined, note: g('note') });
    m.close(); after();
  });
}

SCREENS.payments = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'all', text: p.text || '', month: p.month || '' };
  const [d, info] = await Promise.all([tc('receiptList', f), api.call('inbox:info').catch(() => ({}))]);
  const s = d.summary, ro = S.tracker.readOnly;
  const last = info.pay ? `Last checked ${new Date(info.pay.at).toLocaleString()} in <b>${esc(info.pay.box)}</b>` : 'Not checked yet';
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Payments received</h1><div class="row"><button class="btn" id="add" ${ro ? 'disabled' : ''}>+ Cash / cheque</button><button class="btn primary" id="chk" ${ro || !info.signed ? 'disabled' : ''}>Check payments@ now</button></div></div>
    <div class="hint">Interac e-Transfers sent to <b>${esc(info.payBox || 'payments@aoaaccounting.com')}</b> are read every 10 minutes. When the sender’s name matches one client they are linked on their own, and the return’s “Payment received” fills in. ${last}.</div>
    ${!info.signed ? '<div class="banner">Outlook is not connected yet – connect it on the Connections & settings screen and payments will start coming in (the last two years are read the first time).</div>' : ''}
    ${info.pay && info.pay.warn ? `<div class="banner">${esc(info.pay.warn)}</div>` : ''}
    <div class="grid g4">${[['unmatched', 'Need a client picked', s.unmatched, s.unmatched ? 'neg' : ''], ['all', 'Received this month', $m(s.thisMonth), ''], ['all', 'Payments on file', s.total, '']].map(([k, l, n, c]) => `<div class="card kpi" data-v="${k}" style="cursor:pointer"><div class="l">${l}</div><div class="v ${c}">${n}</div></div>`).join('')}</div>
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['all', 'All'], ['unmatched', 'Need a client'], ['T1', 'Personal'], ['CORP', 'Corporations']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <input id="mon" type="month" value="${esc(f.month)}"><input id="q" placeholder="Search name or note" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>Received</th><th style="text-align:right">Amount</th><th>From</th><th>Client</th><th>For</th><th></th></tr></thead><tbody>
    ${d.items.map(r => `<tr><td>${whenOf(r.received_at)}</td><td style="text-align:right"><b>${$m(r.amount)}</b></td><td>${esc(r.payer)}<div class="muted" style="font-size:11px">${esc(r.method || '')}${r.memo ? ' · “' + esc(r.memo) + '”' : ''}</div></td>
      <td>${!r.kind ? `<span class="tag warn">Pick client</span>${(r.candidates || []).length > 1 ? `<div class="muted" style="font-size:11px">${r.candidates.length} with this name</div>` : ''}` : r.kind === 'T1' && r.client_key ? `<a href="#" data-t1="${esc(r.client_key)}">${esc(r.client_name)}</a>` : r.corp_id ? `<a href="#" data-corp="${r.corp_id}">${esc(r.corp_name || r.client_name)}</a>` : esc(r.client_name || '')}${r.note ? `<div class="muted" style="font-size:11px">${esc(r.note)}</div>` : ''}</td>
      <td>${r.year ? (r.kind === 'T1' ? 'T1 ' : '') + r.year : ''}</td>
      <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-pick="${r.id}" ${ro ? 'disabled' : ''}>${r.kind ? 'Change' : 'Pick client'}</button>${r.method !== 'e-Transfer' ? ` <button class="btn sm" data-del="${r.id}" ${ro ? 'disabled' : ''}>Remove</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No payments here yet.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = () => go('payments', { ...f, text: $('#q', el).value, month: $('#mon', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('payments', { ...f, view: x.dataset.v }));
  $('#mon', el).onchange = reload;
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-t1]', el).forEach(a => a.onclick = e => { e.preventDefault(); openT1(a.dataset.t1, reload); });
  $$('[data-corp]', el).forEach(a => a.onclick = e => { e.preventDefault(); openCorp(Number(a.dataset.corp), reload); });
  $$('[data-pick]', el).forEach(b => b.onclick = () => run(() => pickPayer(d.items.find(r => r.id === Number(b.dataset.pick)), reload)));
  $$('[data-del]', el).forEach(b => b.onclick = () => run(async () => { await tc('receiptRemove', Number(b.dataset.del)); reload(); }));
  $('#chk', el).onclick = () => run(async () => { const r = await api.call('pay:check'); toast(r.busy ? 'Already checking…' : `${r.added} new payment${r.added === 1 ? '' : 's'}${r.added ? `, ${r.matched} matched to a client` : ''}.`); reload(); });
  $('#add', el).onclick = () => {
    const m = modal('Payment received', `<div class="grid g2"><label class="f">From<input name="payer"></label><label class="f">Amount ($)<input name="amount" type="number" step="0.01"></label>
      <label class="f">Date<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}"></label><label class="f">How<select name="method"><option>Cash</option><option>Cheque</option><option>Credit card</option><option>e-Transfer</option><option>Other</option></select></label></div>
      <label class="f">Note<input name="note"></label><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Add</button></div></div>`);
    const g = n => m.el.querySelector(`[name=${n}]`).value;
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => { if (!(Number(g('amount')) > 0)) throw new Error('Enter the amount.'); const id = await tc('receiptAddManual', { payer: g('payer'), amount: g('amount'), date: g('date') + 'T12:00:00Z', method: g('method'), note: g('note') }); m.close(); const L = await tc('receiptList', {}); const r = L.items.find(x => x.id === id); if (r) await pickPayer(r, reload); else reload(); });
  };
};

// Connections & settings screen: which shared mailboxes are read
async function inboxBoxes(box) {
  if (!box) return;
  const i = await api.call('inbox:info').catch(() => null); if (!i) return;
  const st = x => x ? `last read ${new Date(x.at).toLocaleString()}${x.warn ? ` – <span class="neg">${esc(x.warn)}</span>` : ''}` : 'not read yet';
  box.innerHTML = `<b>Shared mailboxes read by AoA Books</b> (you need access to them in Outlook – you already have it if they show in your Outlook)
    <div class="grid g2" style="margin-top:4px"><label class="f">Adobe “Signed and Filed” emails<input data-sig value="${esc(i.sigBox)}" placeholder="blank = my own mailbox"></label><label class="f">Interac e-Transfers<input data-pay value="${esc(i.payBox)}" placeholder="blank = my own mailbox"></label></div>
    <div class="muted">Signatures: ${st(i.sig)}${i.unmatched && i.unmatched.length ? ` · ${i.unmatched.length} signed document(s) not matched to a return (e.g. “${esc(i.unmatched[i.unmatched.length - 1])}”)` : ''}<br>Payments: ${st(i.pay)}</div>
    <button class="btn sm" data-boxsave style="margin-top:4px">Save mailboxes</button>`;
  $('[data-boxsave]', box).onclick = () => run(async () => { await api.call('inbox:set', { sigBox: $('[data-sig]', box).value, payBox: $('[data-pay]', box).value }); toast('Saved. They are read every 10 minutes.'); });
}
