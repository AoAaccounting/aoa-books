'use strict';
// App lock: a PIN asked when AoA Books starts and after some idle minutes (client SINs and returns are on screen).
const LOCK = { on: false, minutes: 10, last: Date.now(), shown: false };
async function lockInit() {
  try { Object.assign(LOCK, await api.call('lock:info')); } catch (_) { return; }
  ['mousemove', 'keydown', 'mousedown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { if (!LOCK.shown) LOCK.last = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => { if (LOCK.on && !LOCK.shown && Date.now() - LOCK.last > LOCK.minutes * 60000) lockShow(); }, 15000);
  document.addEventListener('keydown', e => { if (LOCK.on && e.ctrlKey && e.key.toLowerCase() === 'l' && !LOCK.shown) { e.preventDefault(); lockShow(); } });
  if (LOCK.on) lockShow();
}
function lockShow() {
  LOCK.shown = true;
  const d = document.createElement('div'); d.id = 'applock';
  d.style.cssText = 'position:fixed;inset:0;z-index:100000;background:linear-gradient(135deg,#071634,#0E285D);display:flex;align-items:center;justify-content:center;color:#fff;font-family:inherit';
  d.innerHTML = `<div style="text-align:center;width:300px"><div style="font-size:22px;font-weight:700;margin-bottom:6px">AoA Books is locked</div><div style="opacity:.75;margin-bottom:16px">Enter your PIN</div>
    <input id="lockpin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" style="width:100%;font-size:22px;text-align:center;letter-spacing:8px;padding:10px;border-radius:12px;border:0">
    <div id="lockmsg" style="min-height:20px;margin-top:10px;color:#FFC94D"></div></div>`;
  document.body.appendChild(d);
  const i = d.querySelector('#lockpin'); setTimeout(() => i.focus(), 50);
  const tryIt = async () => { const m = d.querySelector('#lockmsg'); try { if (await api.call('lock:check', i.value)) { d.remove(); LOCK.shown = false; LOCK.last = Date.now(); } else { m.textContent = 'Wrong PIN.'; i.value = ''; } } catch (e) { m.textContent = e.message; i.value = ''; } };
  i.addEventListener('keydown', e => { if (e.key === 'Enter') tryIt(); });
  i.addEventListener('input', () => { if (i.value.length >= 4 && /^\d+$/.test(i.value)) clearTimeout(i._t), i._t = setTimeout(tryIt, 600); });
}
// settings card (Connections & settings)
function lockCard() {
  return `<div class="card"><h2>App lock</h2><div class="small">Ask for a PIN when AoA Books opens and after it sits idle (Ctrl+L locks it now). The PIN is kept only on this PC.</div><div data-lockbox class="small" style="margin-top:8px">…</div></div>`;
}
async function wireLockCard(el) {
  const box = $('[data-lockbox]', el); if (!box) return;
  const i = await api.call('lock:info');
  box.innerHTML = `${i.on ? `<span class="tag ok">On</span> locks after ${i.minutes} idle minutes.` : '<span class="tag">Off</span>'}
    <div class="row" style="margin-top:8px">${i.on ? '<input data-lold type="password" placeholder="Current PIN" style="width:120px">' : ''}<input data-lpin type="password" inputmode="numeric" placeholder="${i.on ? 'New PIN (blank = turn off)' : 'New PIN (4–8 digits)'}" style="width:190px"><label class="row small">Lock after <input data-lmin type="number" min="1" max="240" value="${i.minutes}" style="width:60px"> min</label><button class="btn" data-lset>${i.on ? 'Change' : 'Turn on'}</button></div>`;
  $('[data-lset]', box).onclick = () => run(async () => { const old = $('[data-lold]', box); const r = await api.call('lock:set', $('[data-lpin]', box).value, $('[data-lmin]', box).value, old ? old.value : ''); Object.assign(LOCK, r); toast(r.on ? 'App lock is on.' : 'App lock is off.'); wireLockCard(el); });
}
