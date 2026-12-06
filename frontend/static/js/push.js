/* Phone notifications: on by default (Matan, 1.11).
 *
 * "Notifications should be on for everyone and possible to turn off". The
 * browser doesn't allow subscribing to notifications without the user tapping
 * "allow" in its own prompt; that isn't our decision. So the closest possible:
 *   · Whoever already allowed in the past: subscribed automatically, silently,
 *     on every device they come in from.
 *   · Whoever hasn't allowed yet: a sheet on the home page, once per device
 *     (Matan, 5.12): what the notifications are, "הפעלת התראות" and "לא עכשיו".
 *     One tap, and the phone's prompt. It replaced a small bar above the bottom
 *     menu, which 3 of 15 people used; whoever closed that bar sees the sheet
 *     once too. It never comes back ("so it doesn't nag them every week",
 *     Matan 1.11). It can always be turned on in settings → notifications.
 *   · Whoever turned it off in settings: not asked and not subscribed again on
 *     this device.
 * On iPhone this works only from the installed app: outside it there are no
 * notifications at all, so there the sheet says so and leads to "add to home
 * screen" instead.
 *
 * `window.sfPush`: the switch in settings works through here too. */
(function () {
    'use strict';
    // The public key comes with the frame's data (`/api/frame`): the page is
    // the same file whether notifications are on on the server or not. No key
    // there: none here, as when the page carried it empty.
    let key = null;
    const OFF = 'sf_push_off';
    const NEWS = 'sf_push_news';

    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
                (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const ready = (window.sfFrame || Promise.resolve(null)).then(function (frame) {
        key = (frame && frame.push_key) || null;
        api.supported = !!key && capable;
        return api.supported;
    });

    function store(name, value) {
        try { if (value === null) localStorage.removeItem(name); else localStorage.setItem(name, value); }
        catch (e) { /* without memory: at worst we ask again */ }
    }
    function read(name) {
        try { return localStorage.getItem(name); } catch (e) { return null; }
    }
    function keyBytes(b64) {
        const s = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
        return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
    }
    function post(url, body) {
        return fetch(url, { method: 'POST', credentials: 'same-origin',
                            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
            .then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (d) {
                    if (!r.ok) throw new Error(d.error || '');
                    return d;
                });
            });
    }
    function registration() { return navigator.serviceWorker.ready; }

    /* `'on'`: subscribed; `'off'`: not; `'blocked'`: blocked in the phone's
     * settings; `'unsupported'`: no notifications here (on iPhone: not from the
     * installed app). */
    function state() {
        return ready.then(function (supported) {
            if (!supported) return 'unsupported';
            if (Notification.permission === 'denied') return 'blocked';
            return registration().then(function (reg) { return reg.pushManager.getSubscription(); })
                .then(function (sub) { return sub && read(OFF) !== '1' ? 'on' : 'off'; });
        });
    }

    function subscribe(reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
            return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
        }).then(function (sub) { return post('/api/push/subscribe', sub.toJSON()); });
    }

    /* must run from a tap; otherwise Safari doesn't show the permission prompt */
    function enable() {
        store(OFF, null);
        return Notification.requestPermission().then(function (perm) {
            if (perm !== 'granted') throw new Error('כדי לקבל התראות צריך לאשר אותן בחלון של הטלפון');
            return registration().then(subscribe);
        });
    }

    function disable() {
        store(OFF, '1');
        return registration().then(function (reg) { return reg.pushManager.getSubscription(); })
            .then(function (sub) {
                if (!sub) return post('/api/push/unsubscribe', {});
                const endpoint = sub.endpoint;
                return sub.unsubscribe().then(function () { return post('/api/push/unsubscribe', { endpoint: endpoint }); });
            });
    }

    // `supported` is known once the frame's data is here (`state()` waits for it)
    const api = { supported: false, iOS: iOS, standalone: standalone,
                  state: state, enable: enable, disable: disable };
    window.sfPush = api;

    ready.then(function (supported) { if (supported) offer(); });

    function offer() {
    if (read(OFF) === '1') return;

    // Already allowed in the past: subscribe silently (and make sure the server
    // knows, once per visit)

    if (Notification.permission === 'granted') {
        let told = false;
        try { told = sessionStorage.getItem('sf_push_told') === '1'; } catch (e) { /* */ }
        if (!told) {
            registration().then(subscribe).then(function () {
                try { sessionStorage.setItem('sf_push_told', '1'); } catch (e) { /* */ }
            }).catch(function () { /* on the next visit */ });
        }
        return;
    }
    }

    // ── The announcement (Matan, 5.12) ──

    const LINES = [
        'סיכום שבועי: כמה הוצאתם בשבוע שעבר',
        'כשמשכורת נכנסת וכשהחודש נסגר',
        'כשעסקה בתשלומים מגיעה לתשלום האחרון',
    ];
    function svg(paths, cls) {
        const NS = 'http://www.w3.org/2000/svg';
        const el = document.createElementNS(NS, 'svg');
        if (cls) el.setAttribute('class', cls);
        el.setAttribute('viewBox', '0 0 24 24');
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', 'currentColor');
        el.setAttribute('stroke-width', '2');
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('stroke-linejoin', 'round');
        paths.forEach(function (d) {
            const path = document.createElementNS(NS, 'path');
            path.setAttribute('d', d);
            el.appendChild(path);
        });
        return el;
    }
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }

    /* `needsInstall`: an iPhone outside the installed app. No switch to offer
     * there, only the way to the place where there is one. */
    function sheet(needsInstall) {
        // For the owner's follow-up: shown, and then the answer, under one id.
        // Failures are silent: nothing here depends on it.
        const variant = needsInstall ? 'install' : 'enable';
        const id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : null;
        function report(answer) {
            if (id) post('/api/push/prompt', { id: id, variant: variant, answer: answer || null }).catch(function () { /* */ });
        }
        report();
        const title = 'חדש: התראות לטלפון';
        const box = el('div', 'color-sheet push-news');
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', title);
        const card = el('div', 'color-sheet-card');
        const bell = el('span', 'push-news-bell');
        bell.setAttribute('aria-hidden', 'true');
        bell.appendChild(svg(['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']));
        card.appendChild(bell);
        card.appendChild(el('p', 'color-sheet-title push-news-title', title));
        card.appendChild(el('p', 'push-news-sub', needsInstall
            ? 'באייפון ההתראות עובדות רק כש-SmartFin+\u200e נמצאת על מסך הבית'
            : 'עוקבים אחרי התקציב גם בלי לפתוח את האפליקציה'));
        const ul = el('ul', 'whats-new-list');
        LINES.slice(0, needsInstall ? 2 : 3).forEach(function (line) {
            const li = el('li');
            const icon = el('span', 'whats-new-icon');
            icon.setAttribute('aria-hidden', 'true');
            icon.appendChild(svg(['M20 6 9 17l-5-5'], 'ui-icon'));
            li.appendChild(icon);
            li.appendChild(el('span', '', line));
            ul.appendChild(li);
        });
        card.appendChild(ul);
        const go = el('button', 'submit-btn', needsInstall ? 'איך מוסיפים למסך הבית?' : 'הפעלת התראות');
        go.type = 'button';
        const later = el('button', 'btn-sm btn-ghost color-sheet-close', 'לא עכשיו');
        later.type = 'button';
        card.appendChild(go);
        card.appendChild(later);
        if (!needsInstall) card.appendChild(el('p', 'color-sheet-hint push-news-hint', 'אפשר לכבות בכל רגע בהגדרות'));
        box.appendChild(card);
        document.body.appendChild(box);
        function close() { box.remove(); }
        later.addEventListener('click', function () { report('later'); close(); });
        box.addEventListener('click', function (e) { if (e.target === box) { report('later'); close(); } });
        go.addEventListener('click', function () {
            close();
            if (needsInstall) { report('install_guide'); if (window.sfInstall) window.sfInstall(); return; }
            enable().then(function () {
                report('enabled');
                if (window.showToast) window.showToast('ההתראות הופעלו');
            }).catch(function (err) {
                report('refused');
                if (window.showToast && err && err.message) window.showToast(err.message, 'error');
            });
        });
        requestAnimationFrame(function () { go.focus(); });
    }

    /* The home page calls this when its data is in and its own sheets ("what's
     * new", "how to add a family member") have had their turn. Once per device,
     * whatever the answer. Not shown to: whoever already allowed or blocked on
     * the phone, whoever turned notifications off in settings, a family with no
     * data yet (it is still being shown around), and a visit where another
     * sheet is already open (then on the next one). */
    api.announce = function (newFamily) {
        ready.then(function () {
            if (!key || newFamily || read(NEWS) === '1' || read(OFF) === '1') return;
            if (document.querySelector('.color-sheet:not([hidden])')) return;
            const needsInstall = iOS && !standalone;
            if (!needsInstall && (!api.supported || Notification.permission !== 'default')) return;
            store(NEWS, '1');
            sheet(needsInstall);
        });
    };
    // The home page drew itself before this file loaded (`js/home.js`)
    if (window.sfHomeShown) api.announce(window.sfHomeShown.newFamily);
})();
