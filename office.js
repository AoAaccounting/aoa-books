'use strict';
/* AoA Books - To-do list, other deadlines, office checklist on T1 returns, and importing the old spreadsheets */
SCREENS.todo = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'open', text: p.text || '' };
  const d = await tc('todoList', f); const t0 = today(), ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>To-do &amp; follow-ups</h1><button class="btn primary" id="add" ${ro ? 'disabled' : ''}>+ To-do</button></div>
    <div class="row" style="margin-bottom:10px"><div class="tabs" style="margin:0">${[['open', `Open (${d.open})`], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      ${d.overdue ? `<span class="tag err">${d.overdue} overdue</span>` : ''}<input id="q" placeholder="Search" style="flex:1" value="${esc(f.text)}"></div>
    <div class="card"><div class="row"><input id="quick" placeholder="Quick add: type and press Enter (e.g. Call Honey Gandhi about HST)" style="flex:1" ${ro ? 'disabled' : ''}><input type="date" id="qdue" ${ro ? 'disabled' : ''}></div></div>
    <table class="t"><tbody>${d.items.map(t => `<tr><td style="width:34px"><input type="checkbox" data-done="${t.id}" ${t.done ? 'checked' : ''} ${ro ? 'disabled' : ''}></td>
      <td class="click" data-edit="${t.id}"><span style="${t.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(t.title)}</span>${t.notes ? `<div class="muted small">${esc(t.notes)}</div>` : ''}${t.who ? `<div class="muted small">${esc(t.who)}</div>` : ''}</td>
      <td style="width:150px">${t.due ? (t.done ? shortDate(t.due) : dueCell(t.due, false)) : '<span class="muted">-</span>'}</td><td class="muted small" style="width:180px">${esc(t.source || '')}</td></tr>`).join('') || '<tr><td class="empty">Nothing here.</td></tr>'}</tbody></table>`;
  wireBanner(el);
  const reload = () => go('todo', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('todo', { ...f, view: x.dataset.v }));
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $('#quick', el).onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) run(async () => { await tc('todoSave', { title: e.target.value, due: $('#qdue', el).value }); reload(); }); };
  $$('[data-done]', el).forEach(b => b.onchange = () => run(async () => { await tc('todoDone', Number(b.dataset.done), b.checked); reload(); }));
  $('#add', el).onclick = () => todoBox(null, reload);
  $$('[data-edit]', el).forEach(td => td.onclick = () => todoBox(d.items.find(t => t.id === Number(td.dataset.edit)), reload));
};
function todoBox(t, after) {
  t = t || {};
  const m = modal(t.id ? 'Edit to-do' : 'New to-do', `<label class="f">What needs doing<input name="title" value="${esc(t.title || '')}"></label>
    <div class="grid g2"><label class="f">Client / corporation (optional)<input name="who" value="${esc(t.who || '')}"></label><label class="f">Due<input type="date" name="due" value="${esc(t.due || '')}"></label></div>
    <label class="f">Notes<textarea name="notes" rows="3">${esc(t.notes || '')}</textarea></label>
    <div class="foot"><div>${t.id ? '<button class="btn danger" data-del>Delete</button>' : ''}</div><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`);
  const g = n => m.el.querySelector(`[name=${n}]`).value;
  m.el.querySelector('[data-c]').onclick = m.close;
  const del = m.el.querySelector('[data-del]'); if (del) del.onclick = () => run(async () => { await tc('todoRemove', t.id); m.close(); after(); });
  m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc('todoSave', { ...t, title: g('title'), who: g('who'), due: g('due'), notes: g('notes') }); m.close(); after(); });
}

SCREENS.deadlines = async (el, p) => {
  if (!await trackerGate(el)) return;
  const f = { view: p.view || 'open', category: p.category || '', text: p.text || '' };
  const d = await tc('deadlineList', f); const s = d.summary, t0 = today(), ro = S.tracker.readOnly;
  el.innerHTML = `${trackerBanner()}<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Other deadlines</h1><button class="btn primary" id="add" ${ro ? 'disabled' : ''}>+ Deadline</button></div>
    <div class="hint">Corporate tax balance payments, instalments and annual returns (T2, GST/HST and payroll have their own screens). Mark each one done when filed or paid.</div>
    <div class="grid g4">${[['overdue', 'Overdue', s.overdue], ['open', 'Due in 30 days', s.soon], ['open', 'Open', s.open]].map(([k, l, n], i) => `<div class="card kpi" data-v="${k}" style="cursor:pointer"><div class="l">${l}</div><div class="v ${i === 0 && n ? 'neg' : ''}">${n}</div></div>`).join('')}</div>
    <div class="row" style="margin:10px 0"><div class="tabs" style="margin:0">${[['open', 'Open'], ['overdue', 'Overdue'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<div class="tab ${f.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>
      <select id="cat"><option value="">All types</option>${['T2 Payment', 'Instalments', 'Annual Return', 'Other'].map(x => `<option ${f.category === x ? 'selected' : ''}>${x}</option>`).join('')}</select><input id="q" placeholder="Search" style="flex:1" value="${esc(f.text)}"></div>
    <div class="scroll"><table class="t"><thead><tr><th>Client</th><th>Item</th><th>Period</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
    ${d.items.map(r => `<tr><td>${r.corp_id ? `<a href="#" data-corp="${r.corp_id}"><b>${esc(r.client)}</b></a>` : `<b>${esc(r.client)}</b>`}</td><td class="small">${esc(r.item)}${r.notes ? `<div class="muted" style="font-size:11px">${esc(r.notes)}</div>` : ''}</td><td class="small">${esc(r.period || '')}</td>
      <td>${r.status === 'Open' ? dueCell(r.due, false) : shortDate(r.due)}</td><td>${r.status === 'Open' ? (r.overdue ? '<span class="tag err">Overdue</span>' : '<span class="tag">Open</span>') : `<span class="tag ok">${esc(r.status)}${r.done_on ? ' ' + shortDate(r.done_on) : ''}</span>`}</td>
      <td style="text-align:right">${r.status === 'Open' ? `<button class="btn sm" data-done="${r.id}" ${ro ? 'disabled' : ''}>Mark done</button>` : `<button class="btn sm" data-undo="${r.id}" ${ro ? 'disabled' : ''}>Reopen</button>`} <button class="btn sm" data-dldel="${r.id}" title="Delete" ${ro ? 'disabled' : ''}>×</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nothing here. Import the Compliance Deadline Tracker from the Connections & settings screen, or add deadlines by hand.</td></tr>'}
    </tbody></table></div>`;
  wireBanner(el);
  const reload = () => go('deadlines', { ...f, text: $('#q', el).value });
  $$('[data-v]', el).forEach(x => x.onclick = () => go('deadlines', { ...f, view: x.dataset.v }));
  $('#cat', el).onchange = e => go('deadlines', { ...f, category: e.target.value });
  let tm; $('#q', el).oninput = () => { clearTimeout(tm); tm = setTimeout(reload, 300); };
  $$('[data-corp]', el).forEach(a => a.onclick = e => { e.preventDefault(); openCorp(Number(a.dataset.corp), reload); });
  $$('[data-done]', el).forEach(b => b.onclick = () => run(async () => { await tc('deadlineSave', { id: Number(b.dataset.done), status: 'Done' }); reload(); }));
  $$('[data-undo]', el).forEach(b => b.onclick = () => run(async () => { await tc('deadlineSave', { id: Number(b.dataset.undo), status: 'Open', done_on: '' }); reload(); }));
  $$('[data-dldel]', el).forEach(b => b.onclick = () => run(async () => { const r = d.items.find(x => x.id === Number(b.dataset.dldel)); if (!await confirmBox(`Delete "${r.item}" for ${r.client}?`, 'Delete', true)) return; await tc('deadlineRemove', r.id); reload(); }));
  $('#add', el).onclick = () => run(async () => {
    const L = await tc('corpList', { status: 'Active' });
    const m = modal('New deadline', `<div class="grid g2"><label class="f">Corporation<select name="corp"><option value="">—</option>${L.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <label class="f">Type<select name="cat">${['T2 Payment', 'Instalments', 'Annual Return', 'Other'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f">What<input name="item"></label><label class="f">Due<input type="date" name="due"></label></div><label class="f">Notes<input name="notes"></label>
      <div class="foot"><span></span><div class="row"><button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Add</button></div></div>`);
    const g = n => m.el.querySelector(`[name=${n}]`).value;
    m.el.querySelector('[data-c]').onclick = m.close;
    m.el.querySelector('[data-s]').onclick = () => run(async () => { await tc('deadlineSave', { corp_id: g('corp') ? Number(g('corp')) : null, category: g('cat'), item: g('item'), due: g('due'), notes: g('notes') }); m.close(); reload(); });
  });
};

// office checklist card for the T1 client window
function officeCard(c, ro) {
  const o = c.office || {};
  const f = (k, l, ph) => `<label class="f">${l}<input data-of="${k}" value="${esc(o[k] || '')}" placeholder="${ph || ''}" ${ro ? 'disabled' : ''}></label>`;
  return `<div class="card"><h3>Office checklist</h3><div class="grid g4">${f('welcome', 'Welcome message sent', 'Yes')}${f('reach', 'Way to reach', 'WhatsApp / email / call')}${f('cra_auth', 'CRA authorization', 'Yes')}${f('t183', 'T183', 'Sent / Signed')}${f('fee', 'Fee agreed ($)')}${f('paid', 'Payment received ($)')}${f('package', 'Tax package', 'Sent')}</div><div class="muted small">Saved as you type. Brought in from the Personal Tax List where available.</div></div>`;
}
function wireOffice(el, key) {
  let tm = null; const pending = {};
  $$('[data-of]', el).forEach(i => i.oninput = () => { pending[i.dataset.of] = i.value; clearTimeout(tm); tm = setTimeout(() => run(async () => { await tc('t1OfficeSave', key, { ...pending }); for (const k in pending) delete pending[k]; }), 700); });
}

// importing the old spreadsheets (Connections & settings screen card)
function oldSheetsCard(ro) {
  return `<div class="card"><h2>Bring in the old spreadsheets</h2><div class="small">Once imported, these sheets are no longer needed – everything lives here.</div>
    <div class="row" style="margin-top:8px"><button class="btn" data-imp="todo" ${ro ? 'disabled' : ''}>Import TO DO List – Final…</button><button class="btn" data-imp="compliance" ${ro ? 'disabled' : ''}>Import Compliance Deadline Tracker…</button></div>
    <div class="muted small" style="margin-top:6px">TO DO list: Personal Tax List tabs (welcome message, CRA authorization, status, T183, fee, payment, package – the year in the tab name is the tax year), Follow Up and To List, the To Do column of Personal Client Ongoing, $12 Annual Fee and Corporations Tax (fees and follow-ups). Personal tabs (budget, assets, etc.) are not imported. Compliance tracker: T2 balance payments, instalments and annual returns. Safe to run again – nothing is duplicated.</div><div data-impout class="small" style="margin-top:6px"></div></div>`;
}
function wireOldSheets(el) {
  $$('[data-imp]', el).forEach(b => b.onclick = () => run(async () => {
    const r = await api.call('office:import', b.dataset.imp); if (!r) return;
    $('[data-impout]', el).innerHTML = b.dataset.imp === 'todo' ? `Done: ${r.t1} client year(s) updated (${r.t1new} added without a checklist), ${r.todos} to-do(s), ${r.fees} corporation fee(s).` : `Done: ${r.added} deadline(s) added${r.skipped ? `, ${r.skipped} already here` : ''}.`;
  }));
}
