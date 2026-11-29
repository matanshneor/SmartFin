/* "Your 2026": the yearly summary screen (Matan, 1.11). Opens on tapping any
 * button with `data-year-recap="<year>"`, and only whoever tapped sees it. The
 * comparison with the previous year comes from the server only when the
 * previous year is full; otherwise it simply isn't there.
 *
 * A summary, not another month page (Matan, 29.11): three equal numbers at the
 * top, then short cards with one subject each. No month-by-month chart or
 * table: that is the comparison page, and the button that opens this sits
 * right under its table. */
(function () {
    'use strict';
    const overlay = document.getElementById('yearRecap');
    if (!overlay) return;
    const body = document.getElementById('yrBody');
    const figs = document.getElementById('yrFigs');
    const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי',
                    'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
    const esc = window.escapeHtml;
    const money = n => '₪' + Math.round(Math.abs(n)).toLocaleString('he-IL');
    let lastFocus = null;

    // The site's line icons (`backend/icons.py`), for a screen built in JS
    const ICONS = {
        calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
        pie:      '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
        chart:    '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
        star:     '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
        users:    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
        target:   '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
        up:       '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
        down:     '<path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>'
    };
    function icon(name) {
        return '<svg class="ui-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
             + 'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>';
    }
    // A minus before the ₪, as everywhere on the site
    const signed = n => (Math.round(n) < 0 ? '-' : '') + money(n);

    // A short card with one subject, like "ספטמבר נסגר" on the home page (Matan, 29.11)
    function card(iconName, title, inner) {
        return '<section class="recap-card yr-card"><div class="recap-head"><span class="recap-icon" aria-hidden="true">' + icon(iconName)
             + '</span><h3 class="recap-title">' + title + '</h3></div>' + inner + '</section>';
    }
    function fig(cls, label, value) {
        return '<div class="recap-fig ' + cls + '"><span class="recap-fig-label">' + label + '</span><span class="recap-fig-value">' + money(value) + '</span></div>';
    }
    function chip(cls, label, value) {
        return '<div class="kpi-chip"><p class="kpi-label">' + label + '</p><p class="kpi-value ' + cls + '">' + money(value) + '</p></div>';
    }
    // A record says what it measures: the kind (in its colour) and the question
    // in words, then the answer (Matan, 29.11: "not clear what is an expense,
    // what is savings, what is the balance")
    const KINDS = { inc: 'הכנסות', exp: 'הוצאות', sav: 'חיסכון', bal: 'מאזן' };
    function peak(kind, what, answer, amount, hint) {
        return '<li class="yr-peak ' + kind + '"><span class="yr-peak-kind"><i aria-hidden="true"></i><b>' + KINDS[kind] + '</b> · ' + what + '</span>'
             + '<span class="yr-peak-what">' + answer + '</span><span class="yr-peak-amount">' + amount + '</span>'
             + (hint ? '<span class="yr-peak-hint">' + hint + '</span>' : '') + '</li>';
    }
    function versus(good, iconName, text, amount) {
        const cls = good ? 'good' : 'bad';
        return '<li><span class="recap-line-icon ' + cls + '" aria-hidden="true">' + icon(iconName) + '</span>'
             + '<span class="yr-vs-text">' + text + '</span><span class="yr-vs-amount ' + cls + '">' + amount + '</span></li>';
    }

    // Who brought in and who spent: one bar split between the people, each in
    // the colour they have everywhere on the site, and a row per person
    function who(label, people) {
        const cls = m => 'owner-' + (m.color === null || m.color === undefined ? 'shared' : m.color);
        let bar = '<div class="yr-who-bar" aria-hidden="true">', rows = '<ul class="yr-who-list">';
        people.forEach(function (m) {
            bar += '<span class="' + cls(m) + '" style="flex-grow:' + Math.max(m.share, 1) + '"><i></i></span>';
            rows += '<li><span class="yr-who-dot ' + cls(m) + '" aria-hidden="true"><i></i></span><span class="yr-who-name">' + esc(m.name) + '</span>'
                  + '<span class="yr-who-amount">' + money(m.total) + '<small>' + m.share + '%</small></span></li>';
        });
        return '<div class="yr-who"><p class="yr-who-label">' + label + '</p>' + bar + '</div>' + rows + '</ul></div>';
    }

    function render(d) {
        // During the year, a checkpoint, "2026 עד עכשיו"; at the end of the
        // year, "2026 שלכם" (Matan, 1.11)

        const now = new Date();
        document.getElementById('yrKicker').textContent = d.partial ? 'איפה אתם עומדים השנה' : 'הסיכום השנתי';
        document.getElementById('yrTitle').textContent = d.year + (d.partial ? ' עד עכשיו' : ' שלכם');
        document.getElementById('yrSub').textContent = (d.partial ? 'נכון ל-' + now.getDate() + '.' + (now.getMonth() + 1) + ' · ' : '')
            + d.count.toLocaleString('he-IL') + ' עסקאות נרשמו השנה';
        // Three equal numbers at the top, no single huge one (Matan, 29.11)
        figs.innerHTML = chip('income', 'הכנסות', d.income) + chip('expense', 'הוצאות', d.expense) + chip('savings', 'חיסכון', d.savings);
        figs.hidden = false;

        // An average month, and the year's balance: income minus expenses minus
        // savings, the same balance as on the home page and in the comparison
        const many = d.active_months > 1;
        const net = '<p class="yr-net"><span>מאזן השנה</span><b class="' + (Math.round(d.remaining) < 0 ? 'bad' : 'good') + '">' + signed(d.remaining) + '</b></p>';
        let html = many && d.averages
            ? card('calendar', 'בממוצע לחודש', '<div class="recap-figures">' + fig('income', 'הכנסות', d.averages.income)
                   + fig('expense', 'הוצאות', d.averages.expense) + fig('savings', 'חיסכון', d.averages.savings) + '</div>' + net)
            : card('calendar', 'המאזן', net);

        if (d.top.length) {
            const lead = d.top[0].total || 1;
            let rank = '<ol class="yr-rank">';
            d.top.forEach(function (c, i) {
                rank += '<li><span class="yr-rank-n" aria-hidden="true">' + (i + 1) + '</span><span class="yr-rank-name">' + esc(c.icon) + ' ' + esc(c.name) + '</span>'
                      + '<span class="yr-rank-amount">' + money(c.total) + '<small>' + c.share + '%</small></span>'
                      + '<span class="yr-rank-bar" aria-hidden="true"><i style="width:' + Math.max(2, Math.round(c.total / lead * 100)) + '%"></i></span></li>';
            });
            html += card('pie', 'על מה הוצאתם הכי הרבה', rank + '</ol>');
        }

        // Only for a family of more than one, and only the types it shows
        // "whose" for (Matan, 29.11)
        if (d.members) {
            const inc = d.members.income, exp = d.members.expense;
            html += card('users', inc && exp ? 'מי הכניס ומי הוציא' : inc ? 'מי הכניס יותר' : 'מי הוציא יותר',
                         (inc ? who('הכנסות', inc) : '') + (exp ? who('הוצאות', exp) : ''));
        }

        if (d.compare) {
            const k = d.compare;
            let cmp = '';
            if (Math.round(k.expense_diff)) cmp += k.expense_diff < 0
                ? versus(true, 'down', 'הוצאתם פחות', money(k.expense_diff))
                : versus(false, 'up', 'הוצאתם יותר', money(k.expense_diff));
            if (Math.round(k.savings_diff)) cmp += k.savings_diff > 0
                ? versus(true, 'up', 'חסכתם יותר', money(k.savings_diff))
                : versus(false, 'down', 'חסכתם פחות', money(k.savings_diff));
            if (k.up) cmp += versus(false, 'up', '<b>' + esc(k.up.name) + '</b> עלה', k.up.pct + '%');
            if (k.down) cmp += versus(true, 'down', '<b>' + esc(k.down.name) + '</b> ירד', Math.abs(k.down.pct) + '%');
            if (cmp) html += card('chart', d.partial ? 'מול אותה תקופה ב-' + k.year : 'מול ' + k.year, '<ul class="recap-lines yr-vs">' + cmp + '</ul>');
        }

        // "The month with the most…" says nothing when there is one month
        const pk = d.peaks || {};
        let peaks = '';
        if (many && pk.income) peaks += peak('inc', 'החודש עם הכי הרבה הכנסות', MONTHS[pk.income.month - 1], money(pk.income.amount));
        if (many && pk.expense) peaks += peak('exp', 'החודש עם הכי הרבה הוצאות', MONTHS[pk.expense.month - 1], money(pk.expense.amount));
        if (many && pk.savings) peaks += peak('sav', 'החודש שבו חסכתם הכי הרבה', MONTHS[pk.savings.month - 1], money(pk.savings.amount));
        if (many && pk.balance) peaks += peak('bal', 'החודש עם המאזן הכי טוב', MONTHS[pk.balance.month - 1], signed(pk.balance.amount),
                                              'מאזן הוא מה שנשאר מההכנסות אחרי ההוצאות והחיסכון');
        if (peaks) html += card('star', d.partial ? 'שיאי השנה עד עכשיו' : 'שיאי השנה', '<ul class="yr-peaks">' + peaks + '</ul>');

        // The projects in a card of their own (Matan, 29.11)
        if (d.projects.length) {
            let pr = '<ul class="yr-projects">';
            d.projects.forEach(function (p) {
                pr += '<li><span>' + esc(p.icon) + ' ' + esc(p.name) + '</span><b>' + money(p.total) + '</b></li>';
            });
            html += card('target', 'הפרויקטים של השנה', pr + '</ul>');
        }
        html += '<button type="button" class="yr-done" data-yr-close>סגירה</button>';
        body.innerHTML = html;
    }

    function open(year, trigger) {
        lastFocus = trigger || document.activeElement;
        document.getElementById('yrTitle').textContent = year;
        document.getElementById('yrSub').textContent = '';
        figs.hidden = true;
        figs.innerHTML = '';
        body.innerHTML = '<p class="yr-loading">מכינים את הסיכום…</p>';
        overlay.hidden = false;
        document.body.style.overflow = 'hidden';
        requestAnimationFrame(function () { overlay.classList.add('open'); document.getElementById('yrClose').focus(); });
        fetch('/api/year-recap?year=' + encodeURIComponent(year))
            .then(r => r.json().then(d => { if (!r.ok) throw new Error(d.error || 'לא הצלחנו לטעון את הסיכום'); return d; }))
            .then(render)
            .catch(function (e) { body.innerHTML = '<p class="yr-loading">' + esc(e.message) + '</p>'; });
    }

    function close() {
        overlay.classList.remove('open');
        document.body.style.overflow = '';
        setTimeout(function () { overlay.hidden = true; }, 250);
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    document.addEventListener('click', function (e) {
        const t = e.target.closest && e.target.closest('[data-year-recap]');
        if (t) { open(t.dataset.yearRecap, t); return; }
        if (!overlay.hidden && (e.target === overlay || e.target.closest('#yrClose, [data-yr-close]'))) close();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !overlay.hidden) close();
    });
})();
