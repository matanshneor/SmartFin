// Runs in the page after it has drawn itself: the few things the proposal needs that CSS alone can't do
(() => {
  const ring = (size, r, w, share, id) => `<svg width="${size}" height="${size}" viewBox="0 0 236 236" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9B95C"/><stop offset="1" stop-color="#9A7420"/></linearGradient></defs>
    <circle cx="118" cy="118" r="${r}" fill="none" stroke="rgba(34,28,16,.08)" stroke-width="${w}"/>
    <circle cx="118" cy="118" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${share * 2 * Math.PI * r} 999" transform="rotate(-90 118 118)"/></svg>`;
  const num = s => parseFloat(String(s).replace(/[^\d.-]/g, '')) || 0;

  // tab icons of the proposal
  const I = { '/': '<path d="M3.5 10.8 12 3.5l8.5 7.3V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-6H9.2v6H5A1.5 1.5 0 0 1 3.5 19z"/>',
    '/month': '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    '/months': '<path d="M5 20v-8M12 20V5M19 20v-11"/>',
    '/projects': '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    '/settings': '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>' };
  document.querySelectorAll('.bottom-nav .nav-item').forEach(a => { const p = I[a.getAttribute('href')]; if (p) a.querySelector('.nav-icon').innerHTML = `<svg viewBox="0 0 24 24">${p}</svg>`; });

  // home: the month's balance inside a ring that shows how much of the income is left
  const bal = document.getElementById('homeBalance');
  if (bal && !bal.hidden && !bal.classList.contains('iv-ring')) {
    const left = num(document.getElementById('homeBalanceAmount').textContent), sub = document.getElementById('homeBalanceSub');
    const income = num(sub.textContent);
    bal.classList.add('iv-ring');
    bal.insertAdjacentHTML('afterbegin', ring(236, 106, 5, income ? Math.max(0, Math.min(1, left / income)) : 0, 'ivHome'));
    sub.textContent = sub.textContent.replace(' הכנסות החודש', '');
  }

  // projects: the share used, as a number the ring can read
  document.querySelectorAll('.project-tile-pct').forEach(e => e.style.setProperty('--p', Math.min(100, num(e.textContent))));

  // one project: the ring, above the three columns
  const bar = document.querySelector('#projectBar [role="progressbar"]'), totals = document.getElementById('projectTotals');
  if (bar && totals && !document.querySelector('.iv-pring')) {
    const pct = num(bar.getAttribute('aria-valuenow'));
    totals.insertAdjacentHTML('beforebegin', `<div class="iv-pring">${ring(190, 106, 6, pct / 100, 'ivProj')}<span>נוצלו</span><b>${pct}%</b><span>מהתקציב</span></div>`);
  }

  // settings: the account lives behind the profile card, not in the list
  document.querySelectorAll('.settings-group').forEach(g => { const t = g.querySelector('.group-title'); if (t && t.textContent.trim() === 'החשבון שלי') g.classList.add('iv-acct'); });

  // settings: the profile card sits in the page, under the coloured top
  const prof = document.querySelector('.hero-profile'), groups = document.querySelector('.settings-groups');
  if (prof && groups && prof.parentNode !== groups.parentNode) { groups.before(prof); prof.classList.add('iv-prof'); }

  // the + stays on every page with the bar
  const nav = document.querySelector('.bottom-nav'); let fab = document.querySelector('.fab');
  if (nav && !fab) { fab = document.createElement('button'); fab.className = 'fab'; fab.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'; nav.after(fab); }
  if (fab && document.body.classList.contains('settings-page')) { fab.hidden = false; fab.classList.add('iv-fab'); }

  // settings: the two actions under the list
  document.querySelectorAll('main a, main button').forEach(e => { const t = e.textContent.trim();
    if (t === 'ייבוא עסקאות מחברת האשראי') e.classList.add('iv-line');
    if (t === 'התנתקות') e.classList.add('iv-txt'); });
})();
