'use strict';
// Outlook emails inside AoA Books: a client's emails (in their window) and the important inbox emails on This week.
// Read live from Outlook each time – nothing is copied into the tracker.
const mailWhen = iso => { const d = new Date(iso); const t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' }); };
const MAIL_TAG = { Client: 'ok', CRA: 'err', Government: 'err', Payment: 'ok', Signed: 'ok', Documents: 'warn' };

async function loadInbox(box, days, reload, pre) {
  box.classList.add('muted'); box.textContent = 'Loading…';
  let r; try { r = pre || await api.call('mail:inbox', days); } catch (e) { box.textContent = e.message; return; }
  if (!r.connected) { box.innerHTML = 'Connect Outlook on the Connections & settings screen to see your important emails here.'; return; }
  box.classList.remove('muted');
  if (!r.items.length) { box.innerHTML = `<span class="muted">Nothing important in this period.${r.hidden ? ` ${r.hidden} promotions, bills and notices left out.` : ''}</span>`; return; }
  box.innerHTML = `<table class="t small mstack">${r.items.map((m, i) => `<tr class="${m.read ? '' : 'unread'}"><td style="width:70px">${mailWhen(m.at)}</td>
      <td><span class="tag ${MAIL_TAG[m.tag] || ''}">${esc(m.tag)}</span></td>
      <td>${m.client ? `<a href="#" data-mcl="${i}"><b>${esc(m.client.name)}</b></a>` : `<b>${esc(m.fromName || m.from)}</b>`}<div class="muted">${esc(m.from)}</div></td>
      <td><a href="#" data-mo="${i}" style="${m.read ? '' : 'font-weight:600'}">${esc(m.subject)}</a>${m.att ? ' 📎' : ''}<div class="muted">${esc(m.preview.slice(0, 110))}</div></td>
      <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-mh="${i}" title="Don't show emails from this sender">Hide sender</button></td></tr>`).join('')}</table>
    <div class="muted" style="margin-top:4px">${r.hidden} promotions, bills and automatic notices left out of ${r.total}. <a href="#" data-mrules>Senders you chose…</a></div>`;
  $$('[data-mo]', box).forEach(a => a.onclick = e => { e.preventDefault(); run(() => api.call('mail:open', r.items[Number(a.dataset.mo)].link)); });
  $$('[data-mcl]', box).forEach(a => a.onclick = e => { e.preventDefault(); const c = r.items[Number(a.dataset.mcl)].client; run(() => weekOpen({ type: c.kind, ref: c.ref }, reload)); });
  $$('[data-mh]', box).forEach(b => b.onclick = () => run(async () => { const m = r.items[Number(b.dataset.mh)]; await tc('mailPrefSet', m.from.toLowerCase(), 'hide'); toast(`Emails from ${m.from} are hidden here.`); loadInbox(box, days, reload); }));
  box.querySelector('[data-mrules]').onclick = e => { e.preventDefault(); mailRulesBox(() => loadInbox(box, days, reload)); };
}

async function mailRulesBox(after) {
  const p = await tc('mailPrefs'); const L = [...(p.always || []).map(a => ['always', a]), ...(p.hide || []).map(a => ['hide', a])];
  const m = modal('Inbox – senders you chose', `<div class="small muted">"Always show" keeps a sender even if it looks like a promotion or a bill; "Hidden" leaves it out. Use @domain.com for a whole company.</div>
    <table class="t small" style="margin-top:6px">${L.map(([h, a], i) => `<tr><td>${esc(a)}</td><td>${h === 'always' ? '<span class="tag ok">Always show</span>' : '<span class="tag">Hidden</span>'}</td><td style="text-align:right"><button class="btn sm" data-clr="${i}">Remove</button></td></tr>`).join('') || '<tr><td class="muted">None yet.</td></tr>'}</table>
    <div class="row" style="margin-top:8px"><input name="a" placeholder="name@company.com or @company.com" style="flex:1"><button class="btn" data-al>Always show</button><button class="btn" data-hd>Hide</button></div>
    <div class="foot"><span></span><button class="btn primary" data-c>Done</button></div>`);
  const redo = () => { m.close(); mailRulesBox(after); };
  m.el.querySelector('[data-c]').onclick = () => { m.close(); if (after) after(); };
  $$('[data-clr]', m.el).forEach(b => b.onclick = () => run(async () => { await tc('mailPrefSet', L[Number(b.dataset.clr)][1], 'clear'); redo(); }));
  const addAs = how => run(async () => { const a = m.el.querySelector('[name=a]').value.trim().toLowerCase(); if (!/@/.test(a)) throw new Error('Type an email address or @domain.'); await tc('mailPrefSet', a, how); redo(); });
  m.el.querySelector('[data-al]').onclick = () => addAs('always'); m.el.querySelector('[data-hd]').onclick = () => addAs('hide');
}

// the client's emails, inside their window
async function loadMailCard(root, kind, ref, pre) {
  const box = root.querySelector('[data-mailcard]'); if (!box) return;
  box.innerHTML = `<div class="card"><h3>Emails</h3><div class="small muted">Loading…</div></div>`;
  let r; try { r = pre || await api.call('mail:client', kind, ref); } catch (e) { box.innerHTML = `<div class="card"><h3>Emails</h3><div class="small muted">${esc(e.message)}</div></div>`; return; }
  const head = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">Emails</h3><button class="btn sm" data-maddr>Addresses…</button></div>`;
  const body = !r.connected ? '<div class="small muted">Connect Outlook on the Connections & settings screen to see this client\'s emails here.</div>'
    : !r.addresses.length ? '<div class="small muted">No email address on file. Add one with Addresses….</div>'
    : !r.items.length ? `<div class="small muted">No emails with ${esc(r.addresses.join(', '))}.</div>`
    : `<div class="small muted" style="margin:4px 0">${esc(r.addresses.join(', '))} · ${r.items.length}${r.items.length >= 100 ? '+' : ''} emails</div><div class="scroll" style="max-height:320px"><table class="t small mstack">${r.items.map((m, i) => {
        const mine = r.addresses.includes(String(m.from).toLowerCase()) ? 'From client' : 'To client';
        return `<tr><td style="width:80px">${mailWhen(m.at)}</td><td style="width:80px"><span class="tag ${mine === 'From client' ? 'ok' : ''}">${mine}</span></td><td><a href="#" data-mo="${i}">${esc(m.subject)}</a>${m.att ? ' 📎' : ''}<div class="muted">${esc(m.preview.slice(0, 120))}</div></td></tr>`; }).join('')}</table></div>`;
  box.innerHTML = `<div class="card">${head}${body}</div>`;
  $$('[data-mo]', box).forEach(a => a.onclick = e => { e.preventDefault(); run(() => api.call('mail:open', r.items[Number(a.dataset.mo)].link)); });
  box.querySelector('[data-maddr]').onclick = () => {
    const m = modal('Email addresses', `<div class="small">From the client's records: <b>${esc(r.addresses.filter(a => !(r.extra || []).includes(a)).join(', ') || 'none')}</b></div>
      <label class="f" style="margin-top:8px">Other addresses this client writes from (one per line)<textarea name="x" rows="3">${esc((r.extra || []).join('\n'))}</textarea></label>
      <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc('clientAddressSet', r.kind, r.ref, m.el.querySelector('[name=x]').value.split(/[\n,;]+/)); m.close(); loadMailCard(root, kind, ref); });
  };
}
