'use strict';
// menu button on small screens; the menu closes after picking a screen
document.addEventListener('click', e => {
  if (e.target.closest('#menubtn')) { document.body.classList.toggle('navopen'); return; }
  if (document.body.classList.contains('navopen') && (e.target.closest('#nav a') || !e.target.closest('#side'))) document.body.classList.remove('navopen');
}, true);
