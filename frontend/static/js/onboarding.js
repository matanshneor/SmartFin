// A standalone page (doesn't inherit from base.html): a local escapeHtml

window.escapeHtml = window.escapeHtml || function (s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
(function () {
    const errorBox = document.getElementById('onboardingError');
    // Two steps to a new family: its name, then its categories
    const STEPS    = [1, 2];
    const steps    = { 1: document.getElementById('step1'), 2: document.getElementById('step2') };
    const dots     = { 1: document.getElementById('dotStep1'), 2: document.getElementById('dotStep2') };
    // The invite screen isn't a wizard step but what is shown after it; see the
    // note in the template: an invite code before the family is set up sent
    // people back to the wizard.

    const stepInvite = document.getElementById('stepInvite');

    const step0    = document.getElementById('step0');
    const stepJoin = document.getElementById('stepJoin');
    const dotsBar  = document.getElementById('onboardingDots');
    // "חזרה", the pill in the corner: where it leads depends on the screen, and
    // on the first and the last there is nowhere to go back to. Hidden with
    // `is-off`, which keeps its place: the logo under it doesn't move.
    const backBtn  = document.getElementById('onboardingBack');
    // "התנתקות": only where nothing has been started yet (Matan, 6.12)
    const foot     = document.getElementById('onboardingFoot');
    let goBack = null;
    function setBack(fn) {
        goBack = fn;
        if (backBtn) backBtn.classList.toggle('is-off', !fn);
    }
    if (backBtn) backBtn.addEventListener('click', function () { if (goBack) goBack(); });

    // The waiting screen, and its refresh button. It must be bound **before**
    // the early return below: it is the only element on this screen, and
    // without this it is dead: the CSP blocks `onclick`, and there is nothing
    // else on the screen to tap.

    const waitingRefreshBtn = document.getElementById('waitingRefreshBtn');
    if (waitingRefreshBtn) {
        waitingRefreshBtn.addEventListener('click', function () {
            window.location.reload();
        });
    }

    /* The page is the same for everyone (the frontend/backend split, step 3):
     * who is waiting, the family's name and its invite code come from
     * `/api/screens/onboarding`. Waiting for whoever opened the family: that
     * screen instead of the wizard. Nothing left to set up (finished on another
     * device): where the server says. The name only into a field nobody has
     * typed in yet. */
    fetch('/api/screens/onboarding', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
        .then(function (r) {
            if (r.status === 401) return null;     // `auth-guard.js` is already on it
            return r.json().catch(function () { return {}; }).then(function (d) {
                if (r.status === 409 && d.redirect) { window.location.replace(d.redirect); return null; }
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return d;
            });
        })
        .then(function (d) {
            if (!d) return;
            if (d.waiting_for) {
                if (step0) step0.style.display = 'none';
                document.querySelectorAll('#stepWaiting [data-slot="waiting"]').forEach(function (el) {
                    el.textContent = d.waiting_for;
                });
                document.getElementById('stepWaiting').style.display = 'block';
            }
            const name = document.getElementById('familyName');
            if (name && !name.value && document.activeElement !== name) {
                name.value = name.defaultValue = d.family_name || '';
            }
            document.getElementById('onboardingInviteCode').textContent = d.invite_code || '';
        })
        .catch(function () {
            if (errorBox) errorBox.textContent = window.sfNetError ? window.sfNetError() : 'לא הצלחנו לטעון — נסו לרענן';
        });

    if (!step0) return;

    /* Moving between screens: the next one slides in from the side, by reading
     * direction (Matan, 7.10, motion round, item 4). In Hebrew "forward" is to
     * the left: the next comes from the left, and back from the right. Before,
     * the screen switched all at once, and it wasn't clear whether you moved
     * forward or back. `here`: where we are in the order: choice 0, join 1,
     * steps 1–2, invite 3. `animate` and not CSS: the general reduced-motion
     * rule doesn't apply to it, hence the check here. */
    let here = 0;
    const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function enter(el, at) {
        const dir = at >= here ? 1 : -1;
        here = at;
        if (calm || !el || !el.animate) return;
        el.animate([
            { opacity: 0, transform: 'translateX(' + (dir * -24) + 'px)' },
            { opacity: 1, transform: 'none' },
        ], { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }

    function goToStep(n) {
        errorBox.textContent = '';
        step0.style.display    = 'none';
        stepJoin.style.display = 'none';
        dotsBar.style.display  = 'flex';
        stepInvite.style.display = 'none';
        foot.hidden = true;
        STEPS.forEach(function (i) {
            steps[i].style.display = i === n ? 'block' : 'none';
            dots[i].classList.toggle('active', i <= n);
        });
        setBack(n === 1 ? function () { showChoice('start'); } : function () { goToStep(n - 1); });
        enter(steps[n], n);
        // The button pressed sat in the step just hidden, and focus fell to the
        // page: it goes to the new step's title instead, which a screen reader
        // reads together with "step n of 2" (design pass, 11.11)
        const title = steps[n] && steps[n].querySelector('.auth-form-title');
        if (title) {
            title.setAttribute('tabindex', '-1');
            if (!title.querySelector('.sr-only')) {
                const where = document.createElement('span');
                where.className = 'sr-only';
                where.textContent = ' — שלב ' + n + ' מתוך ' + STEPS.length;
                title.appendChild(where);
            }
            title.focus({ preventScroll: true });
        }
    }

    function showChoice(which) {
        errorBox.textContent = '';
        STEPS.forEach(function (i) { steps[i].style.display = 'none'; });
        stepInvite.style.display = 'none';
        dotsBar.style.display  = 'none';
        step0.style.display    = which === 'start' ? 'block' : 'none';
        stepJoin.style.display = which === 'join'  ? 'block' : 'none';
        foot.hidden = which !== 'start';
        setBack(which === 'join' ? function () { showChoice('start'); } : null);
        enter(which === 'join' ? stepJoin : step0, which === 'join' ? 1 : 0);
    }

    // ─── The fork: a new family or joining ──────────────────────────────

    document.getElementById('chooseCreateBtn').addEventListener('click', () => goToStep(1));
    document.getElementById('chooseJoinBtn').addEventListener('click', function () {
        showChoice('join');
        document.getElementById('joinCode').focus();
    });

    const joinInput   = document.getElementById('joinCode');
    const joinPreview = document.getElementById('joinPreview');
    let previewTimer  = null;

    // A live preview: the user sees which family they are about to join before
    // confirming, so a wrong code is caught here and not after the fact.

    joinInput.addEventListener('input', function () {
        const code = joinInput.value.trim();
        joinPreview.textContent = '';
        joinPreview.classList.remove('field-hint-ok', 'field-hint-bad');
        clearTimeout(previewTimer);
        if (code.replace(/[^A-Za-z0-9]/g, '').length < 6) return;

        previewTimer = setTimeout(function () {
            fetch('/api/family/preview?code=' + encodeURIComponent(code))
                .then(r => r.json().then(d => ({ ok: r.ok, data: d })))
                .then(function (res) {
                    if (res.ok && res.data.found) {
                        joinPreview.textContent = 'מצטרפים ל: ' + res.data.name;
                        joinPreview.classList.add('field-hint-ok');
                    } else {
                        joinPreview.textContent = 'הקוד לא נמצא או שפג תוקפו — בקשו ממנהל המשפחה קוד חדש';
                        joinPreview.classList.add('field-hint-bad');
                    }
                })
                .catch(function () { /* the preview is only a convenience: silent on failure */ });
        }, 350);
    });

    document.getElementById('joinFamilyBtn').addEventListener('click', function () {
        const code = joinInput.value.trim();
        if (!code) {
            errorBox.textContent = 'נא להזין את קוד ההזמנה';
            return;
        }
        const btn = this;
        btn.disabled = true;
        btn.textContent = 'מצטרפים…';

        fetch('/api/family/join', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ code: code, confirm: true }),
        })
        .then(r => r.json().then(d => ({ ok: r.ok, data: d })))
        .then(function (res) {
            if (!res.ok) {
                errorBox.textContent = res.data.error || 'ההצטרפות נכשלה — נסו שוב';
                btn.disabled = false;
                btn.textContent = 'הצטרפות';
                return;
            }
            // A joiner doesn't go through onboarding: the family's categories
            // already exist

            window.location.href = '/';
        })
        .catch(function () {
            errorBox.textContent = window.sfNetError();
            btn.disabled = false;
            btn.textContent = 'הצטרפות';
        });
    });

    document.getElementById('finishOnboardingBtn').addEventListener('click', function () {
        // `welcome=1`: the home page explains the first time how to add a
        // family member

        window.location.href = '/?welcome=1';
    });

    document.getElementById('toStep2Btn').addEventListener('click', function () {
        if (!document.getElementById('familyName').value.trim()) {
            errorBox.textContent = 'נא להזין שם למשפחה';
            return;
        }
        goToStep(2);
    });

    // Copy invite code
    document.getElementById('copyInviteBtn').addEventListener('click', function () {
        const el = document.getElementById('onboardingInviteCode');
        const btn = this;
        const famEl = document.getElementById('familyName');
        const msg = window.sfInviteMessage(el.textContent.trim(),
                                           famEl && famEl.value.trim());
        window.copyToClipboard(msg, el).then(function (copied) {
            if (!copied) return;          // a message was already shown, and the code is marked
            btn.textContent = '✓ הועתק';
            setTimeout(function () { btn.textContent = 'העתקה'; }, 1800);
        });
    });

    // Category type tabs
    const typeTabs = document.querySelectorAll('.onboarding-type-tabs .toggle-btn');
    const panels   = document.querySelectorAll('.onboarding-cat-panel');
    typeTabs.forEach(function (btn) {
        btn.addEventListener('click', function () {
            typeTabs.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const type = btn.dataset.catType;
            panels.forEach(p => { p.style.display = (p.dataset.panelType === type) ? 'block' : 'none'; });
        });
    });

    // "12 of 14 selected" above each grid, so whoever taps to "select" sees
    // right away that the number goes down, and doesn't discover it only after
    // signing up (Matan, 31.10)

    function updateCount(type) {
        const grid = document.querySelector('.onboarding-cat-grid[data-grid-type="' + type + '"]');
        const label = document.querySelector('.onboarding-cat-count[data-count-type="' + type + '"]');
        if (!grid || !label) return;
        const all = grid.querySelectorAll('.onboarding-cat-btn').length;
        const on = grid.querySelectorAll('.onboarding-cat-btn.active').length;
        label.textContent = on === all ? 'כל ' + all + ' הקטגוריות נבחרו'
                          : on === 0 ? 'לא נבחרה אף קטגוריה — לחצו על קטגוריה כדי להחזיר אותה'
                          : 'נבחרו ' + on + ' מתוך ' + all;
        label.classList.toggle('is-empty', on === 0);
    }
    ['expense', 'income', 'savings'].forEach(updateCount);

    // Toggle category chips on/off (multi-select, not radio)
    document.querySelectorAll('.onboarding-cat-grid').forEach(function (grid) {
        grid.addEventListener('click', function (e) {
            const btn = e.target.closest('.onboarding-cat-btn');
            if (!btn) return;
            const on = btn.classList.toggle('active');
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            updateCount(grid.dataset.gridType);
        });
    });

    // ─── A category of your own: the sheet ──────────────────────────────
    // One sheet for the three types; the tile that opened it says which. A name
    // and an icon from the grid; the new one joins the list already selected.

    const sheet     = document.getElementById('newCatSheet');
    const sheetName = document.getElementById('newCatName');
    const sheetGrid = document.getElementById('newCatIcons');
    const NO_ICON   = '🏷';
    let sheetType = 'expense', sheetOpener = null, pickedByHand = false;

    // The icons the settings offer (`icon-picker.js`), in one grid
    [NO_ICON].concat((window.sfIconGroups || []).reduce(function (all, g) { return all.concat(g[1]); }, []))
        .forEach(function (icon) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'onboarding-icon-btn';
            b.textContent = icon;
            b.dataset.icon = icon;
            b.setAttribute('aria-label', icon);
            b.setAttribute('aria-pressed', 'false');
            sheetGrid.appendChild(b);
        });

    function pickIcon(icon, reveal) {
        sheetGrid.querySelectorAll('.onboarding-icon-btn').forEach(function (b) {
            const on = b.dataset.icon === icon;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            if (on && reveal) sheetGrid.scrollTop = Math.max(0, b.offsetTop - sheetGrid.offsetTop - 4);
        });
    }
    function pickedIcon() {
        const on = sheetGrid.querySelector('.onboarding-icon-btn.active');
        return on ? on.dataset.icon : NO_ICON;
    }

    function openSheet(type, opener) {
        sheetType = type;
        sheetOpener = opener;
        pickedByHand = false;
        sheetName.value = '';
        sheetName.removeAttribute('aria-invalid');
        pickIcon(NO_ICON, true);
        sheet.hidden = false;
        sheetName.focus({ preventScroll: true });
    }
    function closeSheet() {
        sheet.hidden = true;
        if (sheetOpener) sheetOpener.focus({ preventScroll: true });
        sheetOpener = null;
    }

    document.querySelectorAll('.onboarding-add-tile').forEach(function (tile) {
        tile.addEventListener('click', function () { openSheet(tile.dataset.addType, tile); });
    });
    sheet.addEventListener('click', function (e) {
        if (e.target === sheet) { closeSheet(); return; }
        const b = e.target.closest('.onboarding-icon-btn');
        if (b) { pickedByHand = true; pickIcon(b.dataset.icon, false); }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    });
    // The name suggests an icon ("דלק" → ⛽), until one is picked by hand
    sheetName.addEventListener('input', function () {
        sheetName.removeAttribute('aria-invalid');
        if (pickedByHand || !window.sfIconSuggest) return;
        pickIcon(window.sfIconSuggest(sheetName.value) || NO_ICON, true);
    });
    sheetName.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); addCategory(); }
    });
    document.getElementById('newCatAddBtn').addEventListener('click', addCategory);

    function addCategory() {
        const nameVal = sheetName.value.trim();
        if (!nameVal) { sheetName.setAttribute('aria-invalid', 'true'); sheetName.focus(); return; }

        const grid = document.querySelector('.onboarding-cat-grid[data-grid-type="' + sheetType + '"]');
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'cat-btn onboarding-cat-btn active';
        chip.setAttribute('aria-pressed', 'true');
        chip.dataset.name = nameVal;
        chip.dataset.icon = pickedIcon();
        chip.dataset.type = sheetType;
        chip.innerHTML = `<span class="cat-emoji">${window.escapeHtml(chip.dataset.icon)}</span><span>${window.escapeHtml(nameVal)}</span>`;
        // Before the "new category" tile, which stays last
        grid.insertBefore(chip, grid.querySelector('.onboarding-add-tile'));
        updateCount(sheetType);
        closeSheet();
    }

    // Finish: collect all active chips across all 3 types, submit
    document.getElementById('finishBtn').addEventListener('click', function () {
        const categories = Array.from(document.querySelectorAll('.onboarding-cat-btn.active')).map(btn => ({
            name: btn.dataset.name, icon: btn.dataset.icon, type: btn.dataset.type,
        }));

        if (categories.length === 0) {
            errorBox.textContent = 'נא לבחור לפחות קטגוריה אחת';
            return;
        }

        const btn = this;
        btn.disabled = true;
        btn.textContent = 'שומר…';

        fetch('/api/onboarding/complete', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
                family_name: document.getElementById('familyName').value.trim(),
                categories:  categories,
            }),
        })
        .then(r => r.json())
        .then(function (data) {
            if (data.error) {
                errorBox.textContent = data.error;
                btn.disabled = false;
                btn.textContent = 'סיום';
                return;
            }
            // Here, and only here, the family is set up: it has a name,
            // and categories. Now inviting makes sense: the code is shown after
            // finishing, not midway. Nowhere to go back to from here.

            STEPS.forEach(function (i) { steps[i].style.display = 'none'; });
            dotsBar.style.display = 'none';
            stepInvite.style.display = 'block';
            setBack(null);
            enter(stepInvite, 3);
        })
        .catch(function () {
            errorBox.textContent = window.sfNetError();
            btn.disabled = false;
            btn.textContent = 'סיום';
        });
    });
})();
