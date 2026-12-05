'use strict';
// Filter and sort from the column headers of any list (instead of filter boxes above it).
// colFilters(table, key, spec): spec[i] for column i = { type: 'text'|'list'|'date'|'num', shortcuts: [{ label, test(v, row) }], sort: false }
// A cell's value: data-v on the <td>, else a <select>'s value, else its text. data-v for lists can hold several values split by '|'.
const CF = {};
const cfToday = () => new Date().toISOString().slice(0, 10);
const cfPlus = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const DATE_PRESETS = [
  ['over', 'Overdue / before today', v => v && v < cfToday()],
  ['week', 'Next 7 days', v => v && v >= cfToday() && v <= cfPlus(7)],
  ['month', 'This month', v => v && v.slice(0, 7) === cfToday().slice(0, 7)],
  ['next30', 'Next 30 days', v => v && v >= cfToday() && v <= cfPlus(30)],
  ['next90', 'Next 3 months', v => v && v >= cfToday() && v <= cfPlus(92)],
  ['last7', 'Last 7 days', v => v && v <= cfToday() && v >= cfPlus(-7)],
  ['last30', 'Last 30 days', v => v && v <= cfToday() && v >= cfPlus(-30)],
  ['none', 'No date', v => !v],
];
function cfISO(v) { v = String(v || '').trim(); if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); const m = v.match(/[A-Z][a-z]{2} \d{1,2}, \d{4}/); if (m) { const d = new Date(m[0] + ' 12:00'); if (!isNaN(d)) return d.toISOString().slice(0, 10); } return ''; }
function cfVal(td) {
  if (!td) return '';
  if (td.dataset.v != null) return td.dataset.v;
  const sel = td.querySelector('select'); if (sel) return sel.value;
  return td.innerText.trim();
}
function colFilters(table, key, spec) {
  if (!table) return;
  const st = CF[key] = CF[key] || { f: {}, sort: null };
  const ths = [...table.querySelectorAll('thead th')];
  const body = table.querySelector('tbody');
  const rows = () => [...body.querySelectorAll('tr')].filter(r => !r.querySelector('td.empty'));
  const active = i => { const f = st.f[i]; return f && ((f.text && f.text.trim()) || (f.vals && f.vals.length) || f.preset || f.from || f.to || f.sc != null); };
  const match = (tr) => {
    for (const [i, f] of Object.entries(st.f)) {
      if (!active(i)) continue;
      const sp = spec[i] || {}, td = tr.children[i], v = cfVal(td);
      if (sp.type === 'text') { if (!v.toLowerCase().includes(f.text.trim().toLowerCase())) return false; continue; }
      if (f.sc != null) { const sc = (sp.shortcuts || [])[f.sc]; if (sc && !sc.test(v, tr)) return false; continue; }
      if (sp.type === 'date') {
        const v0 = v; const vv = cfISO(v0); 
        if (f.preset) { const p = DATE_PRESETS.find(x => x[0] === f.preset); if (p && !p[2](vv)) return false; }
        if (f.from && !(vv && vv >= f.from)) return false;
        if (f.to && !(vv && vv <= f.to)) return false;
        continue;
      }
      if (false) {
        if (f.preset) { const p = DATE_PRESETS.find(x => x[0] === f.preset); if (p && !p[2](v.slice(0, 10))) return false; }
        if (f.from && !(v && v.slice(0, 10) >= f.from)) return false;
        if (f.to && !(v && v.slice(0, 10) <= f.to)) return false;
        continue;
      }
      if (f.vals && f.vals.length) { const vs = String(v).split('|').map(x => x.trim()).filter(Boolean); if (!f.vals.some(x => vs.includes(x) || (!vs.length && x === '(blank)'))) return false; }
    }
    return true;
  };
  const apply = () => {
    const R = rows();
    if (st.sort) {
      const { i, dir } = st.sort; const sp = spec[i] || {};
      const num = sp.type === 'num';
      R.sort((a, b) => { const x = (a.children[i] && a.children[i].dataset.s) || cfVal(a.children[i]), y = (b.children[i] && b.children[i].dataset.s) || cfVal(b.children[i]);
        if (sp.type === 'date' && !(a.children[i] && a.children[i].dataset.s)) { const dx = cfISO(x) || '9999', dy = cfISO(y) || '9999'; return dir * dx.localeCompare(dy); }
        const r = num ? (parseFloat(String(x).replace(/[$,]/g, '')) || 0) - (parseFloat(String(y).replace(/[$,]/g, '')) || 0) : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
        return dir * (r || 0); });
      R.forEach(r => body.appendChild(r));
    }
    let shown = 0; R.forEach(r => { const ok = match(r); r.style.display = ok ? '' : 'none'; if (ok) shown++; });
    ths.forEach((th, i) => { const b = th.querySelector('.cfb'); if (b) b.classList.toggle('on', !!active(i)); const s = th.querySelector('.cfs'); if (s) s.textContent = st.sort && st.sort.i === i ? (st.sort.dir > 0 ? '▲' : '▼') : ''; });
    let info = table.parentElement.querySelector('.cfinfo');
    const any = Object.keys(st.f).some(active);
    if (!info) { info = document.createElement('div'); info.className = 'cfinfo small muted'; table.parentElement.insertBefore(info, table); }
    info.innerHTML = any ? `Showing ${shown} of ${R.length} · <a href="#">Clear filters</a>` : '';
    const a = info.querySelector('a'); if (a) a.onclick = e => { e.preventDefault(); st.f = {}; apply(); };
    if (table._onFilter) table._onFilter(shown, R.length);
  };
  const open = (i, th) => {
    document.querySelectorAll('.cfpop').forEach(x => x.remove());
    const sp = spec[i] || {}; const f = st.f[i] = st.f[i] || {};
    const pop = document.createElement('div'); pop.className = 'cfpop';
    let html = `<div class="row" style="justify-content:space-between;margin-bottom:6px"><b>${esc(th.dataset.label)}</b><span><a href="#" data-sa>A→Z</a> · <a href="#" data-sd>Z→A</a></span></div>`;
    if (sp.type === 'text') html += `<input data-t placeholder="Type to filter" value="${esc(f.text || '')}" style="width:100%">`;
    else {
      if ((sp.shortcuts || []).length) html += `<div class="cfsc">${sp.shortcuts.map((s, k) => `<a href="#" data-sc="${k}" class="${f.sc === k ? 'on' : ''}">${esc(s.label)}</a>`).join('')}</div>`;
      if (sp.type === 'date') html += `<div class="cfsc">${DATE_PRESETS.filter(p => !sp.presets || sp.presets.includes(p[0])).map(p => `<a href="#" data-pr="${p[0]}" class="${f.preset === p[0] ? 'on' : ''}">${p[1]}</a>`).join('')}</div>
        <div class="row" style="gap:6px;margin-top:6px"><label class="f small">From<input type="date" data-fr value="${esc(f.from || '')}"></label><label class="f small">To<input type="date" data-to value="${esc(f.to || '')}"></label></div>`;
      else {
        const vals = [...new Set(rows().flatMap(r => String(cfVal(r.children[i])).split('|').map(x => x.trim()).filter(Boolean).concat(cfVal(r.children[i]) ? [] : ['(blank)'])))].sort((a, b) => sp.order ? sp.order.indexOf(a) - sp.order.indexOf(b) : a.localeCompare(b, undefined, { numeric: true }));
        html += `<input data-q placeholder="Search or type your own" style="width:100%;margin:4px 0">
          <div class="cfvals">${vals.map(v => `<label class="row small"><input type="checkbox" value="${esc(v)}" ${(f.vals || []).includes(v) ? 'checked' : ''}> ${esc(v)}</label>`).join('')}</div>`;
      }
    }
    html += `<div class="row" style="justify-content:space-between;margin-top:8px"><a href="#" data-clr>Clear</a><button class="btn sm primary" data-ok>Done</button></div>`;
    pop.innerHTML = html;
    document.body.appendChild(pop);
    const r = th.getBoundingClientRect(); pop.style.top = (r.bottom + 4) + 'px'; pop.style.left = Math.min(r.left, window.innerWidth - 300) + 'px';
    const close = () => pop.remove();
    pop.querySelector('[data-ok]').onclick = close;
    pop.querySelector('[data-clr]').onclick = e => { e.preventDefault(); st.f[i] = {}; apply(); close(); };
    pop.querySelector('[data-sa]').onclick = e => { e.preventDefault(); st.sort = { i, dir: 1 }; apply(); close(); };
    pop.querySelector('[data-sd]').onclick = e => { e.preventDefault(); st.sort = { i, dir: -1 }; apply(); close(); };
    const t = pop.querySelector('[data-t]'); if (t) { t.focus(); t.oninput = () => { f.text = t.value; apply(); }; t.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') close(); }; }
    pop.querySelectorAll('[data-sc]').forEach(a => a.onclick = e => { e.preventDefault(); const k = Number(a.dataset.sc); f.sc = f.sc === k ? null : k; f.vals = []; f.preset = null; pop.querySelectorAll('[data-sc]').forEach(x => x.classList.toggle('on', Number(x.dataset.sc) === f.sc)); pop.querySelectorAll('input[type=checkbox]').forEach(c => c.checked = false); apply(); });
    pop.querySelectorAll('[data-pr]').forEach(a => a.onclick = e => { e.preventDefault(); f.preset = f.preset === a.dataset.pr ? null : a.dataset.pr; f.sc = null; pop.querySelectorAll('[data-pr]').forEach(x => x.classList.toggle('on', x.dataset.pr === f.preset)); apply(); });
    const fr = pop.querySelector('[data-fr]'), to = pop.querySelector('[data-to]');
    if (fr) fr.onchange = () => { f.from = fr.value; apply(); }; if (to) to.onchange = () => { f.to = to.value; apply(); };
    const q = pop.querySelector('[data-q]');
    if (q) { q.focus(); q.oninput = () => { const s = q.value.toLowerCase(); pop.querySelectorAll('.cfvals label').forEach(l => l.style.display = l.innerText.toLowerCase().includes(s) ? '' : 'none'); };
      q.onkeydown = e => { if (e.key === 'Enter' && q.value.trim()) { st.f[i] = { text: q.value.trim() }; spec[i] = { ...sp, type: sp.type }; const v = q.value.trim().toLowerCase(); f.vals = [...new Set(rows().flatMap(r => String(cfVal(r.children[i])).split('|').map(x => x.trim())).filter(x => x.toLowerCase().includes(v)))]; st.f[i] = f; apply(); close(); } }; }
    pop.querySelectorAll('.cfvals input').forEach(c => c.onchange = () => { f.vals = [...pop.querySelectorAll('.cfvals input:checked')].map(x => x.value); f.sc = null; apply(); });
    setTimeout(() => { const outside = e => { if (!pop.contains(e.target) && !th.contains(e.target)) { close(); document.removeEventListener('mousedown', outside); } }; document.addEventListener('mousedown', outside); }, 0);
  };
  ths.forEach((th, i) => {
    const sp = spec[i]; if (!sp) return;
    th.dataset.label = th.innerText.trim();
    th.classList.add('cfh');
    th.innerHTML = `<span class="cfl">${esc(th.dataset.label)}</span><span class="cfs"></span><button class="cfb" title="Filter and sort">▾</button>`;
    th.querySelector('.cfb').onclick = e => { e.stopPropagation(); open(i, th); };
    th.querySelector('.cfl').onclick = () => { st.sort = st.sort && st.sort.i === i ? { i, dir: -st.sort.dir } : { i, dir: 1 }; apply(); };
  });
  apply();
  return { apply, state: st };
}
const STAGE_SHORTCUTS = done => [{ label: 'Not filed yet', test: v => !done.includes(v) }, { label: 'Filed / sent', test: v => done.includes(v) }];

// the other lists: filters inferred from the column names
const CF_ROUTES = ['clients', 'corps', 'hst', 'payroll', 'invoices', 'payments', 'deadlines', 'todo', 'outreach'];
function autoColFilters(holder, route) {
  if (!CF_ROUTES.includes(route)) return;
  const table = [...holder.querySelectorAll('table.t')].find(t => t.querySelector('thead th') && !t.querySelector('th.cfh') && t.querySelector('tbody tr td:not(.empty)'));
  if (!table) return;
  const heads = [...table.querySelectorAll('thead th')].map(th => th.innerText.trim());
  const spec = heads.map((h, i) => {
    if (!h) return null;
    if (/due|date|received|submitted|year-end|period|done|sent/i.test(h)) return { type: 'date' };
    if (/stage/i.test(h)) return { type: 'list', shortcuts: STAGE_SHORTCUTS(['Filed', 'Package sent']) };
    if (/status|type|kind|freq|item|for$|gst|payroll|t2/i.test(h)) return { type: 'list' };
    if (/amount|total|fee|owing|paid/i.test(h)) return { type: 'num' };
    return i === 0 || /client|name|corporation|from|owner|contact|notes|bn|email/i.test(h) ? { type: 'text' } : { type: 'list' };
  });
  colFilters(table, route, spec);
}
