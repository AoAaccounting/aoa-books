'use strict';
// "This week": the one screen to open each morning.
const TYPE_LABEL = { NOTE: 'Follow-up', T1: 'T1', T2: 'T2', HST: 'GST/HST', PAY: 'Payroll', DL: 'Deadline', TODO: 'To-do', CORP: 'Payment', PAYMENT: 'Payment' };
function weekOpen(x, after) {
  if (x.type === 'NOTE') return weekOpen({ type: x.refKind, ref: x.ref }, after);
  if (x.type === 'T1') return openT1(x.ref, after);
  if (x.type === 'T2') return openT2Job(Number(x.ref), after);
  if ((x.type === 'HST' || x.type === 'PAY' || x.type === 'DL' || x.type === 'CORP') && x.ref) return openCorp(Number(x.ref), after);
  if (x.type === 'TODO') return go('todo');
  if (x.type === 'PAYMENT') return go('payments', { view: 'unmatched' });
}
SCREENS.week = async (el) => {
  if (!await trackerGate(el)) return;
  const h = await tc('home'); const c = h.counts, t = h.today;
  let gone = []; try { gone = await tc('formGoneList'); } catch (_) { }
  const wk = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const groups = [['Overdue', h.due.filter(d => d.overdue), 'err'], ['This week', h.due.filter(d => !d.overdue && d.due <= wk), 'warn'], ['Next 3 weeks', h.due.filter(d => !d.overdue && d.due > wk), '']];
  const row = (d, i) => `<tr class="click" data-due="${i}"><td style="width:96px;white-space:nowrap">${shortDate(d.due)}</td><td style="width:80px;white-space:nowrap"><span class="tag ${d.overdue ? 'err' : ''}">${TYPE_LABEL[d.type] || d.type}</span></td><td><b>${esc(d.name)}</b><div class="muted">${esc(d.what)}</div></td></tr>`;
  let idx = 0; const flat = [];
  const dueHtml = groups.map(([l, L, cls]) => L.length ? `<tr><td colspan="3" style="padding-top:12px"><b class="${cls === 'err' ? 'neg' : ''}">${l} (${L.length})</b></td></tr>` + L.map(d => { flat.push(d); return row(d, idx++); }).join('') : '').join('');
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:6px"><h1>This week</h1><span class="muted small">${niceDate(t)}</span></div>
    <div data-gone></div>
    <div class="hint">Your day in one place: work in progress, meetings, reminders to send, what's due and what came in. Click any line to open it. <span class="muted">Press Ctrl+K anywhere to find a client.</span></div>
    <div class="grid g4">${[['Work in progress', `${c.work}<div class="muted" style="font-size:12px;font-weight:400">${c.workT1} personal · ${c.workT2} corporate</div>`, ''], ['Overdue', c.overdue, c.overdue ? 'neg' : ''], ['Due this week', c.week, ''], ['Due in 30 days', c.month, '']].map(([l, n, cls]) => `<div class="card kpi"><div class="l">${l}</div><div class="v ${cls}">${n}</div></div>`).join('')}</div>
    <div class="grid g2" style="align-items:start">
      <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Inbox – important emails</h3><select data-idays class="small"><option value="2">Last 2 days</option><option value="7" selected>Last 7 days</option><option value="14">Last 14 days</option></select></div><div data-inbox class="small muted" style="margin-top:6px">Loading…</div></div>
      <div class="card"><h3>Meetings – today and the next 6 days</h3><div data-meet class="small muted">Loading…</div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Reminders to send (${(h.reminders || []).length})</h3><span class="muted small">drafted for you – one click sends</span></div>
        ${(h.reminders || []).length ? `<table class="t small">${h.reminders.map((r, i) => `<tr><td><b>${esc(r.name)}</b><div class="muted">${esc(r.rule)} · ${r.days} days${r.sent ? ` · reminded ${r.sent}×` : ''}</div></td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-rview="${i}">View</button> <button class="btn sm primary" data-rsend="${i}" ${S.tracker.readOnly ? 'disabled' : ''}>Send</button> <button class="btn sm" data-rskip="${i}" ${S.tracker.readOnly ? 'disabled' : ''}>Skip</button></td></tr>`).join('')}</table>` : '<div class="muted small">Nothing to chase right now. Rules: documents missing 7+ days, T183/T183CORP not signed 3+ days, year-end documents 30+ days after year-end, invoices unpaid 14+ days – at most 3 reminders, a week apart.</div>'}</div></div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Work in progress (${h.work.length})</h3><span class="muted small">every open return, longest waiting first – whatever its due date</span></div>
      ${h.work.length ? `<div class="scroll" style="max-height:340px"><table class="t small"><thead><tr><th></th><th>Client</th><th>Year</th><th>Stage</th><th>At this stage</th><th>Due</th><th>Missing</th></tr></thead><tbody>${h.work.map((w, i) => `<tr class="click" data-work="${i}"><td><span class="tag">${w.type}</span></td><td><b>${esc(w.name)}</b></td><td>${w.year || ''}</td><td>${esc(w.stage)}</td><td>${w.days != null ? w.days + ' day' + (w.days === 1 ? '' : 's') : ''}</td><td>${w.due ? (w.overdue ? `<span class="neg">${shortDate(w.due)}</span>` : shortDate(w.due)) : '<span class="muted">not set</span>'}</td><td class="muted">${esc(w.missing.join(' · '))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted small">Nothing open right now.</div>'}</div>
    <div class="grid g2" style="align-items:start">
      <div class="card"><h3>Due in the next 30 days</h3>${flat.length || h.due.length ? `<table class="t small">${dueHtml}</table>` : '<div class="muted small">Nothing due in the next 30 days.</div>'}</div>
      <div>
        <div class="card"><h3>Waiting on you</h3>${h.waiting.length ? h.waiting.map((w, i) => `<div class="row" style="justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--line,#eee)"><span>${esc(w.text)}</span><button class="btn sm" data-wait="${i}">Open</button></div>`).join('') : '<div class="muted small">Nothing – all clear.</div>'}
          ${c.hstOff ? `<div class="muted small" style="margin-top:8px">GST/HST is tracked only where you switch it on – ${c.hstOff} client corporation${c.hstOff > 1 ? 's' : ''} not tracked. <a href="#" data-hstoff>Choose</a></div>` : ''}</div>
        <div class="card"><h3>Came in this week</h3>${h.came.length ? `<table class="t small">${h.came.map((x, i) => `<tr class="click" data-came="${i}"><td style="width:90px">${shortDate(String(x.at).slice(0, 10))}</td><td>${esc(x.text)}</td></tr>`).join('')}</table>` : '<div class="muted small">Nothing new in the last 7 days (checklists, signatures, payments).</div>'}</div>
        ${c.old ? `<div class="card"><h3>History</h3><div class="small">${c.old} older return${c.old > 1 ? 's were' : ' was'} due before tracking started and ${c.old > 1 ? 'are' : 'is'} not marked filed. They are kept, not chased. If one is really still open, change its stage and it comes back.</div></div>` : ''}
      </div></div>
    <div class="muted small" style="margin-top:10px">${h.start ? `Tracking started ${niceDate(h.start)} – anything due before then is history, except returns from checklists sent since ${niceDate(h.backlogFrom)}.` : ''} <a href="#" data-fresh>Start fresh from today…</a></div>`;
  wireBanner(el);
  $('[data-fresh]', el).onclick = e => { e.preventDefault(); if (S.tracker.readOnly) return toast('Read-only on this PC.', true);
    const m = modal('Start fresh from today?', `<div class="small">Anything still open and due before today becomes history (kept, not chased) – except returns from checklists sent in the 2 months before today. GST/HST and payroll switches stay as they are. Nothing is deleted.</div><div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Start fresh</button></div></div>`);
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => { const r = await tc('applyBaseline', { restart: true, keepSwitches: true }); m.close(); toast(`Fresh start from ${niceDate(r.start)}: ${r.history} old item(s) moved to history.`); reload(); }); };
  const reload = () => go('week');
  const R = h.reminders || [];
  const sendR = async i => { await api.call('remind:send', R[i]); toast('Reminder sent to ' + R[i].name + '.'); reload(); };
  $$('[data-rsend]', el).forEach(b => b.onclick = () => run(() => sendR(Number(b.dataset.rsend))));
  $$('[data-rskip]', el).forEach(b => b.onclick = () => run(async () => { await tc('reminderMark', R[Number(b.dataset.rskip)].key, 'skip'); reload(); }));
  $$('[data-rview]', el).forEach(b => b.onclick = () => { const r = R[Number(b.dataset.rview)]; const m = modal('Reminder – ' + esc(r.name), `<div class="small">To: <b>${esc(r.email)}</b></div><label class="f">Subject<input name="s" value="${esc(r.subject)}"></label><label class="f">Message<textarea name="b" rows="8" style="width:100%">${esc(r.body)}</textarea></label><div class="muted small">Your signature is added. <a href="#" data-open>Open the client</a></div><div class="foot"><span></span><div class="row"><button class="btn" data-c>Close</button><button class="btn primary" data-s>Send</button></div></div>`);
    m.el.querySelector('[data-c]').onclick = m.close; m.el.querySelector('[data-open]').onclick = e => { e.preventDefault(); m.close(); weekOpen(r, reload); };
    m.el.querySelector('[data-s]').onclick = () => run(async () => { r.subject = m.el.querySelector('[name=s]').value; r.body = m.el.querySelector('[name=b]').value; m.close(); await sendR(Number(b.dataset.rview)); }); });
  const ib = $('[data-inbox]', el); if (ib && typeof loadInbox === 'function') { loadInbox(ib, 7, reload); $('[data-idays]', el).onchange = e => loadInbox(ib, Number(e.target.value), reload); }
  api.call('cal:upcoming', 7).then(cal => { const box = $('[data-meet]', el); if (!box) return;
    if (!cal.connected) { box.innerHTML = 'Connect Outlook on the Connections & settings screen to see your Calendly bookings here.'; return; }
    if (cal.error) { box.innerHTML = esc(cal.error); return; }
    if (!cal.events.length) { box.innerHTML = 'No meetings in the next 7 days.'; return; }
    box.classList.remove('muted');
    box.innerHTML = `<table class="t small">${cal.events.map((e, i) => { const d = new Date(e.start); return `<tr><td style="width:120px">${d.toDateString() === new Date().toDateString() ? '<b>Today</b>' : d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })} ${d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}</td><td><b>${esc(e.client ? e.client.name : (e.who || e.subject))}</b><div class="muted">${esc(e.subject)}</div></td><td style="text-align:right;white-space:nowrap">${e.client ? `<button class="btn sm" data-mc="${i}">Open file</button>` : ''}${e.join ? ` <button class="btn sm" data-mj="${i}">Join</button>` : ''}</td></tr>`; }).join('')}</table>`;
    $$('[data-mc]', box).forEach(b => b.onclick = () => run(() => weekOpen({ type: cal.events[Number(b.dataset.mc)].client.kind, ref: cal.events[Number(b.dataset.mc)].client.ref }, reload)));
    $$('[data-mj]', box).forEach(b => b.onclick = () => api.call('link:open', cal.events[Number(b.dataset.mj)].join));
  }).catch(e => { const box = $('[data-meet]', el); if (box) box.textContent = e.message; });
  $$('[data-work]', el).forEach(r => r.onclick = () => run(() => weekOpen(h.work[Number(r.dataset.work)], reload)));
  { const gb = el.querySelector('[data-gone]'); if (gb && gone.length) {
    gb.innerHTML = `<div class="card" style="border-color:var(--warn)"><h3 style="margin-top:0">Deleted in Google Forms – review (${gone.length})</h3><div class="hint">These submissions were deleted from the Google form, but work had already started on them here (stage, notes, emails, invoices or payments), so they were kept. Remove them here too, or keep them.</div>
      <table class="t small">${gone.map((g, i) => `<tr><td><span class="tag">${g.kind}</span></td><td><b>${esc(g.name)}</b> ${g.year || ''}</td><td>${esc(g.stage || '')}</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-gopen="${i}">Open</button> <button class="btn sm" data-gkeep="${i}">Keep</button> <button class="btn sm danger" data-grem="${i}">Remove</button></td></tr>`).join('')}</table></div>`;
    $$('[data-gopen]', gb).forEach(b => b.onclick = () => run(() => { const g = gone[Number(b.dataset.gopen)]; return g.kind === 'T1' ? openT1(g.ref) : openT2Job(Number(g.ref)); }));
    $$('[data-gkeep]', gb).forEach(b => b.onclick = () => run(async () => { const g = gone[Number(b.dataset.gkeep)]; await tc('formGoneResolve', g.kind, g.ref, false); go('week'); }));
    $$('[data-grem]', gb).forEach(b => b.onclick = () => run(async () => { const g = gone[Number(b.dataset.grem)]; if (!await confirmBox(`Remove ${g.name} (${g.year}) from the program? Its notes and history stay in the tracker file.`)) return; await tc('formGoneResolve', g.kind, g.ref, true); go('week'); }));
  } }
  $$('[data-due]', el).forEach(r => r.onclick = () => run(() => weekOpen(flat[Number(r.dataset.due)], reload)));
  $$('[data-came]', el).forEach(r => r.onclick = () => run(() => weekOpen(h.came[Number(r.dataset.came)], reload)));
  $$('[data-wait]', el).forEach(b => b.onclick = () => { const w = h.waiting[Number(b.dataset.wait)]; go(w.go, w.params || {}); });
  const ho = $('[data-hstoff]', el); if (ho) ho.onclick = e => { e.preventDefault(); go('hst'); };
};
