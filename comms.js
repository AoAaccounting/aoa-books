'use strict';
/* AoA Books - email through Outlook and e-signature through Adobe Acrobat Sign, from any client, T2 job or corporation */
const SIGN_OFF = ''; // the full email signature (with logo) is added when the email is sent or opened as a draft
function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }

// templates: each returns { subject, body }
const MAIL_T = {
  T1: c => ({
    'Missing documents': { subject: `${c.year} tax return – documents still needed`, body: `Hi ${firstName(c.first || c.name)},\n\nThank you for sending your ${c.year} tax checklist. To finish your return we still need:\n${[...(c.docMissing || []), ...((c.prior && c.prior.missing) || []).map(m => m.label + (m.last > 1 ? ` (${m.last} last year)` : '') + ' – you sent this last year')].map(x => '  • ' + x).join('\n') || '  • (list the documents)'}\n\nYou can upload them on the last page of the checklist form or reply to this email with them attached.` + SIGN_OFF },
    'CRA authorization': { subject: 'Please authorize AoA Accounting with the CRA', body: `Hi ${firstName(c.first || c.name)},\n\nTo prepare and file your return we need to be authorized as your representative. In CRA My Account: Profile › Authorized representatives › + Add › business number 796418226 (AoA Accounting & Financial Services Inc.), All accounts, Level 2, does not expire.\n\nIt takes about 5 minutes – let us know once done.` + SIGN_OFF },
    'Return ready – T183': { subject: `Your ${c.year} tax return is ready for review`, body: `Hi ${firstName(c.first || c.name)},\n\nYour ${c.year} return is ready. Please review the attached summary and sign the T183 authorization so we can e-file it for you.\n\nLet us know if you have any questions.` + SIGN_OFF },
    'Fee request': { subject: `${c.year} tax return – invoice`, body: `Hi ${firstName(c.first || c.name)},\n\nThe fee for your ${c.year} return is $____. You can pay by Interac e-Transfer. Once received we will file your return.` + SIGN_OFF },
    'Tax package': { subject: `Your ${c.year} tax return – filed`, body: `Hi ${firstName(c.first || c.name)},\n\nYour ${c.year} return has been filed. Your tax package is attached for your records. The CRA will send your Notice of Assessment once processed.` + SIGN_OFF },
    'Blank': { subject: '', body: `Hi ${firstName(c.first || c.name)},\n\n` + SIGN_OFF },
  }),
  T2: j => ({
    'Year-end documents': { subject: `${j.corp} – year-end ${j.year_end || j.year} documents`, body: `Hi ${firstName(j.contact)},\n\nWe are starting the corporate return for ${j.corp} (year-end ${j.year_end || j.year}). Please send bank and credit card statements for the year, sales and expense records, any loan statements and payroll summaries.` + SIGN_OFF },
    'Engagement letter': { subject: `${j.corp} – engagement letter`, body: `Hi ${firstName(j.contact)},\n\nPlease find our engagement letter for ${j.corp} attached for your signature.` + SIGN_OFF },
    'Return ready – T183CORP': { subject: `${j.corp} – corporate return ready`, body: `Hi ${firstName(j.contact)},\n\nThe corporate tax return for ${j.corp} (year-end ${j.year_end || j.year}) is ready. Please review and sign the T183CORP so we can file it.` + SIGN_OFF },
    'Fee request': { subject: `${j.corp} – invoice`, body: `Hi ${firstName(j.contact)},\n\nThe fee for the ${j.year} corporate return is $____.` + SIGN_OFF },
    'Filed': { subject: `${j.corp} – return filed`, body: `Hi ${firstName(j.contact)},\n\nThe corporate return for ${j.corp} has been filed. A copy is attached for your records.` + SIGN_OFF },
    'Blank': { subject: '', body: `Hi ${firstName(j.contact)},\n\n` + SIGN_OFF },
  }),
  CORP: c => {
    const h = (c.hst || []).filter(x => x.status === 'Open').sort((a, b) => a.end.localeCompare(b.end))[0];
    const p = (c.payroll || []).filter(x => x.status === 'Open').sort((a, b) => a.period_end.localeCompare(b.period_end))[0];
    return {
      'GST/HST information': { subject: `${c.name} – GST/HST return${h ? ' ' + h.start + ' to ' + h.end : ''}`, body: `Hi ${firstName(c.owner)},\n\nThe GST/HST return for ${c.name}${h ? ` for ${h.start} to ${h.end} is due ${h.due}` : ' is coming up'}. Please send your sales and expense details for the period.` + SIGN_OFF },
      'Payroll information': { subject: `${c.name} – payroll${p ? ' ' + p.period_end : ''}`, body: `Hi ${firstName(c.owner)},\n\nPlease send the payroll details${p ? ` for the period ending ${p.period_end} (remittance due ${p.due})` : ''}: employees, hours or salary, and any changes.` + SIGN_OFF },
      'Blank': { subject: '', body: `Hi ${firstName(c.owner)},\n\n` + SIGN_OFF },
    };
  },
};

// kind: 'T1' | 'T2' | 'CORP'; obj: the client / job / corporation
async function emailBox(kind, ref, obj, to, after, opts = {}) {
  const T = MAIL_T[kind](obj);
  if (opts.subject != null) T['Prepared for you'] = { subject: opts.subject, body: opts.body || '' };
  const names = opts.subject != null ? ['Prepared for you', ...Object.keys(T).filter(n => n !== 'Prepared for you')] : Object.keys(T);
  let files = (opts.files || []).slice();
  const ms = await api.call('ms:info');
  const m = modal('Email – ' + esc(obj.name || obj.corp || ''), `
    <div class="grid g3"><label class="f">To<input name="to" value="${esc(to || '')}"></label><label class="f">Cc<input name="cc"></label><label class="f">Template<select name="tpl">${names.map(n => `<option>${esc(n)}</option>`).join('')}</select></label></div>
    <label class="f">Subject<input name="subject"></label>
    <label class="f">Message<textarea name="body" rows="11" style="width:100%"></textarea></label><div class="muted small" style="margin-top:-4px">Your signature (Regards, Jasmeet Singh, Director, the AoA logo and links) is added automatically.</div>
    <div class="row"><button class="btn sm" data-att>Attach files…</button>${ms.connected ? '<button class="btn sm" data-share title="Safer for tax packages and anything with a SIN">Share a file as a secure link…</button>' : ''}<span class="small" data-files></span></div>
    <p class="muted small">${ms.connected ? `<b>Send</b> goes straight out from ${esc(ms.email)} through Microsoft 365 and is saved in Sent Items. “Open as draft” lets you edit it in your mail program first.` : 'Outlook (Microsoft 365) is not connected yet, so this opens as a draft in your mail program. Connect it on the Connections & settings screen to send directly.'}</p>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn ${ms.connected ? '' : 'primary'}" data-d>Open as draft</button>${ms.connected ? '<button class="btn primary" data-send>Send</button>' : ''}</div></div>`, 'wide');
  const g = n => m.el.querySelector(`[name=${n}]`);
  const fill = () => { const t = T[g('tpl').value]; g('subject').value = t.subject; g('body').value = t.body; };
  g('tpl').onchange = fill; fill(); setTimeout(() => showFiles(), 0);
  const showFiles = () => { m.el.querySelector('[data-files]').innerHTML = files.map((f, i) => `<span class="tag">${esc(f.split(/[\\/]/).pop())} <a href="#" data-rm="${i}">×</a></span>`).join(' '); $$('[data-rm]', m.el).forEach(a => a.onclick = e => { e.preventDefault(); files.splice(Number(a.dataset.rm), 1); showFiles(); }); };
  m.el.querySelector('[data-att]').onclick = () => run(async () => { files = files.concat(await api.call('mail:pickFiles', null)); showFiles(); });
  const shb = m.el.querySelector('[data-share]'); if (shb) shb.onclick = () => run(async () => {
    const pick = await api.call('mail:pickFiles', null); if (!pick || !pick.length) return;
    shb.disabled = true; shb.textContent = 'Uploading to OneDrive…';
    try {
      for (const f of pick) {
        const r = await api.call('share:create', { kind, ref, file: f, to: g('to').value });
        g('body').value = g('body').value.replace(/\s*$/, '') + `\n\n${r.name}:\n${r.link}\n(This secure link only works for ${r.to.join(', ')} – you may be asked for a code sent to that email.)`;
      }
      toast('Secure link added to the message. You can see on the client when it is opened.');
    } finally { shb.disabled = false; shb.textContent = 'Share a file as a secure link…'; }
  });
  m.el.querySelector('[data-c]').onclick = m.close;
  const payload = () => ({ kind, ref, to: g('to').value, cc: g('cc').value, subject: g('subject').value, body: g('body').value, attachments: files, template: g('tpl').value });
  const sb = m.el.querySelector('[data-send]'); if (sb) sb.onclick = () => run(async () => {
    if (!g('to').value.trim()) throw new Error('Enter the recipient.');
    if (!g('subject').value.trim() && !await confirmBox('Send without a subject?', 'Send')) return;
    sb.disabled = true; sb.textContent = 'Sending…';
    try { await api.call('mail:send', payload()); } catch (e) { sb.disabled = false; sb.textContent = 'Send'; throw e; }
    m.close(); toast('Email sent.'); if (after) after();
  });
  m.el.querySelector('[data-d]').onclick = () => run(async () => {
    const r = await api.call('mail:compose', { kind, ref, to: g('to').value, cc: g('cc').value, subject: g('subject').value, body: g('body').value, attachments: files, template: g('tpl').value });
    m.close(); toast(r.via === 'Outlook' ? 'Opened in Outlook – review and click Send.' : 'Opened in your mail program – review and click Send.'); if (after) after();
  });
}

async function signBox(kind, ref, obj, signers, after) {
  const info = await api.call('esign:info');
  if (!info.configured) return acrobatBox(kind, ref, obj, signers, info, after);
  const docKinds = kind === 'T1' ? ['T183', 'Engagement letter', 'Other'] : ['T183', 'Engagement letter', 'Other'];
  let file = null;
  const m = modal('Send for signature – ' + esc(obj.name || obj.corp || ''), `
    <div class="row"><button class="btn" data-pick>Choose PDF…</button><span class="small" data-file class="muted">No file chosen</span></div>
    <div class="grid g3" style="margin-top:10px"><label class="f">Document<select name="dk">${docKinds.map(d => `<option>${d}</option>`).join('')}</select></label>
      <label class="f">Signer email<input name="s1" value="${esc(signers[0] || '')}"></label><label class="f">Second signer (spouse / co-owner)<input name="s2" value="${esc(signers[1] || '')}"></label></div>
    <label class="f">Message to the signer<textarea name="msg" rows="3" style="width:100%">Please review and sign. Thank you – AoA Accounting & Financial Services</textarea></label>
    <label class="row small"><input type="radio" name="mode" value="place" checked> Place the signature boxes myself in Adobe first (opens Adobe; click Send there)</label>
    <label class="row small"><input type="radio" name="mode" value="now"> Send now (Adobe adds a signature block at the end)</label>
    <p class="muted small">Sent from ${esc(info.email)} through Adobe Acrobat Sign. When it is signed, the signed PDF and Adobe's audit report are saved next to the original${kind !== 'CORP' ? ' and the return moves to “T183 signed” (T183) or past the engagement letter' : ''}.</p>
    <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Send</button></div></div>`, 'wide');
  const g = n => m.el.querySelector(`[name=${n}]`);
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-pick]').onclick = () => run(async () => { const f = await api.call('esign:pickPdf', null); if (f) { file = f; m.el.querySelector('[data-file]').textContent = f.split(/[\\/]/).pop(); if (/t183/i.test(f)) g('dk').value = 'T183'; else if (/engagement/i.test(f)) g('dk').value = 'Engagement letter'; } });
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    if (!file) throw new Error('Choose the PDF first.');
    const place = m.el.querySelector('[name=mode]:checked').value === 'place';
    await api.call('esign:send', { kind, ref, docKind: g('dk').value, file, name: `${obj.name || obj.corp} – ${g('dk').value}`, signers: [g('s1').value, g('s2').value].filter(Boolean).map((e, i) => ({ email: e, order: 1 })), message: g('msg').value, place });
    m.close(); toast(place ? 'Opened in Adobe – place the signature boxes and click Send.' : 'Sent for signature.'); if (after) after();
  });
}
function esignRows(list) {
  if (!list || !list.length) return '';
  const tag = (s, e) => ['SIGNED', 'APPROVED', 'ACCEPTED', 'FORM_FILLED', 'DELIVERED'].includes(s) ? '<span class="tag ok">signed</span>' : ['CANCELLED', 'EXPIRED', 'DECLINED', 'ABORTED'].includes(s) ? `<span class="tag err">${esc(s.toLowerCase())}</span>` : s === 'AUTHORING' ? '<span class="tag warn">being prepared in Adobe</span>' : '<span class="tag warn">out for signature</span>';
  return `<table class="t small">${list.map(e => `<tr><td>${esc(e.doc_kind)}</td><td>${esc(e.signers.map(s => s.email).join(', '))}</td><td>${tag(e.status)}${e.error ? ` <span class="tag err" title="${esc(e.error)}">check</span>` : ''}</td><td class="muted">sent ${shortDate(e.sent_at)}${e.signed_at ? ', signed ' + shortDate(e.signed_at) : ''}</td><td>${e.signed_file ? `<button class="btn sm" data-open-signed="${esc(e.signed_file)}">Open signed</button>` : e.via === 'acrobat' && !e.signed_at ? `<button class="btn sm" data-mark-signed="${e.id}">Mark signed</button>` : ''}</td></tr>`).join('')}</table>`;
}
function wireEsignRows(el) {
  $$('[data-open-signed]', el).forEach(b => b.onclick = () => api.call('esign:openFile', b.dataset.openSigned));
  $$('[data-mark-signed]', el).forEach(b => b.onclick = () => run(async () => { if (!await confirmBox('Mark this document as signed? (Save the signed copy from Adobe’s email into the client folder.)', 'Mark signed')) return; await tc('esignMarkSigned', Number(b.dataset.markSigned), null); toast('Marked signed.'); b.closest('tr').querySelector('td:nth-child(3)').innerHTML = '<span class="tag ok">signed</span>'; b.remove(); }));
}

// Free Adobe account: open the PDF in the Acrobat app; Adobe's "completed" email (read through Outlook) marks it signed
async function acrobatBox(kind, ref, obj, signers, info, after, presetFile) {
  let file = presetFile || null;
  const m = modal('Send for signature through Acrobat – ' + esc(obj.name || obj.corp || ''), `
    <div class="row"><button class="btn" data-pick>Choose PDF…</button><span class="small" data-file>${file ? esc(file.split(/[\\/]/).pop()) : 'No file chosen'}</span></div>
    <div class="grid g3" style="margin-top:10px"><label class="f">Document<select name="dk">${['T183', 'Engagement letter', 'Other'].map(d => `<option>${d}</option>`).join('')}</select></label>
      <label class="f">Signer email (to type in Acrobat)<input name="s1" value="${esc(signers[0] || '')}"></label><label class="f">Second signer<input name="s2" value="${esc(signers[1] || '')}"></label></div>
    <ol class="small" style="line-height:1.8;margin:8px 0"><li>Click <b>Open in Acrobat</b> – the PDF opens in the Adobe Acrobat app.</li><li>In Acrobat choose <b>Request e-signatures</b> (All tools › E-sign), enter the signer email${signers[0] ? ' (<b>' + esc(signers[0]) + '</b> – copied for you)' : ''} and send. Keep the agreement name as the file name.</li>
      <li>${info.mailWatch ? 'When Adobe’s “Signed and Filed” email arrives in signatures@aoaaccounting.com, AoA Books moves the return to T183 signed on its own (checked every 10 minutes).' : 'Outlook is not connected yet, so AoA Books cannot see Adobe’s completed email – mark it signed by hand, or connect Outlook on the Connections & settings screen.'}</li></ol>
    <div class="foot"><span class="muted small">Adobe Sign with an Integration Key sends everything automatically (Connections & settings).</span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Open in Acrobat</button></div></div>`, 'wide');
  const g = n => m.el.querySelector(`[name=${n}]`);
  if (file) { if (/t183/i.test(file)) g('dk').value = 'T183'; else if (/engagement/i.test(file)) g('dk').value = 'Engagement letter'; }
  m.el.querySelector('[data-c]').onclick = m.close;
  m.el.querySelector('[data-pick]').onclick = () => run(async () => { const f = await api.call('esign:pickPdf', null); if (f) { file = f; m.el.querySelector('[data-file]').textContent = f.split(/[\\/]/).pop(); if (/t183/i.test(f)) g('dk').value = 'T183'; else if (/engagement/i.test(f)) g('dk').value = 'Engagement letter'; } });
  m.el.querySelector('[data-s]').onclick = () => run(async () => {
    if (!file) throw new Error('Choose the PDF first.');
    if (g('s1').value) { try { navigator.clipboard.writeText(g('s1').value); } catch (_) { } }
    const r = await api.call('esign:acrobat', { kind, ref, docKind: g('dk').value, file, name: `${obj.name || obj.corp} – ${g('dk').value}`, signers: [g('s1').value, g('s2').value].filter(Boolean).map(e => ({ email: e })) });
    m.close(); toast(`Opened in ${r.opened}. Choose Request e-signatures and send${g('s1').value ? ' – the email is copied, paste it in' : ''}.`); if (after) after();
  });
}
