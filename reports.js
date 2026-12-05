'use strict';
/* AoA Books - reports */
const REPORTS = [
  ['pl', 'Profit & loss'], ['bs', 'Balance sheet'], ['tb', 'Trial balance'], ['gl', 'General ledger'], ['journal', 'Journal'],
  ['hst', 'GST/HST return'], ['gifi', 'GIFI / TaxCycle'], ['personal', 'Possibly personal'], ['txlist', 'Transaction list'],
  ['recon', 'Reconciliation reports'], ['audit', 'Audit trail']
];
const POINT_IN_TIME = ['bs', 'tb'];

function presets(base) {
  const f = fy(base), pf = fy(addDays(f.start, -1));
  const t = today();
  const mStart = t.slice(0, 8) + '01';
  const lmStart = addMonths(mStart, -1);
  const qs = [];
  for (let i = 0; i < 4; i++) { const s = addMonths(f.start, i * 3); qs.push([`fyq${i + 1}`, `FY Q${i + 1} (${s} to ${addDays(addMonths(s, 3), -1)})`, s, addDays(addMonths(s, 3), -1)]); }
  return [['fy', `This fiscal year (${f.start} to ${f.end})`, f.start, f.end], ['pfy', `Last fiscal year (${pf.start} to ${pf.end})`, pf.start, pf.end], ...qs,
    ['m', 'This month', mStart, addDays(addMonths(mStart, 1), -1)], ['lm', 'Last month', lmStart, addDays(mStart, -1)], ['ytd', 'Fiscal year to date', f.start, t > f.end ? f.end : t], ['custom', 'Custom', '', '']];
}

SCREENS.reports = async (el, p) => {
  const rep = p.report || 'pl';
  const base = workDate();
  const f = fy(base);
  const from = p.from || f.start, to = p.to || f.end;
  const pre = presets(base);
  const curPreset = (pre.find(x => x[2] === from && x[3] === to) || ['custom'])[0];
  el.innerHTML = `<div class="layout2">
    <div class="replist card" style="padding:8px">${REPORTS.map(([k, l]) => `<a data-k="${k}" class="${k === rep ? 'on' : ''}">${l}</a>`).join('')}</div>
    <div><div class="card row" id="params">
      ${rep === 'recon' || rep === 'audit' ? '' : `<label class="f">Period<select name="preset">${pre.map(x => `<option value="${x[0]}" ${x[0] === curPreset ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>
      ${POINT_IN_TIME.includes(rep) ? '' : `<label class="f">From<input type="date" name="from" value="${from}"></label>`}<label class="f">${POINT_IN_TIME.includes(rep) ? 'As of' : 'To'}<input type="date" name="to" value="${to}"></label>`}
      ${rep === 'pl' ? `<label class="f">Compare<select name="cmp"><option value="">No comparison</option><option value="py" ${p.cmp === 'py' ? 'selected' : ''}>Same period last year</option><option value="pp" ${p.cmp === 'pp' ? 'selected' : ''}>Previous period</option></select></label>` : ''}
      ${rep === 'bs' ? `<label class="f">Compare<select name="cmp"><option value="">No comparison</option><option value="py" ${p.cmp === 'py' ? 'selected' : ''}>One year earlier</option></select></label>` : ''}
      ${rep === 'gl' ? `<label class="f">Accounts<div data-acctpick></div></label>` : ''}
      <span style="flex:1"></span>
      <div class="row" style="margin-top:18px"><button class="btn" id="xl">Excel</button><button class="btn" id="pdf">PDF</button><button class="btn" id="pr">Print</button></div>
    </div><div id="out"><div class="empty">Running…</div></div></div></div>`;
  const params = () => {
    const g = n => $(`[name=${n}]`, el);
    const o = { report: rep, from: g('from') ? g('from').value : from, to: g('to') ? g('to').value : to };
    if (POINT_IN_TIME.includes(rep)) o.from = fy(o.to).start;
    if (g('cmp')) o.cmp = g('cmp').value;
    if (el.querySelector('[data-acctpick]')) o.accounts = ACCT_SEL.slice();
    if (p.recon) o.recon = p.recon;
    return o;
  };
  $$('.replist a', el).forEach(a => a.onclick = () => go('reports', { report: a.dataset.k, from, to }));
  if ($('[name=preset]', el)) $('[name=preset]', el).onchange = e => { const x = pre.find(z => z[0] === e.target.value); if (x && x[2]) go('reports', { ...params(), from: x[2], to: x[3] }); };
  $$('#params input,#params select:not([name=preset])', el).forEach(i => i.onchange = () => go('reports', params()));
  ACCT_SEL = (p.accounts || []).slice();
  { const holder = el.querySelector('[data-acctpick]'); if (holder) acctPicker(holder, ACCT_SEL, ids => { ACCT_SEL = ids; go('reports', params()); }); }
  const model = await BUILD[rep](params());
  const out = $('#out', el);
  out.innerHTML = renderReport(model);
  wireReport(out, model);
  const title = `${S.settings.name} - ${model.title}${model.period ? ' - ' + model.period.replace(/[^\w\- ]+/g, ' ') : ''}`.replace(/\s+/g, ' ').trim();
  $('#xl', el).onclick = () => run(() => api.call('export:xlsx', { title, sheets: [toSheet(model)] }));
  $('#pdf', el).onclick = () => run(() => api.call('export:pdf', { title, html: printHtml(model), landscape: model.landscape }));
  $('#pr', el).onclick = () => run(() => api.call('print', { html: printHtml(model), landscape: model.landscape }));
};

// ---------- model helpers ----------
const N = (v, drill) => ({ n: v, drill });
function rowsHtml(model) {
  return model.rows.map(r => `<tr class="${r.cls || ''}">${r.cells.map((c, i) => {
    if (c && typeof c === 'object' && 'n' in c) return `<td class="n ${c.drill ? 'dr' : ''}" ${c.drill ? `data-drill='${esc(JSON.stringify(c.drill))}'` : ''}>${c.n === null || c.n === undefined ? '' : (model.plain ? fmt(c.n) : fmtP(c.n))}</td>`;
    if (c && typeof c === 'object' && 'txt' in c) return `<td class="${c.drill ? 'dr' : ''}" ${c.drill ? `data-drill='${esc(JSON.stringify(c.drill))}'` : ''} ${c.span ? `colspan="${c.span}"` : ''}>${esc(c.txt)}</td>`;
    return `<td ${i === 0 && r.span ? `colspan="${r.span}"` : ''}>${esc(c ?? '')}</td>`;
  }).join('')}</tr>`).join('');
}
function renderReport(model) {
  if (model.html) return model.html;
  return `<div class="rep"><div class="rh"><div class="c">${esc(S.settings.name)}</div><div class="ti">${esc(model.title)}</div><div class="p">${esc(model.period || '')}</div></div>
    ${model.pre || ''}
    <table><thead><tr>${model.cols.map((c, i) => `<th style="${i === 0 || c.l ? 'text-align:left' : ''}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${rowsHtml(model)}</tbody></table>
    ${model.post || ''}</div>`;
}
function wireReport(out, model) {
  $$('[data-drill]', out).forEach(td => td.onclick = () => {
    const d = JSON.parse(td.dataset.drill);
    if (d.txn) return openTxn(d.txn, () => go(S.route, S.params));
    if (d.report) return go('reports', d);
  });
  if (model.wire) model.wire(out);
}
function toSheet(model) {
  const rows = [[S.settings.name], [model.title], [model.period || ''], [], model.cols.map(c => c.t)];
  for (const r of model.rows) rows.push(r.cells.map(c => c && typeof c === 'object' ? ('n' in c ? (c.n === null || c.n === undefined ? '' : c.n / 100) : c.txt) : (c ?? '')));
  if (model.sheetExtra) rows.push([], ...model.sheetExtra);
  return { name: model.title.slice(0, 31), rows, widths: model.cols.map((c, i) => c.w || (i === 0 ? 40 : 14)) };
}
function printHtml(model) {
  const css = `body{font-family:"Segoe UI",Arial,sans-serif;font-size:10.5px;color:#00030D;margin:0}
    .hd{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #0E285D;padding-bottom:8px;margin-bottom:12px}
    .hd img{height:34px}.hd .f{font-size:10px;color:#0E285D;text-align:right}
    .rh{text-align:center;margin-bottom:10px}.rh .c{font-weight:700;font-size:14px;color:#0E285D}.rh .ti{font-size:13px;font-weight:600}.rh .p{color:#555}
    table{width:100%;border-collapse:collapse}td,th{padding:2.5px 6px}th{text-align:right;border-bottom:1.5px solid #0E285D;color:#0E285D}th:first-child{text-align:left}
    td.n{text-align:right;white-space:nowrap}tr.h td{font-weight:700;color:#0E285D;padding-top:8px}tr.st td{font-weight:700;border-top:1px solid #9fb3d9}
    tr.gt td{font-weight:800;border-top:1px solid #0E285D;border-bottom:3px double #0E285D}tr.ind td:first-child{padding-left:16px}tr.ind2 td:first-child{padding-left:30px}tr.sub td{color:#666}
    .foot{margin-top:14px;color:#777;font-size:9px;display:flex;justify-content:space-between}.tag{font-size:9px}.btn,button{display:none}
    tr{page-break-inside:avoid}thead{display:table-header-group}`;
  const body = model.printHtml || renderReport(model).replace(/^<div class="rep">/, '<div>');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
    <div class="hd">${S.info.logoDark ? `<img src="${S.info.logoDark}">` : '<b>AoA Accounting &amp; Financial Services</b>'}<div class="f"><b>AoA Accounting &amp; Financial Services</b><br>Rely on us, we rely on experience.</div></div>
    ${body}<div class="foot"><span>Prepared with AoA Books · ${new Date().toLocaleString()}</span><span>${esc(S.settings.bookkeeper ? 'Prepared by ' + S.settings.bookkeeper : '')}</span></div></body></html>`;
}
const periodTxt = (a, b) => `${niceDate(a)} to ${niceDate(b)}`;

// ---------- builders ----------
const BUILD = {};
const PCT = (c, p) => !p ? '' : (((c - p) / Math.abs(p)) * 100).toFixed(1) + '%';
BUILD.pl = async ({ from, to, cmp }) => {
  const cur = await db('profitAndLoss', from, to);
  let prev = null, pf, pt;
  if (cmp === 'py') { pf = addMonths(from, -12); pt = addMonths(to, -12); }
  if (cmp === 'pp') { const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1; pt = addDays(from, -1); pf = addDays(pt, -(days - 1)); }
  if (pf) prev = await db('profitAndLoss', pf, pt);
  const cols = [{ t: '' }, { t: prev ? `${from} to ${to}` : 'Amount' }].concat(prev ? [{ t: `${pf} to ${pt}` }, { t: 'Change $' }, { t: 'Change %' }] : []);
  const rows = [];
  const dr = (id, f, t) => ({ report: 'gl', accounts: [id], from: f, to: t });
  const sec = (title, key, totalLabel, totalKey) => {
    const ids = [...new Map([...cur[key], ...(prev ? prev[key] : [])].map(r => [r.id, r])).values()];
    if (!ids.length && !(cur[totalKey] || (prev && prev[totalKey]))) return;
    rows.push({ cls: 'h', cells: [title, '', ...(prev ? ['', '', ''] : [])] });
    for (const a of ids) {
      const c = (cur[key].find(x => x.id === a.id) || {}).amount || 0, pv = prev ? ((prev[key].find(x => x.id === a.id) || {}).amount || 0) : 0;
      rows.push({ cls: 'ind', cells: [a.name, N(c, dr(a.id, from, to)), ...(prev ? [N(pv, dr(a.id, pf, pt)), N(c - pv), PCT(c, pv)] : [])] });
    }
    rows.push({ cls: 'st', cells: [totalLabel, N(cur[totalKey]), ...(prev ? [N(prev[totalKey]), N(cur[totalKey] - prev[totalKey]), PCT(cur[totalKey], prev[totalKey])] : [])] });
  };
  const tot = (label, k, cls = 'st') => rows.push({ cls, cells: [label, N(cur[k]), ...(prev ? [N(prev[k]), N(cur[k] - prev[k]), PCT(cur[k], prev[k])] : [])] });
  sec('Revenue', 'revenue', 'Total revenue', 'totalRevenue');
  sec('Cost of sales', 'cogs', 'Total cost of sales', 'totalCogs');
  tot('Gross profit', 'grossProfit');
  sec('Operating expenses', 'expenses', 'Total operating expenses', 'totalExpenses');
  tot('Net income before income taxes', 'netBeforeTax');
  if (cur.tax.length || (prev && prev.tax.length)) sec('Income taxes', 'tax', 'Total income taxes', 'totalTax');
  tot('Net income', 'netIncome', 'gt');
  return { title: 'Profit and loss', period: periodTxt(from, to), cols, rows };
};
BUILD.bs = async ({ to, cmp }) => {
  const cur = await db('balanceSheet', to);
  const pto = cmp === 'py' ? addMonths(to, -12) : null;
  const prev = pto ? await db('balanceSheet', pto) : null;
  const cols = [{ t: '' }, { t: niceDate(to) }].concat(prev ? [{ t: niceDate(pto) }, { t: 'Change $' }] : []);
  const rows = [];
  const line = (r, key, cls = 'ind2') => {
    const pv = prev ? (prev[key].find(x => (x.id && x.id === r.id && !x.kind) || (x.kind && x.kind === r.kind)) || {}).amount || 0 : null;
    const drill = r.kind === 'ni' ? { report: 'pl', from: cur.fy.start, to } : r.id ? { report: 'gl', accounts: [r.id], from: cur.fy.start, to } : null;
    rows.push({ cls, cells: [r.name, N(r.amount, drill), ...(prev ? [N(pv), N((r.amount || 0) - (pv || 0))] : [])] });
  };
  const group = (title, key, totalKey, label) => {
    const list = [...cur[key]];
    if (prev) for (const r of prev[key]) if (!list.find(x => (x.id === r.id && !x.kind && !r.kind) || (x.kind && x.kind === r.kind))) list.push({ ...r, amount: 0 });
    if (!list.length) return;
    rows.push({ cls: 'h ind', cells: [title, '', ...(prev ? ['', ''] : [])] });
    for (const r of list) line(r, key);
    rows.push({ cls: 'st ind', cells: [label, N(cur[totalKey]), ...(prev ? [N(prev[totalKey]), N(cur[totalKey] - prev[totalKey])] : [])] });
  };
  rows.push({ cls: 'h', cells: ['ASSETS', '', ...(prev ? ['', ''] : [])] });
  group('Current assets', 'currentAssets', 'totalCurrentAssets', 'Total current assets');
  group('Fixed assets', 'fixedAssets', 'totalFixed', 'Total fixed assets');
  group('Other assets', 'otherAssets', 'totalOther', 'Total other assets');
  rows.push({ cls: 'gt', cells: ['TOTAL ASSETS', N(cur.totalAssets), ...(prev ? [N(prev.totalAssets), N(cur.totalAssets - prev.totalAssets)] : [])] });
  rows.push({ cls: 'h', cells: ['LIABILITIES AND EQUITY', '', ...(prev ? ['', ''] : [])] });
  group('Current liabilities', 'currentLiab', 'totalCurrentLiab', 'Total current liabilities');
  group('Long-term liabilities', 'longLiab', 'totalLongLiab', 'Total long-term liabilities');
  rows.push({ cls: 'st', cells: ['Total liabilities', N(cur.totalLiab), ...(prev ? [N(prev.totalLiab), N(cur.totalLiab - prev.totalLiab)] : [])] });
  group('Shareholders\' equity', 'equity', 'totalEquity', 'Total equity');
  rows.push({ cls: 'gt', cells: ['TOTAL LIABILITIES AND EQUITY', N(cur.totalLiab + cur.totalEquity), ...(prev ? [N(prev.totalLiab + prev.totalEquity), N(cur.totalLiab + cur.totalEquity - prev.totalLiab - prev.totalEquity)] : [])] });
  const post = cur.difference ? `<p class="tag err">Out of balance by ${fmt(cur.difference)}</p>` : '';
  return { title: 'Balance sheet', period: `As of ${niceDate(to)}`, cols, rows, post };
};
BUILD.tb = async ({ to }) => {
  const tb = await db('trialBalance', to);
  const rows = tb.rows.map(r => ({ cells: [r.name + (r.gifi ? `  (${r.gifi})` : ''), N(r.amount > 0 ? r.amount : null, { report: 'gl', accounts: [r.id], from: tb.fy.start, to }), N(r.amount < 0 ? -r.amount : null, { report: 'gl', accounts: [r.id], from: tb.fy.start, to })] }));
  rows.push({ cls: 'gt', cells: ['Total', N(tb.debit), N(tb.credit)] });
  return { title: 'Trial balance', period: `As of ${niceDate(to)} (income and expenses from ${niceDate(tb.fy.start)})`, cols: [{ t: 'Account' }, { t: 'Debit' }, { t: 'Credit' }], rows, plain: true,
    post: tb.debit !== tb.credit ? '<p class="tag err">Debits and credits do not agree</p>' : '<p class="muted small">Retained earnings includes all prior years\' net income. Click an amount to see its transactions.</p>' };
};
BUILD.gl = async ({ from, to, accounts }) => {
  const gl = await db('generalLedger', from, to, accounts && accounts.length ? accounts : null);
  const rows = [];
  for (const a of gl.accounts) {
    rows.push({ cls: 'h', cells: [{ txt: a.name, span: 1 }, '', '', '', '', '', '', '', ''] });
    rows.push({ cls: 'sub', cells: ['', '', '', 'Opening balance', '', '', '', '', N(a.open)] });
    for (const r of a.rows) rows.push({ cells: [r.date, r.type, r.ref || '', { txt: r.payee || '', drill: { txn: r.txn_id } }, r.memo || '', r.split || '', N(r.amount > 0 ? r.amount : null, { txn: r.txn_id }), N(r.amount < 0 ? -r.amount : null, { txn: r.txn_id }), N(r.balance)] });
    rows.push({ cls: 'st', cells: [`Total ${a.name}`, '', '', '', '', '', N(a.debits), N(a.credits), N(a.close)] });
  }
  if (!gl.accounts.length) rows.push({ cells: ['No activity in this period.', '', '', '', '', '', '', '', ''] });
  return { title: 'General ledger', period: periodTxt(from, to), landscape: true, plain: true, rows,
    cols: [{ t: 'Date', w: 11 }, { t: 'Type', l: 1, w: 12 }, { t: 'Ref', l: 1, w: 8 }, { t: 'Payee', l: 1, w: 30 }, { t: 'Memo', l: 1, w: 28 }, { t: 'Split', l: 1, w: 28 }, { t: 'Debit' }, { t: 'Credit' }, { t: 'Balance' }] };
};
BUILD.journal = async ({ from, to }) => {
  const j = await db('journal', from, to);
  const rows = [];
  let dr = 0, cr = 0;
  for (const t of j.txns) {
    t.lines.forEach((l, i) => {
      dr += l.amount > 0 ? l.amount : 0; cr += l.amount < 0 ? -l.amount : 0;
      rows.push({ cls: i === 0 ? '' : 'sub', cells: [i === 0 ? t.date : '', i === 0 ? t.type : '', i === 0 ? (t.ref || '') : '', i === 0 ? { txt: t.payee || t.memo || '', drill: { txn: t.id } } : (l.memo || ''), l.account, l.tax_code || '', N(l.amount > 0 ? l.amount : null), N(l.amount < 0 ? -l.amount : null)] });
    });
  }
  rows.push({ cls: 'gt', cells: ['Total', '', '', '', '', '', N(dr), N(cr)] });
  return { title: 'Journal', period: periodTxt(from, to), landscape: true, plain: true, rows,
    cols: [{ t: 'Date', w: 11 }, { t: 'Type', l: 1, w: 12 }, { t: 'Ref', l: 1 }, { t: 'Payee / memo', l: 1, w: 34 }, { t: 'Account', l: 1, w: 34 }, { t: 'HST', l: 1, w: 6 }, { t: 'Debit' }, { t: 'Credit' }] };
};
BUILD.hst = async ({ from, to }) => {
  const h = await db('hstReport', from, to);
  const f = fy(from);
  const periods = await db('hstPeriods', f.start);
  const per = [];
  for (const p of periods) per.push({ ...p, r: await db('hstReport', p.start, p.end) });
  const rows = [
    { cls: 'h', cells: ['GST/HST return - Regular method', ''] },
    { cls: 'ind', cells: ['Line 101  Sales and other revenue (taxable and zero-rated, before tax)', N(h.line101)] },
    { cls: 'ind', cells: ['Line 103  GST/HST collected or collectible', N(h.line103)] },
    { cls: 'ind', cells: ['Line 106  Input tax credits (ITCs)', N(h.line106)] },
    { cls: 'gt', cells: [h.line109 >= 0 ? 'Line 109  Net tax - payable' : 'Line 109  Net tax - refund claimed', N(h.line109)] },
    { cls: 'h', cells: ['HST account continuity', ''] },
    { cls: 'ind', cells: ['Balance at start (receivable + / payable -)', N(h.opening)] },
    { cls: 'ind', cells: ['GST/HST collected (credit)', N(-h.line103)] },
    { cls: 'ind', cells: ['Input tax credits (debit)', N(h.line106)] },
    { cls: 'ind', cells: ['Payments to / refunds from CRA and other entries', N(h.paymentsRefunds)] },
    { cls: 'st', cells: ['Balance at end (receivable + / payable -)', N(h.closing)] }
  ];
  const byCode = `<h3 style="margin-top:18px">By HST code</h3><table><thead><tr><th style="text-align:left">Code</th><th>Sales (before tax)</th><th>Purchases & expenses (net)</th><th>Collected</th><th>ITCs</th></tr></thead><tbody>
    ${h.byCode.map(c => `<tr><td>${esc(c.code)}</td><td class="n">${fmtP(c.sales)}</td><td class="n">${fmtP(c.purchases)}</td><td class="n">${fmtP(c.collected)}</td><td class="n">${fmtP(c.itc)}</td></tr>`).join('')}</tbody></table>
    <h3 style="margin-top:18px">Filing periods - fiscal year ${f.start} to ${f.end}</h3><table><thead><tr><th style="text-align:left">Period</th><th>Line 101</th><th>Line 103</th><th>Line 106</th><th>Line 109</th></tr></thead><tbody>
    ${per.map(p => `<tr><td><a class="btn link" data-per="${p.start}|${p.end}">${p.start} to ${p.end}</a></td><td class="n">${fmtP(p.r.line101)}</td><td class="n">${fmtP(p.r.line103)}</td><td class="n">${fmtP(p.r.line106)}</td><td class="n">${fmtP(p.r.line109)}</td></tr>`).join('')}
    <tr class="gt"><td>Year</td><td class="n">${fmtP(per.reduce((s, p) => s + p.r.line101, 0))}</td><td class="n">${fmtP(per.reduce((s, p) => s + p.r.line103, 0))}</td><td class="n">${fmtP(per.reduce((s, p) => s + p.r.line106, 0))}</td><td class="n">${fmtP(per.reduce((s, p) => s + p.r.line109, 0))}</td></tr></tbody></table>
    <p class="muted small">Meals use H13M (50% ITC). Exempt, zero-rated and NC (no HST) lines claim nothing. Compare line 101 and 109 with the returns filed for each period.</p>`;
  return { title: 'GST/HST return', period: periodTxt(from, to), cols: [{ t: '' }, { t: 'Amount' }], rows, plain: true, post: byCode,
    sheetExtra: [['By HST code'], ['Code', 'Sales', 'Purchases', 'Collected', 'ITCs'], ...h.byCode.map(c => [c.code, c.sales / 100, c.purchases / 100, c.collected / 100, c.itc / 100]), [], ['Period', 'Line 101', 'Line 103', 'Line 106', 'Line 109'], ...per.map(p => [`${p.start} to ${p.end}`, p.r.line101 / 100, p.r.line103 / 100, p.r.line106 / 100, p.r.line109 / 100])],
    wire: out => $$('[data-per]', out).forEach(a => a.onclick = () => { const [s, e] = a.dataset.per.split('|'); go('reports', { report: 'hst', from: s, to: e }); }) };
};
BUILD.gifi = async ({ from }) => {
  const f = fy(from);
  const g = await db('gifi', f.start);
  const pg = await db('gifi', addMonths(f.start, -12));
  const SEC = { CA: 'Current assets', FA: 'Fixed assets', LA: 'Long-term assets', CL: 'Current liabilities', LL: 'Long-term liabilities', EQ: 'Equity' };
  const rows = [];
  let lastSec = null;
  const shown = g.rows.filter(r => r.amount || (pg.map[r.code] || 0) || r.sec === 'T' || ['3660', '3680', '3700', '3849', '8300', '8500'].includes(r.code));
  for (const r of shown) {
    if (r.code === '1000') rows.push({ cls: 'h', cells: ['SCHEDULE 100 - BALANCE SHEET', '', '', ''] });
    if (r.code === '8000') rows.push({ cls: 'h', cells: ['SCHEDULE 125 - INCOME STATEMENT', '', '', ''] });
    if (r.sec !== 'T' && SEC[r.sec] && r.sec !== lastSec) { rows.push({ cls: 'sub', cells: [SEC[r.sec], '', '', ''] }); lastSec = r.sec; }
    const drill = r.sec !== 'T' && !['3660', '3680', '3700', '3849', '8300', '8500'].includes(r.code) ? { report: 'gl', accounts: S.accounts.filter(a => a.gifi === r.code || (r.code === '1066' || r.code === '2680') && a.type === 'HST Control' || (r.code === '1300' || r.code === '2780') && a.type === 'Shareholder Loan').map(a => a.id), from: f.start, to: f.end } : null;
    rows.push({ cls: r.sec === 'T' ? 'st' : 'ind', cells: [r.code, r.desc, N(Math.round(r.amount / 100) * 100, drill), N(Math.round((pg.map[r.code] || 0) / 100) * 100)] });
  }
  const c = g.checks;
  const pre = `<div class="row" style="margin-bottom:10px"><span class="tag ${c.balance ? 'err' : 'rule'}">Balance sheet ${c.balance ? 'out by ' + fmt(c.balance) : 'balances (2599 = 3640)'}</span>
    <span class="tag ${c.niDiff ? 'err' : 'rule'}">${c.niDiff ? 'Net income differs from P&L by ' + fmt(c.niDiff) : 'Net income agrees to the P&L'}</span>
    ${c.missing.length ? `<span class="tag err">No GIFI code: ${esc(c.missing.map(m => m.name).join(', '))}</span>` : '<span class="tag rule">Every account with a balance has a GIFI code</span>'}
    <span style="flex:1"></span><button class="btn primary" id="tc">Save TaxCycle GIFI file (.csv)</button></div>`;
  return { title: 'GIFI - Schedules 100 and 125', period: `Fiscal year ${periodTxt(f.start, f.end)} (whole dollars, contra items and deficits negative)`, cols: [{ t: 'GIFI' }, { t: 'Description', l: 1, w: 50 }, { t: 'Current year' }, { t: 'Prior year' }], rows, pre,
    post: '<p class="muted small">TaxCycle: Data › Import GIFI › Import GIFI data file, then check S100 and S125 against this report. First time only, compare with TaxCycle\'s sample (TaxCycle\\Samples\\Sample QuickBooks GIFI Export.csv).</p>',
    wire: out => { const b = $('#tc', out); if (b) b.onclick = () => run(async () => { const fpath = await api.call('export:taxcycle', f.start); if (fpath) toast('Saved ' + fpath); }); } };
};
BUILD.personal = async ({ from, to }) => {
  const list = await db('possiblyPersonal', from, to);
  const rows = list.map(r => ({ cells: [r.date, r.account, { txt: r.description, drill: r.txn_id ? { txn: r.txn_id } : null }, r.booked, r.keyword, N(-r.amount)] }));
  rows.push({ cls: 'gt', cells: ['Total', '', '', '', '', N(list.reduce((s, r) => s + -r.amount, 0))] });
  return { title: 'Possibly personal - confirm with the client', period: periodTxt(from, to), plain: true, rows, landscape: true,
    cols: [{ t: 'Date', w: 11 }, { t: 'Paid from', l: 1, w: 24 }, { t: 'Description', l: 1, w: 40 }, { t: 'Booked to', l: 1, w: 28 }, { t: 'Matched keyword', l: 1, w: 18 }, { t: 'Amount' }],
    post: '<p class="muted small">These were booked as business with HST claimed (AoA policy). Reclassify only what the client confirms is personal: open the line and set Business % to 0 - the amount moves to the Shareholder Loan and the ITC is reversed.</p>' };
};
BUILD.txlist = async ({ from, to }) => {
  const list = (await db('searchTxns', { from, to, limit: 100000 })).reverse();
  return { title: 'Transaction list by date', period: periodTxt(from, to), plain: true, landscape: true,
    cols: [{ t: 'Date', w: 11 }, { t: 'Type', l: 1 }, { t: 'Ref', l: 1 }, { t: 'Payee', l: 1, w: 30 }, { t: 'Memo', l: 1, w: 30 }, { t: 'Accounts', l: 1, w: 40 }, { t: 'Amount' }],
    rows: list.map(t => ({ cells: [t.date, t.type, t.ref || '', { txt: t.payee || '', drill: { txn: t.id } }, t.memo || '', t.accounts || '', N(t.total, { txn: t.id })] })) };
};
BUILD.recon = async ({ recon }) => {
  if (!recon) {
    const accts = S.accounts.filter(a => ['Bank', 'Credit Card'].includes(a.type));
    let html = '<div class="rep"><h2>Reconciliation reports</h2>';
    for (const a of accts) {
      const d = await db('reconData', a.id, '9999-12-31');
      if (!d.history.length) continue;
      html += `<h3>${esc(a.name)}</h3><table class="t">${d.history.map(h => `<tr><td>${h.stmt_date}</td><td class="n">${fmt(h.stmt_balance)}</td><td><button class="btn sm" data-r="${h.id}">View</button></td></tr>`).join('')}</table>`;
    }
    html += '</div>';
    return { title: 'Reconciliation reports', cols: [], rows: [], html, wire: out => $$('[data-r]', out).forEach(b => b.onclick = () => go('reports', { report: 'recon', recon: Number(b.dataset.r) })) };
  }
  const r = await db('reconReport', recon);
  const liab = !DEBIT_TYPES.includes(r.type); const sg = liab ? -1 : 1;
  const rows = [{ cls: 'h', cells: ['Summary', '', '', '', ''] },
    { cls: 'ind', cells: ['Beginning balance', '', '', '', N(sg * r.begin_balance)] },
    { cls: 'ind', cells: ['Cleared transactions', '', '', '', N(sg * r.cleared.reduce((s, x) => s + x.amount, 0))] },
    { cls: 'st', cells: ['Statement ending balance', '', '', '', N(r.stmt_balance)] },
    { cls: 'ind', cells: ['Uncleared transactions to this date', '', '', '', N(sg * r.outstanding.reduce((s, x) => s + x.amount, 0))] },
    { cls: 'gt', cells: [`Book balance at ${r.stmt_date}`, '', '', '', N(sg * r.book_balance)] },
    { cls: 'h', cells: ['Cleared', '', '', '', ''] },
    ...r.cleared.map(x => ({ cls: 'ind', cells: [x.date, x.type, x.ref || '', x.payee || x.memo || '', N(sg * x.amount)] })),
    { cls: 'h', cells: ['Uncleared (outstanding)', '', '', '', ''] },
    ...r.outstanding.map(x => ({ cls: 'ind', cells: [x.date, x.type, x.ref || '', x.payee || x.memo || '', N(sg * x.amount)] }))];
  return { title: `Reconciliation - ${r.account}`, period: `Statement ending ${niceDate(r.stmt_date)} · reconciled ${new Date(r.done_at).toLocaleString()} by ${r.by}`, plain: true, rows,
    cols: [{ t: 'Date', w: 12 }, { t: 'Type', l: 1 }, { t: 'Ref', l: 1 }, { t: 'Payee', l: 1, w: 36 }, { t: 'Amount' }] };
};
BUILD.audit = async () => {
  const a = await db('auditLog', 5000);
  return { title: 'Audit trail', period: 'Most recent first', plain: true, landscape: true, cols: [{ t: 'When', w: 20 }, { t: 'Who', l: 1, w: 22 }, { t: 'Action', l: 1, w: 16 }, { t: 'Detail', l: 1, w: 90 }],
    rows: a.map(x => ({ cells: [new Date(x.at).toLocaleString(), x.by, x.action, x.detail] })) };
};

// ---------- account picker: a dropdown with search, groups by type and tick boxes (several accounts at once) ----------
let ACCT_SEL = [];
function acctPicker(holder, selected, onApply) {
  const sel = new Set(selected);
  const label = () => !sel.size ? 'All accounts' : sel.size === 1 ? (S.accounts.find(a => a.id === [...sel][0]) || {}).name || '1 account' : `${sel.size} accounts`;
  holder.innerHTML = `<div class="apick"><button type="button" class="apick-btn" title="Pick one or more accounts">${esc(label())}<span>▾</span></button></div>`;
  const btn = holder.querySelector('.apick-btn');
  btn.onclick = e => {
    e.stopPropagation();
    if (document.querySelector('.apick-panel')) { document.querySelector('.apick-panel').remove(); return; }
    const pick = new Set(sel);
    const types = [...new Set(S.accounts.map(a => a.type))];
    const panel = document.createElement('div'); panel.className = 'apick-panel';
    const r = btn.getBoundingClientRect();
    panel.style.left = Math.min(r.left, window.innerWidth - 380) + 'px'; panel.style.top = (r.bottom + 4) + 'px';
    const draw = q => {
      const ql = (q || '').toLowerCase();
      panel.querySelector('.apick-list').innerHTML = types.map(t => {
        const L = S.accounts.filter(a => a.type === t && (!ql || a.name.toLowerCase().includes(ql) || String(a.gifi || '').includes(ql)));
        if (!L.length) return '';
        const all = L.every(a => pick.has(a.id));
        return `<div class="apick-grp"><label><input type="checkbox" data-grp="${esc(t)}" ${all ? 'checked' : ''}> <b>${esc(t)}</b></label></div>` + L.map(a => `<label class="apick-row ${a.active ? '' : 'muted'}"><input type="checkbox" data-a="${a.id}" ${pick.has(a.id) ? 'checked' : ''}> ${esc(a.name)}${a.gifi ? ` <span class="muted small">${esc(a.gifi)}</span>` : ''}</label>`).join('');
      }).join('') || '<div class="muted small" style="padding:8px">No account matches.</div>';
      panel.querySelectorAll('[data-a]').forEach(c => c.onchange = () => { c.checked ? pick.add(Number(c.dataset.a)) : pick.delete(Number(c.dataset.a)); count(); draw(panel.querySelector('input[type=search]').value); });
      panel.querySelectorAll('[data-grp]').forEach(c => c.onchange = () => { for (const a of S.accounts.filter(x => x.type === c.dataset.grp && (!ql || x.name.toLowerCase().includes(ql)))) c.checked ? pick.add(a.id) : pick.delete(a.id); count(); draw(panel.querySelector('input[type=search]').value); });
    };
    const count = () => { panel.querySelector('.apick-n').textContent = pick.size ? `${pick.size} selected` : 'None ticked = all accounts'; };
    panel.innerHTML = `<input type="search" placeholder="Search accounts or GIFI…"><div class="apick-list"></div>
      <div class="apick-foot"><span class="apick-n muted small"></span><span><button type="button" class="btn sm" data-clear>Clear</button> <button type="button" class="btn sm primary" data-apply>Show</button></span></div>`;
    document.body.appendChild(panel);
    panel.addEventListener('click', ev => ev.stopPropagation());
    const qi = panel.querySelector('input[type=search]'); qi.oninput = () => draw(qi.value); qi.focus();
    panel.querySelector('[data-clear]').onclick = () => { pick.clear(); count(); draw(qi.value); };
    panel.querySelector('[data-apply]').onclick = () => { panel.remove(); onApply([...pick]); };
    draw(''); count();
    const close = () => { panel.remove(); document.removeEventListener('click', close); };
    setTimeout(() => document.addEventListener('click', close), 0);
  };
}
