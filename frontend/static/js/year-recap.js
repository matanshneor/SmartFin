/* "Your 2026": the yearly summary screen (Matan, 1.11). Opens on tapping any
 * button with `data-year-recap="<year>"`, and only whoever tapped sees it. The
 * comparison with the previous year comes from the server only when the
 * previous year is full; otherwise it simply isn't there.
 *
 * A summary, not another month page (Matan, 29.11): three equal numbers at the
 * top, then short cards with one subject each. No month-by-month chart or
 * table: that is the comparison page, and the button that opens this sits
 * right under its table.
 *
 * The same screen sums up a month (Matan, 1.12: "the same page, only for the
 * month"): the button on "נובמבר נסגר" on the home page, `data-month-recap="2026-11"`,
 * from `/api/month-recap`. In place of the year's record months it has the
 * month's biggest expenses. */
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

    // A category opens what it is made of under it. `month`: the month's
    // summary, its expenses one by one with the day (Matan, 4.12). The year's
    // (Matan, 7.12): the same description as one row with how many times it
    // came, and whatever is left in one last row (`c.more`).
    const times = n => n === 2 ? 'פעמיים' : n + ' פעמים';
    function topCard(top, month) {
        const lead = top[0].total || 1;
        let rank = '<ol class="yr-rank">';
        top.forEach(function (c, i) {
            const open = !!(c.rows && c.rows.length);
            const row = '<span class="yr-rank-n" aria-hidden="true">' + (i + 1) + '</span><span class="yr-rank-name">' + esc(c.icon) + ' ' + esc(c.name) + '</span>'
                  + '<span class="yr-rank-amount">' + money(c.total) + '<small>' + c.share + '%</small>'
                  + (open ? '<span class="yr-rank-chev" aria-hidden="true"></span>' : '') + '</span>'
                  + '<span class="yr-rank-bar" aria-hidden="true"><i style="width:' + Math.max(2, Math.round(c.total / lead * 100)) + '%"></i></span>';
            if (!open) { rank += '<li>' + row + '</li>'; return; }
            let list = '<ul class="yr-projects yr-biggest yr-rank-rows" hidden>';
            c.rows.forEach(function (r) {
                const note = month ? r.day + '.' + month : (r.count > 1 ? times(r.count) : '');
                list += '<li><span>' + esc(r.name) + (note ? ' <small>' + note + '</small>' : '') + '</span><b>' + money(r.total) + '</b></li>';
            });
            if (c.more) list += '<li class="yr-rank-more"><span>עוד ' + c.more.count + ' הוצאות</span><b>' + money(c.more.total) + '</b></li>';
            rank += '<li class="yr-rank-item"><button type="button" class="yr-rank-btn" aria-expanded="false">' + row + '</button>' + list + '</ul></li>';
        });
        return card('pie', 'על מה הוצאתם הכי הרבה', rank + '</ol>');
    }
    // Only for a family of more than one, and only the types it shows
    // "whose" for (Matan, 29.11)
    // `to` (the month's summary): each split is a link to the same split on
    // the month's page, where a tap on a person opens their transactions
    // (Matan, 1.12: "a tap should open the relevant place in the month's page")
    function membersCard(members, to) {
        const inc = members.income, exp = members.expense;
        const part = function (label, people, type) {
            const inner = who(label, people);
            return to ? '<a class="yr-who-link" href="' + to + '#members-' + type + '">' + inner
                        + '<span class="yr-who-more">לפירוט ה' + label + ' בעמוד החודש</span></a>' : inner;
        };
        return card('users', inc && exp ? 'מי הכניס ומי הוציא' : inc ? 'מי הכניס יותר' : 'מי הוציא יותר',
                    (inc ? part('הכנסות', inc, 'income') : '') + (exp ? part('הוצאות', exp, 'expense') : ''));
    }
    /* The month against the one before, said in full (Matan, 1.12: "not clear
     * at all"). "הוצאתם פחות ₪1,240" didn't say less than what: each row now
     * names what is measured, the difference in words, and both amounts with
     * their months. The categories come under a line of their own. */
    function compareMonthCard(d) {
        const k = d.compare, now = MONTHS[d.month - 1], then = MONTHS[k.month - 1];
        // A line per month: side by side they wrapped on a phone
        const both = (a, b) => '<span class="yr-cmp-both">ב' + now + ' <b>' + money(a) + '</b></span>'
                             + '<span class="yr-cmp-both">ב' + then + ' <b>' + money(b) + '</b></span>';
        // `moreIsGood`: more income or savings is good news, more expenses isn't
        const row = function (label, diff, a, b, moreIsGood) {
            const same = !Math.round(diff), more = diff > 0;
            const cls = same ? '' : (more === moreIsGood ? 'good' : 'bad');
            return '<li><span class="recap-line-icon ' + cls + '" aria-hidden="true">' + (same ? '' : icon(more ? 'up' : 'down')) + '</span>'
                 + '<span class="yr-cmp-text"><b>' + label + '</b>' + both(a, b) + '</span>'
                 + '<span class="yr-cmp-diff ' + cls + '">' + (same ? 'ללא שינוי' : money(diff) + (more ? ' יותר' : ' פחות')) + '</span></li>';
        };
        const cat = function (c, rose) {
            const cls = rose ? 'bad' : 'good';
            return '<li><span class="recap-line-icon ' + cls + '" aria-hidden="true">' + icon(rose ? 'up' : 'down') + '</span>'
                 + '<span class="yr-cmp-text"><b>' + esc(c.icon) + ' ' + esc(c.name) + '</b>' + both(c.now, c.before) + '</span>'
                 + '<span class="yr-cmp-diff ' + cls + '">' + (rose ? 'עלה ב-' : 'ירד ב-') + Math.abs(c.pct) + '%</span></li>';
        };
        let html = '<ul class="yr-cmp">' + row('הכנסות', k.income_diff, d.income, k.before.income, true)
                 + row('הוצאות', k.expense_diff, d.expense, k.before.expense, false)
                 + row('חיסכון', k.savings_diff, d.savings, k.before.savings, true) + '</ul>';
        if (k.up || k.down) {
            html += '<p class="yr-cmp-label">הקטגוריות שהשתנו הכי הרבה</p><ul class="yr-cmp">'
                  + (k.up ? cat(k.up, true) : '') + (k.down ? cat(k.down, false) : '') + '</ul>';
        }
        return card('chart', (d.partial ? 'בהשוואה לאותם ימים ב' : 'בהשוואה ל') + then, html);
    }
    function compareCard(k, title) {
        let cmp = '';
        if (Math.round(k.expense_diff)) cmp += k.expense_diff < 0
            ? versus(true, 'down', 'הוצאתם פחות', money(k.expense_diff))
            : versus(false, 'up', 'הוצאתם יותר', money(k.expense_diff));
        if (Math.round(k.savings_diff)) cmp += k.savings_diff > 0
            ? versus(true, 'up', 'חסכתם יותר', money(k.savings_diff))
            : versus(false, 'down', 'חסכתם פחות', money(k.savings_diff));
        if (k.up) cmp += versus(false, 'up', '<b>' + esc(k.up.name) + '</b> עלה', k.up.pct + '%');
        if (k.down) cmp += versus(true, 'down', '<b>' + esc(k.down.name) + '</b> ירד', Math.abs(k.down.pct) + '%');
        return cmp ? card('chart', title, '<ul class="recap-lines yr-vs">' + cmp + '</ul>') : '';
    }
    // The projects in a card of their own (Matan, 29.11)
    function projectsCard(projects, title) {
        let pr = '<ul class="yr-projects">';
        projects.forEach(function (p) {
            // Says what the amount is (Matan, 7.12): what went out on the
            // project, what was put aside in it, or each on a line of its own
            const amounts = (p.spent ? '<b><small>יצאו</small> ' + money(p.spent) + '</b>' : '')
                          + (p.saved ? '<b class="saved"><small>נחסכו</small> ' + money(p.saved) + '</b>' : '');
            pr += '<li><span>' + esc(p.icon) + ' ' + esc(p.name) + '</span><span class="yr-project-amounts">' + amounts + '</span></li>';
        });
        return card('target', title, pr + '</ul>');
    }
    function head(kicker, title, sub, d) {
        document.getElementById('yrKicker').textContent = kicker;
        document.getElementById('yrTitle').textContent = title;
        document.getElementById('yrSub').textContent = sub;
        // Three equal numbers at the top, no single huge one (Matan, 29.11)
        figs.innerHTML = chip('income', 'הכנסות', d.income) + chip('expense', 'הוצאות', d.expense) + chip('savings', 'חיסכון', d.savings);
        figs.hidden = false;
    }
    function renderMonth(d) {
        const now = new Date(), name = MONTHS[d.month - 1];
        head(d.partial ? 'איפה אתם עומדים החודש' : 'סיכום החודש',
             name + ' ' + d.year + (d.partial ? ' עד עכשיו' : ''),
             (d.partial ? 'נכון ל-' + now.getDate() + '.' + (now.getMonth() + 1) + ' · ' : '')
                 + d.count.toLocaleString('he-IL') + ' עסקאות נרשמו החודש', d);

        // The month's balance, as on the home page: income minus expenses
        // minus savings; and how much of the income was saved
        let html = card('calendar', 'המאזן',
            '<p class="yr-net"><span>מאזן החודש</span><b class="' + (Math.round(d.remaining) < 0 ? 'bad' : 'good') + '">' + signed(d.remaining) + '</b></p>'
            + (d.savings_rate ? '<p class="yr-net"><span>חסכתם מההכנסות</span><b>' + d.savings_rate + '%</b></p>' : ''));
        if (d.top.length) html += topCard(d.top, d.month);
        if (d.biggest.length) {
            let big = '<ul class="yr-projects yr-biggest">';
            d.biggest.forEach(function (b) {
                big += '<li><span>' + esc(b.icon) + ' ' + esc(b.name) + ' <small>' + b.day + '.' + d.month + '</small></span><b>' + money(b.total) + '</b></li>';
            });
            html += card('star', 'ההוצאות הגדולות של החודש', big + '</ul>');
        }
        if (d.members) html += membersCard(d.members, '/month?year=' + d.year + '&month=' + d.month);
        if (d.compare) html += compareMonthCard(d);
        if (d.projects.length) html += projectsCard(d.projects, 'הפרויקטים של החודש');
        body.innerHTML = html;   // closing is the ✕ at the top alone (Matan, 7.12)
    }

    function render(d) {
        // During the year, a checkpoint, "2026 עד עכשיו"; at the end of the
        // year, "2026 שלכם" (Matan, 1.11)

        const now = new Date();
        head(d.partial ? 'איפה אתם עומדים השנה' : 'הסיכום השנתי', d.year + (d.partial ? ' עד עכשיו' : ' שלכם'),
             (d.partial ? 'נכון ל-' + now.getDate() + '.' + (now.getMonth() + 1) + ' · ' : '')
                 + d.count.toLocaleString('he-IL') + ' עסקאות נרשמו השנה', d);

        // An average month, and the year's balance: income minus expenses minus
        // savings, the same balance as on the home page and in the comparison
        const many = d.active_months > 1;
        const net = '<p class="yr-net"><span>מאזן השנה</span><b class="' + (Math.round(d.remaining) < 0 ? 'bad' : 'good') + '">' + signed(d.remaining) + '</b></p>';
        let html = many && d.averages
            ? card('calendar', 'בממוצע לחודש', '<div class="recap-figures">' + fig('income', 'הכנסות', d.averages.income)
                   + fig('expense', 'הוצאות', d.averages.expense) + fig('savings', 'חיסכון', d.averages.savings) + '</div>' + net)
            : card('calendar', 'המאזן', net);

        if (d.top.length) html += topCard(d.top);
        if (d.members) html += membersCard(d.members);
        if (d.compare) html += compareCard(d.compare, d.partial ? 'מול אותה תקופה ב-' + d.compare.year : 'מול ' + d.compare.year);

        // "The month with the most…" says nothing when there is one month
        const pk = d.peaks || {};
        let peaks = '';
        if (many && pk.income) peaks += peak('inc', 'החודש עם הכי הרבה הכנסות', MONTHS[pk.income.month - 1], money(pk.income.amount));
        if (many && pk.expense) peaks += peak('exp', 'החודש עם הכי הרבה הוצאות', MONTHS[pk.expense.month - 1], money(pk.expense.amount));
        if (many && pk.savings) peaks += peak('sav', 'החודש שבו חסכתם הכי הרבה', MONTHS[pk.savings.month - 1], money(pk.savings.amount));
        if (many && pk.balance) peaks += peak('bal', 'החודש עם המאזן הכי טוב', MONTHS[pk.balance.month - 1], signed(pk.balance.amount),
                                              'מאזן הוא מה שנשאר מההכנסות אחרי ההוצאות והחיסכון');
        if (peaks) html += card('star', d.partial ? 'שיאי השנה עד עכשיו' : 'שיאי השנה', '<ul class="yr-peaks">' + peaks + '</ul>');

        if (d.projects.length) html += projectsCard(d.projects, 'הפרויקטים של השנה');
        body.innerHTML = html;   // closing is the ✕ at the top alone (Matan, 7.12)
    }

    // `title` until the data arrives; `draw` is the year's or the month's
    function open(url, title, draw, trigger) {
        lastFocus = trigger || document.activeElement;
        document.getElementById('yrKicker').textContent = '';
        document.getElementById('yrTitle').textContent = title;
        document.getElementById('yrSub').textContent = '';
        figs.hidden = true;
        figs.innerHTML = '';
        body.innerHTML = '<p class="yr-loading">מכינים את הסיכום…</p>';
        overlay.hidden = false;
        document.body.style.overflow = 'hidden';
        requestAnimationFrame(function () { overlay.classList.add('open'); document.getElementById('yrClose').focus(); });
        fetch(url)
            .then(r => r.json().then(d => { if (!r.ok) throw new Error(d.error || 'לא הצלחנו לטעון את הסיכום'); return d; }))
            .then(draw)
            .catch(function (e) { body.innerHTML = '<p class="yr-loading">' + esc(e.message) + '</p>'; });
    }

    function close() {
        overlay.classList.remove('open');
        document.body.style.overflow = '';
        setTimeout(function () { overlay.hidden = true; }, 250);
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    document.addEventListener('click', function (e) {
        // A category of the month: its expenses open under it
        const cat = e.target.closest && e.target.closest('.yr-rank-btn');
        if (cat) {
            const opened = cat.getAttribute('aria-expanded') !== 'true';
            cat.setAttribute('aria-expanded', String(opened));
            cat.nextElementSibling.hidden = !opened;
            return;
        }
        // "לפירוט … בעמוד החודש" (Matan, 4.12: "it doesn't open"). Opened from
        // that month's own page, the link only moved the page behind this
        // screen, which stayed open over it. Here: this screen closes, and the
        // page goes to the part (`sfGoToBreakdown`, month.js). Another page: the
        // link goes there, and the month page finds the part as it arrives.
        const go = e.target.closest && e.target.closest('.yr-who-link');
        if (go) {
            let u = null;
            try { u = new URL(go.href, location.href); } catch (err) { /* the link as it is */ }
            if (u && u.pathname === location.pathname && u.search === location.search && window.sfGoToBreakdown) {
                e.preventDefault();
                close();
                setTimeout(function () { window.sfGoToBreakdown(u.hash.slice(1)); }, 260);
            }
            return;
        }
        const t = e.target.closest && e.target.closest('[data-year-recap]');
        if (t) { open('/api/year-recap?year=' + encodeURIComponent(t.dataset.yearRecap), t.dataset.yearRecap, render, t); return; }
        const m = e.target.closest && e.target.closest('[data-month-recap]');
        if (m) { openMonth(m); return; }
        if (!overlay.hidden && (e.target === overlay || e.target.closest('#yrClose, [data-yr-close]'))) close();
    });
    function openMonth(el) { openMonthOf(el.dataset.monthRecap, el); }
    // "2026-11", or anything else for the month that just closed (the server
    // knows which)
    function openMonthOf(value, trigger) {
        const ym = String(value || '').split('-'), year = parseInt(ym[0], 10), month = parseInt(ym[1], 10);
        if (year && month >= 1 && month <= 12) {
            open('/api/month-recap?year=' + year + '&month=' + month, MONTHS[month - 1] + ' ' + year, renderMonth, trigger);
        } else {
            open('/api/month-recap', 'סיכום החודש', renderMonth, trigger);
        }
    }
    // The "month closed" notification lands on the home page with
    // `?month_recap=2026-11` (`push.month_closed`): the summary opens by
    // itself. The parameter is then dropped from the address, so a refresh or
    // "back" doesn't open it again.
    (function () {
        let asked = null;
        try { asked = new URLSearchParams(location.search).get('month_recap'); } catch (e) { return; }
        if (!asked) return;
        try {
            const url = new URL(location.href);
            url.searchParams.delete('month_recap');
            history.replaceState(history.state, '', url.pathname + url.search + url.hash);
        } catch (e) { /* the address stays; the summary still opens */ }
        openMonthOf(asked, null);
    })();
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !overlay.hidden) close();
    });
})();
