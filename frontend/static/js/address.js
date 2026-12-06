/* What a page reads from its own address (the frontend/backend split, step 4).
 *
 * Every page is one file, the same for every visitor and for every address it
 * is opened at, so the frontend service can serve it with no request to the
 * server (`deploy/frontend`, docs/two-services.md). What a page used to get
 * from the server per address is worked out here instead, from the address:
 *
 *   · the address of the screen's data (`data-view-url`): `/projects/<id>` asks
 *     for `/api/screens/project/<id>`, `/month?year=&month=` for that month,
 *     `/?welcome=1` for the welcome after onboarding (`viewUrlFor`);
 *   · on the month page, what the calendar alone says: the month's name, the
 *     arrows to the months around it, "back to the current month", the words
 *     of an empty month (`data-sf-cal`). By the same rules as `_month_args`,
 *     `_month_calendar` and `_month_label` in app.py, which stay the source of
 *     truth for the API; `tests/test_two_services.py` runs both on the same
 *     addresses and dates;
 *   · the landing page's demo month (`data-sf-now-month`).
 *
 * "Today" is Israel's, as on the server (`backend/clock.py`), not the phone's
 * own time zone.
 *
 * Loaded in `<head>` (base.html): there it starts asking for the screen's data
 * while the browser is still reading the page (`data-view-page`, as the
 * `<link rel="preload">` the server used to write). The page itself is filled
 * by core.js before any page script runs (`sfAddress.fill(document, …)`), and a
 * page fetched to swap in (a tab, another month) is filled before it is swapped
 * (`sfApplyHtml`). */
(function (root) {
    'use strict';

    const HEBREW_MONTHS = ['', 'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
                           'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

    /* Today in Israel: {year, month, day}. `at` (a Date) for the tests. */
    function now(at) {
        const d = at || new Date();
        try {
            const s = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric',
                                                         month: 'numeric', day: 'numeric' }).format(d);
            const m = /(\d+)\/(\d+)\/(\d+)/.exec(s);
            if (m) return { year: +m[3], month: +m[1], day: +m[2] };
        } catch (e) { /* no time zones here (very old phones): the phone's own day */ }
        return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
    }

    /* `int(value)` as Python reads a query value (`request.args.get(..., type=int)`):
     * spaces around, a sign, digits with `_` between them. `null` when it isn't one. */
    function pyInt(raw) {
        if (raw === null || raw === undefined) return null;
        const s = String(raw);
        if (!/^\s*[+-]?\d+(?:_\d+)*\s*$/.test(s)) return null;
        return parseInt(s.replace(/_/g, '').trim(), 10);
    }

    function params(search) {
        // `URLSearchParams` reads `+` as a space, as the server does
        try { return new URLSearchParams(search || ''); } catch (e) { return { has: function () { return false; } }; }
    }

    /* `_month_args`: the month `?year=&month=` asks for; the current one by default,
     * and for a value that isn't a month or a year in range */
    function monthArgs(search, today) {
        const t = today || now();
        const p = params(search);
        let year = p.has('year') ? pyInt(p.get('year')) : null;
        let month = p.has('month') ? pyInt(p.get('month')) : null;
        if (year === null) year = t.year;
        if (month === null) month = t.month;
        if (!(1 <= (month || 0) && (month || 0) <= 12)) month = t.month;
        if (!(1970 <= (year || 0) && (year || 0) <= 2100)) year = t.year;
        return { year: year, month: month };
    }

    /* `_month_label` */
    function monthLabel(year, month, today) {
        if (!(1 <= month && month <= 12)) month = (today || now()).month;
        return HEBREW_MONTHS[month] + ' ' + year;
    }

    function pad(n, width) { let s = String(n); while (s.length < width) s = '0' + s; return s; }

    /* `_month_calendar`, with the arrows' months and `YYYY-MM` */
    function monthCalendar(year, month, today) {
        const t = today || now();
        return {
            year: year, month: month,
            month_label: monthLabel(year, month, t),
            is_current: year === t.year && month === t.month,
            is_future: year > t.year || (year === t.year && month > t.month),
            key: pad(year, 4) + '-' + pad(month, 2),
            prev: month > 1 ? { year: year, month: month - 1 } : { year: year - 1, month: 12 },
            next: month < 12 ? { year: year, month: month + 1 } : { year: year + 1, month: 1 },
        };
    }

    function monthHref(m) { return '/month?year=' + m.year + '&month=' + m.month; }

    /* The address of the data of the screen at `href`, as the server wrote it
     * into the page before (`url_for('api_screen_…', …)`). `null`: not a screen
     * that loads its own. */
    function viewUrlFor(href) {
        let u;
        try { u = new URL(href, root.location ? root.location.href : 'http://x/'); } catch (e) { return null; }
        const path = u.pathname;
        const p = params(u.search);
        if (path === '/') return '/api/screens/home' + (p.get('welcome') === '1' ? '?welcome=1' : '');
        if (path === '/month') {
            const q = ['year', 'month'].filter(function (k) { return p.has(k); })
                .map(function (k) { return k + '=' + encodeURIComponent(p.get(k)); });
            return '/api/screens/month' + (q.length ? '?' + q.join('&') : '');
        }
        if (path === '/months' || path === '/projects' || path === '/settings') return '/api/screens' + path;
        let m = /^\/projects\/([^/]+)$/.exec(path);
        if (m && m[1] !== 'new') return '/api/screens/project/' + m[1];
        m = /^\/projects\/([^/]+)\/edit$/.exec(path);
        if (m) return '/api/screens/project/' + m[1] + '/edit';
        return null;
    }

    /* Every element `[data-sf-cal=name]`, also inside the page's `<template>`s */
    function each(doc, name, fn) {
        const sel = '[data-sf-cal="' + name + '"]';
        Array.prototype.forEach.call(doc.querySelectorAll(sel), fn);
        Array.prototype.forEach.call(doc.querySelectorAll('template'), function (t) {
            if (t.content) Array.prototype.forEach.call(t.content.querySelectorAll(sel), fn);
        });
    }

    /* What the month page says for the month at `search`: the words and
     * addresses `month_view.html` wrote from `_month_calendar` */
    function monthPage(search, today) {
        const a = monthArgs(search, today);
        const cal = monthCalendar(a.year, a.month, today);
        return {
            title: 'SmartFin+\u200e – ' + cal.month_label,
            label: cal.month_label,
            // `null`: the current month, which is the default and says so
            default_month: cal.is_current ? null : cal.key,
            subtitle: cal.is_current ? 'החודש הנוכחי' : null,
            back: cal.is_current ? null : { href: '/month', older: cal.is_future,
                                            text: cal.is_future ? '→ חזרה לחודש הנוכחי' : 'חזרה לחודש הנוכחי ←' },
            prev: monthHref(cal.prev),
            next: monthHref(cal.next),
            // "סיכום החודש": only a month that has ended
            recap: cal.is_current || cal.is_future ? null : cal.key,
            empty: cal.is_current ? 'אין עדיין עסקאות החודש' : 'לא נרשמו עסקאות ב' + cal.month_label,
            // which of the empty month's two sentences stays
            empty_sub: cal.is_current ? 'current' : 'other',
        };
    }

    function fillMonth(doc, main, u, today) {
        const m = monthPage(u.search, today);
        if (m.default_month) main.setAttribute('data-default-month', m.default_month);
        else main.removeAttribute('data-default-month');
        doc.title = m.title;
        each(doc, 'label', function (el) { el.textContent = m.label; });
        each(doc, 'subtitle', function (el) {
            el.textContent = '';
            if (!m.back) { el.textContent = m.subtitle; return; }
            const back = doc.createElement('a');
            back.href = m.back.href;
            back.className = 'back-to-current';
            if (m.back.older) back.setAttribute('data-older', 'true');
            back.textContent = m.back.text;
            el.appendChild(back);
        });
        each(doc, 'prev', function (el) { el.setAttribute('href', m.prev); });
        each(doc, 'next', function (el) { el.setAttribute('href', m.next); });
        each(doc, 'recap', function (el) {
            if (m.recap) el.setAttribute('data-month-recap', m.recap);
            else el.parentNode.removeChild(el);
        });
        each(doc, 'empty', function (el) { el.textContent = m.empty; });
        each(doc, m.empty_sub === 'current' ? 'other' : 'current', function (el) { el.parentNode.removeChild(el); });
    }

    /* Writes into `doc` (this document, or one parsed to swap in) what the
     * server used to write for the address `href`. Safe to run twice. */
    function fill(doc, href, today) {
        let u;
        try { u = new URL(href, root.location ? root.location.href : 'http://x/'); } catch (e) { return; }
        const holder = doc.querySelector('main [data-view-url]');
        if (holder) {
            const api = viewUrlFor(u.href);
            if (api) holder.setAttribute('data-view-url', api);
        }
        const main = doc.querySelector('main[data-sf-cal="month"]');
        if (main) fillMonth(doc, main, u, today);
        const t = today || now();
        Array.prototype.forEach.call(doc.querySelectorAll('[data-sf-now-month]'), function (el) {
            el.textContent = monthLabel(t.year, t.month, t);
        });
    }

    root.sfAddress = { now: now, pyInt: pyInt, monthArgs: monthArgs, monthLabel: monthLabel,
                       monthCalendar: monthCalendar, monthHref: monthHref, monthPage: monthPage, viewUrlFor: viewUrlFor, fill: fill };

    if (typeof document === 'undefined') return;
    // In `<head>` of a screen that loads its own data: its data, asked for now
    const me = document.currentScript;
    if (me && me.hasAttribute('data-view-page') && document.head) {
        const api = viewUrlFor(root.location.href);
        if (api) {
            const link = document.createElement('link');
            link.rel = 'preload';
            link.href = api;
            link.as = 'fetch';
            link.crossOrigin = 'anonymous';
            document.head.appendChild(link);
        }
    }
    // At the end of a page with no core.js (the landing page): fill it now
    if (document.body) fill(document, root.location.href);
})(typeof window !== 'undefined' ? window : globalThis);
