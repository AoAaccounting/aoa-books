'use strict';
/* AoA Books - Engagement Letter Builder (from the AoA Engagement Letters page): same letter, terms, fee and billing logic,
   PDF layout and Adobe Sign fields; prefilled from the corporation / T2 job; saves to the client folder, sends through
   Adobe Sign and sends the welcome email through Microsoft 365. */
const EL = (() => {
  const C = { navy: '#0E285D', deep: '#071634', blue: '#005EFF', sky: '#7FB2FF', ice: '#F0F8FF', mist: '#F5F7F7', muted: '#5A6B8C', ink: '#1B2333', rule: '#D6E2F5' };
  const FIRM = { name: 'AoA Accounting & Financial Services', phone: '(647) 861-9993', email: 'jasmeetsingh@aoaaccounting.com', web: 'aoaaccounting.com', address: '2nd Floor, 161 Vinyl Court, Woodbridge, ON  L4L 4A3', tagline: 'Rely on us, we rely on experience.' };
  const money = n => '$' + (Number(n) || 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' }); }
  function feeLabel(s) {
    const and = (a, last) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + last + a[a.length - 1];
    const outer = [], filing = [];
    if (s.bk) outer.push('Year-end bookkeeping');
    if (s.bk || s.t2) outer.push('financial statements');
    if (s.t2) filing.push('T2'); if (s.gst) filing.push('GST/HST'); if (s.t1) filing.push('personal (T1)');
    if (filing.length) outer.push(and(filing, ' & ') + ' filing');
    (s.extra || '').split('\n').map(x => x.trim().replace(/\.$/, '')).filter(Boolean).forEach(x => outer.push(x));
    const t = and(outer, ' and '); return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Professional services';
  }
  function buildModel(s) {
    const has = v => !!(v && String(v).trim()); const V = v => ({ t: String(v).trim(), fill: true });
    const corp = has(s.corp) ? V(s.corp) : 'your corporation', contact = has(s.contact) ? V(s.contact) : null;
    const cityParts = [s.city, s.prov].filter(has).map(x => x.trim()).join(', ');
    const cityLine = has(s.city) || has(s.postal) ? (cityParts + (has(s.postal) ? '  ' + s.postal.trim().toUpperCase() : '')).trim() : '';
    const svc = [];
    const yearsFor = key => { const ys = [...new Set((s.fees || []).filter(f => !f.fut).map(f => (f.y || '').trim()).filter(Boolean))].sort();
      if (!ys.length) return has(s[key + 'years']) ? s[key + 'years'].trim() : ''; return ys.length === 1 ? ys[0] : ys.slice(0, -1).join(', ') + ' and ' + ys[ys.length - 1]; };
    const y2 = yearsFor('t2'), y1 = yearsFor('t1'), yb = yearsFor('bk');
    if (s.bk) svc.push(`Bookkeeping and preparation of year-end financial statements${yb ? ' for ' + yb : ''}, based on the financial information you provide.`);
    if (s.t2) svc.push(`Preparation and electronic filing of the Federal Corporation Income Tax Return (T2), including the General Index of Financial Information (GIFI)${y2 ? `, for the taxation year${/,| and /.test(y2) ? 's' : ''} ending in ${y2}` : ''}.`);
    if (s.gst) svc.push('Preparation and filing of GST/HST return(s), as applicable.');
    if (s.t1) svc.push(`Preparation and filing of personal income tax returns (T1)${y1 ? ' for ' + y1 : ''}.`);
    (s.extra || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => svc.push(x.endsWith('.') ? x : x + '.'));
    const FL = feeLabel(s);
    const allFees = (s.fees || []).filter(f => Number(f.a) || Number(f.b)).map(f => { const lo = Number(f.a) || 0, b = Number(f.b) || 0;
      const d = f.d !== undefined && !('y' in f) ? f.d : FL + ((f.y || '').trim() ? ' – ' + f.y.trim() : ''); return { d, lo, hi: b > lo ? b : lo, fut: !!f.fut, y: (f.y || '').trim() }; });
    const fees = allFees.filter(f => !f.fut), futFees = allFees.filter(f => f.fut);
    const r2c = x => Math.round(x * 100) / 100;
    const totLo = r2c(fees.reduce((a, f) => a + f.lo, 0)), totHi = r2c(fees.reduce((a, f) => a + f.hi, 0)), total = totHi;
    const anyRange = fees.some(f => f.hi > f.lo);
    const R = (lo, hi) => Math.abs(hi - lo) < 0.005 ? money(lo) : money(lo) + ' – ' + money(hi);
    const hr = Number(s.hstRate) || 0;
    const fixedDep = s.depMode === 'fixed';
    const dep = fixedDep ? Math.max(0, Number(s.deposit) || 0) : Math.min(100, Math.max(0, Number(s.deposit) || 0));
    const depOne = fixedDep ? Math.min(dep, totLo || dep) : r2c(totLo * dep / 100), depLo = depOne, depHi = depOne;
    const balLo = r2c(totLo - depLo), balHi = r2c(totHi - depHi);
    const B = [];
    B.push({ k: 'title' });
    const who = [];
    if (contact) who.push(has(s.title) ? [contact, ', ', V(s.title)] : [contact]); else if (has(s.title)) who.push([V(s.title)]);
    if (has(s.corp)) who.push([corp]);
    if (has(s.street)) who.push([V(s.street)]);
    if (cityLine) who.push([V(cityLine)]);
    const lines = []; if (has(s.date)) lines.push([V(fmtDate(s.date))]);
    if (lines.length && who.length) lines.push(null); lines.push(...who);
    if (lines.length) B.push({ k: 'addr', lines });
    B.push({ k: 're', text: 'Re: Engagement for ' + (s.reLine || 'Bookkeeping and Corporate Tax Services') });
    B.push({ k: 'p', runs: ['Dear ', has(s.salutation) ? V(s.salutation) : (contact || 'Sir or Madam'), ','], left: true });
    B.push({ k: 'p', runs: ['Thank you for choosing AoA Accounting & Financial Services (the “Firm”). This letter, together with the attached Standard Terms and Conditions, confirms the terms of our engagement with ', corp, has(s.corp) ? ' (the “Client”)' : '', ' and sets out the services we will provide for the taxation periods noted below.'] });
    let n = 0; const H = t => B.push({ k: 'h', text: `${++n}.  ${t}` });
    if (svc.length) { H('Scope of Services'); B.push({ k: 'p', runs: ['We will provide the following services:'], tight: true }); B.push({ k: 'ul', items: svc }); }
    H('Filing Deadlines'); B.push({ k: 'p', runs: ['Corporate income tax returns are generally due within six months of the corporation’s year-end. Late filing can result in penalties and interest, so returns should be filed on time even when the corporation is in a loss position. A request to carry back a loss to a previous taxation year must be made by the filing due date; if the return is filed late, the carryback may be denied. In addition, if a late-filed return is later reassessed, late-filing penalties will apply to any additional tax owing.'] });
    H('Electronic Filing'); B.push({ k: 'p', runs: ['As professional tax preparers, we are required by legislation to file corporate income tax returns electronically with the Canada Revenue Agency (CRA), subject to limited exceptions. We will provide you with Form T183 CORP, Information Return for Corporations Filing Electronically, which must be reviewed and signed by an authorized signing officer to certify the information reported and to authorize us to file the return on the corporation’s behalf.'] });
    H('Responsibility for Information'); B.push({ k: 'p', runs: ['We will prepare the returns and related filings based on the information you provide. We will not audit, review or otherwise verify the accuracy or completeness of that information. Management remains responsible for the corporation’s books and records and for the information reported in its returns.'] });
    H('Consent to Collect, Use and Disclose Personal Information');
    B.push({ k: 'p', runs: ['We take the privacy and security of your personal information seriously. We will not collect, use or disclose your personal information without your knowledge and consent, except as required by law.'] });
    B.push({ k: 'p', runs: ['By signing this letter, you agree that the Firm may collect, use and disclose personal information relevant to the purposes of this engagement. You also agree that the Firm may collect and use personal information to provide other services or to inform you of other opportunities from time to time (“Other Matters”). Personal information that is not relevant to this engagement or the Other Matters will not be disclosed to anyone for any reason without your further prior consent.'] });
    H('Professional Fees');
    if (fees.length) {
      B.push({ k: 'p', runs: ['Our fees for the services described above are as follows (HST extra):'], tight: true });
      const feeRows = fees.map(f => [f.d || '', R(f.lo, f.hi)]);
      const feeTotals = [[anyRange ? 'Total estimated fee range' : 'Total estimated fees', R(totLo, totHi)]];
      if (s.showHst) { feeTotals.push([`HST (${hr}%)`, R(r2c(totLo * hr / 100), r2c(totHi * hr / 100))]); feeTotals.push(['Total including HST', R(r2c(totLo * (1 + hr / 100)), r2c(totHi * (1 + hr / 100)))]); }
      B.push({ k: 'table', head: ['Service', s.showHst ? 'Fee' : 'Fee (plus HST)'], widths: [3, 1], rows: feeRows, totals: feeTotals });
      if (anyRange) B.push({ k: 'p', runs: ['Where a range is shown, the final fee will depend on the volume and condition of the records provided and the complexity of the work involved. We will invoice within the range shown and will contact you for approval before exceeding the upper end.'] });
    }
    if (s.billing && fees.length && total > 0) {
      H('Billing Schedule');
      const balName = s.balLabel || 'Due upon completion of the financial statements';
      const tx = x => r2c(x * hr / 100);
      const A = (lo, hi) => s.showHst ? [R(lo, hi), R(tx(lo), tx(hi)), R(r2c(lo + tx(lo)), r2c(hi + tx(hi)))] : [R(lo, hi)];
      const hH = s.showHst ? ['Fee', `HST (${hr}%)`, 'Total'] : ['Amount (plus HST)'];
      let rows, head, widths, tot;
      if (fixedDep) {
        head = ['Instalment', ...hH]; widths = s.showHst ? [2.1, 1.45, 1.25, 1.5] : [3.4, 1.6];
        rows = depHi <= 0 ? [[balName, ...A(totLo, totHi)]] : [['Deposit due upon signing of this engagement letter', ...A(depHi, depHi)], [balName + (anyRange ? ' (balance of final fees)' : ''), ...A(balLo, balHi)]];
        tot = [['Total', ...A(totLo, totHi)]];
      } else {
        head = ['Instalment', 'Portion', ...hH]; widths = s.showHst ? [1.8, 0.6, 1.45, 1.25, 1.5] : [2.6, 1, 1.6];
        rows = dep >= 100 ? [['Due upon signing of this engagement letter', '100%', ...A(totLo, totHi)]]
          : dep <= 0 ? [[balName, '100%', ...A(totLo, totHi)]]
            : [['Due upon signing of this engagement letter', dep + '%', ...A(depLo, depHi)], [balName + (anyRange ? ' (balance of final fees)' : ''), anyRange ? 'Balance' : (100 - dep) + '%', ...A(balLo, balHi)]];
        tot = [['Total', '100%', ...A(totLo, totHi)]];
      }
      if (s.showHst) {
        const pc = !fixedDep, vrows = [], vtot = [];
        rows.forEach(r => { const v = pc ? r.slice(2) : r.slice(1), nm = r[0] + (pc ? ` (${r[1]})` : '');
          vrows.push({ c: [pc && r[1] === 'Balance' ? r[0] : nm, v[0]] }, { c: [`HST (${hr}%)`, v[1]], sub: true }, { c: ['Amount due', v[2]], due: true }); });
        const tv = pc ? tot[0].slice(2) : tot[0].slice(1);
        vtot.push(['Total including HST', tv[2]]);
        B.push({ k: 'vtable', rows: vrows, totals: vtot });
      } else B.push({ k: 'table', head, widths, rows, totals: tot });
      if (depOne > 0 && depOne < totHi) B.push({ k: 'p', runs: ['The deposit is applied against your final invoice. The balance will be confirmed once the work is complete.'] });
    }
    B.push({ k: 'p', runs: ['All accounts are due and payable when rendered. Interest is charged on accounts unpaid thirty (30) days after the invoice date, as set out in the attached Standard Terms and Conditions.'], gapBefore: fees.length > 0 });
    B.push({ k: 'p', runs: ['These fees assume that complete information will be provided on a timely basis. If information is incomplete, or requests for additional information are not answered promptly, our fees may increase; we will let you know as early as possible if this occurs.'] });
    B.push({ k: 'p', runs: ['If additional work becomes necessary, such as significant tax research, revisions to returns because of changes to financial information, or the preparation of additional returns, we will contact you to discuss the reasons and obtain your approval before proceeding.'] });
    B.push({ k: 'p', runs: ['Our fees do not include follow-up work arising from Notices of Assessment or Reassessment, CRA reviews or audits in respect of the returns we prepare. If you need our assistance with these matters, please contact us and we will make a separate arrangement.'] });
    if (futFees.length) {
      H('Estimated Fees for Future Years');
      B.push({ k: 'p', runs: ['For your planning, we expect our fees for future years to be in the following range:'], tight: true });
      if (s.showHst) {
        const tx = x => r2c(x * hr / 100), vr = [];
        futFees.forEach(f => vr.push({ c: [f.d, R(f.lo, f.hi)] }, { c: [`HST (${hr}%)`, R(tx(f.lo), tx(f.hi))], sub: true }, { c: ['Estimated total including HST', R(r2c(f.lo + tx(f.lo)), r2c(f.hi + tx(f.hi)))], due: true }));
        B.push({ k: 'vtable', head: ['Service', 'Estimated fee'], rows: vr, totals: [] });
      } else B.push({ k: 'table', head: ['Service', 'Estimated fee (plus HST)'], widths: [3, 1], rows: futFees.map(f => [f.d, R(f.lo, f.hi)]), totals: [] });
      B.push({ k: 'p', runs: ['These estimates are based on our current understanding of your business. If your business grows, transaction volumes increase or new complexities arise, the fees may change accordingly. They are not included in the fees or billing schedule above, and we will confirm the fees for ' + (futFees.length === 1 && futFees[0].y ? futFees[0].y : 'each future year') + ' with you before work begins.'] });
    }
    H('Acceptance');
    B.push({ k: 'p', runs: ['Please confirm your acceptance of these terms by signing below and returning a copy of this letter to us, keeping the other copy for your records. A signed copy of the Standard Terms and Conditions is enclosed.'] });
    B.push({ k: 'p', runs: [`We trust this letter accurately reflects our understanding. If you have any questions, please contact ${has(s.signer) ? s.signer.trim() : 'us'} at ${FIRM.phone} or ${FIRM.email}. We look forward to working with you.`] });
    B.push({ k: 'sign', signer: [has(s.signer) ? s.signer.trim() : '', has(s.signerTitle) ? s.signerTitle.trim() : ''].filter(Boolean).join(', ') || 'Authorized signatory' });
    B.push({ k: 'accept', corp: has(s.corp) ? corp : 'the Client' });
    B.push({ k: 'terms' });
    return { blocks: B, total, totLo, totHi, totalText: R(totLo, totHi), depText: fees.length && totHi > 0 && (fixedDep ? depHi > 0 : dep > 0) ? R(depLo, depHi) : '', balText: R(balLo, balHi), adobe: !!s.adobe };
  }
  const e = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function runsHTML(runs) { return runs.map(r => typeof r === 'string' ? e(r) : r.ph ? `<span class="ph">${e(r.t)}</span>` : `<span class="fv">${e(r.t)}</span>`).join(''); }
  function renderHTML(m, terms) {
    let h = '';
    for (const b of m.blocks) {
      if (b.k === 'title') h += `<div class="eyebrow">Engagement Letter</div><h1 class="lt">Corporate Bookkeeping &amp; Tax Compliance Services</h1>`;
      else if (b.k === 'addr') h += `<div class="addr">${b.lines.map(l => l ? `<div>${runsHTML(l)}</div>` : `<div class="sp"></div>`).join('')}</div>`;
      else if (b.k === 're') h += `<p class="re">${e(b.text)}</p>`;
      else if (b.k === 'p') h += `<p class="${b.left ? 'l' : ''}${b.tight ? ' tight' : ''}">${runsHTML(b.runs)}</p>`;
      else if (b.k === 'h') h += `<h2>${e(b.text)}</h2>`;
      else if (b.k === 'ul') h += `<ul>${b.items.map(i => `<li>${e(i)}</li>`).join('')}</ul>`;
      else if (b.k === 'vtable') {
        const hd = b.head || ['Instalment', 'Amount'];
        h += `<table class="lt-t lt-v"><thead><tr><th>${e(hd[0])}</th><th class="r">${e(hd[1])}</th></tr></thead><tbody>${b.rows.map(r => `<tr class="${r.sub ? 'sub' : ''}${r.due ? ' due' : ''}"><td>${e(r.c[0])}</td><td class="r">${e(r.c[1])}</td></tr>`).join('')}${b.totals.map((r, j) => `<tr class="tot${j === b.totals.length - 1 ? ' last' : ''}"><td>${e(r[0])}</td><td class="r">${e(r[1])}</td></tr>`).join('')}</tbody></table>`;
      } else if (b.k === 'table') {
        const al = i => i ? ' class="r"' : '';
        h += `<table class="lt-t"><thead><tr>${b.head.map((x, i) => `<th${al(i)}>${e(x)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((x, i) => `<td${al(i)}>${e(x)}</td>`).join('')}</tr>`).join('')}${b.totals.map((r, j) => `<tr class="tot${j === b.totals.length - 1 ? ' last' : ''}">${r.map((x, i) => `<td${al(i)}>${e(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      } else if (b.k === 'sign') h += `<p class="l" style="margin-top:14px;margin-bottom:0">Yours truly,</p><p class="l firm">${e(FIRM.name)}</p>`;
      else if (b.k === 'accept') h += `<div class="acc"><div class="acc-h">Client Acceptance</div><p class="l">This letter correctly sets out the understanding of ${runsHTML([b.corp])} and is accepted on its behalf by an authorized signing officer.</p><div class="sig"><div><span class="${m.adobe ? 'tag' : ''}"></span>Signature</div><div><span class="${m.adobe ? 'tag' : ''}"></span>Name &amp; Title</div><div><span class="${m.adobe ? 'tag' : ''}"></span>Date</div></div></div>`;
      else if (b.k === 'terms') {
        h += `<div class="pb">Page break · Schedule A</div><div class="eyebrow">Schedule A</div><h1 class="lt">Standard Terms and Conditions</h1><p class="sm">The following standard terms and conditions apply to the engagement between AoA Accounting &amp; Financial Services (the “Firm”) and you (the “Client”), except as otherwise provided in the engagement letter to which they are attached (the “engagement letter”).</p><ol class="terms">`;
        terms.forEach(t => { h += `<li><b>${e(t[0])}</b> ${e(t[1])}`; if (t[2]) h += `<ol class="sub">${t[2].map(x => `<li>${e(x)}</li>`).join('')}</ol><p class="sm">${e(t[3])}</p>`; h += `</li>`; });
        h += `</ol>`;
      }
    }
    return h;
  }
  // ---- PDF (pdfmake) with Adobe Sign text-tag fields ----
  const FIELD_NODES = [];
  function sigLine(label, w, tag) {
    const st = [];
    if (tag) { const mk = { text: ' ', fontSize: 1, lineHeight: 1 }; FIELD_NODES.push({ name: tag, w: w - 14, node: mk }); st.push(mk); }
    st.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: w - 14, y2: 0, lineWidth: 0.8, lineColor: C.navy }] });
    st.push({ text: label.toUpperCase(), fontSize: 7, color: C.muted, characterSpacing: 0.6, margin: [0, 3, 0, 0] });
    return { width: w, stack: st };
  }
  function runsPDF(runs) { return runs.map(r => typeof r === 'string' ? { text: r } : r.ph ? { text: r.t, color: C.blue, bold: true } : { text: r.t }); }
  const logoNode = (L, width, margin) => !L ? { text: '' } : L.svg ? { svg: L.svg, width, margin } : { image: L.image, width, margin };
  function buildPDF(m, terms, logoW, logoN) {
    FIELD_NODES.length = 0;
    const W = 612 - 2 * 54; const content = [];
    content.push({ table: { widths: [62, '*', 170], body: [[
      logoNode(logoW, 58, [10, 4, 0, 0]),
      { stack: [{ text: 'AoA Accounting &', bold: true, fontSize: 12.5, color: '#FFFFFF' }, { text: 'Financial Services', bold: true, fontSize: 12.5, color: '#FFFFFF' }, { text: FIRM.tagline, italics: true, fontSize: 7.5, color: C.sky, margin: [0, 3, 0, 0] }], margin: [4, 0, 0, 0] },
      { stack: [{ text: FIRM.phone }, { text: FIRM.email }, { text: FIRM.web, bold: true, color: C.sky }], alignment: 'right', fontSize: 8, color: '#FFFFFF', lineHeight: 1.25, margin: [0, 2, 10, 0] }
    ]] }, layout: { fillColor: () => C.deep, hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 14, paddingBottom: () => 12 } });
    content.push({ canvas: [{ type: 'rect', x: 0, y: 0, w: W, h: 2.5, color: C.blue }], margin: [0, 0, 0, 18] });
    let pendingSign = [];
    const P = (runs, o = {}) => ({ text: runsPDF(runs), alignment: o.left ? 'left' : 'justify', margin: [0, o.gapBefore ? 8 : 0, 0, o.tight ? 4 : 7] });
    for (const [bi, b] of m.blocks.entries()) {
      const before = content.length;
      if (b.k === 'title') { content.push({ text: 'ENGAGEMENT LETTER', fontSize: 7.5, bold: true, color: C.blue, characterSpacing: 2, margin: [0, 0, 0, 2] }); content.push({ text: 'Corporate Bookkeeping & Tax Compliance Services', fontSize: 16, bold: true, color: C.navy, margin: [0, 0, 0, 14] }); }
      else if (b.k === 'addr') content.push({ stack: b.lines.map(l => l ? { text: runsPDF(l) } : { text: ' ', fontSize: 6 }), margin: [0, 0, 0, 12], lineHeight: 1.2 });
      else if (b.k === 're') content.push({ text: b.text, bold: true, color: C.navy, margin: [0, 0, 0, 10] });
      else if (b.k === 'p') content.push(P(b.runs, b));
      else if (b.k === 'h') content.push({ stack: [{ text: b.text, bold: true, color: C.navy, fontSize: 10.5 }, { canvas: [{ type: 'line', x1: 0, y1: 2, x2: W, y2: 2, lineWidth: 0.6, lineColor: C.sky }] }], margin: [0, 8, 0, 6], unbreakable: true, headlineLevel: 1 });
      else if (b.k === 'ul') content.push({ ul: b.items.map(i => ({ text: i, margin: [0, 0, 0, 3] })), type: 'square', markerColor: C.blue, margin: [8, 0, 0, 6] });
      else if (b.k === 'vtable') {
        const vh = b.head || ['Instalment', 'Amount']; const body = [[{ text: vh[0], bold: true, color: '#FFFFFF', fillColor: C.navy, fontSize: 8.5 }, { text: vh[1], bold: true, color: '#FFFFFF', fillColor: C.navy, fontSize: 8.5, alignment: 'right' }]];
        b.rows.forEach(r => body.push([{ text: r.c[0], margin: [r.sub || r.due ? 12 : 0, 0, 0, 0], color: r.sub ? C.muted : C.ink, bold: !!r.due }, { text: r.c[1], alignment: 'right', color: r.sub ? C.muted : C.ink, bold: !!r.due }]));
        b.totals.forEach(r => body.push(r.map((x, i) => ({ text: x, alignment: i ? 'right' : 'left', bold: true, color: C.navy, fillColor: C.ice }))));
        const due = new Set(); b.rows.forEach((r, k) => { if (r.due) due.add(k + 2); });
        content.push({ table: { headerRows: 1, dontBreakRows: true, widths: [W * 0.66 - 16, W * 0.34 - 16], body }, unbreakable: true, margin: [0, 0, 0, 8],
          layout: { hLineWidth: (i, node) => i === 0 ? 0 : (i === node.table.body.length ? 1 : (due.has(i) ? 0.8 : 0.5)), hLineColor: (i, node) => i === node.table.body.length ? C.blue : (due.has(i) ? C.sky : C.rule), vLineWidth: () => 0, paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 8, paddingRight: () => 8 } });
      } else if (b.k === 'table') {
        const n = b.head.length, al = i => i ? 'right' : 'left';
        const body = [b.head.map((x, i) => ({ text: x, bold: true, color: '#FFFFFF', fillColor: C.navy, alignment: al(i), fontSize: 8.5 }))];
        b.rows.forEach((r, j) => body.push(r.map((x, i) => ({ text: x, alignment: al(i), fillColor: j % 2 ? C.mist : null }))));
        b.totals.forEach(r => body.push(r.map((x, i) => ({ text: x, alignment: al(i), bold: true, color: C.navy, fillColor: C.ice }))));
        const tw = b.widths.reduce((a, x) => a + x, 0);
        content.push({ table: { headerRows: 1, dontBreakRows: true, widths: b.widths.map(x => W * x / tw - 16), body }, fontSize: n > 3 ? 8.5 : 9.5,
          layout: { hLineWidth: (i, node) => i === 0 ? 0 : (i === node.table.body.length ? 1 : 0.5), hLineColor: (i, node) => i === node.table.body.length ? C.blue : C.rule, vLineWidth: () => 0, paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 8, paddingRight: () => 8 }, margin: [0, 0, 0, 8], unbreakable: true });
      } else if (b.k === 'sign') pendingSign = [{ text: 'Yours truly,', margin: [0, 8, 0, 0] }, { text: FIRM.name, bold: true, color: C.navy, margin: [0, 0, 0, 16] }];
      else if (b.k === 'accept') {
        const iw = W - 36;
        const txt = 'This letter correctly sets out the understanding of ' + (typeof b.corp === 'string' ? b.corp : b.corp.t) + ' and is accepted on its behalf by an authorized signing officer.';
        const lines = Math.ceil(txt.length * 4.75 / iw), BOX = 12 + 14 + lines * 12 + 28 + 22 + 14;
        content.push({ id: 'sigblk-start', stack: [...pendingSign], headlineLevel: 2 });
        content.push({ id: 'sigblk-box', canvas: [{ type: 'rect', x: 0, y: 0, w: W, h: BOX, color: C.ice }, { type: 'rect', x: 0, y: 0, w: 3, h: BOX, color: C.blue }], margin: [0, 0, 0, -BOX] });
        content.push({ id: 'sigblk-body', margin: [16, 12, 16, 0], stack: [{ text: 'Client Acceptance', bold: true, color: C.navy, fontSize: 10.5, margin: [0, 0, 0, 4] },
          { text: ['This letter correctly sets out the understanding of ', ...runsPDF([b.corp]), ' and is accepted on its behalf by an authorized signing officer.'], margin: [0, 0, 0, 28] },
          { columns: [sigLine('Signature', iw * 0.38, m.adobe ? 'Signature1_es_:signer1:signature' : null), sigLine('Name & Title', iw * 0.38, m.adobe ? 'NameTitle1_es_:signer1' : null), sigLine('Date', iw * 0.24, m.adobe ? 'Date1_es_:signer1:date' : null)] }] });
        content.push({ text: ' ', margin: [0, 0, 0, 14] });
      } else if (b.k === 'terms') {
        content.push({ text: 'SCHEDULE A', fontSize: 7.5, bold: true, color: C.blue, characterSpacing: 2, margin: [0, 0, 0, 2], pageBreak: 'before' });
        content.push({ text: 'Standard Terms and Conditions', fontSize: 16, bold: true, color: C.navy, margin: [0, 0, 0, 10] });
        content.push({ text: 'The following standard terms and conditions apply to the engagement between AoA Accounting & Financial Services (the “Firm”) and you (the “Client”), except as otherwise provided in the engagement letter to which they are attached (the “engagement letter”).', fontSize: 8.5, alignment: 'justify', margin: [0, 0, 0, 8] });
        content.push({ ol: terms.map(t => { const st = [{ text: [{ text: t[0] + ' ', bold: true, color: C.navy }, t[1]], alignment: 'justify', margin: [0, 0, 0, 5], headlineLevel: t[2] ? 1 : undefined }];
          if (t[2]) { const sub = (arr, start) => ({ ol: arr.map(x => ({ text: x, alignment: 'justify', margin: [0, 0, 0, 3] })), type: 'lower-alpha', start, markerColor: C.navy, margin: [4, 0, 0, 3] });
            st[0] = { unbreakable: true, stack: [st[0], sub(t[2].slice(0, 1), 1)] }; st.push(sub(t[2].slice(1), 2)); st.push({ text: t[3], alignment: 'justify', margin: [0, 0, 0, 5] }); }
          return { stack: st }; }), type: 'upper-alpha', markerColor: C.blue, fontSize: 8.5, lineHeight: 1.2 });
      }
      if ((b.k === 'table' || b.k === 'vtable') && bi > 0 && m.blocks[bi - 1].k === 'h' && before >= 1) { const tbl = content.splice(before), head = content.pop(); content.push({ stack: [head, ...tbl], unbreakable: true }); }
    }
    return { pageBreakBefore: (cur, next, prev, nextPage) => (cur.headlineLevel === 1 && next.length < 2) || (cur.headlineLevel === 2 && nextPage.some(n => n.id && String(n.id).startsWith('sigblk'))), pageSize: 'LETTER', pageMargins: [54, 62, 54, 58],
      info: { title: 'Engagement Letter', author: FIRM.name }, defaultStyle: { font: 'Roboto', fontSize: 9.5, color: C.ink, lineHeight: 1.25 },
      header: (cur) => cur === 1 ? null : { margin: [54, 24, 54, 0], stack: [{ columns: [logoNode(logoN, 26), { text: FIRM.name, bold: true, fontSize: 8.5, color: C.navy, margin: [6, 3, 0, 0] }, { text: 'ENGAGEMENT LETTER', alignment: 'right', fontSize: 7, color: C.muted, characterSpacing: 1.2, margin: [0, 4, 0, 0] }] }, { canvas: [{ type: 'line', x1: 0, y1: 5, x2: W, y2: 5, lineWidth: 0.6, lineColor: C.sky }] }] },
      footer: (cur, tot) => ({ margin: [54, 14, 54, 0], stack: [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: W, y2: 0, lineWidth: 1, lineColor: C.blue }] }, { columns: [{ text: `${FIRM.address}   |   ${FIRM.web}   |   ${FIRM.phone}`, fontSize: 7, color: C.muted }, { text: `Page ${cur} of ${tot}`, alignment: 'right', fontSize: 7, bold: true, color: C.navy, width: 80 }], margin: [0, 5, 0, 0] }] }),
      content };
  }
  async function addSignFields(bytes, PDFLib) {
    const doc = await PDFLib.PDFDocument.load(bytes); const form = doc.getForm(); const pages = doc.getPages();
    for (const fn of FIELD_NODES) {
      const pos = fn.node.positions && fn.node.positions[0]; if (!pos) continue;
      const page = pages[pos.pageNumber - 1]; if (!page) continue; const H = page.getHeight();
      const h = fn.name.includes(':signature') ? 22 : 14;
      const f = form.createTextField(fn.name.replace(/[.]/g, '_'));
      f.addToPage(page, { x: pos.left, y: H - pos.top + 1, width: fn.w, height: h, borderWidth: 0 });
      if (fn.name.includes(':date')) f.setFontSize(9); else f.setFontSize(0);
    }
    return await doc.save();
  }
  const TERMS = [["Gathering and Verification of Information.", "The Firm will perform the services based on the information the Client provides. The Firm will rely on that information being accurate and complete, and will neither verify it nor perform any procedures designed to discover errors or other irregularities, although the Firm may ask the Client to clarify or supplement such information. The Firm will not independently verify financial statements or data submitted by the Client, nor review furnished working papers for technical or mathematical accuracy. This engagement cannot be relied upon to uncover errors in the underlying information incorporated in the Client's tax returns or other information, should any exist."], ["Review by Tax Authorities.", "The Firm will use professional judgment in resolving questions affecting the Client's affairs relating to the tax services provided. Unless the Client instructs otherwise, the Firm will take the position most favourable to the Client whenever reasonable. All returns are subject to examination by taxation authorities, who may not agree with the Firm's positions. The Client understands that the result of any tax assistance is not binding on tax authorities or the courts and is not a representation, warranty or guarantee that they will concur with the Firm's advice or opinion. Tax assistance will be based on the law, regulations, cases, rulings and other tax authority in effect at the time it is provided. The Firm has no responsibility to advise the Client of subsequent changes, and the Client acknowledges that such changes may render prior tax assistance invalid or require (upon the Client's request) its reconsideration."], ["Cooperation.", "The Client shall cooperate with the Firm in the performance of its services, including, without limitation, by providing reasonable facilities and timely access to data, information and personnel. The Client is responsible for the performance of its personnel and agents and for the accuracy and completeness of all data and information provided to the Firm."], ["Payment of Invoices.", "Accounts will be rendered on a regular basis as the assignment progresses and are due and payable when rendered. Without limiting its other rights or remedies, the Firm may suspend or terminate its services if payment is not received within thirty (30) days of the invoice date. Interest will be charged on accounts unpaid thirty (30) days after the invoice date at the rate of 1.5% per month (19.56% per annum)."], ["Taxes.", "All fees and other charges are exclusive of applicable federal, provincial or other goods and services or sales taxes, and any other taxes or duties presently in force or imposed in the future. Any such taxes or duties shall be paid by the Client without deduction from the fees and charges hereunder."], ["Term.", "Unless terminated sooner in accordance with its terms, this engagement will end on completion of the Firm's services. Either party may terminate this engagement at any time by giving thirty (30) days' written notice to the other party. On termination, the Client agrees to compensate the Firm for services performed and expenses incurred up to the effective date of termination, together with reasonable time and expenses incurred to bring the services to a prompt and orderly close. The Firm may also terminate this engagement if the Client does not fulfil its obligations, after giving the Client twenty (20) days' notice to remedy the breach. If the Firm exercises its right of termination, it will not be responsible for any loss, cost or expense resulting from such termination."], ["Third Parties and Internal Use.", "Except as otherwise agreed in writing, all services under this engagement are solely for the Client's internal purposes and use, and this engagement does not create privity between the Firm and any other person or party (a \"third party\"). No third party is entitled to rely, in any manner or for any purpose, on the advice, opinions, reports or other services of the Firm. The Client agrees not to distribute the Firm's advice, opinions or reports to any third party without the Firm's prior written consent, which will ordinarily be granted on the Client's specific written request, provided the third party signs an acknowledgement of non-reliance and a release acceptable to the Firm."], ["Confidentiality.", "The Firm will not disclose any proprietary or confidential information of the Client to any third party without the Client's consent, except (a) as required by law, regulation, judicial or administrative process, or applicable professional standards, or in connection with related litigation; or (b) to the extent such information (i) has become publicly available other than through a breach by the Firm, (ii) is disclosed by the Client to a third party without substantially similar restrictions, (iii) becomes available to the Firm on a non-confidential basis from a source the Firm believes is not prohibited from disclosing it, (iv) was known to the Firm before receipt from the Client without any obligation of confidentiality, or (v) is developed by the Firm independently. Unless instructed otherwise in writing, each party may assume the other approves of properly addressed email, electronic file-sharing and voicemail communication of sensitive and non-sensitive documents concerning this engagement."], ["Limitation of Liability and Indemnity.", "The Client and the Firm agree as follows:", ["The Firm shall not be liable to the Client for any claims, liabilities or expenses relating to this engagement for an aggregate amount exceeding the fees paid by the Client to the Firm under this engagement, except to the extent finally judicially determined to have resulted from the bad faith or intentional misconduct of the Firm.", "In no event shall the Firm be liable for consequential, special, indirect, incidental, punitive or exemplary loss, damage or expense, or for any loss of revenue or profit, other commercial or economic loss, or failure to realize expected savings.", "In any action, claim, loss or damage arising out of this engagement, the Firm's liability will be several and not joint and several, and the Client may only claim payment from the Firm of its proportionate share of the total liability, based on the Firm's degree of fault as finally determined by a court of competent jurisdiction.", "The Client agrees to indemnify and hold harmless the Firm and its directors, officers, partners, employees, subsidiaries and affiliates from and against all claims, damages, costs, charges, liabilities and expenses claimed by any third party relating to the services provided by the Firm, except to the extent finally judicially determined to have resulted from the bad faith or intentional misconduct of the Firm."], "This paragraph applies to the fullest extent permitted by law, whether in contract, statute, tort (including negligence) or otherwise, and survives the termination or expiry of this engagement. It does not apply to the extent that mandatory provisions of applicable regulatory bodies prohibit a professional tax advisor from limiting liability. For the purposes of this paragraph, \"Firm\" includes its directors, officers, partners, professional corporations and employees."], ["Survival.", "The agreements and undertakings of the Client in the engagement letter and all provisions of these terms (other than the term of the engagement) survive the expiration or termination of this engagement."], ["Governing Law, Severability and Entire Agreement.", "These terms, the engagement letter (including any exhibits) and all matters relating to this engagement, whether in contract, statute, tort (including negligence) or otherwise, are governed by the laws of the Province of Ontario and the federal laws of Canada applicable therein. Any action or proceeding relating to this engagement shall be brought in the Province of Ontario, and the parties submit to the jurisdiction of its courts and waive any defence of inconvenient forum. If any provision is found by a court of competent jurisdiction to be unenforceable, it shall not affect the other provisions and shall be deemed modified to the extent necessary to render it enforceable, preserving the parties' intent as fully as possible. These terms and the engagement letter form the entire agreement between the parties on their subject matter and supersede all prior and contemporaneous agreements, understandings, proposals, negotiations, representations or warranties, whether oral or written."], ["Assignment.", "Neither party may assign, transfer or delegate any of its rights or obligations under this engagement without the prior written consent of the other party, except that the Firm may, without the Client's consent, assign or subcontract its rights and obligations to (a) any affiliate or related entity, or (b) any entity that acquires all or a substantial part of the Firm's assets or business."], ["Documentation.", "The Firm acts in the capacity of accountant and tax advisor and will not prepare the legal documents necessary to implement any transactions it recommends. The Client's legal counsel will be relied upon to ensure that such transactions are legally effective."], ["Working Papers.", "The Firm retains ownership of the copyright and all other intellectual property rights in its advice and working papers, and is entitled to use the knowledge, experience and skills of general application gained through performing this engagement."]];
  function welcomeEmail(S, m) {
    const corp = (S.corp || '').trim(), who = (S.salutation || '').trim() || (S.contact || '').trim() || 'Sir or Madam';
    let h = `<p>Dear ${e(who)},</p>`;
    h += `<p>Welcome to AoA Accounting &amp; Financial Services! Thank you for trusting us with ${corp ? 'the accounting and tax needs of ' + e(corp) : 'your accounting and tax needs'}${/\.$/.test(corp) ? '' : '.'} We're glad to have you with us and look forward to working with you.</p>`;
    if ((S.note || '').trim()) h += `<p>${e(S.note.trim()).replace(/\n/g, '<br>')}</p>`;
    h += `<p><b>Step 1: Review and sign your engagement letter</b><br>You'll shortly receive a separate email from <b>Adobe Acrobat Sign</b>. It contains our engagement letter, including our fees, for your review. Please read it through and e-sign it when you're ready.</p>`;
    h += `<p><b>Step 2: Share your information and documents</b><br>Once you've signed, please:</p>`;
    h += `<ol><li>Visit <a href="https://aoaaccounting.com/tax-filing">aoaaccounting.com/tax-filing</a></li><li>Click <b>Start Your Return</b>, then select <b>Corporate</b></li><li>Complete the form to the best of your ability and upload the documents listed in the checklist</li></ol>`;
    h += `<p>All your documents are uploaded to a secure online folder, so your information stays private.</p>`;
    h += `<p>If you have any questions or concerns along the way, please feel free to reach out. We're always happy to help.</p>`;
    return { subject: (S.subject || '').trim() || 'Welcome to AoA Accounting & Financial Services', html: h };
  }
  return { buildModel, renderHTML, buildPDF, addSignFields, TERMS, feeLabel, welcomeEmail };
})();

// ================= SCREEN =================
const ENG_DEFAULTS = () => ({ date: today(), corp: '', contact: '', title: '', salutation: '', street: '', city: '', prov: 'ON', postal: '', bk: true, t2: true, gst: true, t1: false, extra: '',
  fees: [{ y: '', a: '', b: '' }], email: '', cc: '', depMode: 'pct', subject: '', note: '', showHst: false, hstRate: 13, adobe: true, billing: true, deposit: 40, balLabel: '', signer: 'Jasmeet Singh', signerTitle: 'Director' });
let ENG_LIBS = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function engLibs() {
  if (!ENG_LIBS) ENG_LIBS = (async () => { await loadScript('pdfmake.min.js'); await loadScript('vfs_fonts.js'); await loadScript('../../node_modules/pdf-lib/dist/pdf-lib.min.js'); return true; })();
  return ENG_LIBS;
}
SCREENS.engage = async (el, p) => {
  if (!await trackerGate(el)) return;
  // prefill from a corporation (and T2 job) when opened from there; drafts are kept per corporation on this PC
  // coming back from the left pane reopens the letter you were last working on (with what you typed);
  // only New letter clears it
  if (!p.corp && !p.fresh) { try { const last = JSON.parse(localStorage.getItem('aoa-eng-last') || 'null'); if (last && last.corp) p = { corp: last.corp, job: last.job || '' }; } catch (_) { } }
  const key = 'aoa-eng-' + (p.corp || 'blank');
  try { localStorage.setItem('aoa-eng-last', JSON.stringify({ corp: p.corp || '', job: p.job || '' })); } catch (_) { }
  let LS; try { LS = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { LS = null; }
  let corp = null, job = null;
  if (p.corp) corp = await tc('corpGet', Number(p.corp));
  if (p.job) job = await tc('t2Get', Number(p.job));
  if (!LS) {
    LS = ENG_DEFAULTS();
    if (corp) Object.assign(LS, { corp: corp.name, contact: (corp.owners[0] && corp.owners[0].name) || corp.owner || '', email: corp.email || '', street: corp.address || '', city: corp.city || '', postal: corp.postal || '', gst: !!corp.hst_freq, extra: corp.payroll_on ? 'Payroll processing and preparation of T4 slips and summary' : '' });
    if (job && job.year_end) LS.fees = [{ y: String(job.year_end).slice(0, 4), a: '', b: '' }];
  }
  LS = Object.assign(ENG_DEFAULTS(), LS);
  const save = () => { try { localStorage.setItem(key, JSON.stringify(LS)); } catch (_) { } };
  const ro = S.tracker.readOnly;
  el.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><h1>Engagement letter${corp ? ' – ' + esc(corp.name) : ''}</h1>
    <div class="row"><button class="btn" id="eNew">New letter</button><button class="btn" id="ePdf">Save PDF…</button><button class="btn" id="eMail">Welcome email…</button><button class="btn primary" id="eSign">Send for signature…</button></div></div>
    <div class="eng"><form id="eF" autocomplete="off">
      <p class="warn" id="eMiss" hidden></p>
      <fieldset><legend>Letter</legend><label>Date of letter<input type="date" id="date"></label>${corp ? '' : `<label>Corporation in the register (fills the details)<select id="ePick"><option value="">—</option></select></label>`}<p class="hint">Any field you leave blank is left out of the letter.</p></fieldset>
      <fieldset><legend>Client</legend>
        <label>Corporation name<input id="corp"></label>
        <div class="row2"><label>Contact name<input id="contact"></label><label>Title<input id="title" placeholder="Director"></label></div>
        <div class="row2"><label>Client email<input type="email" id="email"></label><label>CC (optional)<input type="email" id="cc"></label></div>
        <label>Greeting (optional)<input id="salutation" placeholder="Uses contact name, e.g. Ms. Sharma"></label>
        <label>Street address<input id="street"></label>
        <div class="row2"><label>City<input id="city"></label><label>Province<select id="prov">${['ON', 'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'PE', 'QC', 'SK', 'YT'].map(x => `<option>${x}</option>`).join('')}</select></label><label>Postal code<input id="postal" maxlength="7"></label></div>
      </fieldset>
      <fieldset><legend>Services</legend>
        <label class="chk"><input type="checkbox" id="bk">Bookkeeping</label><label class="chk"><input type="checkbox" id="t2">Corporate tax return (T2) and GIFI</label>
        <label class="chk"><input type="checkbox" id="gst">GST/HST returns</label><label class="chk"><input type="checkbox" id="t1">Personal tax returns (T1)</label>
        <label>Other services (one per line)<textarea id="extra"></textarea></label></fieldset>
      <fieldset><legend>Professional fees</legend><div id="fees"></div><button type="button" class="btn sm" id="addFee">+ Add another year</button>
        <p class="hint">Each line reads: <b id="feeDesc"></b> – [year]. Tick “Future year” to show a line as an estimate only. For a range, put the low end in Fee and the high end in “to”.</p>
        <div class="row" style="justify-content:space-between;font-weight:600"><span>Total (plus HST)</span><span id="tot"></span></div>
        <label class="chk"><input type="checkbox" id="showHst">Show HST (in fees and billing schedule)</label><label>HST rate %<input type="number" id="hstRate" min="0" max="20" step="0.5"></label></fieldset>
      <fieldset><legend>Billing schedule</legend><label class="chk"><input type="checkbox" id="billing">Include billing schedule</label>
        <div class="row2"><label>Deposit type<select id="depMode"><option value="pct">Percentage of fees</option><option value="fixed">Fixed amount</option></select></label><label id="depLbl">Deposit on signing<input type="number" id="deposit" min="0" step="5"></label></div>
        <label>Balance due<input id="balLabel" placeholder="Due upon completion of the financial statements"></label><p class="hint" id="split"></p></fieldset>
      <fieldset><legend>Welcome email</legend><label>Subject<input id="subject" placeholder="Welcome to AoA Accounting &amp; Financial Services"></label><label>Personal note (optional)<textarea id="note"></textarea></label></fieldset>
      <fieldset><legend>Adobe e-signature</legend><label class="chk"><input type="checkbox" id="adobe">Add Adobe Sign fields for the client (Signature, Name &amp; Title, Date)</label></fieldset>
      <fieldset><legend>Signed by</legend><div class="row2"><label>Name<input id="signer"></label><label>Title<input id="signerTitle"></label></div></fieldset>
    </form>
    <section class="pvw"><div class="muted small" style="margin-bottom:6px">Live preview – blank fields are left out</div><article class="paper"><div class="banner"><img data-logo alt=""><div class="n">AoA Accounting &amp;<br>Financial Services<i>Rely on us, we rely on experience.</i></div><div class="c">(647) 861-9993<br>jasmeetsingh@aoaaccounting.com<br><b>aoaaccounting.com</b></div></div><div id="letter"></div></article></section></div>`;
  const $e = id => el.querySelector('#' + id);
  const lg = el.querySelector('[data-logo]'); if (S.info && S.info.logo) lg.src = S.info.logo; else lg.remove();
  const FIELDS = ['depMode', 'email', 'cc', 'subject', 'note', 'date', 'corp', 'contact', 'title', 'salutation', 'street', 'city', 'prov', 'postal', 'extra', 'hstRate', 'deposit', 'balLabel', 'signer', 'signerTitle'];
  const CHECKS = ['bk', 't2', 'gst', 't1', 'showHst', 'billing', 'adobe'];
  function renderFees() {
    const box = $e('fees'); box.innerHTML = '';
    LS.fees.forEach((f, i) => {
      const r = document.createElement('div'); r.className = 'feeline' + (f.fut ? ' fut' : '');
      r.innerHTML = `<input placeholder="Year, e.g. 2026" data-k="y" value="${esc(f.y || '')}"><input type="number" step="0.01" min="0" placeholder="Fee" data-k="a" value="${f.a === '' || f.a == null ? '' : f.a}"><input type="number" step="0.01" min="0" placeholder="to (optional)" data-k="b" value="${f.b === '' || f.b == null ? '' : f.b}"><button type="button" class="btn sm" data-x ${LS.fees.length < 2 ? 'style="visibility:hidden"' : ''}>×</button><label class="chk small"><input type="checkbox" data-fut ${f.fut ? 'checked' : ''}>Future year (estimate only, not billed now)</label>`;
      r.querySelectorAll('[data-k]').forEach(inp => inp.oninput = () => { const k = inp.dataset.k; LS.fees[i][k] = k === 'y' ? inp.value : (inp.value === '' ? '' : Number(inp.value)); update(); });
      r.querySelector('[data-fut]').onchange = ev => { LS.fees[i].fut = ev.target.checked; r.classList.toggle('fut', ev.target.checked); update(); };
      r.querySelector('[data-x]').onclick = () => { LS.fees.splice(i, 1); renderFees(); update(); };
      box.appendChild(r);
    });
  }
  function load() { FIELDS.forEach(k => $e(k).value = LS[k] ?? ''); CHECKS.forEach(k => $e(k).checked = !!LS[k]); renderFees(); }
  function update() {
    const m = EL.buildModel(LS);
    $e('letter').innerHTML = EL.renderHTML(m, EL.TERMS);
    $e('tot').textContent = m.totalText; $e('feeDesc').textContent = EL.feeLabel(LS);
    $e('hstRate').disabled = !LS.showHst; $e('deposit').disabled = $e('balLabel').disabled = !LS.billing;
    $e('depLbl').firstChild.textContent = LS.depMode === 'fixed' ? 'Deposit on signing ($)' : 'Deposit on signing (%)';
    $e('split').textContent = LS.billing && m.depText ? `${m.depText} on signing, ${m.balText} later (plus HST).` : '';
    const miss = [['date', 'date'], ['corp', 'corporation name'], ['contact', 'contact name'], ['street', 'street address'], ['city', 'city'], ['postal', 'postal code']].filter(([k]) => !(LS[k] || '').trim()).map(x => x[1]);
    $e('eMiss').hidden = !miss.length; $e('eMiss').textContent = miss.length ? 'Left blank, so not shown in the letter: ' + miss.join(', ') + '.' : '';
    save();
  }
  FIELDS.forEach(k => $e(k).addEventListener('input', ev => { LS[k] = ev.target.value; update(); }));
  CHECKS.forEach(k => $e(k).addEventListener('change', ev => { LS[k] = ev.target.checked; update(); }));
  $e('addFee').onclick = () => { LS.fees.push({ y: '', a: '', b: '' }); renderFees(); update(); };
  const pick = $e('ePick');
  if (pick) { const L = await tc('corpList', { status: 'Active' }); pick.innerHTML += L.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); pick.onchange = () => { if (pick.value) go('engage', { corp: pick.value }); }; }
  $e('eNew').onclick = () => run(async () => { if (!await confirmBox('Clear this letter and start again?', 'Clear')) return; try { localStorage.removeItem(key); localStorage.removeItem('aoa-eng-blank'); localStorage.setItem('aoa-eng-last', JSON.stringify({ corp: '', job: '' })); } catch (_) { } go('engage', { fresh: 1 }); });
  async function makePdf() {
    await engLibs();
    const L = await api.call('logo:pdf');
    const dd = EL.buildPDF(EL.buildModel(LS), EL.TERMS, L.white, L.dark);
    let bytes = await new Promise(res => window.pdfMake.createPdf(dd).getBuffer(res));
    if (LS.adobe) bytes = await EL.addSignFields(new Uint8Array(bytes), window.PDFLib);
    return new Uint8Array(bytes);
  }
  const fileName = () => ('Engagement Letter - ' + ((LS.corp || '').trim() || 'Client')).replace(/[\\/:*?"<>|]+/g, '').slice(0, 120) + '.pdf';
  async function savePdf(silentFolder) {
    const bytes = await makePdf();
    return api.call('engage:save', { name: fileName(), bytes, corpId: corp ? corp.id : null, folder: corp ? corp.folder : '', ask: !silentFolder });
  }
  $e('ePdf').onclick = () => run(async () => { const f = await savePdf(false); if (f) toast('Saved: ' + f.split(/[\\/]/).pop()); });
  $e('eSign').onclick = () => run(async () => {
    const info = await api.call('esign:info');
    if (!info.configured) { const f0 = await savePdf(true); if (!f0) return; return acrobatBox(job ? 'T2' : 'CORP', job ? job.id : (corp ? corp.id : 0), { name: LS.corp || 'Client' }, [LS.email].filter(Boolean), info, null, f0); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((LS.email || '').trim())) throw new Error('Enter the client email first.');
    if (!await confirmBox(`Save the letter to the client folder and send it to ${esc(LS.email)} for signature through Adobe Sign (from ${esc(info.email)})?`, 'Send')) return;
    const f = await savePdf(true); if (!f) return;
    await api.call('esign:send', { kind: job ? 'T2' : 'CORP', ref: job ? job.id : (corp ? corp.id : 0), docKind: 'Engagement letter', file: f, name: `${LS.corp || 'Client'} – Engagement letter`, signers: [{ email: LS.email.trim(), order: 1 }], ccs: LS.cc ? [LS.cc.trim()] : [], message: 'Please review and sign our engagement letter. Thank you – AoA Accounting & Financial Services', place: !LS.adobe });
    toast(LS.adobe ? 'Sent for signature through Adobe Sign.' : 'Opened in Adobe – place the signature boxes and click Send.');
  });
  $e('eMail').onclick = () => run(async () => {
    const to = (LS.email || '').trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new Error('Enter the client email first.');
    const w = EL.welcomeEmail(LS, EL.buildModel(LS)); const ms = await api.call('ms:info');
    if (ms.connected) { if (!await confirmBox(`Send the welcome email to ${esc(to)} from ${esc(ms.email)}?`, 'Send')) return; await api.call('mail:send', { kind: job ? 'T2' : 'CORP', ref: job ? job.id : (corp ? corp.id : ''), to, cc: LS.cc, subject: w.subject, html: w.html, template: 'Welcome' }); toast('Welcome email sent.'); }
    else { await api.call('mail:compose', { kind: job ? 'T2' : 'CORP', ref: job ? job.id : (corp ? corp.id : ''), to, cc: LS.cc, subject: w.subject, html: w.html, template: 'Welcome' }); toast('Opened as a draft – review and click Send.'); }
  });
  load(); update();
};
