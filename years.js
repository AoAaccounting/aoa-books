'use strict';
/* global SCREENS, S, db, api, tc, go, run, esc, fmt, money, toast, confirmBox, modal, shortDate, openTxn, loadCache, renderShell, fy, today, $, $$ */

// ================= YEARS & FILED RETURNS (company) =================
// One file holds every year. Here you pick the year you work in (prior years' books open in their own year),
// see each year's filed T2 next to the books, the year-end adjustments, HST returns and slips, and start a new year.
SCREENS.years = async (el) => {
  const o = await db('yearsOverview');
  const filings = await db('filingsList');
  const log = await db('importLog');
  const ro = S.file.readOnly;
  const work = S.settings.work_fy ? fy(S.settings.work_fy).start : fy(workDate()).start;
  const label = y => y.start.slice(0, 4) === y.end.slice(0, 4) ? y.end.slice(0, 4) : `${y.start.slice(0, 4)}–${y.end.slice(2, 4)}`;
  const cur = o.years.find(y => y.start <= work && y.end >= work) || o.years[o.years.length - 1];
  const nextOpen = o.years.find(y => !y.closed && y.end < today()); // only a year that has ended can be closed
  const status = y => y.closed ? '<span class="tag">Closed</span>' : '<span class="tag ok">Open</span>';
  const filedCell = y => !y.filed ? '<span class="muted">no T2 on file</span>' : `${y.filed.transmitted ? 'Filed ' + esc(y.filed.transmitted) : '<span class="tag warn">not transmitted</span>'}${y.filed.conf ? ` <span class="muted small">${esc(y.filed.conf)}</span>` : ''}${y.filed.ties ? '' : ' <span class="tag warn" title="The return itself does not tie (assets vs liabilities + equity)">return does not tie</span>'}`;
  const cmpCell = y => !y.compare ? '' : y.compare.diffs.length ? `<span class="tag err" title="${esc(y.compare.diffs.map(d => `${d.code}: books ${fmt(d.books)} / filed ${fmt(d.filed)}`).join('\n'))}">${y.compare.diffs.length} line(s) differ</span>` : '<span class="tag ok">matches the return</span>';
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Years &amp; filed returns</h1>
      <div class="row"><label class="f">Work in year<select id="wy">${o.years.map(y => `<option value="${y.start}" ${cur && y.start === cur.start ? 'selected' : ''}>${label(y)} (${y.start} to ${y.end})${y.closed ? ' – closed' : ''}</option>`).join('')}</select></label>
      ${nextOpen && !ro ? `<button class="btn primary" id="newyear" style="margin-top:18px" title="Close ${esc(nextOpen.end)} and continue in the next year">Start new year…</button>` : ''}</div></div>
    <div class="hint">All years live in this one file. "Work in year" sets the year the screens open in (registers, reports, entries) – use it to look at or fix a prior year. <b>Start new year</b> closes the year (nothing can be posted on or before its end) and moves you to the next one; balances carry forward on their own.</div>
    <div class="card"><table class="t"><thead><tr><th>Year</th><th>Period</th><th>Books</th><th>Filed T2</th><th>Books vs return</th><th class="n">Year-end adjustments</th><th class="n">Entries</th><th></th></tr></thead><tbody>
      ${o.years.map((y, i) => `<tr class="${cur && y.start === cur.start ? 'sel' : ''}"><td><b>${label(y)}</b></td><td class="muted small">${y.start} to ${y.end}</td><td>${status(y)}</td><td>${filedCell(y)}</td><td>${cmpCell(y)}</td>
        <td class="n">${y.adjustments.length ? `<a href="#" data-adj="${i}">${fmt(y.adjTotal)}</a>` : '<span class="muted">–</span>'}</td><td class="n">${y.txns}${y.yewp ? ` <span class="muted small">(${y.yewp} from YEWP)</span>` : ''}</td>
        <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-go="${i}">Work in it</button>${y.closed && !ro ? ` <button class="btn sm" data-reopen="${i}" title="Allow changes in this year again">Reopen</button>` : ''}</td></tr>`).join('')}
    </tbody></table>
    <div class="small muted" style="margin-top:6px">Year-end adjustments are the journals "Adjustments to filed T2 &lt;year&gt;": assumed entries that bring the books to the return that was filed (the filed return is the final number). Click an amount to see the entry.</div></div>
    <div class="grid g2">
      <div class="card"><h2>GST/HST returns</h2>${tableOf(filings.filter(f => f.kind === 'HST'), true)}</div>
      <div class="card"><h2>T4 / T5 / payroll</h2>${tableOf(filings.filter(f => f.kind !== 'HST'), false)}</div>
    </div>
    ${log.length ? `<details class="card"><summary><b>How this file was built</b> <span class="muted small">(${log.filter(l => l.level !== 'info').length} note(s) to check)</span></summary><table class="t small">${log.map(l => `<tr><td style="width:70px">${l.level === 'red' ? '<span class="tag err">check</span>' : l.level === 'amber' ? '<span class="tag warn">note</span>' : ''}</td><td>${esc(l.text)}</td></tr>`).join('')}</table></details>` : ''}`;
  function tableOf(L, hst) {
    if (!L.length) return '<div class="muted small">None found in the client folder.</div>';
    return `<table class="t small"><thead><tr><th>${hst ? 'Period' : 'Year'}</th><th>Kind</th>${hst ? '<th class="n">Net tax</th><th>Confirmation</th>' : ''}<th>File</th></tr></thead><tbody>${L.map(f => `<tr><td>${f.period_end ? esc((f.period_start || '') + ' to ' + f.period_end) : f.year || '<span class="muted">?</span>'}</td><td>${esc(f.kind)}</td>${hst ? `<td class="n">${f.amount === null || f.amount === undefined ? '' : fmt(f.amount)}</td><td>${esc(f.conf || '')}</td>` : ''}<td><a href="#" data-file="${esc(f.file)}" title="${esc(f.file)}">${esc((f.note || f.file).split(/[\\/]/).pop())}</a></td></tr>`).join('')}</tbody></table>`;
  }
  const setWork = async start => { await db('setWorkYear', start); S.settings = await db('settings'); S.lastDate = null; renderShell(); go('years'); };
  $('#wy', el).onchange = e => run(() => setWork(e.target.value));
  $$('[data-go]', el).forEach(b => b.onclick = () => run(() => setWork(o.years[Number(b.dataset.go)].start)));
  $$('[data-adj]', el).forEach(a => a.onclick = e => { e.preventDefault(); const y = o.years[Number(a.dataset.adj)]; run(() => openTxn(y.adjustments[0], () => go('years'))); });
  $$('[data-file]', el).forEach(a => a.onclick = e => { e.preventDefault(); run(() => api.call('path:open', a.dataset.file)); });
  $$('[data-reopen]', el).forEach(b => b.onclick = () => run(async () => {
    const y = o.years[Number(b.dataset.reopen)];
    if (!await confirmBox(`Reopen ${label(y)}? The books will be open from ${y.start} on, so entries in that year (and later) can be changed again.`, 'Reopen')) return;
    await db('reopenYear', y.end); S.settings = await db('settings'); renderShell(); go('years');
  }));
  if ($('#newyear', el)) $('#newyear', el).onclick = () => run(async () => {
    const y = nextOpen;
    const warn = y.filed ? (y.compare && y.compare.diffs.length ? ` <b>Note:</b> the books still differ from the filed return on ${y.compare.diffs.length} line(s).` : '') : ' <b>Note:</b> there is no filed T2 for this year in the file yet.';
    if (!await confirmBox(`Close ${label(y)} (${y.start} to ${y.end}) and start working in the next year? Nothing can be posted on or before ${y.end} until it is reopened here.${warn}`, 'Start new year')) return;
    await db('startNewYear', y.end); S.settings = await db('settings'); S.lastDate = null; renderShell(); toast(`Closed ${label(y)}. You are now working in the next year.`); go('years');
  });
};

// ================= BF COMPANY FILES (firm) =================
// Every corporation: its client folder, filed T2s and YEWPs -> "<Corporation>.aoabooks" in its folder.
let BF = null, BF_ON = false;
SCREENS.buildfiles = async (el) => {
  const draw = () => {
    const P = BF.plan, R = BF.results || {};
    const rows = P.list.filter(p => BF.showInactive || !p.inactive);
    const tag = s => ({ green: '<span class="tag ok">ready</span>', amber: '<span class="tag warn">built – notes</span>', red: '<span class="tag err">built – check</span>', skip: '<span class="tag">skipped</span>' })[s] || '';
    el.innerHTML = `<div class="row" style="justify-content:space-between"><h1>Build company files</h1>
        <div class="row"><button class="btn" id="nyall" title="Close the finished year in every corporation's company file">Start new year in all files…</button><button class="btn" id="rescan">Scan again</button><button class="btn primary" id="go" ${BF.busy ? 'disabled' : ''}>Build selected (<span id="nsel">0</span>)</button></div></div>
      <div class="hint">For each corporation: its <b>filed T2 returns</b> (TaxCycle files – the final numbers), the <b>YEWPs</b> in its client folder (allocations kept) and any <b>HST returns / T4 / T5</b> found there. Each year's books are brought to the filed return with a year-end journal "Adjustments to filed T2" (assumed entries). The file is saved as <i>&lt;Corporation&gt;.aoabooks</i> in the client folder. <b>YEWPs, TaxCycle files and documents are only read – never changed.</b></div>
      <div class="small" style="margin:6px 0">${(() => { const w = P.list.filter(p => p.returns.length), yrs = w.reduce((a, p) => a + p.returns.length, 0); return `<b>${P.files}</b> TaxCycle T2 files read = <b>${yrs}</b> filed years for <b>${w.length}</b> corporations (most have several years; an original and its "Adjusted" copy count once)${P.unreadable.length ? ` · <span class="neg">${P.unreadable.length} file(s) could not be read</span>` : ''} · ${P.list.length - w.length} more corporations from the tracker have no T2 (YEWP only or not filed with us) – listed, not ticked.`; })()}<div class="muted">T2 summary workbook: ${P.summary} returns (used only where a TaxCycle file can't be read or doesn't tie) · folder ${esc(P.root)}</div></div>
      <div class="row" style="gap:16px;margin-bottom:6px"><label class="small"><input type="checkbox" id="inact" ${BF.showInactive ? 'checked' : ''}> show inactive (DNU) corporations</label><label class="small"><input type="checkbox" id="rebuild" ${BF.rebuild ? 'checked' : ''}> rebuild files that already exist (the old file is kept as "before rebuild")</label>
        <span class="sp"></span><span class="small" id="prog">${esc(BF.progress || '')}</span></div>
      <div class="card" style="padding:0"><div class="scroll" style="max-height:none"><table class="t" id="bt"><thead><tr><th style="width:28px"><input type="checkbox" id="all"></th><th>Corporation</th><th>Client folder</th><th>Filed T2s</th><th class="n">YEWPs</th><th class="n">HST / slips</th><th>Company file</th><th>Result</th></tr></thead><tbody>
      ${rows.map(p => { const i = P.list.indexOf(p); const r = R[p.name]; const has = p.existing.length || p.companyFile; return `<tr><td><input type="checkbox" data-i="${i}" ${BF.sel.has(i) ? 'checked' : ''}></td>
        <td><b>${esc(p.name)}</b>${p.bn ? `<div class="muted small">BN ${esc(p.bn)}</div>` : ''}${p.inactive ? ' <span class="tag">inactive</span>' : ''}</td>
        <td class="small">${p.folder ? esc(p.folder) : `<span class="tag warn" title="A new folder Corporations › ${esc(p.name)} will be made for it">no folder – new one will be made</span>`} <a href="#" data-pick="${i}" title="Choose the client folder this file goes into">${p.folder ? 'change' : 'choose…'}</a></td>
        <td class="small">${p.returns.length ? p.returns.map(r => `<span title="${r.from === 'summary' ? 'from the T2 summary workbook' : 'read from the TaxCycle file'}${r.ties ? '' : ' – return does not tie'}">${r.yearEnd.slice(0, 7)}${r.ties ? '' : '<b class="neg">*</b>'}</span>`).join(' · ') : '<span class="muted">none – YEWP only</span>'}</td>
        <td class="n">${p.yewps || '<span class="muted">0</span>'}</td><td class="n">${p.hst || 0} / ${p.slips || 0}</td>
        <td class="small">${has ? `<span class="tag">${esc(p.existing[0] || 'linked')}</span>` : '<span class="muted">none yet</span>'}</td>
        <td>${r ? `${tag(r.status)}${r.file ? ` <a href="#" data-open="${i}">Open</a>` : ''}${(r.flags || []).length || r.why ? ` <a href="#" data-why="${i}">why</a>` : ''}` : ''}</td></tr>`; }).join('')}
      </tbody></table></div></div>
      <div class="small muted" style="margin-top:6px">Ticked: every corporation with a filed T2 return and no company file yet, active or not, with or without a YEWP (nil returns too). A corporation with a YEWP but no filed T2 is listed unticked. "no folder" – a new folder Corporations › &lt;Corporation&gt; is made for the file, unless you choose the client folder.<br><b class="neg">*</b> the return itself does not tie – the difference is posted to retained earnings and flagged in the file.</div>`;
    const count = () => { $('#nsel', el).textContent = BF.sel.size; };
    $$('[data-i]', el).forEach(c => c.onchange = () => { const i = Number(c.dataset.i); c.checked ? BF.sel.add(i) : BF.sel.delete(i); count(); });
    $('#all', el).onchange = e => { for (const p of rows) { const i = P.list.indexOf(p); if (e.target.checked && !(p.existing.length && !BF.rebuild)) BF.sel.add(i); else BF.sel.delete(i); } draw(); };
    $('#inact', el).onchange = e => { BF.showInactive = e.target.checked; draw(); };
    $('#rebuild', el).onchange = e => { BF.rebuild = e.target.checked; draw(); };
    $('#rescan', el).onclick = () => run(scan);
    $('#nyall', el).onclick = () => run(async () => {
      const m = modal('Start new year in all company files', `<p class="small">In every corporation's company file (linked on the Corporations screen), the latest open year that ended on or before this date is closed and work moves to the next year. Files open on another PC are skipped.</p>
        <label class="f">Close years ending on or before<input type="date" name="d" value="${today()}"></label><div id="nyres" class="small" style="margin-top:8px"></div>
        <div class="foot"><span></span><div class="row"><button class="btn" data-c>Close</button><button class="btn primary" data-s>Start new year</button></div></div>`);
      m.el.querySelector('[data-c]').onclick = () => m.close();
      m.el.querySelector('[data-s]').onclick = () => run(async () => {
        const out = await api.call('books:newYearAll', m.el.querySelector('[name=d]').value);
        m.el.querySelector('#nyres').innerHTML = out.length ? `<table class="t small">${out.map(r => `<tr><td>${esc(r.name)}</td><td>${r.ok ? '<span class="tag ok">' + esc(r.result) + '</span>' : esc(r.result)}</td></tr>`).join('')}</table>` : 'No corporation has a linked company file yet.';
      });
    });
    $$('[data-open]', el).forEach(a => a.onclick = ev => { ev.preventDefault(); const r = R[P.list[Number(a.dataset.open)].name]; run(async () => { const x = await api.call('file:open', r.file, 'edit'); await afterOpen(x); }); });
    $$('[data-pick]', el).forEach(a => a.onclick = ev => { ev.preventDefault(); run(async () => { const p = P.list[Number(a.dataset.pick)]; const r = await api.call('build:pickFolder', p.name); if (!r) return; p.folder = r.folder; p.yewps = r.yewps; p.hst = r.hst; p.slips = r.slips; p.existing = r.existing; p.picked = true; draw(); }); });
    $$('[data-why]', el).forEach(a => a.onclick = ev => { ev.preventDefault(); const p = P.list[Number(a.dataset.why)]; const r = R[p.name];
      const m = modal(esc(p.name), `${r.why ? `<p>${esc(r.why)}</p>` : ''}${(r.years || []).length ? `<table class="t small"><thead><tr><th>Year end</th><th>Filed</th><th class="n">YEWP lines</th><th class="n">Adjustments</th><th></th></tr></thead><tbody>${r.years.map(y => `<tr><td>${y.yearEnd}</td><td>${y.filed ? (y.transmitted || 'yes') : '<span class="muted">no T2</span>'}</td><td class="n">${y.yewpLines}</td><td class="n">${fmt(y.adjustments)}</td><td>${y.leftover.length ? `<span class="tag err">${y.leftover.length} line(s) still differ</span>` : y.filed ? '<span class="tag ok">matches</span>' : ''}</td></tr>`).join('')}</tbody></table>` : ''}
        ${(r.flags || []).length ? `<h3>Notes</h3><ul class="small">${r.flags.map(f => `<li>${f.level === 'red' ? '<b class="neg">Check:</b> ' : ''}${esc(f.text)}</li>`).join('')}</ul>` : ''}${(r.log || []).length ? `<details><summary class="small">Build log</summary><div class="small muted">${r.log.map(esc).join('<br>')}</div></details>` : ''}
        <div class="foot"><span></span><button class="btn" data-c>Close</button></div>`, 'wide');
      m.el.querySelector('[data-c]').onclick = () => m.close(); });
    $('#go', el).onclick = () => run(async () => {
      const items = [...BF.sel].map(i => P.list[i]);
      if (!items.length) return toast('Tick the corporations to build.');
      if (!await confirmBox(`Build ${items.length} company file(s)? Each goes into its client folder${BF.rebuild ? '; existing files are kept as "before rebuild" copies' : '; corporations that already have a file are skipped'}. Source files are not changed.`, 'Build')) return;
      BF.busy = true; draw();
      try { const out = await api.call('build:run', items, { rebuild: BF.rebuild }); for (const r of out) BF.results[r.name] = r; BF.sel.clear(); toast(`Done: ${out.filter(r => r.file).length} file(s) written.`); }
      finally { BF.busy = false; BF.progress = ''; draw(); }
    });
    count();
  };
  const scan = async () => {
    el.innerHTML = '<h1>Build company files</h1><div class="card muted" id="prog">Reading the TaxCycle T2 files and the client folders…</div>';
    const plan = await api.call('build:plan');
    BF = { plan, sel: new Set(), results: {}, showInactive: true, rebuild: false };
    plan.list.forEach((p, i) => { if (!p.existing.length && p.returns.length) BF.sel.add(i); });
    draw();
  };
  if (!BF_ON) {
    BF_ON = true;
    api.on('build:progress', p => { if (BF) BF.progress = p.stage; const x = document.getElementById('prog'); if (x) x.textContent = p.stage; });
    api.on('build:done1', r => { if (BF) { BF.results[r.name] = r; } });
  }
  if (!BF) await scan(); else draw();
};
