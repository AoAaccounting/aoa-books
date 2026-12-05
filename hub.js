'use strict';
// Inside every client window: return checklist, call notes & follow-ups, invoices, WhatsApp.
const $$m = n => '$' + (Number(n) || 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const STEP_LABEL = {
  T1: { 'New': 'Checklist received', 'Docs complete': 'All documents in', 'Slips pulled': 'CRA data pulled (slips)', 'Prepared': 'Return prepared (T2125 if self-employed)', 'Client informed': 'Client called – amount agreed', 'Paid': 'Fee received', 'T183 signed': 'T183 signed', 'Filed': 'Transmitted', 'Package sent': 'Tax package sent' },
  T2: { 'Engagement letter': 'Engagement letter signed', 'Docs received': 'Documents received', 'Bookkeeping': 'Bookkeeping done', 'Reconciled': 'Bank / cards reconciled', 'Year-end review': 'Year-end adjustments', 'Return prepared': 'T2 prepared in TaxCycle', 'Client informed': 'Client called – amount agreed', 'T183 signed': 'T183CORP signed', 'Fees paid': 'Fee received', 'Filed': 'Transmitted', 'Package sent': 'Client copy sent' },
};
const hubSlot = (kind, ref) => `<div data-hub="${esc(kind)}|${esc(String(ref))}"></div>`;

async function loadHub(root, kind, ref, ctx, reopen) {
  const box = root.querySelector(`[data-hub="${CSS.escape(kind + '|' + ref)}"]`); if (!box) return;
  const ro = S.tracker.readOnly;
  const [notes, invs, shares] = await Promise.all([tc('notesFor', kind, ref), tc('invoicesFor', kind, ref), tc('sharesFor', kind, ref)]);
  const stages = kind === 'T1' ? T1_STAGES : kind === 'T2' ? T2_STAGES : null;
  let check = '';
  if (stages) {
    const cur = stages.indexOf(ctx.stage); const when = {};
    for (const h of (ctx.history || []).slice().reverse()) if (h.to_stage) when[h.to_stage] = h.at;
    check = `<div class="card"><h3>Return checklist</h3><div class="small muted" style="margin-bottom:4px">Tick a step and the stage moves on its own (TaxCycle, signatures and payments tick some for you).</div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px 16px">${stages.map((s, i) => `<label class="row small" style="padding:3px 0;gap:8px"><input type="checkbox" data-step="${i}" ${i <= cur ? 'checked' : ''} ${ro ? 'disabled' : ''}> <span style="${i <= cur ? 'color:var(--muted,#667)' : ''}">${esc((STEP_LABEL[kind] || {})[s] || s)}</span>${when[s] && i <= cur ? `<span class="muted" style="margin-left:auto">${shortDate(when[s].slice(0, 10))}</span>` : ''}</label>`).join('')}</div></div>`;
  }
  const t0 = today();
  box.innerHTML = `${check}<div data-returns></div><div data-cra></div><div data-mailcard></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Notes & follow-ups</h3><button class="btn sm" data-wa>WhatsApp…</button></div>
      <div class="row" style="gap:6px;margin:6px 0;align-items:flex-end"><textarea data-nt rows="2" style="flex:1" placeholder="Call note – what was discussed, amounts quoted, what they will send…" ${ro ? 'disabled' : ''}></textarea>
        <label class="f small" style="width:150px">Follow up on<input type="date" data-nf ${ro ? 'disabled' : ''}></label><button class="btn primary sm" data-nadd ${ro ? 'disabled' : ''}>Add</button></div>
      ${notes.length ? `<table class="t small">${notes.map(n => `<tr><td style="width:90px">${shortDate(n.at.slice(0, 10))}</td><td style="white-space:pre-wrap">${esc(n.text || '')}${n.kind !== kind || n.ref !== String(ref) ? ` <span class="muted">(${n.kind === 'T1' ? 'other year' : n.kind === 'CORP' ? 'corporation' : 'T2'})</span>` : ''}</td>
        <td style="width:170px">${n.follow_up ? `<label class="row" style="gap:4px"><input type="checkbox" data-ndone="${n.id}" ${n.done ? 'checked' : ''} ${ro ? 'disabled' : ''}> follow up ${n.done ? '<span class="tag ok">done</span>' : `<span class="${n.follow_up < t0 ? 'neg' : ''}">${shortDate(n.follow_up)}</span>`}</label>` : ''}</td>
        <td style="width:24px"><a href="#" data-ndel="${n.id}" title="Delete">×</a></td></tr>`).join('')}</table>` : '<div class="muted small">No notes yet.</div>'}</div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Invoices & shared files</h3><button class="btn sm" data-inew ${ro ? 'disabled' : ''}>+ Invoice</button></div>
      ${shares.length ? `<div class="small" style="margin:6px 0 2px"><b>Shared as secure links</b></div><table class="t small">${shares.map(sh => `<tr><td>${shortDate(sh.at.slice(0, 10))}</td><td>${esc(sh.file)}<div class="muted">to ${esc(sh.to_emails)}</div></td><td>${sh.checked_at ? (sh.views ? `<span class="tag ok">opened ${sh.views}×</span>` : '<span class="tag warn">not opened yet</span>') : ''}</td><td style="text-align:right"><button class="btn sm" data-shv="${sh.id}">Check if opened</button></td></tr>`).join('')}</table>` : ''}
      ${invs.length ? `<table class="t small">${invs.map(i => `<tr><td>${esc(i.no)}</td><td>${shortDate(i.date)}</td><td style="text-align:right">${$$m(i.total)}</td><td>${i.status === 'Paid' ? '<span class="tag ok">Paid</span>' : `<span class="tag warn">${$$m(i.owing)} owing</span>`}${i.sent_at ? ' <span class="muted">sent</span>' : ''}</td>
        <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-ipdf="${i.id}">PDF</button> <button class="btn sm" data-imail="${i.id}">Email…</button> <button class="btn sm" data-iedit="${i.id}" ${ro ? 'disabled' : ''}>Edit</button>${i.status !== 'Paid' ? ` <button class="btn sm" data-ipaid="${i.id}" ${ro ? 'disabled' : ''}>Mark paid</button>` : ''}</td></tr>`).join('')}</table>` : '<div class="muted small">No invoices yet. e-Transfers from this client mark them paid on their own.</div>'}</div>`;
  const reload = () => loadHub(root, kind, ref, ctx, reopen);
  $$('[data-step]', box).forEach(c => c.onchange = () => run(async () => {
    const i = Number(c.dataset.step); const to = c.checked ? stages[i] : stages[Math.max(0, i - 1)];
    if (kind === 'T1') await tc('t1Update', ref, { stage: to }); else await tc('t2Update', Number(ref), { stage: to });
    toast('Stage: ' + to); reopen();
  }));
  $('[data-nadd]', box).onclick = () => run(async () => { await tc('noteAdd', { kind, ref, name: ctx.name || ctx.corp, text: $('[data-nt]', box).value, follow_up: $('[data-nf]', box).value || null }); reload(); });
  $$('[data-ndone]', box).forEach(c => c.onchange = () => run(async () => { await tc('noteDone', Number(c.dataset.ndone), c.checked); reload(); }));
  if (typeof loadReturnsCard === 'function') loadReturnsCard(box, kind, ref).catch(e => console.error(e));
  if (typeof loadMailCard === 'function') loadMailCard(box, kind, ref).catch(e => console.error(e));
  if (typeof loadCraCard === 'function') loadCraCard(box, kind, ref, ctx.name || ctx.corp || '', reopen).catch(e => console.error(e));
  $$('[data-ndel]', box).forEach(a => a.onclick = e => { e.preventDefault(); run(async () => { if (!await confirmBox('Delete this note?', 'Delete', true)) return; await tc('noteRemove', Number(a.dataset.ndel)); reload(); }); });
  $('[data-wa]', box).onclick = () => waBox(kind, ref, ctx);
  $('[data-inew]', box).onclick = () => run(() => invoiceBox(null, kind, ref, ctx, reload));
  $$('[data-iedit]', box).forEach(b => b.onclick = () => run(async () => invoiceBox(await tc('invoiceGet', Number(b.dataset.iedit)), kind, ref, ctx, reload)));
  $$('[data-ipdf]', box).forEach(b => b.onclick = () => run(async () => { const f = await invoicePdf(Number(b.dataset.ipdf)); await api.call('pdf:view', f); }));
  $$('[data-imail]', box).forEach(b => b.onclick = () => run(() => invoiceMail(Number(b.dataset.imail), kind, ref, ctx, reload)));
  $$('[data-shv]', box).forEach(b => b.onclick = () => run(async () => { const v = await api.call('share:views', Number(b.dataset.shv)); toast(v.views ? `Opened ${v.views} time(s).` : 'Not opened yet.'); reload(); }));
  $$('[data-ipaid]', box).forEach(b => b.onclick = () => run(async () => { await tc('invoiceUpdate', Number(b.dataset.ipaid), { status: 'Paid' }); reload(); }));
}

// ---------- invoices ----------
function invoiceBox(inv, kind, ref, ctx, after) {
  const last = (() => { try { return JSON.parse(localStorage.getItem('aoa.inv') || '{}'); } catch (_) { return {}; } })();
  const fee = Number(String((ctx.office || {}).fee || ctx.fee || '').replace(/[$,]/g, '')) || '';
  const items = inv ? inv.items : [{ desc: kind === 'T1' ? `${ctx.year || ''} personal income tax return${ctx.spouse ? 's' : ''}`.trim() : `${ctx.year_end ? 'Year-end ' + ctx.year_end + ' – ' : ''}bookkeeping and corporate tax return (T2)`, amount: fee }];
  const email = inv ? inv.email : (ctx.email || (ctx.corpInfo && ctx.corpInfo.email) || '');
  const m = modal(inv ? 'Invoice ' + esc(inv.no) : 'New invoice – ' + esc(ctx.name || ctx.corp || ''), `
    <div class="grid g3"><label class="f">Bill to<input name="name" value="${esc(inv ? inv.name : (ctx.name || ctx.corp || ''))}"></label><label class="f">Email<input name="email" value="${esc(email)}"></label><label class="f">Date<input type="date" name="date" value="${esc(inv ? inv.date : today())}"></label></div>
    <table class="t small" data-lines></table><button class="btn sm" data-addl>+ Line</button>
    <div class="grid g3" style="margin-top:8px"><label class="f">GST/HST %<input name="rate" type="number" step="0.01" value="${inv ? inv.hst_rate : (last.rate ?? 13)}"></label><label class="f">Your GST/HST number (printed)<input name="hstno" value="${esc(last.hstno || '796418226 RT0001')}"></label><div class="f" style="padding-top:18px" data-tot></div></div>
    <label class="f">Note on the invoice<input name="note" value="${esc(inv ? inv.note || '' : '')}" placeholder="optional"></label>
    <div class="muted small">Payment instructions printed: Interac e-Transfer to payments@aoaaccounting.com. e-Transfers from this client mark it paid on their own.</div>
    <div class="foot">${inv ? '<button class="btn" data-del>Delete</button>' : '<span></span>'}<div class="row"><button class="btn" data-c>Cancel</button><button class="btn" data-s>Save</button><button class="btn primary" data-se>Save & email…</button></div></div>`, 'wide');
  let L = items.map(i => ({ ...i }));
  const g = n => m.el.querySelector(`[name=${n}]`);
  const draw = () => {
    $('[data-lines]', m.el).innerHTML = `<tr><th>Description</th><th style="width:140px">Amount ($)</th><th></th></tr>` + L.map((l, i) => `<tr><td><input data-d="${i}" value="${esc(l.desc)}" style="width:100%"></td><td><input data-a="${i}" type="number" step="0.01" value="${esc(String(l.amount ?? ''))}" style="width:100%"></td><td><a href="#" data-x="${i}">×</a></td></tr>`).join('');
    $$('[data-d]', m.el).forEach(x => x.oninput = () => { L[Number(x.dataset.d)].desc = x.value; });
    $$('[data-a]', m.el).forEach(x => x.oninput = () => { L[Number(x.dataset.a)].amount = x.value; tot(); });
    $$('[data-x]', m.el).forEach(x => x.onclick = e => { e.preventDefault(); L.splice(Number(x.dataset.x), 1); draw(); });
    tot();
  };
  const tot = () => { const s = L.reduce((a, l) => a + (Number(l.amount) || 0), 0), h = s * (Number(g('rate').value) || 0) / 100; $('[data-tot]', m.el).innerHTML = `Subtotal ${$$m(s)} · GST/HST ${$$m(h)} · <b>Total ${$$m(s + h)}</b>`; };
  g('rate').oninput = tot; draw();
  $('[data-addl]', m.el).onclick = () => { L.push({ desc: '', amount: '' }); draw(); };
  m.el.querySelector('[data-c]').onclick = m.close;
  const save = async () => { try { localStorage.setItem('aoa.inv', JSON.stringify({ rate: Number(g('rate').value), hstno: g('hstno').value })); } catch (_) { } return tc('invoiceSave', { id: inv && inv.id, kind, ref, name: g('name').value, email: g('email').value, date: g('date').value, items: L, hst_rate: g('rate').value, note: g('note').value }); };
  m.el.querySelector('[data-s]').onclick = () => run(async () => { await save(); m.close(); toast('Invoice saved.'); after(); });
  m.el.querySelector('[data-se]').onclick = () => run(async () => { const id = await save(); m.close(); await invoiceMail(id, kind, ref, ctx, after); });
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { if (!await invoiceDelete(inv)) return; m.close(); after(); });
}
async function invoicePdf(id) {
  const inv = await tc('invoiceGet', id);
  await engLibs(); const L = await api.call('logo:pdf');
  const hstno = (() => { try { return JSON.parse(localStorage.getItem('aoa.inv') || '{}').hstno || '796418226 RT0001'; } catch (_) { return '796418226 RT0001'; } })();
  const blue = '#0d409b', navy = '#0e285d';
  const dd = { pageSize: 'LETTER', pageMargins: [50, 50, 50, 60], defaultStyle: { fontSize: 10, color: '#222' },
    content: [
      { columns: [L.dark ? (L.dark.svg ? { svg: L.dark.svg, width: 190 } : { image: L.dark.image, width: 190 }) : { text: 'AoA Accounting & Financial Services', bold: true, color: navy, fontSize: 14 },
        { width: '*', alignment: 'right', stack: [{ text: 'INVOICE', fontSize: 22, bold: true, color: navy }, { text: inv.no, margin: [0, 4, 0, 0] }, { text: 'Date: ' + inv.date }] }] },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 512, y2: 0, lineWidth: 2, lineColor: blue }], margin: [0, 14, 0, 14] },
      { columns: [{ stack: [{ text: 'Bill to', color: '#667', fontSize: 9 }, { text: inv.name, bold: true }, { text: inv.email || '' }] },
        { width: 'auto', alignment: 'right', stack: [{ text: 'AoA Accounting & Financial Services', bold: true }, '2nd Floor, 161 Vinyl Ct, Vaughan, ON L4L 4A3', '+1 (647) 861-9993 · jasmeetsingh@aoaaccounting.com', hstno ? 'GST/HST no. ' + hstno : ''] }] },
      { margin: [0, 20, 0, 0], table: { headerRows: 1, widths: ['*', 100], body: [[{ text: 'Description', bold: true, color: 'white', fillColor: navy }, { text: 'Amount', bold: true, color: 'white', fillColor: navy, alignment: 'right' }],
        ...inv.items.map(i => [i.desc, { text: $$m(i.amount), alignment: 'right' }]),
        [{ text: 'Subtotal', alignment: 'right' }, { text: $$m(inv.subtotal), alignment: 'right' }],
        ...(inv.hst ? [[{ text: `GST/HST (${inv.hst_rate}%)`, alignment: 'right' }, { text: $$m(inv.hst), alignment: 'right' }]] : []),
        [{ text: 'Total (CAD)', bold: true, alignment: 'right' }, { text: $$m(inv.total), bold: true, alignment: 'right' }],
        ...(inv.paid ? [[{ text: 'Paid', alignment: 'right' }, { text: '−' + $$m(inv.paid), alignment: 'right' }], [{ text: 'Balance due', bold: true, alignment: 'right' }, { text: $$m(inv.owing), bold: true, alignment: 'right' }]] : [])] }, layout: 'lightHorizontalLines' },
      inv.note ? { text: inv.note, margin: [0, 14, 0, 0] } : '',
      { margin: [0, 24, 0, 0], stack: [{ text: 'How to pay', bold: true, color: navy }, 'Interac e-Transfer to payments@aoaaccounting.com (please include the invoice number in the message).'] },
      { text: 'Thank you for your business!', margin: [0, 20, 0, 0], color: blue, bold: true }] };
  const bytes = await new Promise(res => window.pdfMake.createPdf(dd).getBuffer(res));
  return api.call('invoice:savePdf', { id, no: inv.no, name: inv.name, year: inv.date.slice(0, 4), bytes: Array.from(new Uint8Array(bytes)) });
}
async function invoiceMail(id, kind, ref, ctx, after) {
  const inv = await tc('invoiceGet', id); const file = await invoicePdf(id);
  const first = String(inv.name || '').split(' ')[0];
  await emailBox(kind === 'CORP' ? 'CORP' : kind, ref, { ...ctx, name: ctx.name || ctx.corp || inv.name }, inv.email, async () => { await tc('invoiceUpdate', id, { sent: true }); after && after(); },
    { subject: `Invoice ${inv.no} – AoA Accounting & Financial Services`, body: `Hi ${first},\n\nPlease find attached invoice ${inv.no} for ${$$m(inv.total)}.\n\nYou can pay by Interac e-Transfer to payments@aoaaccounting.com – please include the invoice number in the message.\n\nThank you!`, files: [file] });
}

// ---------- WhatsApp ----------
function waBox(kind, ref, ctx) {
  const first = String(ctx.first || ctx.contact || ctx.owner || ctx.name || '').split(' ')[0];
  const phone = ctx.phone || (ctx.corpInfo && ctx.corpInfo.phone) || '';
  const T = { 'Hello': `Hi ${first}, this is Jasmeet from AoA Accounting.`, 'Documents reminder': `Hi ${first}, a quick reminder to upload your documents on our checklist: https://aoaaccounting.com/tax-filing – thank you!`, 'Return ready': `Hi ${first}, your return is ready. Do you have a few minutes for a quick call to go over it?`, 'T183 reminder': `Hi ${first}, just a reminder to sign the T183 we sent through Adobe Sign so we can file your return.`, 'Payment reminder': `Hi ${first}, a reminder about the fee for your return – you can e-Transfer it to payments@aoaaccounting.com. Thank you!`, 'Book a call': `Hi ${first}, you can book a time that suits you here: https://aoaaccounting.com/book` };
  const m = modal('WhatsApp – ' + esc(ctx.name || ctx.corp || ''), `<div class="grid g2"><label class="f">Phone<input name="ph" value="${esc(phone)}" placeholder="647 555 0101"></label><label class="f">Message<select name="t">${Object.keys(T).map(k => `<option>${esc(k)}</option>`).join('')}</select></label></div>
    <textarea name="tx" rows="5" style="width:100%">${esc(T['Hello'])}</textarea><div class="muted small">Opens WhatsApp with the message ready – you press send there. Logged on the client.</div>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Open WhatsApp</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`);
  g('t').onchange = () => { g('tx').value = T[g('t').value]; };
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => { await api.call('wa:open', { phone: g('ph').value, text: g('tx').value, kind, ref }); m.close(); });
}

// ---------- Invoices screen ----------
SCREENS.invoices = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'all', text: p.text || '' };
  const d = await tc('invoiceList', f); const s = d.summary, ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<h1>Invoices</h1>
    <div class="hint">Make invoices from a client’s window (Invoices card › + Invoice). e-Transfers to payments@ mark them paid on their own. Nothing is ever sent by itself – unpaid invoices over 14 days are listed below for you to check (cash? another account?) before any reminder goes out. PDFs are saved in OneDrive › Clients › Invoices.</div>
    ${(() => { const old = d.items.filter(i => i.status === 'Unpaid' && Math.floor((Date.now() - Date.parse(i.sent_at || i.date)) / 86400000) >= 14); return old.length ? `<div class="card" style="border-color:#ffd699"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Unpaid 14+ days (${old.length})</h3><div class="row"><button class="btn sm" data-oldpaid ${ro ? 'disabled' : ''}>Mark selected paid…</button><button class="btn sm primary" data-oldrem ${ro ? 'disabled' : ''}>Send reminder to selected…</button></div></div>
      <div class="muted small">Check each one first: if they paid in cash, by cheque or to another account, mark it paid instead of reminding them.</div>
      <table class="t small" style="margin-top:6px"><thead><tr><th style="width:26px"><input type="checkbox" data-oldall></th><th>Client</th><th>Invoice</th><th class="n">Owing</th><th>Days</th><th>Last reminder</th></tr></thead><tbody>${old.map(i => `<tr><td><input type="checkbox" data-old="${i.id}"></td><td><b>${esc(i.name)}</b><div class="muted">${esc(i.email || 'no email')}</div></td><td>${esc(i.no)}</td><td class="n">${$$m(i.owing)}</td><td>${Math.floor((Date.now() - Date.parse(i.sent_at || i.date)) / 86400000)}</td><td class="muted">${esc(i.reminded || '–')}</td></tr>`).join('')}</tbody></table></div>` : ''; })()}
    <div class="grid g4">${[['unpaid', 'Unpaid', s.unpaid, s.unpaid ? 'neg' : ''], ['unpaid', 'Owing', $$m(s.owing), s.owing ? 'neg' : ''], ['all', 'Billed this year', $$m(s.billed), ''], ['paid', 'Collected this year', $$m(s.collected), '']].map(([k, l, n, c]) => `<div class="card kpi" data-v="${k}" style="cursor:pointer"><div class="l">${l}</div><div class="v ${c}">${n}</div></div>`).join('')}</div>
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['all', 'All'], ['unpaid', 'Unpaid'], ['paid', 'Paid']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div><input id="q" placeholder="Search client or number" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>No.</th><th>Date</th><th>Client</th><th style="text-align:right">Total</th><th>Status</th><th></th></tr></thead><tbody>
    ${d.items.map(i => `<tr><td>${esc(i.no)}</td><td>${shortDate(i.date)}</td><td><a href="#" data-open="${i.id}"><b>${esc(i.name)}</b></a><div class="muted small">${esc(i.items.map(x => x.desc).join('; ').slice(0, 80))}</div></td><td style="text-align:right">${$$m(i.total)}</td>
      <td>${i.status === 'Paid' ? `<span class="tag ok">Paid${i.paid_at ? ' ' + shortDate(i.paid_at) : ''}</span>` : `<span class="tag warn">${$$m(i.owing)} owing</span>`}${i.sent_at ? '' : ' <span class="muted small">not sent</span>'}</td>
      <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-pdf="${i.id}">PDF</button>${i.status !== 'Paid' ? ` <button class="btn sm" data-paid="${i.id}" ${ro ? 'disabled' : ''}>Mark paid</button>` : ''} <button class="btn sm" data-idel="${i.id}" title="Delete invoice" ${ro ? 'disabled' : ''}>×</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">No invoices yet.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = () => go('invoices', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('invoices', { ...f, view: x.dataset.v }));
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-pdf]', el).forEach(b => b.onclick = () => run(async () => api.call('pdf:view', await invoicePdf(Number(b.dataset.pdf)))));
  $$('[data-paid]', el).forEach(b => b.onclick = () => run(() => markPaidBox([d.items.find(i => i.id === Number(b.dataset.paid))], reload)));
  $$('[data-idel]', el).forEach(b => b.onclick = () => run(async () => { const i = d.items.find(x => x.id === Number(b.dataset.idel)); if (await invoiceDelete(i)) reload(); }));
  const oa = $('[data-oldall]', el); if (oa) oa.onchange = () => $$('[data-old]', el).forEach(c => c.checked = oa.checked);
  const pickOld = () => $$('[data-old]:checked', el).map(c => d.items.find(i => i.id === Number(c.dataset.old))).filter(Boolean);
  const op = $('[data-oldpaid]', el); if (op) op.onclick = () => run(async () => { const L = pickOld(); if (!L.length) throw new Error('Tick the invoices first.'); await markPaidBox(L, reload); });
  const orm = $('[data-oldrem]', el); if (orm) orm.onclick = () => run(async () => { const L = pickOld(); if (!L.length) throw new Error('Tick the invoices first.'); await remindBox(L, reload); });
  $$('[data-open]', el).forEach(a => a.onclick = e => { e.preventDefault(); const i = d.items.find(x => x.id === Number(a.dataset.open)); run(() => weekOpen({ type: i.kind, ref: i.ref }, reload)); });
};

// ---------- Family ----------
async function loadFamily(root, key, reopen) {
  const box = root.querySelector('[data-family]'); if (!box) return;
  // details by year (checklists + filed TaxCycle returns) - shown above the family card
  try { const S2 = await tc('sameKeys', key); const d = await tc('personDetails', S2.same); const h = typeof detailsHtml === 'function' ? detailsHtml(d) : ''; if (h) { let dv = root.querySelector('[data-details]'); if (!dv) { dv = document.createElement('div'); dv.dataset.details = '1'; dv.className = 'card'; box.parentNode.insertBefore(dv, box); } dv.innerHTML = '<h3 style="margin:0">Client details by year</h3>' + h; } } catch (e) { console.error(e); }
  const f = await tc('family', key); if (!f) return;
  const others = f.members.filter(m => !m.current);
  const pos = f.possible || [];
  if (!others.length && !f.corps.length && !pos.length && f.members[0].years.length < 2) { box.innerHTML = ''; return; }
  const st = (stage, done) => done ? `<span class="tag ok">${esc(stage)}</span>` : esc(stage || '');
  box.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Family</h3>${f.owing ? `<span class="tag warn">${$$m(f.owing)} owing across the family</span>` : ''}</div>
    <table class="t small">${f.members.map((m, i) => `<tr ${m.key && !m.current ? `class="click" data-fm="${i}"` : ''}><td style="width:90px"><span class="muted">${esc(m.role)}</span></td><td><b>${esc(m.name)}</b>${m.current ? ' <span class="muted">(this file)</span>' : ''}</td>
      <td>${m.years.length ? m.years.slice(0, 3).map(y => `${y.year}: ${st(y.stage, y.done)}`).join(' · ') : '<span class="muted">no return with us</span>'}</td><td>${m.owing ? `<span class="tag warn">${$$m(m.owing)} owing</span>` : ''}</td></tr>`).join('')}
    ${f.corps.map((c, i) => `<tr class="click" data-fc="${i}"><td><span class="muted">Corporation</span></td><td><b>${esc(c.name)}</b><div class="muted">${esc(c.owner)}${c.pct ? ' ' + c.pct + '%' : ''}${c.status && c.status !== 'Active' ? ' · ' + esc(c.status) : ''}</div></td>
      <td>${c.t2 ? `T2 ${c.t2.yearEnd ? shortDate(c.t2.yearEnd) : c.t2.year}: ${st(c.t2.stage, c.t2.done)}${!c.t2.done && c.t2.due ? ' · due ' + shortDate(c.t2.due) : ''}` : '<span class="muted">no T2 job</span>'}${c.slipsToEnter ? ` · <span class="tag warn">${c.slipsToEnter} slip(s) to enter on a T1</span>` : ''}</td><td>${c.owing ? `<span class="tag warn">${$$m(c.owing)} owing</span>` : ''}</td></tr>`).join('')}</table></div>`;
  if (pos.length) {
    box.querySelector('.card').insertAdjacentHTML('beforeend', `<div class="hint" style="margin-top:8px"><b>Same name, not linked:</b> no SIN, date of birth, email or phone matches these records, so their history is not shown here. Link them only if it is the same person.
      <table class="t small">${pos.map((x, k) => `<tr><td>${esc(x.name)}</td><td>${x.year}</td><td class="muted">${x.source}</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-pv="${k}">Open</button> <button class="btn sm" data-pl="${k}" data-kind="same">Same person</button> <button class="btn sm" data-pl="${k}" data-kind="different">Different</button></td></tr>`).join('')}</table></div>`);
    $$('[data-pv]', box).forEach(b => b.onclick = () => run(() => openT1(pos[Number(b.dataset.pv)].key, reopen)));
    $$('[data-pl]', box).forEach(b => b.onclick = () => run(async () => { const x = pos[Number(b.dataset.pl)]; await tc('personLink', x.from, x.key, b.dataset.kind); toast(b.dataset.kind === 'same' ? 'Linked as the same person.' : 'Kept apart.'); loadFamily(root, key, reopen); }));
  }
  $$('[data-fm]', box).forEach(r => r.onclick = () => run(() => openT1(f.members[Number(r.dataset.fm)].key, reopen)));
  $$('[data-fc]', box).forEach(r => r.onclick = () => run(() => openCorp(f.corps[Number(r.dataset.fc)].id, reopen)));
}
async function loadOwnersFamily(root, corpId) {
  const box = root.querySelector('[data-ownfam]'); if (!box) return;
  const L = (await tc('ownersFamily', corpId)).filter(o => o.key);
  if (!L.length) return;
  box.innerHTML = `<div class="small" style="margin-top:6px"><b>Owners’ personal returns:</b> ${L.map((o, i) => `<a href="#" data-of2="${i}">${esc(o.owner)} – ${o.year} ${esc(o.stage)}</a>`).join(' · ')}</div>`;
  $$('[data-of2]', box).forEach(a => a.onclick = e => { e.preventDefault(); run(() => openT1(L[Number(a.dataset.of2)].key)); });
}

// paid outside payments@ (cash, cheque, another account): recorded as a payment on the client, which marks the invoice paid
async function markPaidBox(list, after) {
  const m = modal(list.length > 1 ? `Mark ${list.length} invoices paid` : 'Mark ' + esc(list[0].no) + ' paid', `<div class="small">${list.map(i => `${esc(i.no)} – ${esc(i.name)} – ${$$m(i.owing)}`).join('<br>')}</div>
    <div class="grid g3" style="margin-top:8px"><label class="f">How<select name="how"><option>Cash</option><option>Cheque</option><option>e-Transfer to another account</option><option>Credit card</option><option>Other</option></select></label><label class="f">Date<input type="date" name="date" value="${today()}"></label><label class="f">Note<input name="note" placeholder="optional"></label></div>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Mark paid</button></div></div>`);
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const g = n => m.el.querySelector(`[name=${n}]`).value;
    for (const i of list) {
      const assign = i.kind === 'T1' ? { kind: 'T1', key: i.ref } : i.kind === 'CORP' ? { kind: 'CORP', id: Number(i.ref) } : null;
      if (assign) await tc('receiptAddManual', { payer: i.name, amount: i.owing, date: g('date') + 'T12:00:00Z', method: g('how'), note: [i.no, g('note')].filter(Boolean).join(' – '), assign });
      await tc('invoiceUpdate', i.id, { status: 'Paid' });
    }
    m.close(); toast('Marked paid.'); after();
  });
}
// reminder emails for the invoices you ticked – reviewed before sending, one email per client
async function remindBox(list, after) {
  const noMail = list.filter(i => !i.email);
  const L = list.filter(i => i.email);
  if (!L.length) throw new Error('None of the selected invoices has an email address.');
  const m = modal(`Reminder to ${L.length} client${L.length > 1 ? 's' : ''}`, `${noMail.length ? `<div class="banner">No email on file (skipped): ${noMail.map(i => esc(i.name)).join(', ')}</div>` : ''}
    <label class="f">Subject<input name="s" value="Reminder – invoice {no}"></label>
    <label class="f">Message<textarea name="b" rows="7" style="width:100%">Hi {first},\n\nA friendly reminder that invoice {no} for {owing} is still outstanding. You can pay by Interac e-Transfer to payments@aoaaccounting.com – please include the invoice number in the message.\n\nIf you have already paid, thank you and please ignore this email.</textarea></label>
    <div class="muted small">{first} {no} {owing} are filled in per client. Your signature is added. Sent one at a time from your Outlook.</div>
    <div class="foot"><span class="small" data-p></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Send ${L.length}</button></div></div>`, 'wide');
  m.el.querySelector('[name=b]').value = m.el.querySelector('[name=b]').value.replace(/\\n/g, '\n');
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    const S1 = m.el.querySelector('[name=s]').value, B1 = m.el.querySelector('[name=b]').value; let n = 0;
    for (const i of L) {
      const f = t => t.replace(/\{first\}/g, String(i.name).split(' ')[0]).replace(/\{no\}/g, i.no).replace(/\{owing\}/g, $$m(i.owing));
      await api.call('remind:send', { key: 'inv:' + i.no, rule: 'Invoice unpaid', kind: i.kind, ref: i.ref, name: i.name, email: i.email, subject: f(S1), body: f(B1) });
      n++; m.el.querySelector('[data-p]').textContent = `Sent ${n} of ${L.length}…`;
    }
    m.close(); toast(`${n} reminder${n > 1 ? 's' : ''} sent.`); after();
  });
}

// delete an invoice (asks first). Its PDF moves to Invoices › Deleted, so nothing is lost by accident.
// Deleting the latest invoice of the year frees its number for the next one.
async function invoiceDelete(i) {
  if (!i) return false;
  const msg = `Delete invoice ${i.no} for ${i.name} (${$$m(i.total)})?` + (i.status === 'Paid' || i.paid ? ' It is marked paid – the payment record stays under Payments received.' : '') + (i.sent_at ? ' It was already emailed to the client.' : '');
  if (!await confirmBox(msg, 'Delete', true)) return false;
  const full = await tc('invoiceGet', i.id);
  await tc('invoiceUpdate', i.id, { remove: true });
  if (full && full.file) { try { await api.call('invoice:archivePdf', full.file); } catch (_) { } }
  toast(`Invoice ${i.no} deleted.`);
  return true;
}
