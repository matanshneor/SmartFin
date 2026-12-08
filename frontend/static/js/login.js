// Safety net: if a password-reset link landed here (fallback to SITE_URL),
// forward it to the reset page with the token.

if (window.location.hash.includes('type=recovery')) {
    window.location.replace('/reset-password' + window.location.hash);
}


// What the address says. The page is the same file for every address (the
// frontend/backend split, step 4); the server used to write these two in.
(function () {
    let p;
    try { p = new URLSearchParams(window.location.search); } catch (e) { return; }
    // `?reset=1`: back from setting a new password
    const done = document.getElementById('resetDoneNotice');
    if (done && p.get('reset')) done.parentNode.replaceChild(done.content.cloneNode(true), done);
    // `?confirmed=1`: back from the email-confirmation link. Supabase appends
    // the new session's tokens in the hash; we sign in through the form, so
    // drop them from the address bar and history.
    const confirmed = document.getElementById('confirmedNotice');
    if (confirmed && p.get('confirmed')) {
        confirmed.parentNode.replaceChild(confirmed.content.cloneNode(true), confirmed);
        if (window.location.hash) {
            try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
        }
    }
    // `?invite=` (from `/join/<code>`): the code, cleaned as `_clean_invite`
    // does (letters and digits, up to 12, upper-case). What was typed wins.
    const invite = document.getElementById('invite_code');
    const code = (p.get('invite') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase();
    if (invite && !invite.value && code) {
        invite.setAttribute('value', code);
        invite.value = code;
    }
})();


(function () {
    const shell       = document.getElementById('authShell');
    const tabLogin    = document.getElementById('tabLogin');
    const tabSignup   = document.getElementById('tabSignup');
    const loginPanel  = document.getElementById('loginPanel');
    const signupPanel = document.getElementById('signupPanel');
    const title       = document.getElementById('authTitle');
    const identifier  = document.getElementById('identifier');
    const idRow       = document.getElementById('identifierRow');
    const knownBox    = document.getElementById('knownBox');
    const knownId     = document.getElementById('knownId');
    const loginBtn    = document.getElementById('loginBtn');
    const forgotRow   = document.getElementById('forgotRow');
    const switchRow   = document.getElementById('switchRow');

    // The identifier this device signed in with last, while the "ברוכים השבים"
    // screen is the one to return to. Empty on a new device, and after "החלפת חשבון".
    let remembered = '';

    /* The four states of the page: 'login' (the full form), 'known' (a device
     * that signed in before: only the password is asked for), 'signup' and
     * 'forgot'. Everything that differs between them is set here, in one
     * place; the CSS reads `data-view` for the layout. */
    function setView(view) {
        const known = view === 'known';
        shell.setAttribute('data-view', view);
        title.textContent = title.getAttribute('data-' + view);

        // On a remembered device the identifier is shown in the chip and its
        // row leaves the screen. It is not removed and not `display: none`: the
        // form still submits it, and the phone's password manager reads the
        // user name from it.
        knownBox.hidden = !known;
        switchRow.hidden = !known;
        idRow.classList.toggle('auth-offscreen', known);
        if (known) {
            idRow.setAttribute('aria-hidden', 'true');
            identifier.tabIndex = -1;
        } else {
            idRow.removeAttribute('aria-hidden');
            identifier.removeAttribute('tabindex');
        }
        if (!loginBtn.disabled) loginBtn.textContent = loginBtn.getAttribute(known ? 'data-known' : 'data-login');
        // "שכחתי סיסמה" sits above the button on the full form and under it on
        // the short one. Moved in the document itself, so the order the
        // keyboard walks is the order the eye sees.
        if (known) loginPanel.insertBefore(forgotRow, switchRow);
        else loginPanel.insertBefore(forgotRow, loginBtn);

        loginPanel.style.display  = (view === 'login' || known) ? 'block' : 'none';
        signupPanel.style.display = view === 'signup' ? 'block' : 'none';
        const forgot = document.getElementById('forgotPanel');
        if (forgot) forgot.style.display = view === 'forgot' ? 'block' : 'none';
        document.title = 'SmartFin+\u200e – ' + (view === 'signup' ? 'הרשמה' : 'התחברות');
    }

    // After a move the person asked for, the new heading is what a screen
    // reader should say next
    function announce() {
        try { title.focus({ preventScroll: true }); } catch (e) { /* an old browser: nothing is lost */ }
        window.scrollTo(0, 0);
    }

    function showTab(tab) {
        // The "forgot password" screen isn't closed here, so tapping a tab after
        // it showed a reset form **above** the signup form, with two navigation
        // controls disagreeing about where the user is, exactly on a path people
        // reach already frustrated.

        const forgot = document.getElementById('forgotPanel');
        if (forgot) forgot.style.display = 'none';
        const isSignup = tab === 'signup';
        setView(isSignup ? 'signup' : (remembered ? 'known' : 'login'));
        // The address follows the form, so a reload or a shared link opens
        // what is on screen. What came with the address (`?invite=`) stays.
        try {
            history.replaceState(null, '', (isSignup ? tabSignup : tabLogin).getAttribute('href') + window.location.search);
        } catch (e) { /* the form still switched */ }
    }

    // "הרשמה" and "התחברות" are real links (each address works without this
    // file). A plain tap switches in place, so what was typed isn't lost; a tap
    // that asks for a new tab or window is left to the browser.
    function inPlace(link, tab) {
        link.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            showTab(tab);
            announce();
        });
    }
    inPlace(tabLogin, 'login');
    inPlace(tabSignup, 'signup');

    // "החלפת חשבון": someone else is signing in on this device. The full form, with
    // the field empty and ready for typing.
    document.getElementById('switchIdBtn').addEventListener('click', function () {
        remembered = '';
        identifier.value = '';
        identifier.defaultValue = '';
        setView('login');
        identifier.focus();
    });

    // The password manager may fill in another saved account while the field is
    // off screen: the chip always says what will actually be submitted.
    function followField() {
        if (shell.getAttribute('data-view') !== 'known') return;
        const v = identifier.value.trim();
        if (v) knownId.textContent = v;
    }
    identifier.addEventListener('input', followField);
    identifier.addEventListener('change', followField);

    /* The email or phone of the last sign-in on this device (the frontend/backend
     * split, step 3): the sign-in page is the same for everyone, so this device's
     * saved identifier is asked for here (`/api/auth/remembered`) instead of being
     * written into the page. When there is one, the page becomes the short form:
     * the identifier as a line under the name, and only the password to type
     * (Matan, 4.12; the look, 6.12).
     *
     * Never over what the person is doing: not into a field they are typing in,
     * and not over a different identifier (what was typed before a failed
     * attempt, or what a password manager filled in). Without JS the page is
     * simply the full form, and signing in works as before.
     *
     * Until the answer comes the form is held back (`auth-pending`), so a
     * remembered device doesn't see the full form flash first. The wait is
     * capped: a slow network gets the full form, and the CSS has the same cap
     * of its own for when this file never runs. */
    function reveal() { shell.classList.remove('auth-pending'); }

    if (shell.getAttribute('data-view') !== 'login') {
        reveal();
    } else {
        const giveUp = setTimeout(reveal, 900);
        fetch('/api/auth/remembered', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                const id = d && d.identifier;
                if (!id || shell.getAttribute('data-view') !== 'login') return;
                if (document.activeElement === identifier) return;
                if (identifier.value && identifier.value !== id) return;
                identifier.value = id;
                identifier.defaultValue = id;
                remembered = id;
                knownId.textContent = id;
                setView('known');
            })
            .catch(function () { /* the full form stays: typing works as always */ })
            .then(function () { clearTimeout(giveUp); reveal(); });
    }

    // ── Forgot password ──

    const forgotError = document.getElementById('forgotError');
    const forgotSuccess = document.getElementById('forgotSuccess');

    document.getElementById('forgotLink').addEventListener('click', function (e) {
        e.preventDefault();
        // The reset goes to an email: when that is what was typed (or
        // remembered), it doesn't have to be typed again
        const email = document.getElementById('forgotEmail');
        const typed = identifier.value.trim();
        if (email && !email.value && typed.indexOf('@') > 0) email.value = typed;
        setView('forgot');
        announce();
    });

    document.getElementById('backToLoginLink').addEventListener('click', function (e) {
        e.preventDefault();
        setView(remembered ? 'known' : 'login');
        forgotError.textContent = '';
        forgotSuccess.textContent = '';
        announce();
    });

    document.getElementById('forgotBtn').addEventListener('click', function () {
        const email = document.getElementById('forgotEmail').value.trim();
        forgotError.textContent = '';
        forgotSuccess.textContent = '';

        if (!email) {
            forgotError.textContent = 'נא להזין מייל';
            return;
        }

        const btn = this;
        btn.disabled = true;
        btn.textContent = 'שולח…';

        fetch('/api/auth/forgot', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ email: email }),
        })
        .then(function (r) {
            return r.json().catch(function () { return {}; })
                .then(function (d) { return { ok: r.ok, data: d || {} }; });
        })
        .then(function (res) {
            btn.disabled = false;
            btn.textContent = 'שליחת קישור איפוס';
            // "Sent" also appeared on 422 (invalid email), on 429 and on
            // Supabase's limit of 2 emails an hour, and the server already knew
            // how to tell the truth. Whoever entered a wrong email waited for an
            // email that would never come. When the server says it failed, that
            // is what is shown.
            //
            // Success stays vague on purpose ("if the email is registered"), even
            // when it isn't registered; otherwise this form is a way to check
            // which emails exist in the system.

            if (!res.ok) {
                forgotError.textContent = res.data.error || 'השליחה נכשלה — נסו שוב בעוד רגע';
                return;
            }
            forgotSuccess.textContent = 'אם המייל רשום במערכת — קישור איפוס נשלח אליו עכשיו. כדאי לבדוק גם בספאם.';
        })
        .catch(function () {
            forgotError.textContent = window.sfNetError();
            btn.disabled = false;
            btn.textContent = 'שליחת קישור איפוס';
        });
    });
})();


/* Locking against double submission on the sign-in and signup forms.
 *
 * These were the only forms in the app without a lock: everywhere else the
 * button is locked (settings.js, onboarding.js, reset-password.js). In the app
 * installed on a phone there isn't even a browser spinner, so after a tap the
 * screen just doesn't respond while the server works, and the user taps again.
 * The sign-in log shows it happens in practice: almost every sign-in is
 * recorded twice, a second apart. The second tap also burns into the quota of
 * 10 a minute, and whoever crossed it landed on an error page with no way out.
 */
(function () {
    /* Signup: every problem under its own field, while typing (Matan, 13.10).
     *
     * Until now the server returned one error at a time, at the top, and both
     * password fields were emptied: someone who got three fields wrong submitted
     * four times and typed the password four times. The rules are identical to
     * the server's (`_EMAIL_RE`, `_PHONE_RE` in app.py), which stays the final
     * check. A field starts being checked only after it was left, so it doesn't
     * shout "invalid" in the middle of first typing; from then on, on every
     * keystroke, so the fix shows immediately. */
    const EMAIL_RE = /^[^@\s]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
    const PHONE_RE = /^0(5\d|7\d|[2-4689])\d{7}$/;

    function phoneDigits(raw) {
        let d = (raw || '').replace(/\D/g, '');
        if (d.indexOf('972') === 0) d = '0' + d.slice(3);
        return d;
    }

    const RULES = {
        first_name: function (v) { return v.trim() ? '' : 'נא למלא שם פרטי'; },
        last_name:  function (v) { return v.trim() ? '' : 'נא למלא שם משפחה'; },
        signup_email: function (v) {
            v = v.trim();
            if (!v) return 'נא למלא מייל';
            if (v.indexOf('@') < 0) return 'חסר @ במייל';
            if (!/@[^@]+\.[^@.]+$/.test(v)) return 'המייל חסר סיומת — למשל ‎@gmail.com‎';
            return EMAIL_RE.test(v) ? '' : 'כתובת המייל אינה תקינה';
        },
        phone: function (v) {
            if (!v.trim()) return 'נא למלא טלפון';
            return PHONE_RE.test(phoneDigits(v)) ? '' : 'מספר הטלפון אינו תקין — למשל 050-1234567';
        },
        signup_password: function (v) {
            if (!v) return 'נא לבחור סיסמה';
            if (v.length < 8) return 8 - v.length === 1 ? 'עוד תו אחד' : 'עוד ' + (8 - v.length) + ' תווים';
            return sfPasswordProblem(v);
        },
        // Typed twice (Matan, 6.12): compared with the first, as the server does
        signup_password_confirm: function (v) {
            if (!v) return 'נא להקליד את הסיסמה שוב';
            return v === document.getElementById('signup_password').value ? '' : 'הסיסמאות אינן תואמות';
        },
    };

    function signupChecks(form) {
        if (!form) return;
        const touched = {};

        function check(id) {
            const input = document.getElementById(id);
            const out = document.getElementById(id + '_error');
            if (!input || !out) return true;
            const msg = RULES[id](input.value);
            out.textContent = msg;
            out.hidden = !msg;
            input.setAttribute('aria-invalid', msg ? 'true' : 'false');
            // The error, and the field's own hint if it has one (the password rule)
            const hint = document.getElementById(id + '_hint');
            const described = [msg ? out.id : null, hint ? hint.id : null].filter(Boolean).join(' ');
            if (described) input.setAttribute('aria-describedby', described);
            else input.removeAttribute('aria-describedby');
            return !msg;
        }

        Object.keys(RULES).forEach(function (id) {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('blur', function () {
                if (input.value) touched[id] = true;
                if (touched[id]) check(id);
            });
            input.addEventListener('input', function () { if (touched[id]) check(id); });
        });
        // Fixing the first password is also what settles "אינן תואמות" under the second
        document.getElementById('signup_password').addEventListener('input', function () {
            if (touched.signup_password_confirm) check('signup_password_confirm');
        });

        form.addEventListener('submit', function (e) {
            let first = null;
            Object.keys(RULES).forEach(function (id) {
                touched[id] = true;
                if (!check(id) && !first) first = document.getElementById(id);
            });
            if (first) {
                e.preventDefault();
                first.focus();
            }
        });
    }

    function guardSubmit(form, busyText) {
        if (!form) return;
        const btn = form.querySelector('button[type="submit"]');
        if (!btn) return;
        // Read at the moment of submitting, not here: the sign-in button says
        // "כניסה" on a remembered device and "התחברות" otherwise
        let idleText = btn.textContent;

        function release() {
            btn.disabled = false;
            btn.textContent = idleText;
        }

        form.addEventListener('submit', function (e) {
            // The live check stopped the submission: the button isn't locked

            if (e.defaultPrevented || btn.disabled) return;
            idleText = btn.textContent;
            btn.disabled = true;
            btn.textContent = busyText;
            // Safety valve: if the submission didn't lead to navigation (network
            // drop), the button works again. A retry beats a dead form you can't
            // get out of.

            setTimeout(release, 12000);
        });

        // Going back to the page with "back" serves it from the browser's
        // memory, and the button would come back locked from last time

        window.addEventListener('pageshow', function (e) { if (e.persisted) release(); });
    }

    signupChecks(document.getElementById('signupPanel'));
    guardSubmit(document.getElementById('loginPanel'),  'מתחברים…');
    guardSubmit(document.getElementById('signupPanel'), 'נרשמים…');
})();
