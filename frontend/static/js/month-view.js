/* The month page that loads its own data (`month_view.html`, the
 * frontend/backend split).
 *
 * The page arrives with only what the calendar says (the month's name and the
 * arrows). This file asks `/api/screens/month` and builds the balance, the
 * tiles and every section from the page's `<template>`s. Every amount and
 * sentence arrives ready from the server, and every row's `data-*` as the
 * server-built page wrote them, so `month.js` (opening a category, the
 * all-transactions screen, the charts, the sticky header, budgets) and
 * `transactions.js` (editing a row) work on it unchanged: they are delegated,
 * and redraw on the events below.
 *
 * Four moments ask for the data:
 *   · the page opens;
 *   · the user arrives from another tab, or pages to another month
 *     (`softNavigate`): the empty page of that month was swapped in, and
 *     `sf:refreshed` says so. Paging asks ahead (`sfMonthPrefetch`, called
 *     by `month.js` as the swipe starts), so the month usually arrives filled;
 *   · something was saved (`softReload`): asked again and redrawn in place.
 *
 * The data for the charts is written into `main` as `sf-view-data`, where
 * `month.js` reads it, and the budgets sheet's as `sf-budgets`. Everything else
 * is written with `textContent`: names and descriptions are the user's own
 * text. A failed first load says so and offers another try; it never shows the
 * "no transactions" state. */
(function () {
const VIEW = 'monthView';
const byId = id => document.getElementById(id);
const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
};
const clone = id => byId(id).content.cloneNode(true);
const first = id => byId(id).content.firstElementChild.cloneNode(true);
const slot = (root, name) => root.querySelector('[data-slot="' + name + '"]');
function put(el, text) {
    if (text == null) el.remove(); else el.textContent = text;
}
function json(id, data) {
    const el = document.createElement('script');
    el.type = 'application/json';
    el.id = id;
    el.textContent = JSON.stringify(data);
    return el;
}

// ── A transaction row ──
function txRow(r) {
    const box = first('tplTxRow');
    if (r.projected) box.classList.add('is-projected');
    r.attrs.forEach(function (a) { box.setAttribute('data-' + a[0], a[1]); });
    slot(box, 'day').textContent = r.day;
    const desc = slot(box, 'desc');
    desc.textContent = r.text;
    if (r.installment) desc.append(make('span', 'installment-tag', r.installment));
    else if (r.recurring) desc.append(' · ', clone('tplRepeatIcon'), ' ' + r.recurring);
    put(slot(box, 'project'), r.project_tag);
    // `expected`: still to come this month ("עוד צפוי החודש"), whether a
    // recurring one not created yet (`projected`) or one already entered
    if (!r.projected && !r.expected) slot(box, 'projected').remove();
    const owner = slot(box, 'owner');
    if (r.owner) {
        owner.classList.add('owner-' + r.owner.color);
        owner.textContent = r.owner.name;
    } else owner.remove();
    const receipt = slot(box, 'receipt');
    if (r.receipt) receipt.dataset.href = r.receipt; else receipt.remove();
    const amount = slot(box, 'amount');
    amount.classList.add(r.kind);
    amount.textContent = r.amount;
    return box;
}
function rowList(rows, more) {
    const list = make('div', 'cat-tx-list');
    list.setAttribute('role', 'group');
    rows.forEach(function (r) { list.appendChild(txRow(r)); });
    if (more) {
        const m = first('tplMoreRow'), a = m.querySelector('a');
        a.href = more.href;
        a.textContent = more.text;
        list.appendChild(m);
    }
    return list;
}

// ── A legend row ──
// `o`: {dot, icon, name, pct, amount, href, rows, more, chevron, noDot, noPct}
function expandable(el) {
    el.classList.add('clickable');
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-expanded', 'false');
}
function legend(o) {
    const li = first('tplLegendItem');
    let head = li.querySelector('.legend-item');
    if (o.href) {
        // A project with a page: the whole row is a link to it
        const a = make('a', 'legend-item clickable');
        a.href = o.href;
        a.append.apply(a, Array.prototype.slice.call(head.childNodes));
        head.replaceWith(a);
        head = a;
    }
    const dot = head.querySelector('.legend-dot');
    if (o.noDot) dot.remove(); else dot.style.background = o.dot;
    slot(head, 'icon').textContent = o.icon;
    slot(head, 'name').textContent = o.name;
    if (o.noPct) slot(head, 'pct').remove(); else slot(head, 'pct').textContent = o.pct;
    const amount = slot(head, 'amount');
    if (typeof o.amount === 'string') amount.textContent = o.amount; else amount.append.apply(amount, o.amount);
    if (o.chevron) head.appendChild(clone(o.chevron));
    if (o.rows && o.rows.length && !o.href) expandable(head);
    return li;
}
const chartDot = i => 'var(--chart-color-' + i + ')';

// ── The sections ──
function expenseCard(e) {
    const card = first('tplExpenseCard');
    const title = card.querySelector('.chart-title-row');
    if (e.budgets) title.after(json('sf-budgets', e.budgets));
    else card.querySelector('#budgetsOpen').remove();
    const donut = card.querySelector('.donut-row');
    if (e.chart) {
        slot(donut, 'total').textContent = e.chart.total;
        if (e.chart.split) {
            donut.classList.add('has-split');
            slot(donut, 'fixed').textContent = e.chart.split.fixed;
            slot(donut, 'variable').textContent = e.chart.split.variable;
        } else donut.querySelector('.split-corner').remove();
        card.querySelector('.chart-empty').remove();
    } else donut.remove();

    const list = card.querySelector('.legend-list');
    e.items.forEach(function (item) {
        if (item.kind === 'project') {
            list.appendChild(legend({ dot: chartDot(item.color), icon: item.icon, name: item.name,
                                      pct: item.pct + '%', amount: item.amount, href: item.href,
                                      chevron: item.href ? 'tplChevronSide' : null }));
            return;
        }
        const li = legend({ dot: chartDot(item.color), icon: item.icon, name: item.name, pct: item.pct + '%',
                            amount: item.amount, rows: item.rows, chevron: item.rows.length ? 'tplChevron' : null });
        // The anchor an alert about the category leads to
        if (item.anchor) li.id = item.anchor;
        if (item.budget) {
            const b = first('tplCatBudget');
            if (item.budget.over) b.classList.add('over');
            b.querySelector('.cat-budget-text').textContent = item.budget.text;
            b.querySelector('.cat-budget-bar > span').style.width = item.budget.width + '%';
            li.appendChild(b);
        }
        if (item.rows.length) {
            li.appendChild(rowList(item.rows, item.more_href ? { href: item.more_href, text: 'השוואה לחודשים קודמים ←' } : null));
        }
        list.appendChild(li);
    });
    if (e.zero) {
        const toggle = first('tplZeroToggle');
        toggle.firstElementChild.textContent = e.zero.label;
        list.appendChild(toggle);
        e.zero.items.forEach(function (z) {
            const row = first('tplZeroRow');
            slot(row, 'icon').textContent = z.icon;
            slot(row, 'name').textContent = z.name;
            list.appendChild(row);
        });
    }
    return card;
}

function projectRows(list, projects, color) {
    projects.forEach(function (p) {
        list.appendChild(legend({ dot: color, icon: p.icon, name: p.name, pct: 'פרויקט', amount: p.amount,
                                  href: p.href }));
    });
}

function incomeCard(inc) {
    if (!inc) return first('tplEmptyIncome');
    const card = first('tplIncomeCard');
    if (inc.chart) {
        slot(card, 'total').textContent = inc.chart.total;
        card.querySelector('.chart-empty').remove();
    } else card.querySelector('.doughnut-wrap').remove();
    const list = card.querySelector('.legend-list');
    inc.sources.forEach(function (src) {
        const li = legend({ dot: src.color, icon: src.icon, name: src.name, pct: src.pct + '%', amount: src.amount,
                            rows: src.rows, chevron: 'tplChevron' });
        // A source always opens, even to an empty list, as on the server-built page
        const head = li.querySelector('.legend-item');
        if (!head.classList.contains('clickable')) expandable(head);
        li.appendChild(rowList(src.rows));
        list.appendChild(li);
    });
    projectRows(list, inc.projects, 'var(--color-income)');
    return card;
}

function savingsCard(sav) {
    if (!sav) return first('tplEmptySavings');
    const card = first('tplSavingsCard');
    if (sav.total) {
        slot(card, 'total').textContent = sav.total.value;
        put(slot(card, 'of-income'), sav.total.of_income);
        card.querySelector('.chart-empty').remove();
    } else card.querySelector('.savings-total').remove();
    const list = card.querySelector('.legend-list');
    sav.items.forEach(function (c) {
        const li = legend({ dot: c.color, icon: c.icon, name: c.name, pct: c.pct + '%', amount: c.amount,
                            rows: c.rows, chevron: c.rows.length ? 'tplChevron' : null });
        if (c.rows.length) li.appendChild(rowList(c.rows));
        list.appendChild(li);
    });
    projectRows(list, sav.projects, 'var(--color-savings)');
    return card;
}

function memberCard(mb) {
    const card = first('tplMemberCard');
    card.querySelector('.chart-title').textContent = mb.title;
    // Where the month's summary lands from "who brought in and who spent"
    if (mb.type) card.id = 'members-' + mb.type;   // `card` is the section itself
    const list = card.querySelector('.member-bars');
    mb.rows.forEach(function (r) {
        const li = first('tplMemberRow'), bar = li.querySelector('.member-bar');
        slot(bar, 'name').textContent = r.name;
        const fill = bar.querySelector('.member-bar-track > span');
        fill.style.width = r.width + '%';
        fill.style.background = r.color;
        slot(bar, 'amount').textContent = r.amount;
        if (r.rows.length) {
            expandable(bar);
            bar.querySelector('.expand-chevron').appendChild(clone('tplChevron').firstElementChild.firstElementChild);
            li.appendChild(rowList(r.rows));
        }
        list.appendChild(li);
    });
    return card;
}

function chip(cls, text, attrs, active) {
    const b = first('tplChip');
    b.classList.add(cls);
    if (active) { b.classList.add('active'); b.setAttribute('aria-pressed', 'true'); }
    Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    b.textContent = text;
    return b;
}

function allCard(all) {
    const card = first('tplAllCard');
    slot(card, 'csv').href = all.csv_href;
    const preview = card.querySelector('.tx-preview');
    all.preview.forEach(function (r) { preview.appendChild(txRow(r)); });
    const s = all.screen;
    if (!s) return card;
    card.appendChild(clone('tplTxScreen'));
    const count = card.querySelector('.all-tx-count');
    count.dataset.total = s.count;
    count.textContent = s.count;
    const wrap = card.querySelector('.tx-search-wrap'), sort = wrap.querySelector('.tx-sort-chips');
    if (s.types.length) {
        const types = first('tplTypeChips');
        s.types.forEach(function (t) { types.appendChild(chip('tx-type-chip', t[1], { 'data-type': t[0] })); });
        wrap.insertBefore(types, sort);
    }
    s.cat_rows.forEach(function (row) {
        const group = make('div', 'tx-cat-chips');
        group.dataset.forType = row.type;
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', row.label);
        if (row.hidden) group.hidden = true;
        group.appendChild(chip('tx-cat-chip', row.all, { 'data-cat': '' }, true));
        row.chips.forEach(function (c) {
            const b = chip('tx-cat-chip', c.text, { 'data-cat': c.key });
            b.appendChild(make('span', 'tx-cat-chip-amount', c.amount));
            group.appendChild(b);
        });
        wrap.insertBefore(group, sort);
    });
    const list = card.querySelector('.tx-screen-list');
    s.rows.forEach(function (r) { list.appendChild(txRow(r)); });
    return card;
}

function projectsCard(projects) {
    const card = first('tplProjectsCard'), list = card.querySelector('.legend-list');
    projects.forEach(function (p) {
        const amounts = [];
        p.amounts.forEach(function (a, i) {
            const span = make('span', 'pm-amount ' + a.kind);
            span.append(make('small', '', a.word), ' ' + a.value);
            if (i) amounts.push(' ');
            amounts.push(span);
        });
        const li = legend({ noDot: true, noPct: true, icon: p.icon, name: p.name, amount: amounts,
                            rows: [true], chevron: 'tplChevron' });
        li.appendChild(rowList(p.rows, { href: p.href, text: 'לעמוד הפרויקט ←' }));
        list.appendChild(li);
    });
    return card;
}

// ── The hero ──
function fillHero(hero) {
    const net = byId('monthNet'), value = byId('monthNetValue');
    net.className = 'month-net' + (hero.net.kind ? ' ' + hero.net.kind : '');
    value.textContent = hero.net.text;
    if (hero.net.countup != null) value.dataset.countup = hero.net.countup; else delete value.dataset.countup;
    if (hero.net.prefix) value.dataset.prefix = hero.net.prefix; else delete value.dataset.prefix;
    net.hidden = false;
    const chips = byId('monthChips');
    chips.replaceChildren.apply(chips, hero.chips.map(function (c) {
        const box = first(c.href ? 'tplChipLink' : 'tplChipBox');
        if (c.href) box.setAttribute('href', c.href);
        box.querySelector('.kpi-label').textContent = c.label;
        const v = box.querySelector('.kpi-value');
        v.classList.add(c.kind);
        v.dataset.countup = c.countup;
        v.textContent = c.value;
        return box;
    }));
    chips.hidden = false;
    // "סיכום החודש", on a month that ended and has something in it
    const recap = byId('monthRecapBtn');
    if (recap) recap.hidden = !hero.chips.some(function (c) { return Number(c.countup) > 0; });
}

// "עוד צפוי החודש" (Matan, 1.12): the parts of "צפוי השבוע" on home, with the
// month's own rows, so a tap opens what a row opens anywhere on this page
function aheadCard(ahead) {
    const card = first('tplAheadCard');
    card.querySelector('#monthAheadTitle').textContent = ahead.title;
    ahead.parts.forEach(function (part) {
        const box = first('tplAheadPart');
        slot(box, 'title').textContent = part.title;
        const total = slot(box, 'total');
        total.classList.add('is-' + part.kind);
        total.textContent = part.total;
        // One transaction is its own total: the same amount twice read as two
        // different sums (Matan, 1.12)
        if (part.rows.length === 1) total.remove();
        // Open, not behind a tap: a short list, and the point of the card
        const list = rowList(part.rows);
        list.classList.add('cat-tx-list-standalone');
        box.appendChild(list);
        card.appendChild(box);
    });
    return card;
}

function fill(view) {
    fillHero(view.hero);
    // "עוד צפוי החודש" comes right under the expenses (Matan, 7.12): on top it
    // pushed the expense chart below the fold. An empty month has no sections,
    // so there it keeps its own place above.
    const ahead = byId('monthAhead');
    ahead.replaceChildren.apply(ahead, view.ahead && view.empty ? [aheadCard(view.ahead)] : []);
    const body = byId('monthBody');
    byId('monthEmpty').hidden = !view.empty;
    body.hidden = view.empty;
    if (view.empty) { body.replaceChildren(); return; }
    const parts = [json('sf-view-data', view.charts), expenseCard(view.expense)];
    if (view.ahead) parts.push(aheadCard(view.ahead));
    parts.push(incomeCard(view.income), savingsCard(view.savings));
    view.members.forEach(function (mb) { parts.push(memberCard(mb)); });
    if (view.all) parts.push(allCard(view.all));
    if (view.projects.length) parts.push(projectsCard(view.projects));
    body.replaceChildren.apply(body, parts);
    if (!window.sfCharts.ready) body.querySelectorAll('.doughnut-wrap').forEach(window.sfCharts.unavailable);
}

// ── Asking ──
// Which month an address means, whether a page's (`/month?year=…`) or the
// API's: the key of the request asked ahead
function monthKey(url) {
    try {
        const u = new URL(url, location.href);
        return (u.searchParams.get('year') || '') + '-' + (u.searchParams.get('month') || '');
    } catch (e) { return url; }
}
function apiUrl(pageUrl) {
    const u = new URL(pageUrl, location.href), q = new URLSearchParams();
    ['year', 'month'].forEach(function (k) { if (u.searchParams.has(k)) q.set(k, u.searchParams.get(k)); });
    const s = q.toString();
    return '/api/screens/month' + (s ? '?' + s : '');
}
let ahead = null;           // {key, answer}: the one month asked ahead

function request(url) {
    return window.sfViewData.get(url)
        .then(function (r) {
            // 401: `auth-guard.js` is already sending the user to sign in
            if (r.status === 401) return null;
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
}
// Paging: `month.js` asks for the next month's page as the swipe starts; its
// data is asked for at the same moment
window.sfMonthPrefetch = function (pageUrl) {
    if (!byId(VIEW)) return;
    const key = monthKey(pageUrl);
    if (ahead && ahead.key === key) return;
    const answer = request(apiUrl(pageUrl));
    answer.catch(function () {});
    ahead = { key: key, answer: answer };
};
function ask(holder, fresh) {
    const key = monthKey(holder.dataset.viewUrl);
    if (!fresh && ahead && ahead.key === key) {
        const answer = ahead.answer;
        ahead = null;
        return answer;
    }
    return request(holder.dataset.viewUrl);
}

/* `opening`: the data arrived while the page was opening, so this is its
 * entrance (`motion.js` brings the cards in). Otherwise it is what the
 * server-built page got after a swap: `sf:refreshed`. */
function show(holder, view, opening) {
    fill(view);
    holder.dataset.filled = '1';
    holder.removeAttribute('aria-busy');
    window.dispatchEvent(opening ? new CustomEvent('sf:view-entered', { detail: { root: holder } })
                                 : new CustomEvent('sf:refreshed'));
}

function load(opening) {
    const holder = byId(VIEW);
    if (!holder || holder.dataset.filled || holder.dataset.loading) return;
    holder.dataset.loading = '1';
    byId('monthError').hidden = true;
    // A month already seen in this document: its last answer at once
    // (`sfViewData`), and the new one drawn over it only if something changed
    const before = window.sfViewData.peek(holder.dataset.viewUrl);
    if (before) show(holder, before, opening);
    ask(holder, false)
        .then(function (view) {
            if (!view || byId(VIEW) !== holder) return;
            if (before && JSON.stringify(view) === JSON.stringify(before)) return;
            show(holder, view, opening && !before);
        })
        .catch(function () {
            // Even over a last answer already shown: a number that couldn't be
            // checked is not left looking fresh (see `sfViewData`)
            if (byId(VIEW) !== holder) return;
            byId('monthErrorText').textContent = window.sfNetError ? window.sfNetError() : 'נסו שוב';
            byId('monthError').hidden = false;
            holder.removeAttribute('aria-busy');
        })
        .finally(function () { delete holder.dataset.loading; });
}

// After a save (`softReload` in core.js): the same month, new numbers. A
// failure here is the caller's to handle: it falls back to a full load.
window.sfViews = window.sfViews || {};
window.sfViews[VIEW] = function () {
    const holder = byId(VIEW);
    if (!holder) return Promise.reject(new Error('no view'));
    return ask(holder, true).then(function (view) { if (view && byId(VIEW) === holder) show(holder, view, false); });
};

document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#monthRetry')) load(false);
});
// Another month, or this page from another tab, was swapped in empty: fill it.
// One already filled raised this event itself, and is left alone.
window.addEventListener('sf:refreshed', function () { load(false); });
load(document.readyState === 'loading');
})();
