/* The home page that loads its own data (`index_view.html`, the
 * frontend/backend split).
 *
 * The page arrives with no number in it. This file asks `/api/screens/home`
 * and builds the hero, the cards, the announcements and the rows from the
 * page's `<template>`s. Every amount and sentence arrives ready from the
 * server ("מתוך ₪11,527 הכנסות החודש", "₪350 מעל התקציב"): rounding and wording
 * are decided there, once.
 *
 * Three moments ask for the data:
 *   · the page opens;
 *   · the user arrives from another tab without a full load: the empty page
 *     was swapped in, and `sf:refreshed` says so;
 *   · something was saved (`softReload`): asked again and redrawn in place,
 *     with what is on screen staying until the new answer is here.
 *
 * Everything the user wrote (names, descriptions) is written with
 * `textContent`. The one piece of HTML is the "this week" card, which the
 * server renders from `_week_card.html`, exactly as it does when paging to an
 * earlier week (`/api/week`, swapped in by `core.js`).
 *
 * A failed first load says so and offers another try; it never shows an empty
 * home that reads as "no data" (see `DataUnavailable`). */
(function () {
const VIEW = 'homeView';
const byId = id => document.getElementById(id);
const slot = (root, name) => root.querySelector('[data-slot="' + name + '"]');
const clone = id => byId(id).content.cloneNode(true);
const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
};

function fillHero(view) {
    byId('homeMonth').textContent = view.month_label;
    byId('homeStart').hidden = !view.new_family;
    const box = byId('homeBalance'), b = view.balance;
    box.hidden = !b;
    if (!b) return;
    byId('homeBalanceLabel').textContent = b.label;
    const amount = byId('homeBalanceAmount');
    amount.className = 'hero-amount' + (b.deficit ? ' deficit' : b.surplus ? ' surplus' : '');
    amount.dataset.countup = b.countup;
    if (b.deficit) amount.dataset.prefix = '-'; else delete amount.dataset.prefix;
    amount.textContent = b.amount;
    byId('homeBalanceSub').textContent = b.sub;

    const bar = byId('homeBar');
    bar.hidden = !b.bar;
    if (!b.bar) return;
    const track = bar.querySelector('.balance-bar-track');
    track.setAttribute('aria-valuenow', b.bar.spent);
    track.setAttribute('aria-label', b.bar.aria);
    const spent = bar.querySelector('.balance-bar-fill.spent');
    spent.classList.toggle('danger', b.bar.danger);
    spent.style.width = b.bar.spent_width + '%';
    bar.querySelector('.balance-bar-fill.saved').style.width = b.bar.saved_width + '%';
    // The words as a text node beside the key, as in `index.html`: inside a span
    // of their own the digits shaped a pixel differently
    ['spent', 'saved'].forEach(function (k) {
        const legend = slot(bar, k);
        legend.replaceChildren(legend.querySelector('.bar-key'), ' ' + b.bar[k + '_text']);
    });
}

function recapCard(r) {
    const node = clone('tplRecap'), wrap = node.querySelector('.alert-wrap');
    wrap.dataset.alertKey = r.key;
    node.querySelector('.recap-card').setAttribute('aria-label', r.aria);
    // The button opens the month's full summary (`year-recap.js`)
    node.querySelector('.recap-more').dataset.monthRecap = r.month;
    slot(node, 'title').textContent = r.title;
    ['income', 'expense', 'savings'].forEach(function (k) { slot(node, k).textContent = r[k]; });
    const lines = slot(node, 'lines');
    if (r.diff) {
        const li = clone('tplRecapDiff'), cls = r.diff.good ? 'good' : 'bad';
        const icon = slot(li, 'icon');
        icon.classList.add(cls);
        icon.appendChild(clone(r.diff.good ? 'tplTrendDown' : 'tplTrendUp'));
        const amount = slot(li, 'amount');
        amount.className = cls;
        amount.removeAttribute('data-slot');
        amount.textContent = r.diff.amount;
        // Text nodes beside the marked words, as in `index.html`
        slot(li, 'line').append(' ' + r.diff.before);
        lines.appendChild(li);
    }
    if (r.top) {
        const li = clone('tplRecapTop');
        slot(li, 'icon').textContent = r.top.icon;
        slot(li, 'name').textContent = r.top.name;
        slot(li, 'line').append(r.top.total);
        lines.appendChild(li);
    }
    return node;
}

function announcements(view) {
    const out = [];
    if (view.recap) out.push(recapCard(view.recap));
    if (view.year) {
        const node = clone('tplYearCard');
        node.querySelector('.alert-wrap').dataset.alertKey = view.year.key;
        node.querySelector('.year-card').dataset.yearRecap = view.year.year;
        slot(node, 'title').textContent = view.year.title;
        out.push(node);
    }
    if (view.alerts.length) {
        const section = clone('tplAlerts').firstElementChild;
        view.alerts.forEach(function (a) {
            const node = clone('tplAlert');
            node.querySelector('.alert-wrap').dataset.alertKey = a.key;
            const card = node.querySelector('.alert-card');
            card.classList.add(a.severity);
            card.href = a.href;
            slot(node, 'text').textContent = a.text;
            section.appendChild(node);
        });
        out.push(section);
    }
    return out;
}

function pinnedCard(p) {
    const node = clone('tplPinned');
    slot(node, 'icon').textContent = p.icon;
    const name = slot(node, 'name');
    name.href = p.href;
    name.textContent = p.name;
    const line = slot(node, 'line');
    if (!p.line) line.remove();
    else if (p.line.kind === 'over') {
        const over = make('span', 'deficit');
        over.append(make('b', '', p.line.amount), ' מעל התקציב');
        line.append(over, p.line.rest);
    } else {
        line.append(p.line.kind === 'savings' ? 'נחסכו ' : 'יצאו ', make('b', '', p.line.amount), p.line.rest);
    }
    const bar = slot(node, 'bar');
    if (!p.bar) bar.remove();
    else {
        if (p.bar.kind) bar.firstElementChild.className = p.bar.kind;
        bar.firstElementChild.style.width = p.bar.width + '%';
    }
    const add = slot(node, 'add');
    add.dataset.addToProject = p.id;
    add.setAttribute('aria-label', p.add_label);
    return node;
}

/* The week card: server HTML (see the top of this file), parsed the way
 * `core.js` parses a week it pages to */
function weekCard(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content;
}

function upcomingCard(parts) {
    const card = clone('tplUpcoming').firstElementChild;
    parts.forEach(function (part) {
        const node = clone('tplUpcomingPart');
        slot(node, 'title').textContent = part.title;
        const total = slot(node, 'total');
        total.classList.add('is-' + part.kind);
        total.textContent = part.total;
        const list = slot(node, 'items');
        part.items.forEach(function (i) {
            const li = clone('tplUpcomingItem'), a = li.querySelector('a');
            a.href = i.href;
            if (i.soon) a.classList.add('is-soon');
            slot(li, 'day').textContent = i.day;
            slot(li, 'icon').textContent = i.icon;
            slot(li, 'name').append(' ' + i.name);
            slot(li, 'amount').textContent = i.amount;
            list.appendChild(li);
        });
        card.appendChild(node);
    });
    return card;
}

/* A `.transaction-item` with the same `data-*` as the server-built one:
 * tapping it opens editing through `transactions.js` with no extra code */
function recentRow(r) {
    const node = clone('tplRecentRow'), li = node.querySelector('li');
    Object.keys(r.data).forEach(function (k) {
        li.dataset[k.replace(/_([a-z])/g, (m, c) => c.toUpperCase())] = r.data[k];
    });
    li.querySelector('.tx-head').setAttribute('aria-label', r.aria);
    li.querySelector('.tx-icon').classList.add(r.data.type);
    slot(node, 'icon').textContent = r.icon;
    slot(node, 'name').textContent = r.name;
    slot(node, 'meta').textContent = r.meta;
    const receipt = slot(node, 'receipt');
    if (r.receipt) receipt.dataset.href = r.receipt; else receipt.remove();
    const amount = slot(node, 'amount');
    amount.classList.add(r.data.type);
    amount.textContent = r.amount;
    const owner = slot(node, 'owner');
    if (r.owner) {
        owner.classList.add('owner-' + r.owner.color);
        owner.textContent = r.owner.name;
    } else owner.remove();
    return node;
}

function fill(view) {
    fillHero(view);
    const cards = byId('homeCards');
    cards.hidden = !view.cards;
    if (view.cards) ['income', 'expense', 'savings'].forEach(function (k) { slot(cards, k).textContent = view.cards[k]; });

    const ann = byId('homeAnnouncements');
    ann.replaceChildren.apply(ann, announcements(view));
    const pinned = byId('homePinned');
    pinned.replaceChildren();
    if (view.pinned) pinned.appendChild(pinnedCard(view.pinned));
    const week = byId('homeWeek');
    week.replaceChildren();
    if (view.week_html) week.appendChild(weekCard(view.week_html));
    const upcoming = byId('homeUpcoming');
    upcoming.replaceChildren();
    if (view.upcoming) upcoming.appendChild(upcomingCard(view.upcoming));

    const recent = byId('homeRecent');
    recent.hidden = !view.recent;
    if (view.recent) {
        const list = byId('homeRecentList');
        list.replaceChildren.apply(list, view.recent.map(recentRow));
        list.hidden = !view.recent.length;
        byId('homeRecentEmpty').hidden = !!view.recent.length;
    }
}

/* Once per document, as the server-built page did as its scripts loaded:
 * "what's new", "a family member joined" and, after the onboarding wizard,
 * "how to add a family member" */
let welcomed = false;
function onceAPage(holder, view) {
    const info = byId('sfHomeInfo');
    if (info && info.dataset.pending && window.sfWhatsNew) {
        info.dataset.newFamily = view.info.new_family ? 'true' : 'false';
        info.dataset.me = view.info.me;
        info.dataset.family = view.info.family;
        info.dataset.members = JSON.stringify(view.info.members);
        delete info.dataset.pending;
        if (!window.sfWhatsNewDone) { window.sfWhatsNewDone = true; window.sfWhatsNew(info); }
    }
    // The URL asked for the invite once; a redraw after a save doesn't ask again
    if (holder.dataset.viewUrl.indexOf('welcome=') !== -1) {
        holder.dataset.viewUrl = holder.dataset.viewUrl.replace(/[?&]welcome=1/, '');
    }
    if (view.welcome && !welcomed && !byId('welcomeInvite') && window.sfWelcomeInvite) {
        welcomed = true;
        const sheet = clone('tplWelcomeInvite').firstElementChild;
        sheet.dataset.code = view.welcome.code;
        sheet.dataset.family = view.welcome.family_name;
        sheet.querySelector('#welcomeCode').textContent = view.welcome.code;
        (byId('sfPageExtras') || document.body).appendChild(sheet);
        window.sfWelcomeInvite(sheet);
    }
    // "New: phone notifications" (`js/push.js`), after the page's own sheets.
    // That file loads after this one, and the data can be here first: then it
    // finds `sfHomeShown` and announces by itself.
    window.sfHomeShown = { newFamily: !!view.info.new_family };
    if (window.sfPush && window.sfPush.announce) window.sfPush.announce(window.sfHomeShown.newFamily);
}

function ask(holder) {
    return window.sfViewData.get(holder.dataset.viewUrl)
        .then(function (r) {
            // 401: `auth-guard.js` is already sending the user to sign in
            if (r.status === 401) return null;
            // No family, or onboarding not finished: where the server says
            if (r.status === 409) {
                return r.json().catch(function () { return {}; }).then(function (d) {
                    window.location.replace(d.redirect || '/');
                    return null;
                });
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
}

/* `opening`: the data arrived while the page was opening, so this is its
 * entrance (`motion.js` brings the cards in, the balance counts up).
 * Otherwise it is what the server-built page got after a swap: `sf:refreshed`. */
function show(holder, view, opening) {
    fill(view);
    byId('homeBody').hidden = false;
    holder.dataset.filled = '1';
    holder.removeAttribute('aria-busy');
    onceAPage(holder, view);
    window.dispatchEvent(opening ? new CustomEvent('sf:view-entered', { detail: { root: holder } })
                                 : new CustomEvent('sf:refreshed'));
}

function load(opening) {
    const holder = byId(VIEW);
    if (!holder || holder.dataset.filled || holder.dataset.loading) return;
    holder.dataset.loading = '1';
    byId('homeError').hidden = true;
    // A tab visited a moment ago: its last answer at once (`sfViewData`), and
    // the new one drawn over it only if something changed
    const before = window.sfViewData.peek(holder.dataset.viewUrl);
    if (before) show(holder, before, opening);
    ask(holder)
        .then(function (view) {
            if (!view || byId(VIEW) !== holder) return;
            if (before && JSON.stringify(view) === JSON.stringify(before)) return;
            show(holder, view, opening && !before);
        })
        .catch(function () {
            // Even over a last answer already shown: a number that couldn't be
            // checked is not left looking fresh (see `sfViewData`)
            if (byId(VIEW) !== holder) return;
            byId('homeErrorText').textContent = window.sfNetError ? window.sfNetError() : 'נסו שוב';
            byId('homeError').hidden = false;
            holder.removeAttribute('aria-busy');
        })
        .finally(function () { delete holder.dataset.loading; });
}

// After a save (`softReload` in core.js): the same page, new numbers. A failure
// here is the caller's to handle: it falls back to a full load.
window.sfViews = window.sfViews || {};
window.sfViews[VIEW] = function () {
    const holder = byId(VIEW);
    if (!holder) return Promise.reject(new Error('no view'));
    return ask(holder).then(function (view) { if (view && byId(VIEW) === holder) show(holder, view, false); });
};

document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#homeRetry')) load(false);
});
// The empty page was swapped in (a tab switch): fill it. One already filled
// raised this event itself, and is left alone.
window.addEventListener('sf:refreshed', function () { load(false); });
load(document.readyState === 'loading');
})();
