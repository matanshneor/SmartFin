// Core helpers shared by every page: HTML escaping, toast and confirm dialog.
// Moved out of base.html so the browser can cache it between pages, and to
// allow a strict CSP that blocks inline code.

/* ── Older phones (Matan, 1.12: "the split should work on every phone") ──
 * The screens that load their own data (the frontend/backend split) build
 * their content with `replaceChildren`, which phones got only in iOS 14 and
 * Chrome 86. Without it those screens stayed empty on an older phone. Here,
 * first in the first script every page loads: added only where it is missing,
 * with what those phones do have (`append`: iOS 10, Chrome 54). A modern phone
 * keeps its own. The rest of the code already checks before using anything
 * newer (`animate`, `visualViewport`, `ResizeObserver`, `requestIdleCallback`). */
(function () {
    function replaceChildren() {
        while (this.lastChild) this.removeChild(this.lastChild);
        this.append.apply(this, arguments);
    }
    [window.Element, window.Document, window.DocumentFragment].forEach(function (type) {
        if (type && type.prototype.append && !type.prototype.replaceChildren) {
            Object.defineProperty(type.prototype, 'replaceChildren',
                                  { value: replaceChildren, writable: true, configurable: true });
        }
    });
})();

/* What the page reads from its address (`js/address.js`, in `<head>`): the
 * page is the same file for every address (the frontend/backend split, step
 * 4). Written in here, before any page script reads it. */
if (window.sfAddress) window.sfAddress.fill(document, location.href);

// Reading a "data island": a <script type="application/json"> block the server
// renders. Read on demand and not once upfront, because each page adds its own
// island after core.js and an early read wouldn't see it.

window.sfData = function (id) {
    const el = document.getElementById(id);
    if (!el) return {};
    try {
        return JSON.parse(el.textContent) || {};
    } catch (e) {
        console.error('sfData: JSON פגום ב-' + id, e);
        return {};
    }
};

// The global data from base.html is available right away: its island appears
// before this file.

window.SF_PAGE_DATA = window.sfData('sf-page-data');

/* A money amount for display: the same rule as `format_money` on the server
 * (backend/money.py): agorot only when present. `12.5 → "12.50"`, `180 → "180"`.
 * No ₪ and no sign. `withCents` forces two digits, for an animation that ends
 * on an amount with agorot, so the digits don't jump from "12" to "12.50" on
 * the last frame. */
window.sfMoney = function (value, withCents) {
    const amount = Math.round((Number(value) || 0) * 100) / 100;
    const cents = withCents || amount !== Math.round(amount);
    return amount.toLocaleString('en-US', {
        minimumFractionDigits: cents ? 2 : 0,
        maximumFractionDigits: cents ? 2 : 0,
    });
};

/* A message to show after a full page load ("העסקה נוספה").
 *
 * `sessionStorage` throws in a browser that blocks storage (strict private
 * mode, Lockdown). This call sat unguarded inside the `.then` of a save that
 * had already succeeded, and the exception fell into the network `.catch`: the
 * user saw "network error", the button was released, and they tapped again and
 * created a copy. Without storage we give up the message, not the reload. */
/* "Number + noun": the same rule as `count_of` in backend/wording.py:
 * `sfCount(1, 'עסקה אחת', 'עסקאות')` → "עסקה אחת", `sfCount(3, …)` → "3 עסקאות". */
window.sfCount = function (n, one, many) {
    n = parseInt(n, 10) || 0;
    return n === 1 ? one : n + ' ' + many;
};

/* "12,000" in a field where a whole amount is typed (audit, 22.11: project and
 * category budgets showed "12000" while every other number has commas). The
 * field becomes text with a numeric keyboard; `sfNum` reads it back. Safe to
 * call twice. `defaultValue` follows, so "nothing changed" checks still hold. */
window.sfNum = function (v) { return String(v == null ? '' : v).replace(/,/g, '').trim(); };
window.sfThousands = function (input) {
    if (!input || input.dataset.thousands === 'on') return;
    input.dataset.thousands = 'on';
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    function format(keepCaret) {
        const raw = input.value;
        const caret = keepCaret ? input.selectionStart : null;
        const digitsBefore = caret == null ? 0 : raw.slice(0, caret).replace(/\D/g, '').length;
        const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        const out = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        if (out === raw) return;
        input.value = out;
        if (caret != null) {
            let pos = 0, seen = 0;
            while (pos < out.length && seen < digitsBefore) { if (/\d/.test(out[pos])) seen++; pos++; }
            try { input.setSelectionRange(pos, pos); } catch (e) { /* not focusable right now */ }
        }
    }
    format(false);
    input.defaultValue = input.value;
    input.addEventListener('input', function () { format(true); });
};
(function () {
    function all() { document.querySelectorAll('input[data-thousands]').forEach(window.sfThousands); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all); else all();
})();

/* A save button is enabled only when something changed (Matan, 13.10: "everywhere
 * something can be saved"). The label doesn't change; only disabled or
 * enabled. "Changed" = different from the saved value, each field's
 * `defaultValue` / `defaultChecked` in the form, so "cancel" and going back to
 * the original value disable it too. `commit()` after a successful save: the
 * new values are now the saved ones. */
window.sfSaveWhenChanged = function (scope, button) {
    if (!scope || !button) return null;
    function changed() {
        return Array.prototype.some.call(scope.querySelectorAll('input:not([type="hidden"]), select, textarea'), function (el) {
            if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
            if (el.tagName === 'SELECT') {
                const def = Array.prototype.find.call(el.options, function (o) { return o.defaultSelected; });
                return el.value !== (def ? def.value : (el.options[0] || {}).value);
            }
            return el.value.trim() !== el.defaultValue.trim();
        });
    }
    function sync() { button.disabled = !changed(); }
    function commit() {
        scope.querySelectorAll('input:not([type="hidden"]), textarea').forEach(function (el) {
            if (el.type === 'checkbox' || el.type === 'radio') el.defaultChecked = el.checked;
            else el.defaultValue = el.value;
        });
        sync();
    }
    scope.addEventListener('input', sync);
    scope.addEventListener('change', sync);
    sync();
    return { sync: sync, commit: commit, changed: changed };
};

window.sfToastAfterReload = function (message) {
    try { sessionStorage.setItem('sf_toast', message); } catch (e) { /* without the message, not without the reload */ }
};

// HTML escaping: every value the user entered (category/project name, icon,
// description) must go through this before being injected into innerHTML;
// otherwise a name with a malicious tag created by one family member runs for
// everyone (XSS). Available globally to every page.

window.escapeHtml = function (s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

// ── Sensory feedback for a transaction that went in: a soft sound + a tap ──
// The sound is synthesised in real time (no audio file, no network request):
// two short rising tones. Vibration is tried two ways because no single one
// works everywhere: navigator.vibrate on Android, and a hidden switch toggle
// that triggers iOS haptics. There is no way to know whether the device is
// muted, so we don't try: iOS will just swallow the sound.

/* ── Physical motion, shared by the sheet, the rows and the "this week" card
 * (Matan, 7.10, Apple-style) ── */

// A spring in Apple's terms: `response` is how fast it arrives (seconds),
// `damping` 1 is no bounce, below 1 overshoots a little. Starts from the current
// position and velocity, so there is no seam between the finger and the motion.
// Returns a function that stops it midway.

window.sfSpring = function (from, to, v0, response, damping, paint, done, until) {
    const k = Math.pow(2 * Math.PI / response, 2), c = 4 * Math.PI * damping / response;
    let x = from, v = v0, last = performance.now(), raf;
    raf = requestAnimationFrame(function frame(now) {
        const dt = Math.min((now - last) / 1000, 0.064);
        last = now;
        const n = Math.max(1, Math.ceil(dt / 0.004));
        for (let i = 0; i < n; i++) { v += (-k * (x - to) - c * v) * dt / n; x += v * dt / n; }
        if ((until && until(x)) || (Math.abs(x - to) < 0.5 && Math.abs(v) < 8)) {
            paint(until ? x : to); done(); return;
        }
        paint(x);
        raf = requestAnimationFrame(frame);
    });
    return function () { cancelAnimationFrame(raf); };
};

// Where a motion at this velocity would end up if it kept decaying. `0.998`:
// like scrolling; `0.99`: shorter, for small distances like a row.

window.sfProject = function (v, rate) {
    rate = rate || 0.998;
    return (v / 1000) * rate / (1 - rate);
};

// Past the boundary: every extra pixel moves less (like the edge of a list on iPhone)

window.sfRubber = function (over, dim) { return (over * dim * 0.55) / (dim + 0.55 * Math.abs(over)); };

// Velocity (px/s) from the last `100ms` of the drag, not the whole of it. At
// least one frame: the browser coalesces fast moves, and two samples in the same
// millisecond gave zero velocity, so a strong fling did nothing.

window.sfVelocity = function (samples, now) {
    const end = samples[samples.length - 1];
    let first = end;
    for (let i = samples.length - 1; i >= 0 && now - samples[i].t <= 100; i--) first = samples[i];
    return (end.p - first.p) / Math.max(end.t - first.t, 16) * 1000;
};

/* An area that opens and closes by sliding its height rather than jumping
 * (Matan, 7.10, motion round, item 5). `apply(open)` does the switch itself (a
 * class): on open right away and then grow from 0, on close shrink and only
 * switch at the end. A tap midway continues from the height currently on screen.
 * `animate` and not CSS, so reduced motion is checked here: the general rule
 * doesn't apply to it. */
window.sfReveal = function (body, open, apply) {
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || !body || !body.animate) { apply(open); return; }
    const from = body.sfAnim ? body.offsetHeight : null;     // in the middle of a previous motion
    if (body.sfAnim) { body.sfAnim.cancel(); body.sfAnim = null; }
    if (open) apply(true);
    const cs = getComputedStyle(body);
    const full = { height: body.offsetHeight + 'px', opacity: 1,
                   paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom,
                   marginTop: cs.marginTop, marginBottom: cs.marginBottom,
                   borderTopWidth: cs.borderTopWidth, borderBottomWidth: cs.borderBottomWidth };
    const none = { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px',
                   marginTop: '0px', marginBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px' };
    const start = Object.assign({}, open ? none : full);
    if (from !== null) { start.height = from + 'px'; start.opacity = open ? 0.5 : 1; }
    body.style.overflow = 'hidden';
    const anim = body.animate([start, open ? full : none],
        { duration: open ? 220 : 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    body.sfAnim = anim;
    anim.onfinish = function () {
        body.sfAnim = null;
        body.style.overflow = '';
        if (!open) apply(false);
    };
};

// Feedback on save: a short vibration only (Matan, 11.10). Until then there was
// also a two-tone sound, with an off switch in settings, and a switch was needed
// only because of the sound: in an app used at the supermarket checkout, a sound
// is what makes people uninstall it. A vibration is silent, so it needs no setting.

window.appFeedback = function () {
    // Vibration: Android only. iPhone has no navigator.vibrate, and toggling a
    // switch from code doesn't trigger the Taptic engine (tested): there the tap
    // comes from the touch itself on the save button, which is the <label> of a
    // hidden switch.

    try {
        if (navigator.vibrate) navigator.vibrate([12, 40, 22]);
    } catch (err) { /* no vibration: carry on */ }
};

// ── Global feedback system: toast + confirm dialog ──

(function () {
    const toast = document.getElementById('appToast');
    let toastTimer = null;
    let toastHide = null;

    // Whether the last action was on the keyboard, to move focus to "undo" only
    // for someone navigating by keyboard, and not jump for someone who touched
    // the screen

    let lastInputWasKeyboard = false;
    document.addEventListener('keydown', function () { lastInputWasKeyboard = true; }, true);
    document.addEventListener('pointerdown', function () { lastInputWasKeyboard = false; }, true);

    // "Undo" doesn't vanish under the finger or the focus: 6 seconds isn't
    // enough for someone who reached it by keyboard or is hesitating with the
    // mouse over it

    function holdToast() { clearTimeout(toastTimer); }
    function releaseToast() {
        clearTimeout(toastTimer);
        if (toastHide) toastTimer = setTimeout(toastHide, 2500);
    }
    toast.addEventListener('mouseenter', holdToast);
    toast.addEventListener('mouseleave', releaseToast);
    toast.addEventListener('focusin', holdToast);
    toast.addEventListener('focusout', releaseToast);

    // action = { label, onClick }: an optional action button (e.g. "undo" for a
    // delete). When a button is shown, the toast stays 6 seconds to give time to
    // react.

    window.showToast = function (msg, type, action) {
        toast.innerHTML = '';
        const span = document.createElement('span');
        span.className = 'toast-msg';
        span.textContent = msg;
        toast.appendChild(span);
        toast.classList.toggle('error', type === 'error');
        clearTimeout(toastTimer);
        // A long message ("העסקה נוספה. עברתם את התקציב של…") needs time to read

        let duration = msg.length > 40 ? 4500 : 2600;
        if (action) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'toast-action';
            btn.textContent = action.label;
            btn.addEventListener('click', function () {
                clearTimeout(toastTimer);
                toast.classList.remove('show');
                action.onClick();
            });
            toast.appendChild(btn);
            duration = 6000;
        }
        toast.classList.add('show');
        toastHide = function () { toast.classList.remove('show'); toastHide = null; };
        toastTimer = setTimeout(toastHide, duration);
        // Someone who deleted by keyboard lost focus along with the row; "undo"
        // is its natural place now, otherwise they would have to Tab through the
        // whole page in 6 seconds

        const actionBtn = toast.querySelector('.toast-action');
        if (actionBtn && lastInputWasKeyboard) actionBtn.focus({ preventScroll: true });
    };

    // A message saved before a page reload is shown now.
    // Access to storage can throw: private browsing, blocked storage, or an
    // environment without it at all. This line runs when the file loads, so an
    // exception here took down **all** of core.js: no toast, no confirm dialog,
    // no soft refresh. A useful side effect: that is how it was found, when the
    // tests ran on node 22.

    let pending = null;
    try {
        pending = sessionStorage.getItem('sf_toast');
    } catch (e) { /* no storage: the deferred message just won't be shown */ }
    // A message from the server ("your family changed") arrives with the
    // frame's data (`sfFrame`, below), not inside the page
    window.sfToastAtLoad = pending;
    if (pending) {
        try { sessionStorage.removeItem('sf_toast'); } catch (e) {}
        setTimeout(function () { window.showToast(pending); }, 350);
    }

    const overlay = document.getElementById('confirmOverlay');
    const titleEl = document.getElementById('confirmTitle');
    const msgEl   = document.getElementById('confirmMessage');
    const yesBtn  = document.getElementById('confirmYes');
    const noBtn   = document.getElementById('confirmNo');
    const extraBtn = document.getElementById('confirmExtra');
    const choiceEl = document.getElementById('confirmChoice');
    let resolver  = null;
    let withChoice = false;
    let confirmLastFocused = null;

    function closeConfirm(result) {
        // With `choices`, confirming returns what was chosen and not `true`

        if (result === true && withChoice) result = choiceEl.value;
        overlay.classList.remove('open');
        if (resolver) { resolver(result); resolver = null; }
        if (confirmLastFocused) { confirmLastFocused.focus(); confirmLastFocused = null; }
    }

    /* Three outcomes, not two:
     *   true  : the confirm button was chosen
     *   false : the cancel button was chosen
     *   null  : a retreat: Escape, ✕, or a tap outside the dialog
     *
     * The distinction is needed when there are two questions in a row. When
     * deleting a project, the second question is "what to do with the
     * transactions", and escaping from it was read as "keep them", so the
     * project was deleted anyway. Whoever panicked and tapped outside the
     * dialog meant to back out, and a project has no undo-delete.
     *
     * `null` was chosen on purpose because it is falsy: every existing caller
     * checks `if (!ok)` and keeps working unchanged. Whoever needs the
     * distinction checks `=== null`.
     *
     * `opts.choices` ([{value, label}]) adds a list to choose from under the
     * message, and then confirming returns the chosen `value` instead of `true`.
     *
     * `opts.extraText` adds a third, destructive button between the two, which
     * returns `'extra'`; the buttons then stack (Matan, 22.11: one question
     * instead of two when deleting from a series). */
    window.appConfirm = function (opts) {
        withChoice = !!(opts.choices && opts.choices.length);
        choiceEl.hidden = !withChoice;
        choiceEl.innerHTML = '';
        (opts.choices || []).forEach(function (c) {
            const o = document.createElement('option');
            o.value = c.value;
            o.textContent = c.label;
            choiceEl.appendChild(o);
        });
        titleEl.textContent  = opts.title || 'לאשר את הפעולה?';
        msgEl.textContent    = opts.message || '';
        yesBtn.textContent   = opts.confirmText || 'מחיקה';
        noBtn.textContent    = opts.cancelText || 'ביטול';
        // Default: a destructive action (red), right for 99% of existing uses
        // (deletion). opts.danger === false shows a neutral button for ordinary
        // actions.

        yesBtn.classList.toggle('confirm-yes-neutral', opts.danger === false);
        if (extraBtn) {
            extraBtn.hidden = !opts.extraText;
            extraBtn.textContent = opts.extraText || '';
            extraBtn.parentElement.classList.toggle('is-stacked', !!opts.extraText);
        }
        confirmLastFocused = document.activeElement;
        overlay.classList.add('open');
        // On the next frame: the dialog is hidden with visibility when closed,
        // and an element inside a hidden parent can't be focused

        requestAnimationFrame(function () {
            noBtn.focus(); // a safe default: not the destructive button
        });
        // The extra button is red by default, as for "delete this and what
        // follows"; `extraNeutral` is for a second answer that deletes nothing
        if (extraBtn) extraBtn.classList.toggle('confirm-yes-neutral', opts.extraNeutral === true);
        return new Promise(function (resolve) { resolver = resolve; });
    };

    /* Deleting a category: shared by settings and the project page.
     *
     * No transaction without a category: first ask the server how many
     * transactions it has and where they can be moved, then ask the user in the
     * same dialog. The server enforces the same rule itself (409 without a
     * target), so the question here is a convenience, not the protection.
     *
     * `sfAskCategoryDeletion` only asks: a `Promise` of `{target, count}`
     * (`target` is `null` when there are no transactions), or `null` when
     * cancelled/blocked. The project edit page deletes only on save (Matan,
     * 9.10), so it asks now and deletes later. `adjust` (optional) fixes the
     * target list according to changes not yet saved. */
    let deletingCategory = false;
    function catJson(r) {
        return r.json().catch(function () { return {}; })
            .then(function (d) { return { ok: r.ok, d: d }; });
    }
    window.sfAskCategoryDeletion = function (baseUrl, name, adjust) {
        // A double tap on ✕ opened two questions in a row, and the answer to
        // the first was swallowed by the second

        if (deletingCategory) return Promise.resolve(null);
        deletingCategory = true;
        let usage = null;
        return fetch(baseUrl + '/usage').then(catJson).then(function (res) {
            if (!res.ok) {
                window.showToast(res.d.error || 'המחיקה נכשלה — נסו שוב', 'error');
                return false;
            }
            usage = adjust ? adjust(res.d) : res.d;
            if (usage.blocked) {
                window.showToast(usage.blocked, 'error');
                return false;
            }
            const count = usage.count || 0;
            const opts = { title: 'למחוק את "' + name + '"?', confirmText: 'מחיקת הקטגוריה' };
            if (count) {
                opts.message = (count === 1 ? 'יש בקטגוריה הזו עסקה אחת' : 'יש בקטגוריה הזו ' + count + ' עסקאות')
                    + '. לאיזו קטגוריה להעביר ' + (count === 1 ? 'אותה' : 'אותן') + '?';
                opts.choices = usage.alternatives.map(function (c) {
                    return { value: c.id, label: c.icon + ' ' + c.name };
                });
                opts.confirmText = 'העברה ומחיקה';
            } else {
                opts.message = 'אין בה עסקאות.';
            }
            return window.appConfirm(opts);
        }).then(function (answer) {
            if (!answer) return null;
            const target = usage.count ? answer : null;
            return {
                target: target, count: usage.count || 0,
                dest: target && usage.alternatives.find(function (c) { return c.id === target; }),
            };
        }).catch(function () {
            window.showToast(window.sfNetError(), 'error');
            return null;
        }).then(function (choice) {
            deletingCategory = false;
            return choice;
        });
    };

    /* Asks and deletes right away (settings). A `Promise` of `true` when the
 * category was deleted. */
    window.sfDeleteCategory = function (baseUrl, name) {
        return window.sfAskCategoryDeletion(baseUrl, name).then(function (choice) {
            if (!choice) return false;
            const url = baseUrl + (choice.target ? '?move_to=' + encodeURIComponent(choice.target) : '');
            return fetch(url, { method: 'DELETE' }).then(catJson).then(function (res) {
                if (!res.ok) {
                    window.showToast(res.d.error || 'המחיקה נכשלה — נסו שוב', 'error');
                    return false;
                }
                window.showToast(choice.dest
                    ? 'הקטגוריה נמחקה — ' + (choice.count === 1 ? 'העסקה הועברה' : choice.count + ' עסקאות הועברו')
                      + ' ל"' + choice.dest.name + '"'
                    : 'הקטגוריה נמחקה');
                return true;
            });
        }).catch(function () {
            window.showToast(window.sfNetError(), 'error');
            return false;
        });
    };

    yesBtn.addEventListener('click', function () { closeConfirm(true); });
    noBtn.addEventListener('click', function () { closeConfirm(false); });
    if (extraBtn) extraBtn.addEventListener('click', function () { closeConfirm('extra'); });
    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeConfirm(null);   // a retreat, not a "no"
    });

    // Escape closes, Tab/Shift+Tab stay inside the dialog

    overlay.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeConfirm(null); return; }   // retreat
        if (e.key !== 'Tab') return;
        const focusables = withChoice ? [choiceEl, yesBtn, noBtn] : [yesBtn, noBtn];
        const idx = focusables.indexOf(document.activeElement);
        e.preventDefault();
        const next = e.shiftKey
            ? focusables[(idx <= 0 ? focusables.length : idx) - 1]
            : focusables[(idx + 1) % focusables.length];
        next.focus();
    });
})();



/* ─── Soft refresh ─────────────────────────────────────────────────────────
 *
 * Every action in the app used to end with location.reload(). Adding a
 * transaction took about two seconds from tap to a stable screen: a deliberate
 * 380ms pause so the sound could finish, a round trip to the server, re-parsing
 * 99KB of CSS and 77KB of JS, and then a one-second count-up animation on the
 * very number you wanted to see. Along the way the temporary row the code had
 * managed to show was wiped, and so was the scroll position.
 *
 * Fetch the same URL and replace only what changed. Jinja stays the single
 * source of truth: no display logic is duplicated here, and that is a source of
 * bugs avoided. Falling back to a full reload means that in the worst case the
 * behaviour is identical to today.
 *
 * The animations don't run again, on purpose: counting up from 0 after an
 * update makes the number "jump backwards" before your eyes, and the fresh HTML
 * already contains the final value anyway.
 */
/* The page areas the soft refresh replaces.
 *
 * The hero is a **sibling** of `main` in base.html, not a child, so a refresh
 * that replaced only `main` left "left in the account this month" stuck after
 * every add and edit. That is the number the whole app exists for.
 *
 * And for a new family it was especially bad: the hero shows "tap + to add your
 * first transaction and see your balance here", and that sentence stayed on
 * screen above the transaction just added. */
const SF_RELOAD_REGIONS = ['header.page-hero', 'main.main-content'];

/* `pendingToast`: a message the caller intends to show after the refresh. If
 * the soft refresh isn't possible and we fall back to a full reload, it is
 * saved so it is shown after the load and not lost, and then the promise
 * returns `'reloaded'`, so the caller doesn't show it twice. */
/* Replaces the page areas with content from HTML already fetched. Returns
 * `'full'` when it can't be replaced safely (a missing area, or charts without
 * the library), and the caller falls back to a full load. */
// The classes the server put on `body`, read before any script adds its own
let sfServerBodyClasses = document.body && document.body.classList
    ? Array.prototype.slice.call(document.body.classList) : [];

function sfApplyHtml(html, regions, tab, url) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    // The page fetched is the same file for every address: what it shows for
    // `url` (a month's name and arrows, its screen's data) is written in before
    // anything is read from it or swapped (`js/address.js`)
    if (window.sfAddress) window.sfAddress.fill(doc, url || location.href);

    // Switching tabs (`sfSwitchTab`): the page arriving has scripts and blocks
    // of its own, in `#sfPageExtras`. Those this document hasn't run yet are
    // loaded after the swap; one it already ran isn't run again (its listeners
    // are still here), it hears `sf:refreshed` like after a soft refresh.
    const extras = tab ? document.getElementById('sfPageExtras') : null;
    const newExtras = tab ? doc.getElementById('sfPageExtras') : null;
    const missing = [];
    if (tab) {
        if (!extras || !newExtras) return 'full';
        const path = function (src) { try { return new URL(src, location.href).pathname; } catch (e) { return src; } };
        const have = {};
        document.querySelectorAll('script[src]').forEach(function (el) { have[path(el.src)] = true; });
        newExtras.querySelectorAll('script[src]').forEach(function (el) {
            const src = el.getAttribute('src');
            if (!have[path(src)]) missing.push(src);
        });
        // A page that marks itself safe to swap (`data-soft-reload`) can be
        // entered any number of times: its listeners are delegated and it
        // redraws on `sf:refreshed`. Any other page binds to its elements as
        // its script loads, so it is entered softly only the first time, when
        // that script hasn't run in this document yet; coming back to it is a
        // full load, as it always was.
        const target = doc.querySelector('main.main-content');
        if (!target || !document.querySelector('main.main-content')) return 'full';
        if (!target.hasAttribute('data-soft-reload') && !missing.length) return 'full';
        // Charts to draw, and this document already learned it has no library
        if (doc.querySelector('main canvas') && window.sfCharts && !window.sfCharts.ready) return 'full';
    }
    const bringsCharts = missing.some(function (src) { return src.indexOf('chart.umd') !== -1; });

    // A month that was empty doesn't load the chart library (70KB with nothing
    // to draw). After the first transaction the new HTML already brings charts,
    // and without the library they stayed empty squares. Once a month: a full
    // reload.

    if (typeof window.Chart === 'undefined' && doc.querySelector('main canvas') && !bringsCharts) return 'full';

    // A deploy since this page loaded: the new HTML may use classes the old CSS
    // and scripts don't know. Each asset URL carries its content hash (`?v=`),
    // so another stylesheet or core script means another version: reload fully
    // instead of pouring new markup into old styles (design pass, 11.11). Only
    // the assets every page shares: switching tabs brings other page scripts.

    const assets = function (d) {
        return Array.prototype.map.call(
            d.querySelectorAll('link[rel="stylesheet"][href*="/css/"], script[src*="/js/core.js"]'),
            function (el) { return el.getAttribute('href') || el.getAttribute('src'); }).join('|');
    };
    if (assets(doc) !== assets(document)) return 'full';

    // All areas are collected before touching any of them: a partial swap (a
    // new hero over an old body) is worse than a full reload.

    const pairs = regions.map(function (sel) {
        return [document.querySelector(sel), doc.querySelector(sel)];
    });
    if (pairs.some(p => !p[0] || !p[1])) return 'full';

    // Elements that hold their own state (`data-sf-keep`, the install banner)
    // move as they are into the new content, instead of being swapped for an
    // empty copy from the server

    const keep = [];
    pairs.forEach(function (pair) {
        if (pair[0].querySelectorAll) {
            pair[0].querySelectorAll('[data-sf-keep][id]').forEach(function (el) { keep.push(el); });
        }
    });

    pairs.forEach(function (pair) { pair[0].replaceWith(pair[1]); });

    keep.forEach(function (el) {
        const fresh = document.getElementById(el.id);
        if (fresh && fresh !== el) fresh.replaceWith(el);
    });

    // The page's data blocks (`sf-view-data` etc.) sit in `{% block scripts %}`,
    // outside the swapped areas. Without this the month page's charts and legend
    // were redrawn from the old numbers, under cards that had already updated.

    doc.querySelectorAll('script[type="application/json"][id]').forEach(function (fresh) {
        const current = document.getElementById(fresh.id);
        if (current && current.tagName === 'SCRIPT') current.textContent = fresh.textContent;
        // A block only the arriving page has (its scripts read it as they load)
        else if (tab && !current) extras.appendChild(document.importNode(fresh, true));
    });
    if (doc.title) document.title = doc.title;
    if (tab) {
        // The arriving page's own pieces outside `main` (a dialog, a data
        // holder). One already here stays as it is: scripts hold on to it.
        Array.prototype.forEach.call(newExtras.children, function (el) {
            if (el.tagName === 'SCRIPT') return;
            const here = el.id ? document.getElementById(el.id) : null;
            if (here) {
                // A plain data holder has no listeners: take the fresh values
                if (el.hidden && !el.children.length) here.replaceWith(document.importNode(el, true));
                return;
            }
            extras.appendChild(document.importNode(el, true));
        });
        // The page's own classes on `body` change; the ones scripts added
        // meanwhile (the install bar's room, an open search) stay
        sfServerBodyClasses.forEach(function (c) { document.body.classList.remove(c); });
        sfServerBodyClasses = Array.prototype.slice.call(doc.body.classList);
        sfServerBodyClasses.forEach(function (c) { document.body.classList.add(c); });
        const tabs = document.querySelectorAll('.bottom-nav .nav-item');
        const fresh = doc.querySelectorAll('.bottom-nav .nav-item');
        if (tabs.length === fresh.length) {
            tabs.forEach(function (el, i) {
                el.classList.toggle('active', fresh[i].classList.contains('active'));
                if (fresh[i].hasAttribute('aria-current')) el.setAttribute('aria-current', 'page');
                else el.removeAttribute('aria-current');
            });
        }
    }
    // Notify whoever needs to reconnect themselves (animations, charts)

    window.dispatchEvent(new CustomEvent('sf:refreshed'));
    return tab ? { missing: missing } : 'ok';
}

/* ═══ The data of the screens that load their own (the frontend/backend split) ═══
 *
 * Moving between tabs was two requests one after the other: the tab's page,
 * and only once it arrived, its data. Between the two the screen stood empty
 * for about a second (Matan, 28.11). Three things here make it what it was
 * before the split, and faster on a tab already visited:
 *
 *   · asked as the tab is touched (`prefetchTab`, on `pointerdown`), by the
 *     service worker like the page itself (`sw.js`), in parallel with it;
 *   · one request per address (`get`): whoever asks for what is still on its
 *     way gets the same answer, so the screen's own request rides on the one
 *     the touch started. An answer that has arrived is never handed out again
 *     as new: the next request is a new one;
 *   · the last answer of every screen is kept in this document (`peek`), so a
 *     tab visited a moment ago is drawn at once and corrected when the new
 *     answer differs.
 *
 * "No page behind sign-in is served from the cache" (`sw.js`): an old number
 * shown as if it were fresh is worse than a clear error. So: in memory only,
 * never in storage; an answer is shown again only for a minute (`FRESH`), and
 * always asked for anew at the same time; if that fails, the screen says so.
 * `forget` after every save (`softReload`): a number that just changed is
 * never shown as it was. */
window.sfViewData = (function () {
    const FRESH = 60 * 1000;    // how long a last answer may be shown again
    const last = {};        // address → {text, at}: its last good answer
    const flying = {};      // address → the request still on its way
    function key(url) {
        try { const u = new URL(url, location.href); return u.pathname + u.search; } catch (e) { return url; }
    }
    function parse(text) { try { return text ? JSON.parse(text) : null; } catch (e) { return null; } }

    // A response the screens read as they read `fetch`'s: `status`, `ok`, and
    // `json()`, a copy of its own for each reader
    function get(url) {
        const k = key(url);
        if (flying[k]) return flying[k];
        const answer = fetch(url, { headers: { 'Accept': 'application/json' }, credentials: 'same-origin' })
            .then(function (r) {
                return r.text().then(function (text) {
                    if (r.ok && parse(text)) last[k] = { text: text, at: Date.now() };
                    // The family changed behind this session's back (removed,
                    // or left on another device): the server already moved the
                    // session to the new one. Home, saying so, as a page built
                    // on the server did (`handle_data_unavailable`, app.py).
                    const said = r.status === 409 ? parse(text) : null;
                    if (said && said.family_changed) {
                        window.sfToastAfterReload(said.notice || said.error);
                        window.location.replace('/');
                    }
                    return {
                        status: r.status, ok: r.ok,
                        json: function () {
                            const data = parse(text);
                            return data === null ? Promise.reject(new Error('not json')) : Promise.resolve(data);
                        },
                    };
                });
            });
        flying[k] = answer;
        const done = function () { if (flying[k] === answer) delete flying[k]; };
        answer.then(done, done);
        return answer;
    }
    function peek(url) {
        const kept = last[key(url)];
        return kept && Date.now() - kept.at < FRESH ? parse(kept.text) : null;
    }
    function forget() {
        Object.keys(last).forEach(function (k) { delete last[k]; });
        Object.keys(flying).forEach(function (k) { delete flying[k]; });
    }
    // The tabs this family's screens are converted for (`data-tab-views`, from
    // the server): tab path → its API
    // With the service worker, it is the one that asks (`sw.js`, as for the
    // tab's page): its answer then serves this document after a swap and the
    // next one after a full load, with one request. Without it, asked here.
    function prefetchTab(path) {
        let views = null;
        try { views = JSON.parse(document.body.dataset.tabViews || 'null'); } catch (e) { return; }
        if (!views || !views[path]) return;
        const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
        if (sw) sw.postMessage({ type: 'prefetch', url: views[path] });
        else get(views[path]).catch(function () { /* the screen asks again */ });
    }
    return { get: get, peek: peek, forget: forget, prefetchTab: prefetchTab };
})();


/* A screen still waiting for its first answer shows the shape of what is
 * coming (`skeleton.js`), not an empty page. Only after a moment, so a quick
 * answer doesn't flash it; gone the moment the screen stops waiting. From as
 * soon as this file runs (the screen is already in the page above it), not
 * from the end of loading: on a slow network the page's scripts hold that
 * back for a second and more. */
(function () {
    function shapeWhileWaiting() {
        const holder = document.querySelector('main.main-content [data-view-url][aria-busy="true"]');
        if (!holder) return;
        let tries = 0;
        (function attempt() {
            if (holder.getAttribute('aria-busy') !== 'true' || holder.querySelector(':scope > .view-skeleton')) return;
            // `skeleton.js` comes after this file: on a slow network, a moment later
            if (!window.sfSkeletonBody) { if (++tries < 40) setTimeout(attempt, 100); return; }
            const shape = window.sfSkeletonBody(location.pathname);
            if (!shape) return;
            shape.classList.add('view-skeleton');
            holder.prepend(shape);
            const stop = new MutationObserver(function () {
                if (holder.getAttribute('aria-busy') === 'true') return;
                shape.remove();
                stop.disconnect();
            });
            stop.observe(holder, { attributes: true, attributeFilter: ['aria-busy'] });
        })();
    }
    setTimeout(shapeWhileWaiting, 150);
    window.addEventListener('sf:refreshed', function () { setTimeout(shapeWhileWaiting, 150); });
})();

function sfFetchPage(url) {
    return fetch(url, {
        headers: { 'X-Requested-With': 'sf-soft-reload' },
        credentials: 'same-origin',
    }).then(function (r) {
        // 401 is already handled in auth-guard; anything else falls back to a
        // full load

        if (!r.ok) throw new Error('soft load got ' + r.status);
        // Redirected (e.g. to the lock screen, Matan 13.10): don't paste it
        // inside the page

        if (r.redirected) throw new Error('soft load redirected');
        return r.text();
    });
}

window.softReload = function (selector, pendingToast) {
    // A save on this screen: its numbers count to their new value (`motion.js`)
    window.sfTabArrival = false;
    const regions = selector ? [selector] : SF_RELOAD_REGIONS;
    function fullReload() {
        if (pendingToast) window.sfToastAfterReload(pendingToast);
        window.location.reload();
        return 'reloaded';
    }
    // A page that loads its own data (the frontend/backend split) has nothing
    // new in its HTML: its script asks its API again and redraws in place. It
    // registered how under its holder's id (`window.sfViews`).
    // Something was saved: every answer kept for a screen may be out of date
    if (window.sfViewData) window.sfViewData.forget();
    const view = !selector && document.querySelector('main.main-content [data-view-url]');
    const again = view && window.sfViews && window.sfViews[view.id];
    if (again) return Promise.resolve().then(again).then(function () {}, fullReload);
    return sfFetchPage(window.location.href)
        .then(function (html) {
            if (sfApplyHtml(html, regions, false, window.location.href) === 'full') return fullReload();
        })
        .catch(fullReload);
};

/* Moving to another URL without a full load: moving between months (Matan,
 * 11.10). The same mechanism as the soft refresh, with a different URL. `html`:
 * content already fetched ahead of time (during the swipe), so we don't wait
 * for the server a second time. The URL is replaced (`replaceState`) and not
 * added to history: paging between months isn't a "new page", and "back"
 * leaves the month rather than stepping one by one through every month paged. */
window.softNavigate = function (url, html) {
    window.sfTabArrival = false;
    function fullLoad() {
        window.location.href = url;
        return 'navigated';
    }
    return Promise.resolve(html || sfFetchPage(url))
        .then(function (text) {
            if (sfApplyHtml(text, SF_RELOAD_REGIONS, false, url) === 'full') return fullLoad();
            try { history.replaceState(null, '', url); } catch (e) { /* not critical */ }
            return 'swapped';
        })
        .catch(fullLoad);
};
window.sfFetchPage = sfFetchPage;

/* Switching tabs without a full load (Matan, 22.11: "make the app faster").
 *
 * A tap on a tab loaded a whole page: the browser threw everything away and
 * parsed the stylesheet and every script again. Here only the hero and `main`
 * are replaced, the bottom menu and the + stay where they are, and the page's
 * own scripts run once per document. Measured on the month page: about half
 * the time of a full load.
 *
 * Between the five tabs (`SOFT_TABS` below; the first day, home ↔ month only).
 * Anything unexpected falls back to the full load there was until now: a missing area, another version
 * of the assets, a script that didn't arrive, an error right after the swap.
 * After such an error the soft switch stays off until the app is reopened. */
(function () {
    const OFF_KEY = 'sf_soft_tabs_off';
    let switching = false;
    function off() { try { return sessionStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } }

    // All downloaded at once, run in their order: `async = false` on a script
    // added from code keeps the order of insertion (one after the other, they
    // were a second of waiting on a slow network: the month page has five)
    function loadScripts(urls) {
        const extras = document.getElementById('sfPageExtras');
        return Promise.all(urls.map(function (src) {
            return new Promise(function (resolve, reject) {
                const el = document.createElement('script');
                el.async = false;
                el.src = src;
                el.onload = resolve;
                el.onerror = function () { reject(new Error('script ' + src)); };
                extras.appendChild(el);
            });
        }));
    }

    // An error in the first moments after a swap: this document isn't trusted
    // any more. A full load of the same page, and full loads from here on.
    function watchForErrors() {
        function bail() {
            try { sessionStorage.setItem(OFF_KEY, '1'); } catch (e) { /* then only this once */ }
            window.location.reload();
        }
        window.addEventListener('error', bail);
        setTimeout(function () { window.removeEventListener('error', bail); }, 1500);
    }

    window.sfSoftTabsOn = function () { return !off(); };
    // A tab tapped while another is still arriving (its scripts load one by
    // one, over a second on a slow network) used to be dropped: the tap did
    // nothing. Now the last one tapped is kept, and goes once this one is in.
    let next = null;
    window.sfSwitchTab = function (url) {
        if (switching) { next = url; return Promise.resolve('queued'); }
        switching = true;
        function full() { window.location.replace(url); return 'navigated'; }
        return sfFetchPage(url)
            .then(function (html) {
                watchForErrors();
                // Until the next save here: numbers shown as they are, not
                // counted from what they were (the count-up in motion.js)
                window.sfTabArrival = true;
                const done = sfApplyHtml(html, SF_RELOAD_REGIONS, true, url);
                if (done === 'full') return full();
                try { history.replaceState(null, '', url); } catch (e) { /* not critical */ }
                window.scrollTo(0, 0);
                window.dispatchEvent(new Event('scroll'));       // the hero's state follows the scroll
                return loadScripts(done.missing).then(function () { return 'swapped'; });
            })
            .catch(full)
            .finally(function () {
                switching = false;
                const then = next;
                next = null;
                if (then && new URL(then, location.href).pathname !== location.pathname) window.sfSwitchTab(then);
            });
    };
})();


// ── "Project finished" / "reopen" (Matan, 30.9, round 6, item 3) ──
// The button at the bottom of the project page and in the bar of a finished
// project. Finishing asks first; reopening doesn't, since it hides nothing.

document.addEventListener('click', function (e) {
    const btn = e.target.closest && e.target.closest('[data-archive-project]');
    if (!btn || btn.disabled) return;
    const archived = btn.dataset.archived === 'true';
    const ask = archived ? window.appConfirm({
        title: 'לסמן את "' + btn.dataset.name + '" כפרויקט שהסתיים?',
        message: 'הוא לא יופיע יותר בטופס ההוספה וברשימת הפרויקטים, אבל כל העסקאות '
               + 'והסכומים נשמרים, ואפשר להחזיר אותו בכל רגע.',
        confirmText: 'סיום הפרויקט',
        danger: false,
    }) : Promise.resolve(true);
    ask.then(function (ok) {
        if (!ok) return;
        btn.disabled = true;
        fetch('/api/projects/' + btn.dataset.archiveProject + '/archive', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ archived: archived }),
        })
            .then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (d) {
                    if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
                });
            })
            .then(function () {
                try {
                    window.sfToastAfterReload(archived ? 'הפרויקט סומן כפרויקט שהסתיים'
                                                       : 'הפרויקט נפתח מחדש');
                } catch (err) { /* without the toast, not without the refresh */ }
                window.location.reload();
            })
            .catch(function (err) {
                btn.disabled = false;
                window.showToast(err && err.message && !/^HTTP/.test(err.message)
                                 ? err.message : window.sfNetError(), 'error');
            });
    });
});


// ── Switching tabs doesn't go into history (Matan, 11.10) ──
// "When I scroll the whole page, it moves me between pages". On iPhone a swipe
// from the edge is the system's "back", and a website can't turn it off; every
// tap on the tab bar added a page to history, so a scroll that started near the
// edge went back to the previous page.
// The tabs replace each other (`location.replace`) like in an app: there is
// nowhere to go back to. Opening a project from the list does go into history:
// "back" from it returns to the list.
// On `window` and not `document`: runs after anyone who already handled the
// tap (smooth month switching in `month.js` stops it itself).

(function () {
    const TABS = ['/', '/month', '/months', '/projects', '/settings'];
    // Between these the content is swapped in place (`sfSwitchTab`, Matan
    // 22.11), where the page arriving allows it; see `sfApplyHtml`.
    const SOFT_TABS = TABS;      // all five since 23.11 (home ↔ month only, the first day)
    window.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
        let url;
        try { url = new URL(a.href, location.href); } catch (err) { return; }
        if (url.origin !== location.origin || TABS.indexOf(url.pathname) === -1) return;
        // A link to an anchor on the same page: the browser scrolls; no reload

        if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
        e.preventDefault();
        const tabLink = a.closest('.bottom-nav');
        if (tabLink && !url.search && !url.hash && url.pathname !== location.pathname
                && SOFT_TABS.indexOf(url.pathname) !== -1 && SOFT_TABS.indexOf(location.pathname) !== -1
                && window.sfSwitchTab && window.sfSoftTabsOn()) {
            // The tapped tab lights up at once: "got it". Its data was asked
            // for as the finger touched it (`sfViewData`, below)
            tabLink.querySelectorAll('.nav-item').forEach(function (n) { n.classList.toggle('active', n === a); });

            window.sfSwitchTab(url.href);
            return;
        }
        location.replace(url.href);
    });
})();


// ── A tab's data, asked for as the finger touches the tab ──
// `pointerdown` comes ~100ms before the tap; `sw.js` starts the page then too.
// Only the tabs converted for this family (`sfViewData.prefetchTab`).
document.addEventListener('pointerdown', function (e) {
    const a = e.target.closest && e.target.closest('.bottom-nav a.nav-item[href]');
    if (!a || !window.sfViewData) return;
    let url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin === location.origin && url.pathname !== location.pathname) window.sfViewData.prefetchTab(url.pathname);
}, { passive: true, capture: true });


// ── "This week" on the home page: tapping a day shows its transactions
// (Matan, 30.9) ──
// Delegated, since the card is replaced on a soft refresh

document.addEventListener('click', function (e) {
    const btn = e.target.closest && e.target.closest('.week-day');
    if (!btn || btn.disabled) return;
    const card = btn.closest('.week-card');
    card.querySelectorAll('.week-day').forEach(function (b) {
        const on = b === btn;
        b.classList.toggle('is-selected', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    card.querySelectorAll('.week-detail').forEach(function (d) {
        d.hidden = d.dataset.day !== btn.dataset.day;
    });
});


// ── "This week": paging to earlier weeks, arrows and swipe (Matan, 2.10) ──
// The server returns the whole card from the same template the home page
// renders; it is swapped in place.
// Delegated: a soft refresh returns the card to the current week, and that's fine.

(function () {
    let loading = false;

    const calmMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // The next week is fetched as soon as the swipe starts (Matan, 11.10: "in
    // real time"), so on release it is usually already here. One request per week.

    let pending = null;
    function fetchWeek(offset) {
        if (!pending || pending.offset !== offset) {
            const req = fetch('/api/week?offset=' + offset, { credentials: 'same-origin' })
                .then(function (r) {
                    if (!r.ok) throw new Error('week ' + r.status);
                    return r.text();
                });
            req.catch(function () { if (pending && pending.req === req) pending = null; });
            pending = { offset: offset, req: req };
        }
        return pending.req;
    }

    // `dir`: which side the card exits to on a swipe (`-1` left, `1` right);
    // none for the arrows.
    // `fromX`/`v`: where the card stands and how fast the finger left: the exit
    // continues the motion seamlessly.

    function goToWeek(card, offset, focusSel, dir, fromX, v) {
        if (loading || offset < 0) return;
        loading = true;
        card.classList.add('is-loading');
        if (dir && calmMotion) dir = 0;
        let out = Promise.resolve();
        if (dir && card.animate) {
            const w = card.offsetWidth;
            const speed = Math.max(Math.abs(v || 0), 1400);                 // px/s
            const ms = Math.max(110, Math.min(220, (w * 0.7 - Math.abs(fromX || 0)) / speed * 1000));
            card.style.transform = '';
            out = card.animate([{ transform: 'translateX(' + (fromX || 0) + 'px)', opacity: 1 },
                                { transform: 'translateX(' + (dir * w * 0.7) + 'px)', opacity: 0 }],
                               { duration: ms, easing: 'cubic-bezier(0.3, 0, 0.8, 0.6)', fill: 'forwards' })
                .finished.catch(function () {});
        }
        Promise.all([fetchWeek(offset), out])
            .then(function (res) { return res[0]; })
            .then(function (html) {
                const tpl = document.createElement('template');
                tpl.innerHTML = html.trim();
                const fresh = tpl.content.querySelector('.week-card');
                if (!fresh) throw new Error('no card');
                card.replaceWith(fresh);
                pending = null;
                if (dir && fresh.animate) {
                    // The new card enters from the other side and stops on a soft spring

                    const w = fresh.offsetWidth;
                    fresh.animate([{ transform: 'translateX(' + (-dir * w * 0.35) + 'px)', opacity: 0 },
                                   { transform: 'translateX(0)', opacity: 1 }],
                                  { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
                }
                // Focus stays on the arrow that was pressed: keyboard and screen
                // reader don't "fall" to the top of the page

                const again = focusSel && fresh.querySelector(focusSel);
                if (again && !again.disabled) again.focus({ preventScroll: true });
            })
            .catch(function () {
                card.classList.remove('is-loading');
                if (card.getAnimations) card.getAnimations().forEach(function (a) { a.cancel(); });
                settle(card, 0);
                window.showToast(window.sfNetError(), 'error');
            })
            .then(function () { loading = false; });
    }

    document.addEventListener('click', function (e) {
        const btn = e.target.closest && e.target.closest('.week-nav-btn');
        if (!btn || btn.disabled) return;
        const card = btn.closest('.week-card');
        const older = Number(btn.dataset.weekGo) > Number(card.dataset.offset);
        goToWeek(card, Number(btn.dataset.weekGo),
                 older ? '.week-nav-btn[aria-label="שבוע קודם"]' : '.week-nav-btn[aria-label="שבוע הבא"]');
    });

    // "Add an expense" on an empty week: the same sheet as the + button (Matan, 18.10)

    document.addEventListener('click', function (e) {
        if (!(e.target.closest && e.target.closest('.week-empty-add'))) return;
        const fab = document.getElementById('fabBtn');
        if (fab) fab.click();
    });

    // Swipe: in Hebrew time flows right to left (Sunday on the right), so the
    // previous week "is" to the right: dragging left brings it, and dragging
    // right goes forward again.
    //
    // Direction lock (Matan, 2.10: "so that if I scroll there, it doesn't scroll
    // the screen"): after 8px decide once whether this is a sideways move or a
    // scroll. Sideways: the screen is locked until the finger lifts, and the card
    // moves with it. Scroll: touch nothing.

    let sx = null, sy = 0, axis = null, drag = null, x = 0, stopSpring = null;
    let samples = [];                  // position and time, for the release velocity

    function canGo(card, older) {
        const b = card.querySelector('.week-nav-btn[aria-label="' + (older ? 'שבוע קודם' : 'שבוע הבא') + '"]');
        return !!(b && !b.disabled);
    }
    function placeCard(card, v) { x = v; card.style.transform = v ? 'translateX(' + v + 'px)' : ''; }
    // Back into place on a spring that continues the finger's velocity, not a
    // fixed 0.2-second transition

    function settle(card, v) {
        if (stopSpring) { stopSpring(); stopSpring = null; }
        card.style.transition = '';
        if (calmMotion || !x) { placeCard(card, 0); return; }
        stopSpring = window.sfSpring(x, 0, v || 0, 0.32, 0.86, function (p) { placeCard(card, p); },
                                     function () { stopSpring = null; placeCard(card, 0); });
    }

    document.addEventListener('touchstart', function (e) {
        const card = e.target.closest && e.target.closest('.week-card');
        if (!card || loading || e.touches.length !== 1) { sx = null; return; }
        if (stopSpring) { stopSpring(); stopSpring = null; }   // caught in the middle of returning
        sx = e.touches[0].clientX - x; sy = e.touches[0].clientY;
        axis = null; drag = card;
        samples = [{ t: e.timeStamp, p: e.touches[0].clientX }];
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
        if (sx === null || !drag) return;
        const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
        if (!axis) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            if (axis === 'x') {
                sx += dx > 0 ? 8 : -8;            // without the 8-pixel jump of the decision
                // The week before last is already being fetched

                const older = dx < 0;
                if (canGo(drag, older)) fetchWeek(Number(drag.dataset.offset) + (older ? 1 : -1));
            }
        }
        if (axis !== 'x') return;
        e.preventDefault();                       // the screen doesn't move while swiping sideways
        // The card moves with the finger one to one (Matan, 11.10; until then at
        // half speed). Towards a direction it can't go (no next week): resistance
        // that grows gradually.

        const raw = e.touches[0].clientX - sx;
        drag.style.transition = '';
        placeCard(drag, canGo(drag, raw < 0) ? raw : window.sfRubber(raw, drag.offsetWidth));
        samples.push({ t: e.timeStamp, p: e.touches[0].clientX });
        if (samples.length > 6) samples.shift();
    }, { passive: false });

    document.addEventListener('touchend', function (e) {
        if (sx === null || !drag) return;
        const card = drag;
        const dx = x;
        const wasX = axis === 'x';
        sx = null; drag = null; axis = null;
        if (!wasX) return;
        // By **where the motion is heading** and not just how far it moved
        // (Matan, 7.10, Apple-style): a short fast flick moves a week, and a long
        // drag that comes back doesn't

        const v = window.sfVelocity(samples, e.timeStamp);
        const aim = dx + window.sfProject(v, 0.99);
        const older = aim < 0;
        // A drag to one side and a flick back to the other: changing your mind,
        // not a request for the opposite week

        if (Math.abs(aim) < 50 || (aim < 0) !== (dx < 0) || !canGo(card, older)) { settle(card, v); return; }
        const offset = Number(card.dataset.offset);
        x = 0;
        goToWeek(card, older ? offset + 1 : offset - 1, null, older ? -1 : 1, dx, v);
    }, { passive: true });

    document.addEventListener('touchcancel', function () {
        if (drag) settle(drag);
        sx = null; drag = null; axis = null;
    }, { passive: true });
})();


// ── "Got it" on a home-page alert (Matan, 12.10) ──
// ✕ hides it until the end of the month, on this phone. Stored by a key that
// includes the month and the text: a new month brings everything back; an
// overage that grew has different text, so it comes back. Delegated, since the
// alerts are swapped after every soft refresh.

(function () {
    const KEY = 'sf_dismissed_alerts';
    function loadDismissed() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
    function saveDismissed(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-40))); } catch (e) { /* no storage */ } }
    function applyDismissed() {
        const gone = loadDismissed();
        document.querySelectorAll('.alert-wrap[data-alert-key]').forEach(function (w) {
            w.hidden = gone.indexOf(w.dataset.alertKey) !== -1;
        });
        document.querySelectorAll('.alerts-section').forEach(function (sec) {
            sec.hidden = !sec.querySelector('.alert-wrap:not([hidden])');
        });
    }
    document.addEventListener('click', function (e) {
        const btn = e.target.closest && e.target.closest('.alert-dismiss');
        if (!btn) return;
        const w = btn.closest('.alert-wrap');
        const list = loadDismissed();
        if (list.indexOf(w.dataset.alertKey) === -1) list.push(w.dataset.alertKey);
        saveDismissed(list);
        applyDismissed();
    });
    applyDismissed();
    window.addEventListener('sf:refreshed', applyDismissed);
    // The home page that loads its own data builds its alerts when the data arrives
    window.addEventListener('sf:view-entered', applyDismissed);
})();


// ── One announcement per visit on home (design pass, 11.11) ──
// "A family member joined", "<month> closed" and "your <year>" could all sit
// on home at once (on 1 January, all three, over the alerts). Only the first
// still showing appears; the others wait for a later visit, without being
// marked as seen. Order: "joined" first, since it is shown only once; then the
// month recap (one day); then the year (fifteen days). Budget alerts aren't
// announcements: they always show.

(function () {
    const ORDER = ['#memberJoined', '.recap-wrap', '.year-card-wrap'];
    function oneAnnouncement() {
        let shown = false;
        ORDER.forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                if (el.hidden && !el.dataset.sfQueued) return;     // dismissed, or never shown
                if (!shown) { shown = true; if (el.dataset.sfQueued) { el.hidden = false; delete el.dataset.sfQueued; } return; }
                el.hidden = true;
                el.dataset.sfQueued = '1';
            });
        });
    }
    document.addEventListener('DOMContentLoaded', oneAnnouncement);
    window.addEventListener('sf:refreshed', oneAnnouncement);
    // After the dismissed ones are hidden (registered above, so it runs first)
    window.addEventListener('sf:view-entered', oneAnnouncement);
    // Closing the one showing lets the next one in, on this visit
    document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.recap-close, .member-joined-close, .year-card-wrap .alert-dismiss')) {
            setTimeout(oneAnnouncement, 0);
        }
    });
})();


// ── "Project finished?": "not now" hides it for a month (Matan, 12.10) ──

(function () {
    const KEY = 'sf_quiet_later';
    const MONTH = 30 * 24 * 3600 * 1000;
    function loadQuiet() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
    function applyQuiet() {
        const later = loadQuiet();
        document.querySelectorAll('[data-project-quiet]').forEach(function (b) {
            const at = later[b.dataset.projectQuiet];
            b.hidden = !!(at && Date.now() - at < MONTH);
        });
    }
    document.addEventListener('click', function (e) {
        const btn = e.target.closest && e.target.closest('[data-quiet-later]');
        if (!btn) return;
        const banner = btn.closest('[data-project-quiet]');
        const later = loadQuiet();
        later[banner.dataset.projectQuiet] = Date.now();
        try { localStorage.setItem(KEY, JSON.stringify(later)); } catch (err) { /* no storage */ }
        applyQuiet();
    });
    applyQuiet();
    window.addEventListener('sf:refreshed', applyQuiet);
    // A page that loads its own data builds its banner when the data arrives
    window.addEventListener('sf:view-entered', applyQuiet);
})();


// ── "Pin to home" on the project page (Matan, 12.10) ──

document.addEventListener('click', function (e) {
    const btn = e.target.closest && e.target.closest('[data-pin-project]');
    if (!btn || btn.disabled) return;
    const pin = btn.dataset.pinned !== 'true';
    btn.disabled = true;
    fetch('/api/projects/' + btn.dataset.pinProject + '/pin', {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ pinned: pin }),
    })
        .then(function (r) { if (!r.ok) throw new Error(); })
        .then(function () {
            btn.dataset.pinned = pin ? 'true' : 'false';
            btn.setAttribute('aria-pressed', pin ? 'true' : 'false');   // the icon button in the header
            window.showToast(pin ? 'הפרויקט יופיע בבית, מתחת למאזן' : 'הפרויקט הוסר מהבית');
        })
        .catch(function () { window.showToast(window.sfNetError(), 'error'); })
        .then(function () { btn.disabled = false; });
});


/* ═══ The frame's data (`/api/frame`, the frontend/backend split, step 2) ═══
 *
 * The page is the same HTML for every user; what the frame knows about this
 * one (whether the add window asks "whose?", its categories, members and
 * projects, whether the app was installed, a one-time notice) is asked for
 * once per page load, preloaded in `<head>` alongside the screen's data, and
 * kept here for as long as the document lives: switching tabs swaps the screen,
 * not the frame. `null` when it couldn't be had: everything that reads it
 * falls back to asking for itself, as before. */
window.sfFrame = (function () {
    const url = document.body && document.body.dataset && document.body.dataset.frameUrl;
    if (!url) return Promise.resolve(null);
    return window.sfViewData.get(url)
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
})();

// The one-time notice: shown once. It is taken from the session when the frame
// is asked for; a request running alongside could write the session back with
// it (the cookie, see `_project_missing`), so the text shown lately in this tab
// is remembered for a minute and not shown twice, nor when the same words
// already came as the deferred toast.
window.sfFrame.then(function (frame) {
    const notice = frame && frame.notice;
    if (!notice || notice === window.sfToastAtLoad) return;
    let seen = null;
    try { seen = JSON.parse(sessionStorage.getItem('sf_notice_seen') || 'null'); } catch (e) { /* show it */ }
    if (seen && seen.text === notice && Date.now() - seen.at < 60 * 1000) return;
    try { sessionStorage.setItem('sf_notice_seen', JSON.stringify({ text: notice, at: Date.now() })); } catch (e) { /* */ }
    setTimeout(function () { window.showToast(notice); }, 350);
});


// ── App opens (Matan, 10.11.2026) ──
//
// Records that the app was opened: when a page loads, and when the user comes
// back to it from another app. Every page that loads this file is behind
// sign-in, so there is always a user. Fire and forget: nothing waits for it, and
// a failure only goes to the console; the database itself skips a repeat within
// 5 minutes, so moving between pages doesn't add rows.
// The browser skips it too (audit, 1.12): every page and every return from
// another app sent a request the database then threw away, each one holding
// one of the server's four workers for a round trip. The time of the last one
// sent is kept on the phone; without storage, as before.
(function () {
    const KEY = 'sf_app_open_at', QUIET_MS = 5 * 60 * 1000;
    function sentLately() {
        try {
            const at = parseInt(localStorage.getItem(KEY), 10) || 0, now = Date.now();
            if (at <= now && now - at < QUIET_MS) return true;
            localStorage.setItem(KEY, String(now));
        } catch (e) { /* private mode: send, as before */ }
        return false;
    }
    function logOpen() {
        if (sentLately()) return;
        fetch('/api/app-open', {
            method: 'POST', credentials: 'same-origin', keepalive: true,
            headers: { 'Accept': 'application/json' },
        })
            .then(function (r) { if (!r.ok) console.warn('app-open: HTTP ' + r.status); })
            .catch(function (e) { console.warn('app-open:', e); });
    }
    logOpen();
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') logOpen();
    });
})();


/* ─── Focus stays inside an open dialog (design pass, 11.11) ──────────────
 *
 * Only the transaction sheet and the confirm dialog kept Tab inside; the
 * search screen, "all transactions", the budgets sheet, the icon and colour
 * pickers, the receipt viewer, the yearly summary, "what's new" and the invite
 * all said `aria-modal` and let Tab walk out to the page behind them. One trap
 * for all of them: the topmost visible `[aria-modal="true"]`. The two that
 * manage their own Tab cancel the event first, so this one stays out of their way.
 */
(function () {
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), '
                    + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function shown(el) {
        if (el.hidden || el.closest('[hidden]')) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
    }

    function topDialog() {
        const open = Array.prototype.filter.call(
            document.querySelectorAll('[aria-modal="true"]'), shown);
        if (!open.length) return null;
        // The one holding the focus, else the last one opened (later in the page)
        return open.find(function (d) { return d.contains(document.activeElement); })
            || open[open.length - 1];
    }

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab' || e.defaultPrevented) return;
        const dialog = topDialog();
        if (!dialog) return;
        const items = Array.prototype.filter.call(dialog.querySelectorAll(FOCUSABLE), shown);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        const inside = dialog.contains(document.activeElement);
        if (!inside || (e.shiftKey && document.activeElement === first)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    });
})();


// ── Behind the clock once the dark header has scrolled away (Matan, 11.11) ──
// iOS 26 tints the status bar from the page's colour. On pages with the dark
// header that colour is dark (see style.css, "Behind the clock"); once the header
// is out of view it should be cream, or brown shows over the cream cards.
(function () {
    const root = document.documentElement;
    if (!root || typeof window.addEventListener !== 'function') return;
    let on = null;
    function update() {
        const next = window.scrollY > 160;
        if (next !== on) { on = next; root.classList.toggle('past-hero', next); }
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('pageshow', update);
    update();
})();


// ── A small sheet above the iPhone keyboard (Matan, 22.11: "in setting a
// budget the caret wanders around the screen by itself") ──
// iOS doesn't resize the page for the keyboard: a sheet fixed to the bottom
// stays behind it, and Safari pans the whole screen to reach the field, with
// the caret drawn on the way. Same cure as the add sheet (`transactions.js`):
// while a field in a `.color-sheet` has focus and the keyboard covers part of
// the screen, the sheet takes the visible screen's place and size, and the
// field is scrolled into sight inside it, at once.
(function () {
    const vv = window.visualViewport;
    if (!vv) return;
    let fitted = null;
    function release() {
        if (!fitted) return;
        fitted.style.top = fitted.style.bottom = fitted.style.height = '';
        fitted.classList.remove('kb-fit');
        fitted = null;
    }
    function reveal(el, sheet) {
        let box = el.parentElement;
        while (box && box !== sheet && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        if (!box || box === sheet) return;
        const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
        if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - b.bottom + 8;
        else if (r.top < b.top + 8) box.scrollTop += r.top - b.top - 8;
    }
    function fit() {
        const a = document.activeElement;
        let sheet = a && a.matches && a.matches('input, textarea, select') ? a.closest('.color-sheet') : null;
        if (sheet && (sheet.hidden || !sheet.isConnected)) sheet = null;
        // The field is brought into sight when it takes focus or the keyboard
        // changes size, and not again: later the list is the finger's (Matan,
        // 22.11: "see how it jumps when I scroll")
        const moved = a !== seenActive || Math.round(vv.height) !== seenHeight;
        seenActive = a; seenTop = Math.round(vv.offsetTop); seenHeight = Math.round(vv.height);
        if (sheet && !watching) { watching = true; requestAnimationFrame(watch); }
        const covered = window.innerHeight - vv.height > 60;
        // On a phone the page behind isn't drawn while a field of the sheet has
        // focus: see `small-sheet-typing` in the CSS
        document.documentElement.classList.toggle('small-sheet-typing',
            !!sheet && window.matchMedia('(pointer: coarse)').matches);
        if (fitted && (fitted !== sheet || !covered)) release();
        if (!sheet || !covered) return;
        sheet.style.top = Math.round(vv.offsetTop) + 'px';
        sheet.style.bottom = 'auto';
        sheet.style.height = Math.round(vv.height) + 'px';
        sheet.classList.add('kb-fit');
        fitted = sheet;
        if (moved) reveal(a, sheet);
    }
    // iOS doesn't always announce that the visible screen moved: while fitted,
    // look every frame (as in the add sheet)
    // The same look also catches a sheet closed or removed while its field had
    // focus (no focus event then): the page must come back.
    let seenTop = 0, seenHeight = 0, seenActive = null, watching = false;
    function watch() {
        if (Math.round(vv.offsetTop) !== seenTop || Math.round(vv.height) !== seenHeight
            || document.activeElement !== seenActive) fit();
        if (fitted || document.documentElement.classList.contains('small-sheet-typing')) requestAnimationFrame(watch);
        else watching = false;
    }
    // A finger that can't scroll the list any further (its end, or not on the
    // list at all) would drag the whole screen under the keyboard, and the
    // sheet jumped after it. Then nothing moves.
    let touchY = 0;
    document.addEventListener('touchstart', function (e) {
        if (fitted && e.touches.length === 1) touchY = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
        if (!fitted || !e.cancelable || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - touchY;
        let box = e.target;
        while (box && box !== fitted && box.nodeType === 1
               && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 1)) box = box.parentElement;
        if (!box || box === fitted || box.nodeType !== 1 || !fitted.contains(box)) { e.preventDefault(); return; }
        const atTop = box.scrollTop <= 0, atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
        if ((dy > 0 && atTop) || (dy < 0 && atEnd)) e.preventDefault();
    }, { passive: false });
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    document.addEventListener('focusin', function () { setTimeout(fit, 0); });
    document.addEventListener('focusout', function () { setTimeout(fit, 0); });
    window.sfFitSmallSheet = fit;     // for the browser test
})();
