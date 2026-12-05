'use strict';
// Client emails: greetings and reminders to many clients – one personal email each, with your signature.
const GROUP_T = {
  'Christmas & New Year greetings': { subject: 'Season’s greetings from AoA Accounting', body: 'Hi {first},\n\nAs the year comes to a close, all of us at AoA Accounting & Financial Services want to thank you for your trust this year.\n\nWishing you and your family a Merry Christmas and a happy, healthy New Year!' },
  'Happy New Year': { subject: 'Happy New Year from AoA Accounting', body: 'Hi {first},\n\nHappy New Year! Thank you for being part of the AoA family. We look forward to helping you again this year.' },
  'Tax season is open': { subject: 'Tax season is open – let’s get your {year} return started', body: 'Hi {first},\n\nTax season is here. To get your return started, please fill in our checklist at https://aoaaccounting.com/tax-filing and upload your slips and documents there.\n\nThe earlier we have everything, the sooner your refund arrives.' },
  'Documents reminder': { subject: 'Reminder – documents for your {year} tax return', body: 'Hi {first},\n\nA quick reminder that we are still waiting on some documents for your {year} return. You can upload them on the checklist form or reply to this email with them attached.' },
  'T183 reminder': { subject: 'Reminder – please sign your {year} T183 so we can file', body: 'Hi {first},\n\nYour {year} return is ready to file. We just need the T183 authorization signed – please check your email for the Adobe Sign request.' },
  'Payment reminder': { subject: 'Reminder – {year} tax return fee', body: 'Hi {first},\n\nA friendly reminder that {owing} is outstanding for your {year} tax return. You can pay by Interac e-Transfer to payments@aoaaccounting.com.\n\nThank you!' },
  'Corporate year-end reminder': { subject: '{corp} – year-end documents', body: 'Hi {first},\n\nA reminder to send the year-end documents for {corp}: bank and credit card statements, sales and expense records, loan statements and payroll summaries.' },
  'Blank': { subject: '', body: 'Hi {first},\n\n' },
};
const SEASON = (d => d.getMonth() < 6 ? d.getFullYear() - 1 : d.getFullYear())(new Date());
const RRSP = (y => { const d = new Date(Date.UTC(y + 1, 0, 1) + 59 * 86400000); return d.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); })(SEASON);
const fillT = (text, r) => String(text || '').replace(/\{(first|name|year|corp|owing|season|rrsp|ye)\}/g, (_, k) => ({ first: r.first || 'there', name: r.name || '', year: r.year || '', corp: r.corp || r.name || '', owing: r.owing ? '$' + Number(r.owing).toFixed(2) : '', season: SEASON, rrsp: RRSP, ye: r.ye || 'its year-end' })[k]);
const CAMP_WHO = { T1: 'Personal clients', CORP: 'Corporations', ALL: 'Everyone', CORP_YE: 'Corporations whose year ended last month' };

async function plannedScreen(el) {
  const L = await tc('campaignList'); const ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<h1>Client emails</h1><div class="tabs"><div class="tab" data-tab="send">Send now</div><div class="tab on">Planned through the year</div></div>
    <div class="hint">These emails are prepared on their date and appear on <b>This week</b> under “Waiting on you” – you review the list and send. Nothing goes out on its own. Change the date or wording, or switch one off.</div>
    <div class="scroll"><table class="t"><thead><tr><th>On</th><th>Email</th><th>Date</th><th>Who</th><th>Next</th><th>Last sent</th><th></th></tr></thead><tbody>
    ${L.map(c => `<tr><td><input type="checkbox" data-on="${c.id}" ${c.on_ ? 'checked' : ''} ${ro ? 'disabled' : ''}></td><td><b>${esc(c.name)}</b><div class="muted small">${esc(fillT(c.subject, { first: 'Name', corp: 'Corporation Inc.' }))}</div></td>
      <td>${c.md.startsWith('*-') ? 'monthly, day ' + Number(c.md.slice(2)) : `<input data-md="${c.id}" value="${esc(c.md)}" style="width:70px" title="MM-DD" ${ro ? 'disabled' : ''}>`}</td><td class="small">${esc(CAMP_WHO[c.kind] || c.kind)}${c.filter.notFiled ? ' – not filed yet' : ''}</td>
      <td>${c.due ? '<span class="tag warn">ready now</span>' : shortDate(c.next)}</td><td class="small">${c.sent_at ? shortDate(c.sent_at.slice(0, 10)) + ` (${c.sent_n})` : '–'}</td>
      <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-edit="${c.id}" ${ro ? 'disabled' : ''}>Edit text</button> <button class="btn sm primary" data-prep="${c.id}">Prepare now</button></td></tr>`).join('')}</tbody></table></div>`;
  wireBanner(el);
  $('[data-tab=send]', el).onclick = () => go('outreach', {});
  $$('[data-on]', el).forEach(c => c.onchange = () => run(async () => { await tc('campaignSave', { id: Number(c.dataset.on), on_: c.checked }); }));
  $$('[data-md]', el).forEach(i => i.onchange = () => run(async () => { if (!/^\d{2}-\d{2}$/.test(i.value)) throw new Error('Date as MM-DD, e.g. 02-10.'); await tc('campaignSave', { id: Number(i.dataset.md), md: i.value }); go('outreach', { view: 'planned' }); }));
  $$('[data-prep]', el).forEach(b => b.onclick = () => go('outreach', { campaign: Number(b.dataset.prep) }));
  $$('[data-edit]', el).forEach(b => b.onclick = () => { const c = L.find(x => x.id === Number(b.dataset.edit));
    const m = modal('Planned email – ' + esc(c.name), `<label class="f">Subject<input name="s" value="${esc(c.subject)}"></label><label class="f">Message<textarea name="b" rows="10" style="width:100%">${esc(c.body)}</textarea></label><div class="muted small">Fill-ins: {first} {name} {corp} {season} (the tax year) {rrsp} (RRSP deadline) {ye} (year-end) {owing}. Signature added automatically.</div><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-ok>Save</button></div></div>`);
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-ok]').onclick = () => run(async () => { await tc('campaignSave', { id: c.id, subject: m.el.querySelector('[name=s]').value, body: m.el.querySelector('[name=b]').value }); m.close(); go('outreach', { view: 'planned' }); }); });
}

SCREENS.outreach = async (el, p) => {
  if (!await trackerGate(el)) return;
  if (p.view === 'planned') return plannedScreen(el);
  const f = { kind: p.kind || 'T1', year: p.year || '', stage: p.stage || '', owing: !!p.owing, notFiled: !!p.notFiled, text: p.text || '' };
  const camp = p.campaign ? await tc('campaignList').then(L => L.find(c => c.id === Number(p.campaign))) : null;
  if (camp) { GROUP_T['Planned: ' + camp.name] = { subject: camp.subject, body: camp.body }; f.kind = camp.kind === 'CORP_YE' ? 'CORP' : camp.kind; }
  const [a, ms] = await Promise.all([camp ? tc('campaignAudience', camp.id) : tc('audience', f), api.call('ms:info')]);
  const L = a.items; const pick = new Set(L.map((_, i) => i));
  const tpl = camp ? 'Planned: ' + camp.name : (p.template || 'Christmas & New Year greetings');
  el.innerHTML = `${trackerBanner()}<h1>Client emails</h1><div class="tabs"><div class="tab on">Send now</div><div class="tab" data-tab="planned">Planned through the year</div></div>
    ${camp ? `<div class="banner">Planned email: <b>${esc(camp.name)}</b> – ${L.length} client${L.length === 1 ? '' : 's'} (${esc(CAMP_WHO[camp.kind] || camp.kind)}${camp.filter.notFiled ? ', not filed yet' : ''}). Untick anyone you don't want to include, then Send.</div>` : ''}
    <div class="hint">Greetings and reminders to many clients at once. Each client gets their own email (nobody sees anyone else’s address), filled in with their name, with your signature and logo, sent from ${ms.connected ? `<b>${esc(ms.email)}</b>` : 'your Outlook once connected'} and logged on the client. For one client (T183, tax package, invoice), use Email… in the client window.</div>
    ${!ms.connected ? '<div class="banner">Connect Outlook on the Connections & settings screen to send from here.</div>' : ''}
    <div class="grid g2" style="align-items:start">
    <div class="card"><h3>1. Who</h3>
      <div class="tabs">${[['T1', 'Personal clients'], ['CORP', 'Corporations'], ['ALL', 'Both']].map(([k, l]) => `<div class="tab ${f.kind === k ? 'on' : ''}" data-k="${k}">${l}</div>`).join('')}</div>
      ${f.kind !== 'CORP' ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0"><select id="yr"><option value="">Any year</option>${[2026, 2025, 2024, 2023].map(y => `<option ${String(f.year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}</select>
        <select id="st"><option value="">Any stage</option>${T1_STAGES.map(s => `<option ${f.stage === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <label class="small"><input type="checkbox" id="ow" ${f.owing ? 'checked' : ''}> money owing</label><label class="small"><input type="checkbox" id="nf" ${f.notFiled ? 'checked' : ''}> not filed yet</label></div>` : ''}
      <input id="q" placeholder="Search" value="${esc(f.text)}" style="width:100%;margin-bottom:6px">
      <div class="row small" style="justify-content:space-between"><span><b data-n>${L.length}</b> of ${L.length} selected${a.noEmail ? ` · <span class="muted">${a.noEmail} personal client(s) have no email on file</span>` : ''}</span><span><a href="#" data-all>all</a> · <a href="#" data-none>none</a></span></div>
      <div class="scroll" style="max-height:48vh"><table class="t small">${L.map((r, i) => `<tr><td style="width:24px"><input type="checkbox" data-i="${i}" checked></td><td><b>${esc(r.name)}</b><div class="muted">${esc(r.email)}</div></td><td>${r.kind === 'T1' ? `${r.year} · ${esc(r.stage)}${r.owing ? ` · <span class="neg">$${r.owing.toFixed(2)} owing</span>` : ''}` : 'Corporation'}</td></tr>`).join('') || '<tr><td class="empty">Nobody matches.</td></tr>'}</table></div></div>
    <div class="card"><h3>2. Message</h3>
      <label class="f">Template<select id="tp">${Object.keys(GROUP_T).map(k => `<option ${k === tpl ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
      <label class="f">Subject<input id="sub" value="${esc(GROUP_T[tpl].subject)}"></label>
      <label class="f">Message<textarea id="body" rows="9">${esc(GROUP_T[tpl].body)}</textarea></label>
      <div class="muted small">Fill-ins: {first} {name} {year} {corp} {owing} {season} {rrsp} {ye}. Your signature is added automatically.</div>
      <h3 style="margin-top:10px">Preview <span class="muted small" data-pv-who></span></h3><div data-pv class="small" style="border:1px solid var(--line,#ddd);border-radius:8px;padding:10px;white-space:pre-wrap;max-height:200px;overflow:auto"></div>
      <div class="row" style="margin-top:10px;justify-content:space-between"><span class="small muted" data-prog></span><div class="row"><button class="btn" id="stop" style="display:none">Stop</button><button class="btn primary" id="send" ${!ms.connected || S.tracker.readOnly ? 'disabled' : ''}>Send</button></div></div></div></div>`;
  wireBanner(el);
  $('[data-tab=planned]', el).onclick = () => go('outreach', { view: 'planned' });
  const cur = () => ({ ...f, kind: f.kind, year: ($('#yr', el) || {}).value || '', stage: ($('#st', el) || {}).value || '', owing: ($('#ow', el) || {}).checked || false, notFiled: ($('#nf', el) || {}).checked || false, text: $('#q', el).value, template: $('#tp', el).value });
  const reload = () => go('outreach', cur());
  $$('[data-k]', el).forEach(x => x.onclick = () => go('outreach', { ...cur(), kind: x.dataset.k, stage: '' }));
  ['#yr', '#st', '#ow', '#nf'].forEach(s => { const x = $(s, el); if (x) x.onchange = reload; });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 350); };
  const count = () => { $('[data-n]', el).textContent = pick.size; $('#send', el).textContent = `Send to ${pick.size}`; preview(); };
  const preview = () => { const r = L[[...pick][0]] || { first: 'Name', name: 'Client name', year: new Date().getFullYear() - 1 }; $('[data-pv-who]', el).textContent = r.email ? '(as ' + r.name + ' will see it)' : ''; $('[data-pv]', el).textContent = 'Subject: ' + fillT($('#sub', el).value, r) + '\n\n' + fillT($('#body', el).value, r) + '\n\nRegards,\nJasmeet Singh\nDirector · AoA Accounting & Financial Services'; };
  $$('[data-i]', el).forEach(c => c.onchange = () => { c.checked ? pick.add(Number(c.dataset.i)) : pick.delete(Number(c.dataset.i)); count(); });
  $('[data-all]', el).onclick = e => { e.preventDefault(); $$('[data-i]', el).forEach(c => { c.checked = true; pick.add(Number(c.dataset.i)); }); count(); };
  $('[data-none]', el).onclick = e => { e.preventDefault(); $$('[data-i]', el).forEach(c => c.checked = false); pick.clear(); count(); };
  $('#tp', el).onchange = () => { const t = GROUP_T[$('#tp', el).value]; $('#sub', el).value = t.subject; $('#body', el).value = t.body; preview(); };
  $('#sub', el).oninput = preview; $('#body', el).oninput = preview;
  count();
  $('#stop', el).onclick = () => api.call('mail:bulkStop');
  $('#send', el).onclick = () => run(async () => {
    const rec = [...pick].map(i => L[i]); if (!rec.length) throw new Error('Pick at least one client.');
    if (!$('#sub', el).value.trim()) throw new Error('Enter a subject.');
    if (/\{owing\}/.test($('#body', el).value + $('#sub', el).value) && rec.some(r => !r.owing)) throw new Error('Some selected clients owe nothing – tick “money owing” or remove {owing}.');
    if (!await confirmBox(`Send this email to ${rec.length} client${rec.length > 1 ? 's' : ''}, one at a time (about ${Math.ceil(rec.length * 2.2 / 60)} min)? You can keep working meanwhile.`, 'Send')) return;
    $('#send', el).disabled = true; $('#stop', el).style.display = '';
    const off = api.on('mail:bulkProgress', d => { const pg = $('[data-prog]', el); if (pg) pg.textContent = `Sent ${d.sent} of ${d.total}${d.failed ? ` · ${d.failed} failed` : ''}…`; });
    const r = await api.call('mail:bulk', { recipients: rec, subject: $('#sub', el).value, body: $('#body', el).value, template: $('#tp', el).value, campaign: camp ? camp.id : null });
    if (typeof off === 'function') off();
    $('#stop', el).style.display = 'none'; $('#send', el).disabled = false;
    toast(`${r.sent} email${r.sent === 1 ? '' : 's'} sent${r.stopped ? ' (stopped)' : ''}.${r.failed.length ? ` ${r.failed.length} failed: ${r.failed.slice(0, 3).map(x => x.email).join(', ')}` : ''}`, !!r.failed.length);
  });
};
