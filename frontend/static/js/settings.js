/* The settings page.
 *
 * Everything here binds to the page's elements as it starts, and the "save"
 * buttons measure change from the values they find. So it is a function: the
 * page loads its own data (`settings_view.html`, at the bottom of this file)
 * and starts it once the page is filled. */
/* The budget on a category's row: "קביעת תקציב", or the amount once one is set.
 * At the top level: the loader at the bottom fills the rows with it, and
 * `sfStartSettings` updates one after a save. */
function showBudget(link, name, amount, alert) {
    link.dataset.amount = amount ? String(amount) : '';
    link.dataset.alert = alert === false ? 'false' : 'true';
    link.classList.toggle('has-budget', !!amount);
    link.firstChild.nodeValue = amount ? 'תקציב ₪' + Number(amount).toLocaleString('en-US') : 'קביעת תקציב';
    link.setAttribute('aria-label', amount ? 'תקציב חודשי ל' + name + ': ' + Number(amount).toLocaleString('en-US') + ' שקלים, שינוי'
                                           : 'קביעת תקציב חודשי ל' + name);
}


function sfStartSettings() {
(function () {

// ── Accordion: opening/closing groups ──
// One box open at any moment (Matan, 1.10): opening one closes whatever was open.

const settingsHeaders = document.querySelectorAll('.settings-group-header');
settingsHeaders.forEach(function (header) {
    header.addEventListener('click', function () {
        const group = header.closest('.settings-group');
        const isOpen = group.classList.toggle('open');
        header.setAttribute('aria-expanded', isOpen);
        if (!isOpen) return;
        let closedAbove = false;
        settingsHeaders.forEach(function (other) {
            const otherGroup = other.closest('.settings-group');
            if (otherGroup === group || !otherGroup.classList.contains('open')) return;
            otherGroup.classList.remove('open');
            other.setAttribute('aria-expanded', 'false');
            if (otherGroup.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING) closedAbove = true;
        });
        // An open box above it closed: the page jumped and the new box escaped upwards.

        if (closedAbove) group.scrollIntoView({ block: 'start', behavior: 'smooth' });
        // Opens with a slide (motion round, 7.10). Only the opening: the group
        // closing above closes right away, otherwise the scroll to the new one is
        // calculated while the page is still moving

        const body = group.querySelector && group.querySelector('.settings-group-body');
        if (body && window.sfReveal) window.sfReveal(body, true, function () {});
    });
});

// ── Category type tabs ──

const catTabs   = document.querySelectorAll('.cat-type-tabs .toggle-btn');
const catPanels = document.querySelectorAll('.cat-tab-panel');
let activeCatType = 'expense';       // what a new category is added to

catTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
        catTabs.forEach(function (b) {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        const tab = btn.dataset.catTab;
        catPanels.forEach(p => { p.style.display = (p.dataset.tabPanel === tab) ? '' : 'none'; });
        activeCatType = tab;
        closeBudgetPanels();
    });
});

// ── Category management mode: reveals edit/delete/add ──

const manageBtn = document.getElementById('manageCatsBtn');
const catsArea  = document.getElementById('categoriesArea');

manageBtn.addEventListener('click', function () {
    const managing = catsArea.classList.toggle('managing');
    manageBtn.textContent = managing ? 'סיום' : 'ניהול';
    manageBtn.classList.toggle('btn-primary', managing);
    manageBtn.classList.toggle('btn-ghost', !managing);
    closeBudgetPanels();
});

// ── Family name edit ──
const nameDisplay   = document.getElementById('familyNameDisplay');
const nameEdit      = document.getElementById('familyNameEdit');
const nameInput     = document.getElementById('familyNameInput');
const editBtn       = document.getElementById('editFamilyNameBtn');
const saveBtn       = document.getElementById('saveFamilyNameBtn');
const cancelBtn     = document.getElementById('cancelFamilyNameBtn');

if (editBtn) {
    editBtn.addEventListener('click', function () {
        if (nameEdit.classList.toggle('visible')) nameInput.focus();
    });
}

if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
        nameEdit.classList.remove('visible');
        nameInput.value = nameDisplay.textContent;
        nameEdit.dispatchEvent(new Event('input'));      // "save" goes back to disabled
    });
}

if (saveBtn) {
    saveBtn.addEventListener('click', function () {
        const newName = nameInput.value.trim();
        if (!newName) return;
        saveBtn.disabled = true;
        fetch('/api/family', {
            method:  'PUT',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ name: newName }),
        })
        .then(r => r.json())
        .then(function (d) {
            saveBtn.disabled = false;
            if (d.status === 'ok') {
                nameDisplay.textContent = newName;
                nameInput.defaultValue = newName;           // the saved name: "save" is disabled until the next change
                // The name at the top of the page too; without this it stays the
                // old one until a refresh

                document.querySelectorAll('.settings-family-name').forEach(el => { el.textContent = newName; });
                nameEdit.classList.remove('visible');
            } else {
                window.showToast('השמירה נכשלה — נסו שוב', 'error');
            }
        })
        .catch(function () {
            saveBtn.disabled = false;
            window.showToast(window.sfNetError(), 'error');
        });
    });
}

// ── Copy invite code ──
const copyBtn    = document.getElementById('copyCodeBtn');
const inviteCode = document.getElementById('inviteCode');

// "send" when sharing is possible, "copy" when not (desktop)

const SHARE_LABEL = navigator.share ? 'שליחה' : 'העתקה';
if (copyBtn && inviteCode) {
    copyBtn.textContent = SHARE_LABEL;
    copyBtn.addEventListener('click', function () {
        const famEl = document.getElementById('familyNameInput');
        const msg = window.sfInviteMessage(inviteCode.textContent.trim(),
                                           famEl && famEl.value.trim());
        // On a phone, the system share sheet (WhatsApp directly), as on the first
        // visit (`welcome-invite.js`; Matan, 12.10). On desktop, or if sharing
        // failed, copy.

        const copy = function () {
            window.copyToClipboard(msg, inviteCode)
                .then(function (copied) {
                    if (!copied) return;      // a message was already shown, and the code is selected
                    copyBtn.textContent = '✓ הועתקה הזמנה';
                    setTimeout(function () { copyBtn.textContent = SHARE_LABEL; }, 2000);
                });
        };
        if (navigator.share) {
            navigator.share({ text: msg }).catch(function (err) {
                if (err && err.name === 'AbortError') return;     // the share sheet was closed
                copy();
            });
            return;
        }
        copy();
    });
}

// ── Join another family ──
// Until now the moment of signup was the only chance to enter a code, and whoever
// signed up before getting one was stuck in a family of their own with no way back.

const joinBtn   = document.getElementById('joinFamilyBtn');
const joinInput = document.getElementById('joinCodeInput');
const joinError = document.getElementById('joinFamilyError');

if (joinBtn && joinInput) {
    joinBtn.addEventListener('click', function () {
        const code = joinInput.value.trim();
        joinError.textContent = '';
        if (!code) {
            joinError.textContent = 'נא להזין קוד הזמנה';
            return;
        }

        function send(confirmed) {
            return fetch('/api/family/join', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ code: code, confirm: confirmed }),
            }).then(r => r.json().then(d => ({ status: r.status, data: d })));
        }

        joinBtn.disabled = true;
        joinBtn.textContent = 'מצטרפים…';

        send(false)
            .then(function (res) {
                // 409 = the current family has transactions, and moving will cut
                // them off. Confirm explicitly with the number before continuing.

                if (res.status === 409 && res.data.needs_confirm) {
                    const n = res.data.transaction_count;
                    // n can be null when counting the transactions itself failed.
                    // Confirmation is still asked for (skipping it because of a
                    // failure is exactly the loss it exists to prevent), just
                    // without making up a number.

                    const howMany = (typeof n === 'number')
                        ? `יש ${n} עסקאות`
                        : 'יש עסקאות קיימות';
                    // `appConfirm` and not the native `confirm`. This was the
                    // only call in the whole app to the browser's dialog, and on
                    // the most dangerous question in the product. In an installed
                    // PWA it is rendered with the host name above it ("smartfin…
                    // says"), left to right and with no styling at all: the moment
                    // the app looks least like itself is the moment the user most
                    // needs to trust it.

                    return window.appConfirm({
                        title: 'לעבור למשפחה אחרת?',
                        message: `למשפחה הנוכחית שלכם ${howMany}. מעבר למשפחה אחרת ` +
                                 'מנתק אתכם מהן — הן יישארו במשפחה הישנה ולא תוכלו ' +
                                 'לראות אותן יותר.',
                        confirmText: 'מעבר למשפחה החדשה',
                    }).then(function (ok) {
                        if (!ok) return null;
                        return send(true);
                    });
                }
                return res;
            })
            .then(function (res) {
                if (res === null) return;
                if (res.status >= 400) {
                    joinError.textContent = res.data.error || 'ההצטרפות נכשלה — נסו שוב';
                    return;
                }
                window.location.reload();
            })
            .catch(function () {
                joinError.textContent = window.sfNetError();
            })
            .finally(function () {
                joinBtn.disabled = false;
                joinBtn.textContent = 'הצטרפות';
            });
    });
}

// Removing a recurring transaction moved to transactions.js: the same list is
// shown on the month page too, and settings.js isn't loaded there. A second copy
// would turn every fix into two.


// ── Category order (▲▼) ──

/* Name and icon in a category row, through `textContent` and attributes, not
 * HTML. Shared by renaming and by a new row built from the template's
 * `<template>`. */
function applyCategoryName(row, name, icon) {
    row.dataset.name = name;
    row.dataset.icon = icon;
    row.querySelector('.cat-row-name').textContent = name;
    row.querySelector('.cat-row-icon').textContent = icon;
}

function forgetCategories() {
    if (window.sfForgetCategories) window.sfForgetCategories();
}

function updatePanelReorderState(panel) {
    if (!panel) return;
    const rows = Array.from(panel.querySelectorAll(':scope > .category-row'));
    rows.forEach(function (row, i) {
        const up   = row.querySelector('.cat-move-up');
        const down = row.querySelector('.cat-move-down');
        if (up)   up.disabled   = (i === 0);
        if (down) down.disabled = (i === rows.length - 1);
    });
}

function persistCategoryOrder(panel) {
    const type  = panel.dataset.tabPanel;
    const order = Array.from(panel.querySelectorAll(':scope > .category-row')).map(r => r.dataset.id);
    fetch('/api/categories/reorder', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ type, order }),
    })
    .then(r => r.json())
    .then(function (d) {
        if (d.error) { window.showToast('שמירת הסדר נכשלה — נסו שוב', 'error'); return; }
        forgetCategories();                 // the order also decides the order in +
    })
    .catch(function () { window.showToast(window.sfNetError(), 'error'); });
}

document.querySelectorAll('.cat-tab-panel').forEach(updatePanelReorderState);

document.addEventListener('click', function (e) {
    const btn = e.target.closest('.cat-move-up, .cat-move-down');
    if (!btn) return;
    const row   = btn.closest('.category-row');
    const panel = btn.closest('.cat-tab-panel');
    if (!row || !panel) return;
    const sibling = btn.classList.contains('cat-move-up') ? row.previousElementSibling : row.nextElementSibling;
    if (!sibling || !sibling.classList.contains('category-row')) return;
    if (btn.classList.contains('cat-move-up')) {
        panel.insertBefore(row, sibling);
    } else {
        panel.insertBefore(sibling, row);
    }
    updatePanelReorderState(panel);
    persistCategoryOrder(panel);
});

// ── Drag to reorder (Matan, 30.9, round 6, item 5) ──
// From the handle only. The row moves the moment the finger's centre crosses the
// middle of its neighbour, and the order is saved once on release: the same save
// as the arrows, which stay for keyboard and screen reader.

document.addEventListener('pointerdown', function (e) {
    const handle = e.target.closest('.cat-drag-handle');
    if (!handle) return;
    const row   = handle.closest('.category-row');
    const panel = handle.closest('.cat-tab-panel');
    if (!row || !panel || row.classList.contains('editing')) return;
    e.preventDefault();
    const before = Array.from(panel.querySelectorAll(':scope > .category-row')).map(r => r.dataset.id).join();
    row.classList.add('dragging');
    // Listening on document and not the handle: moving the row in the DOM
    // releases `setPointerCapture`, and the drag stopped after one step; and
    // without `pointerup` the order wasn't saved either

    const id = e.pointerId;

    function move(ev) {
        if (ev.pointerId !== id) return;
        const y = ev.clientY;
        const prev = row.previousElementSibling;
        const next = row.nextElementSibling;
        if (prev && prev.classList.contains('category-row')) {
            const r = prev.getBoundingClientRect();
            if (y < r.top + r.height / 2) { panel.insertBefore(row, prev); return; }
        }
        if (next && next.classList.contains('category-row')) {
            const r = next.getBoundingClientRect();
            if (y > r.top + r.height / 2) panel.insertBefore(next, row);
        }
    }
    function end(ev) {
        if (ev.pointerId !== id) return;
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', end);
        document.removeEventListener('pointercancel', end);
        row.classList.remove('dragging');
        updatePanelReorderState(panel);
        const after = Array.from(panel.querySelectorAll(':scope > .category-row')).map(r => r.dataset.id).join();
        if (after !== before) persistCategoryOrder(panel);
    }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
});

// ── A category's budget, on its own row (Matan, 7.12) ──
// "קביעת תקציב" used to lead to the month page's sheet; now the row itself opens
// a field. One open at a time. An empty field or 0 removes the budget: the same
// rule, and the same route, as the month page's sheet.

function closeBudgetPanels() {
    document.querySelectorAll('#categoriesArea .cat-budget-panel').forEach(function (panel) {
        const link = panel.closest('.category-row').querySelector('.cat-budget-link');
        if (link) link.setAttribute('aria-expanded', 'false');
        panel.remove();
    });
}

document.addEventListener('click', function (e) {
    const link = e.target.closest('#categoriesArea .cat-budget-link');
    if (!link) return;
    const row = link.closest('.category-row');
    const wasOpen = !!row.querySelector('.cat-budget-panel');
    closeBudgetPanels();
    if (wasOpen) return;

    const fieldId = 'catBudget-' + row.dataset.id;
    const panel = document.createElement('form');
    panel.className = 'cat-budget-panel';
    panel.noValidate = true;
    panel.innerHTML = `
        <label class="cat-budget-label">תקציב לחודש</label>
        <span class="amount-input-wrap budget-sheet-amount"><span class="amount-currency">₪</span>
            <input class="form-input amount-input" type="number" inputmode="numeric" min="0" step="1"></span>
        <button type="submit" class="btn-sm btn-primary">שמירה</button>
        <p class="form-error" role="alert"></p>`;
    const input = panel.querySelector('input');
    input.id = fieldId;
    panel.querySelector('label').htmlFor = fieldId;
    input.value = link.dataset.amount || '';
    if (window.sfThousands) window.sfThousands(input);       // "3,200"
    input.defaultValue = input.value;                         // "save" waits for a change (Matan, 13.10)
    const save = panel.querySelector('button');
    if (window.sfSaveWhenChanged) window.sfSaveWhenChanged(panel, save);
    row.appendChild(panel);
    link.setAttribute('aria-expanded', 'true');
    input.focus({ preventScroll: true });
    input.select();
});

document.addEventListener('submit', function (e) {
    const panel = e.target.closest && e.target.closest('.cat-budget-panel');
    if (!panel) return;
    e.preventDefault();
    const row = panel.closest('.category-row');
    const link = row.querySelector('.cat-budget-link');
    const input = panel.querySelector('input');
    const err = panel.querySelector('.form-error');
    const save = panel.querySelector('button');
    const v = input.value.replace(/,/g, '').trim();
    const n = Number(v);
    err.textContent = '';
    if (v !== '' && (!isFinite(n) || n < 0)) {
        input.setAttribute('aria-invalid', 'true');
        err.textContent = 'נא להזין סכום חיובי';
        return;
    }
    const amount = (v === '' || n === 0) ? 0 : Math.round(n);
    if (String(amount || '') === (link.dataset.amount || '')) { closeBudgetPanels(); return; }
    const limits = {};
    limits[row.dataset.id] = amount ? { amount: amount, alert: link.dataset.alert !== 'false' } : null;
    save.disabled = true;
    fetch('/api/family/settings', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ limits: limits }),
    })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
    .then(function (res) {
        if (!res.ok) { err.textContent = res.d.error || 'לא הצלחנו לשמור את התקציב. נסו שוב'; save.disabled = false; return; }
        showBudget(link, row.dataset.name, amount, link.dataset.alert !== 'false');
        closeBudgetPanels();
        forgetCategories();
        window.showToast(amount ? 'התקציב נשמר' : 'התקציב הוסר');
        link.focus({ preventScroll: true });
    })
    .catch(function () { err.textContent = window.sfNetError(); save.disabled = false; });
});

// ── The category sheet: a new one, or the name and icon of an existing one ──
// The sheet of the sign-up screens (Matan, 7.12): a name and an icon from the
// grid. The dashed row opens it empty; a row's pencil opens it on that
// category, where the manager can also delete it. Until 7.12 adding was a
// three-field form under the list and editing rebuilt the row as a form.

const catSheet      = document.getElementById('catSheet');
const catSheetName  = document.getElementById('catSheetName');
const catSheetGrid  = document.getElementById('catSheetIcons');
const catSheetSave  = document.getElementById('catSheetSave');
const catSheetDel   = document.getElementById('catSheetDelete');
const catSheetError = document.getElementById('catSheetError');
const NO_ICON = '🏷';
// Under `body`, like the other sheets: inside the page's content it sat below
// the bottom bar, which covered its button. A copy left by an earlier visit to
// this page goes.
document.querySelectorAll('#catSheet').forEach(function (el) { if (el !== catSheet) el.remove(); });
document.body.appendChild(catSheet);
let sheetRow = null, sheetOpener = null, iconByHand = false;

function iconButton(icon) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'onboarding-icon-btn';
    b.textContent = icon;
    b.dataset.icon = icon;
    b.setAttribute('aria-label', icon);
    b.setAttribute('aria-pressed', 'false');
    return b;
}
// The icons the picker offers (`icon-picker.js`), in one grid
[NO_ICON].concat((window.sfIconGroups || []).reduce(function (all, g) { return all.concat(g[1]); }, []))
    .forEach(function (icon) { catSheetGrid.appendChild(iconButton(icon)); });

function pickIcon(icon, reveal) {
    let found = null;
    catSheetGrid.querySelectorAll('.onboarding-icon-btn').forEach(function (b) {
        const on = b.dataset.icon === icon;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) found = b;
    });
    // An icon from outside the grid (typed once, or an older default): it gets
    // a place of its own at the top, so editing never swaps it silently
    if (!found && icon) {
        found = iconButton(icon);
        found.dataset.extra = '1';
        found.classList.add('active');
        found.setAttribute('aria-pressed', 'true');
        catSheetGrid.insertBefore(found, catSheetGrid.firstChild);
    }
    if (found && reveal) catSheetGrid.scrollTop = Math.max(0, found.offsetTop - catSheetGrid.offsetTop - 4);
}
function pickedIcon() {
    const on = catSheetGrid.querySelector('.onboarding-icon-btn.active');
    return on ? on.dataset.icon : NO_ICON;
}
// Editing: "save" waits for a change (Matan, 13.10). Adding: always ready.
function syncCatSheetSave() {
    if (!sheetRow) { catSheetSave.disabled = false; return; }
    const name = catSheetName.value.trim();
    catSheetSave.disabled = !name || (name === sheetRow.dataset.name && pickedIcon() === sheetRow.dataset.icon);
}

function openCatSheet(row, opener) {
    sheetRow = row || null;
    sheetOpener = opener || null;
    iconByHand = !!row;                  // an existing icon is a choice already made
    catSheetGrid.querySelectorAll('[data-extra]').forEach(function (b) { b.remove(); });
    document.getElementById('catSheetTitle').textContent = row ? 'עריכת קטגוריה' : 'קטגוריה חדשה';
    catSheetSave.textContent = row ? 'שמירה' : 'הוספה';
    catSheetName.value = row ? (row.dataset.name || '') : '';
    catSheetName.removeAttribute('aria-invalid');
    catSheetError.textContent = '';
    catSheetDel.hidden = !row || catSheet.dataset.noDelete === '1';
    catSheet.hidden = false;
    pickIcon(row ? (row.dataset.icon || '📦') : NO_ICON, true);
    syncCatSheetSave();
    // A new one starts with the keyboard; editing may be only about the icon
    if (!row) catSheetName.focus({ preventScroll: true });
}
function closeCatSheet() {
    catSheet.hidden = true;
    if (sheetOpener && sheetOpener.isConnected) sheetOpener.focus({ preventScroll: true });
    sheetRow = null;
    sheetOpener = null;
}

function saveCatSheet() {
    const name = catSheetName.value.trim();
    const icon = pickedIcon();
    catSheetError.textContent = '';
    if (!name) { catSheetName.setAttribute('aria-invalid', 'true'); catSheetName.focus(); return; }
    const row = sheetRow, type = activeCatType;
    catSheetSave.disabled = true;
    fetch(row ? '/api/categories/' + row.dataset.id : '/api/categories', {
        method:  row ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(row ? { name, icon } : { name, icon, type }),
    })
    .then(r => r.json())
    .then(function (cat) {
        if (cat.error) { catSheetError.textContent = cat.error; catSheetSave.disabled = false; return; }
        if (row) {
            applyCategoryName(row, name, icon);
            const link = row.querySelector('.cat-budget-link');
            if (link) showBudget(link, name, Number(link.dataset.amount) || 0, link.dataset.alert !== 'false');
        } else {
            const list = document.getElementById(type + 'CatList');
            const tpl  = document.getElementById('newCategoryRow-' + type);
            if (list && tpl) {
                // Exactly the same row as on load, including the budget control,
                // and not a version built here separately

                const li = tpl.content.querySelector('.category-row').cloneNode(true);
                li.dataset.id = cat.id;
                li.querySelectorAll('[data-id]').forEach(function (el) { el.dataset.id = cat.id; });
                applyCategoryName(li, cat.name, cat.icon);
                const link = li.querySelector('.cat-budget-link');
                if (link) showBudget(link, cat.name, 0, true);
                list.appendChild(li);
                updatePanelReorderState(list);
            }
        }
        forgetCategories();
        closeCatSheet();
        window.showToast(row ? 'הקטגוריה עודכנה' : 'הקטגוריה נוספה');
    })
    .catch(function () { catSheetError.textContent = window.sfNetError(); catSheetSave.disabled = false; });
}

document.getElementById('addCatBtn').addEventListener('click', function () { openCatSheet(null, this); });
document.addEventListener('click', function (e) {
    const btn = e.target.closest('#categoriesArea .edit-cat-btn');
    if (btn) openCatSheet(btn.closest('.category-row'), btn);
});
catSheet.addEventListener('click', function (e) {
    if (e.target === catSheet) { closeCatSheet(); return; }
    const b = e.target.closest('.onboarding-icon-btn');
    if (b) { iconByHand = true; pickIcon(b.dataset.icon, false); syncCatSheetSave(); }
});
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !catSheet.hidden) closeCatSheet();
});
// The name suggests an icon ("דלק" → ⛽), until one is picked by hand
catSheetName.addEventListener('input', function () {
    catSheetName.removeAttribute('aria-invalid');
    if (!iconByHand && window.sfIconSuggest) pickIcon(window.sfIconSuggest(catSheetName.value) || NO_ICON, true);
    syncCatSheetSave();
});
catSheetName.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); if (!catSheetSave.disabled) saveCatSheet(); }
});
catSheetSave.addEventListener('click', saveCatSheet);

// ── Delete category: from its sheet ──
// Asks where to move the transactions, deletes and notifies; see
// `sfDeleteCategory` in core.js

catSheetDel.addEventListener('click', function () {
    const row = sheetRow;
    if (!row) return;
    const panel = row.closest('.cat-tab-panel');
    closeCatSheet();
    window.sfDeleteCategory('/api/categories/' + row.dataset.id, (row.dataset.name || '').trim()).then(function (deleted) {
        if (!deleted) return;
        row.style.opacity = '0';
        row.style.height  = '0';
        row.style.overflow = 'hidden';
        row.style.transition = 'all 0.25s';
        setTimeout(function () { row.remove(); updatePanelReorderState(panel); }, 260);
        forgetCategories();
    });
});

// ── Restoring the default categories (Matan, 31.10) ──
// First ask the server what is missing, and show it by name in the
// confirmation: "we'll add 3 categories" alone doesn't tell the user whether it
// is what they were looking for. Only adding, never deleting.

const restoreBtn = document.getElementById('restoreDefaultCatsBtn');
if (restoreBtn) {
    restoreBtn.addEventListener('click', function () {
        restoreBtn.disabled = true;
        fetch('/api/categories/defaults')
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
            .then(function (res) {
                if (!res.ok) throw new Error(res.d.error || '');
                const missing = res.d.missing || [];
                if (!missing.length) {
                    restoreBtn.disabled = false;
                    window.showToast('כל קטגוריות ברירת המחדל כבר קיימות');
                    return null;
                }
                const names = missing.map(function (c) { return c.icon + ' ' + c.name; }).join(' · ');
                return window.appConfirm({
                    title: 'להחזיר את קטגוריות ברירת המחדל?',
                    message: 'יתווספו ' + window.sfCount(missing.length, 'קטגוריה אחת', 'קטגוריות') + ': ' + names +
                             '. הקטגוריות הקיימות והעסקאות לא ישתנו.',
                    confirmText: 'הוספה',
                    danger: false,
                }).then(function (ok) {
                    if (!ok) { restoreBtn.disabled = false; return null; }
                    return fetch('/api/categories/defaults', { method: 'POST' })
                        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
                        .then(function (done) {
                            if (!done.ok) throw new Error(done.d.error || '');
                            forgetCategories();
                            window.sfToastAfterReload(window.sfCount(done.d.added, 'נוספה קטגוריה אחת', 'קטגוריות נוספו'));
                            window.location.reload();
                        });
                });
            })
            .catch(function (err) {
                restoreBtn.disabled = false;
                window.showToast((err && err.message) || window.sfNetError(), 'error');
            });
    });
}

// ── Edit account profile ──
const editProfileBtn  = document.getElementById('editProfileBtn');
const profileEdit     = document.getElementById('profileEdit');
const saveProfileBtn  = document.getElementById('saveProfileBtn');
const cancelProfileBtn = document.getElementById('cancelProfileBtn');
const profileError    = document.getElementById('profileError');
const accountNameDisplay = document.getElementById('accountNameDisplay');

if (editProfileBtn) {
    editProfileBtn.addEventListener('click', function () {
        profileEdit.classList.toggle('visible');
    });
}

if (cancelProfileBtn) {
    cancelProfileBtn.addEventListener('click', function () {
        profileEdit.classList.remove('visible');
        profileError.textContent = '';
        // "Cancel" really cancels: back to saved, and "save" disabled (Matan, 13.10)

        profileEdit.querySelectorAll('input').forEach(function (el) { el.value = el.defaultValue; });
        profileEdit.dispatchEvent(new Event('input'));
    });
}

function submitProfile(workplaceScope) {
    const firstName = document.getElementById('editFirstName').value.trim();
    const lastName  = document.getElementById('editLastName').value.trim();
    const workplace = document.getElementById('editWorkplace').value.trim();

    saveProfileBtn.disabled = true;
    fetch('/api/profile', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
            first_name: firstName, last_name: lastName, workplace: workplace,
            workplace_scope: workplaceScope || undefined,
        }),
    })
    .then(r => r.json())
    .then(function (d) {
        saveProfileBtn.disabled = false;
        if (d.error) { profileError.textContent = d.error; return; }
        accountNameDisplay.textContent = d.full_name;
        // And my row in the family member list

        document.querySelectorAll('[data-my-name]').forEach(function (el) { el.textContent = d.full_name; });
        // At the top of the page too; without this it stays the old one until a
        // refresh (Matan, 1.10)

        const heroName = document.getElementById('heroProfileName');
        if (heroName) heroName.textContent = d.full_name;

        const workplaceDisplay = document.getElementById('accountWorkplaceDisplay');
        workplaceDisplay.textContent = d.workplace || '';
        workplaceDisplay.style.display = d.workplace ? '' : 'none';
        // The saved value is now the comparison point. Without this "you changed
        // the workplace" was asked again on every following profile save, even
        // when it wasn't touched.

        document.getElementById('editWorkplace').defaultValue = d.workplace || '';
        document.getElementById('editFirstName').defaultValue = document.getElementById('editFirstName').value;
        document.getElementById('editLastName').defaultValue = document.getElementById('editLastName').value;
        profileEdit.dispatchEvent(new Event('input'));

        profileEdit.classList.remove('visible');
    })
    .catch(function () {
        saveProfileBtn.disabled = false;
        profileError.textContent = window.sfNetError();
    });
}

if (saveProfileBtn) {
    saveProfileBtn.addEventListener('click', function () {
        const firstName = document.getElementById('editFirstName').value.trim();
        const lastName  = document.getElementById('editLastName').value.trim();
        const workplaceInput = document.getElementById('editWorkplace');
        const workplace = workplaceInput.value.trim();
        profileError.textContent = '';

        if (!firstName || !lastName) {
            profileError.textContent = 'נא למלא שם פרטי ושם משפחה';
            return;
        }

        // The workplace changed: ask whether to apply it to the salary history
        // too or only from the current month on (see update_workplace_history on
        // the server)

        const workplaceChanged = workplace !== workplaceInput.defaultValue.trim();
        if (workplaceChanged) {
            window.appConfirm({
                title: 'לעדכן גם עסקאות משכורת קודמות?',
                message: 'שיניתם את מקום העבודה. אפשר לעדכן אותו על כל היסטוריית המשכורות, או רק מהחודש הנוכחי ואילך (עסקאות ישנות יותר ישמרו את מקום העבודה הקודם).',
                confirmText: 'כל ההיסטוריה',
                cancelText: 'רק מהחודש הזה',
                danger: false,
            }).then(function (updateAll) {
                // `null` = retreat (Escape, a tap outside): save nothing. Until now
                // it was saved as "only from this month", a choice nobody made.

                if (updateAll === null) return;
                submitProfile(updateAll ? 'all' : 'future');
            });
        } else {
            submitProfile(null);
        }
    });
}

// ── Toggle password form ──
const togglePasswordBtn = document.getElementById('togglePasswordBtn');
const passwordForm      = document.getElementById('passwordForm');
const cancelPasswordBtn = document.getElementById('cancelPasswordBtn');

function resetPasswordForm() {
    document.getElementById('currentPassword').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('newPasswordConfirm').value = '';
    document.getElementById('passwordError').textContent = '';
    document.getElementById('passwordSuccess').textContent = '';
    document.getElementById('passwordForm').dispatchEvent(new Event('input'));
}

if (togglePasswordBtn) {
    togglePasswordBtn.addEventListener('click', function () {
        passwordForm.classList.toggle('visible');
    });
}

if (cancelPasswordBtn) {
    cancelPasswordBtn.addEventListener('click', function () {
        passwordForm.classList.remove('visible');
        resetPasswordForm();
    });
}

// ── Change password ──
const changePasswordBtn = document.getElementById('changePasswordBtn');
if (changePasswordBtn) {
    changePasswordBtn.addEventListener('click', function () {
        const currentPassword = document.getElementById('currentPassword').value;
        const password        = document.getElementById('newPassword').value;
        const passwordConfirm = document.getElementById('newPasswordConfirm').value;
        const pwError   = document.getElementById('passwordError');
        const pwSuccess = document.getElementById('passwordSuccess');
        pwError.textContent = '';
        pwSuccess.textContent = '';

        if (!currentPassword) {
            pwError.textContent = 'נא להזין את הסיסמה הנוכחית';
            return;
        }
        if (sfPasswordProblem(password)) {
            pwError.textContent = sfPasswordProblem(password);
            return;
        }
        if (password !== passwordConfirm) {
            pwError.textContent = 'הסיסמאות החדשות אינן תואמות';
            return;
        }

        changePasswordBtn.disabled = true;
        changePasswordBtn.textContent = 'מעדכן…';
        fetch('/api/profile/password', {
            method:  'PUT',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
                current_password: currentPassword,
                password: password,
                password_confirm: passwordConfirm,
            }),
        })
        .then(r => r.json())
        .then(function (d) {
            changePasswordBtn.disabled = false;
            changePasswordBtn.textContent = 'עדכון הסיסמה';
            if (d.error) { pwError.textContent = d.error; return; }
            resetPasswordForm();
            pwSuccess.textContent = 'הסיסמה עודכנה בהצלחה';
        })
        .catch(function () {
            changePasswordBtn.disabled = false;
            changePasswordBtn.textContent = 'עדכון הסיסמה';
            pwError.textContent = window.sfNetError();
        });
    });
}

// ── Email and phone in the "account" box (Matan, 1.10) ──

function toggleForm(btnId, formId, onClose) {
    const btn = document.getElementById(btnId);
    const form = document.getElementById(formId);
    if (!btn || !form) return;
    btn.addEventListener('click', function () {
        if (!form.classList.toggle('visible')) onClose();
    });
}

toggleForm('toggleRemoveMemberBtn', 'removeMemberForm', function () {});

// Leaving/joining: one panel (Matan, 11.10)

(function () {
    const btn  = document.getElementById('toggleFamilyMoveBtn');
    const form = document.getElementById('familyMoveForm');
    if (!btn || !form) return;
    btn.addEventListener('click', function () {
        const open = form.classList.toggle('visible');
        btn.setAttribute('aria-expanded', String(open));
        if (!open) {
            const input = document.getElementById('joinCodeInput');
            const err = document.getElementById('joinFamilyError');
            if (input) input.value = '';
            if (err) err.textContent = '';
        }
    });
})();

function resetEmailForm() {
    document.getElementById('newEmail').value = '';
    document.getElementById('emailCurrentPassword').value = '';
    document.getElementById('emailError').textContent = '';
    document.getElementById('emailForm').dispatchEvent(new Event('input'));
}
function closeEmailForm() { document.getElementById('emailForm').classList.remove('visible'); resetEmailForm(); }
toggleForm('toggleEmailBtn', 'emailForm', resetEmailForm);
const cancelEmailBtn = document.getElementById('cancelEmailBtn');
if (cancelEmailBtn) cancelEmailBtn.addEventListener('click', closeEmailForm);

const saveEmailBtn = document.getElementById('saveEmailBtn');
if (saveEmailBtn) {
    saveEmailBtn.addEventListener('click', function () {
        const email = document.getElementById('newEmail').value.trim();
        const currentPassword = document.getElementById('emailCurrentPassword').value;
        const err = document.getElementById('emailError');
        err.textContent = '';
        if (!email) { err.textContent = 'נא להזין מייל חדש'; return; }
        if (!currentPassword) { err.textContent = 'נא להזין את הסיסמה הנוכחית'; return; }

        saveEmailBtn.disabled = true;
        fetch('/api/profile/email', {
            method:  'PUT',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ email: email, current_password: currentPassword }),
        })
        .then(r => r.json())
        .then(function (d) {
            saveEmailBtn.disabled = false;
            if (d.error) { err.textContent = d.error; return; }
            document.getElementById('emailPendingValue').textContent = d.pending_email;
            document.getElementById('emailPendingNote').hidden = false;
            closeEmailForm();
            window.showToast('נשלח קישור אישור למייל החדש');
        })
        .catch(function () {
            saveEmailBtn.disabled = false;
            err.textContent = window.sfNetError();
        });
    });
}

const phoneInput = document.getElementById('newPhone');
function resetPhoneForm() {
    if (phoneInput) phoneInput.value = phoneInput.defaultValue;
    const err = document.getElementById('phoneError');
    if (err) err.textContent = '';
    document.getElementById('phoneForm').dispatchEvent(new Event('input'));
}
function closePhoneForm() { document.getElementById('phoneForm').classList.remove('visible'); resetPhoneForm(); }
toggleForm('togglePhoneBtn', 'phoneForm', resetPhoneForm);
const cancelPhoneBtn = document.getElementById('cancelPhoneBtn');
if (cancelPhoneBtn) cancelPhoneBtn.addEventListener('click', closePhoneForm);

const savePhoneBtn = document.getElementById('savePhoneBtn');
if (savePhoneBtn) {
    savePhoneBtn.addEventListener('click', function () {
        const err = document.getElementById('phoneError');
        err.textContent = '';
        savePhoneBtn.disabled = true;
        fetch('/api/profile/phone', {
            method:  'PUT',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ phone: phoneInput.value.trim() }),
        })
        .then(r => r.json())
        .then(function (d) {
            savePhoneBtn.disabled = false;
            if (d.error) { err.textContent = d.error; return; }
            document.getElementById('accountPhoneValue').textContent = d.phone;
            phoneInput.defaultValue = d.phone;
            // My row in "my family" too

            const row = document.getElementById('accountPhoneDisplay');
            if (row) { row.textContent = d.phone; row.style.display = ''; }
            closePhoneForm();
            window.showToast('הטלפון עודכן');
        })
        .catch(function () {
            savePhoneBtn.disabled = false;
            err.textContent = window.sfNetError();
        });
    });
}

// ── Account reset: deleting all transactions (the account is kept) ──

const toggleResetBtn  = document.getElementById('toggleResetAccountBtn');
const resetForm       = document.getElementById('resetAccountForm');
const cancelResetBtn  = document.getElementById('cancelResetAccountBtn');
const confirmResetBtn = document.getElementById('confirmResetAccountBtn');
const resetPwInput    = document.getElementById('resetAccountPassword');
const resetError      = document.getElementById('resetAccountError');
const scopeFamilyBtn  = document.getElementById('resetScopeFamily');
const scopeMineBtn    = document.getElementById('resetScopeMine');
// Someone who isn't the family manager doesn't get the "all family
// transactions" button at all, so the default is derived from what exists on the
// screen and not fixed to 'family'.

let resetScope = scopeFamilyBtn ? 'family' : 'mine';

if (toggleResetBtn) {
    [scopeFamilyBtn, scopeMineBtn].filter(Boolean).forEach(function (btn) {
        btn.addEventListener('click', function () {
            if (scopeFamilyBtn) scopeFamilyBtn.classList.toggle('active', btn === scopeFamilyBtn);
            if (scopeMineBtn)   scopeMineBtn.classList.toggle('active', btn === scopeMineBtn);
            resetScope = btn.dataset.scope;
        });
    });

    toggleResetBtn.addEventListener('click', function () {
        resetForm.classList.toggle('visible');
    });
    cancelResetBtn.addEventListener('click', function () {
        resetForm.classList.remove('visible');
        resetPwInput.value = '';
        resetError.textContent = '';
    });

    confirmResetBtn.addEventListener('click', function () {
        resetError.textContent = '';
        if (!resetPwInput.value) {
            resetError.textContent = 'נא להזין את הסיסמה הנוכחית';
            return;
        }
        // A number is what makes people stop, not the sentence "a final action".
        // The count comes from the server with the page; if it failed, no number
        // is made up.

        const txCount = parseInt((resetForm.dataset.txCount || ''), 10);
        const count   = (resetScope === 'family' && !isNaN(txCount))
            ? ' ' + window.sfCount(txCount, 'עסקה אחת תימחק.', 'עסקאות יימחקו.')
            : '';
        window.appConfirm({
            title: resetScope === 'family'
                ? 'לאפס את כל עסקאות המשפחה?'
                : 'למחוק את כל העסקאות שלך?',
            message: count + ' פעולה זו סופית ולא ניתנת לביטול.',
            confirmText: 'איפוס העסקאות',
        }).then(function (ok) {
            if (!ok) return;
            confirmResetBtn.disabled = true;
            confirmResetBtn.textContent = 'מאפס…';
            fetch('/api/account/reset', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ password: resetPwInput.value, scope: resetScope }),
            })
            .then(r => r.json())
            .then(function (d) {
                if (d.error) {
                    confirmResetBtn.disabled = false;
                    confirmResetBtn.textContent = 'איפוס העסקאות';
                    resetError.textContent = d.error;
                    return;
                }
                window.sfToastAfterReload('כל העסקאות נמחקו');
                window.location.href = '/';
            })
            .catch(function () {
                confirmResetBtn.disabled = false;
                confirmResetBtn.textContent = 'איפוס העסקאות';
                resetError.textContent = window.sfNetError();
            });
        });
    });
}

// ── Permanently deleting the account ──

const toggleDeleteBtn  = document.getElementById('toggleDeleteAccountBtn');
const deleteForm       = document.getElementById('deleteAccountForm');
const cancelDeleteBtn  = document.getElementById('cancelDeleteAccountBtn');
const confirmDeleteBtn = document.getElementById('confirmDeleteAccountBtn');
const deletePwInput    = document.getElementById('deleteAccountPassword');
const deleteError      = document.getElementById('deleteAccountError');

if (toggleDeleteBtn) {
    toggleDeleteBtn.addEventListener('click', function () {
        deleteForm.classList.toggle('visible');
    });
    cancelDeleteBtn.addEventListener('click', function () {
        deleteForm.classList.remove('visible');
        deletePwInput.value = '';
        deleteError.textContent = '';
    });

    confirmDeleteBtn.addEventListener('click', function () {
        deleteError.textContent = '';
        if (!deletePwInput.value) {
            deleteError.textContent = 'נא להזין את הסיסמה הנוכחית';
            return;
        }
        window.appConfirm({
            title: 'למחוק את החשבון לצמיתות?',
            message: 'פעולה זו סופית ולא ניתנת לביטול — כל הנתונים שלך יימחקו.',
            confirmText: 'מחיקה לצמיתות',
        }).then(function (ok) {
            if (!ok) return;
            confirmDeleteBtn.disabled = true;
            confirmDeleteBtn.textContent = 'מוחק…';
            fetch('/api/account', {
                method:  'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ password: deletePwInput.value }),
            })
            .then(r => r.json())
            .then(function (d) {
                if (d.error) {
                    confirmDeleteBtn.disabled = false;
                    confirmDeleteBtn.textContent = 'מחיקה לצמיתות';
                    deleteError.textContent = d.error;
                    return;
                }
                window.location.href = '/login';
            })
            .catch(function () {
                confirmDeleteBtn.disabled = false;
                confirmDeleteBtn.textContent = 'מחיקה לצמיתות';
                deleteError.textContent = window.sfNetError();
            });
        });
    });
}

})();

/* `savePrefs` sits here, at file level, and not inside one of the blocks.
 *
 * It used to be defined inside the "family settings" block, and the category
 * budget code sits in a completely different block: two separate scopes. So
 * every attempt to save a budget threw `ReferenceError: savePrefs is not
 * defined`, inside a `setTimeout` nobody watches: no message, no error on
 * screen, nothing. The budget field simply never did anything.
 *
 * The tests didn't catch it because they searched for the string
 * `savePrefs({ limits:` in the source, and it was there. Presence in the text
 * isn't reachability in scope.
 */
/* `revert` is the heart here. The switch flips by itself on tap, before the
 * server is even asked. When the save failed a red message was shown for 2.6
 * seconds, and the switch stayed in the new state. The user saw a flash, the
 * screen showed "on", and they navigated away confident it was saved. On the
 * next refresh it went back, with no visible link to what happened.
 *
 * A screen showing a state that wasn't saved is worse than an error message:
 * it doesn't just fail to tell, it promises. */
function savePrefs(patch, revert) {
    function failed(message) {
        if (revert) revert();
        window.showToast(message, 'error');
    }

    fetch('/api/family/settings', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(patch),
    })
    .then(function (r) {
        return r.json().then(function (d) { return { ok: r.ok, data: d }; });
    })
    .then(function (res) {
        if (!res.ok || res.data.error) {
            failed(res.data.error || 'שמירת ההעדפות נכשלה — נסו שוב');
            return;
        }
        // The global modal reads from here: the "whose?" picker updates without
        // a refresh

        window.SF_ATTRIBUTION = res.data.settings.owner_attribution;
        // Say what was saved (design pass, 11.11): a budget isn't "preferences"
        window.showToast(patch.limits ? 'התקציב נשמר' : 'ההעדפות נשמרו');
    })
    .catch(function () { failed(window.sfNetError()); });
}


// ── Transaction attribution: every change is saved immediately ──
// Overage alerts and "workplace on salary rows" were removed from here (Matan,
// 11.10): whoever wants alerts sets a budget for a category, and the workplace is
// always shown.

(function () {
const attrSwitches = document.querySelectorAll('[data-pref-type]');

attrSwitches.forEach(function (sw) {
    sw.addEventListener('change', function () {
        const box = this, was = !box.checked;
        const patch = {};
        patch[box.dataset.prefType] = box.checked;
        savePrefs({ owner_attribution: patch }, function () { box.checked = was; });
    });
});
})();

/* ─── Managing family members ──────────────────────────────────────────────
 *
 * Until now whoever joined the family (by mistake, or with a code leaked on
 * WhatsApp) stayed in it forever: no removal, no leaving, and the code was
 * created once and couldn't be changed.
 */
(function () {
    const KEEP  = 'keep';
    const WIPE  = 'delete';

    /* The choice about the transactions is asked, not decided silently. The money
     * left the shared budget, so "keep" keeps the monthly totals right and the
     * transactions are shown as "shared"; "delete" retroactively changes every
     * month they appear in.
     *
     * Deleting is the confirm button, and that is deliberate: appConfirm returns
     * false on Escape, on a tap outside the dialog and on ✕ as well. If "keep"
     * were the confirm, every escape from the dialog would delete transactions:
     * exactly the bug that exists today when deleting a project. This way every
     * way out reaches the safe option. */
    function askAboutTransactions(title, message) {
        return window.appConfirm({
            title: title,
            message: message + '\n\nמה לעשות עם העסקאות שכבר נרשמו?',
            confirmText: 'למחוק אותן',
            cancelText:  'להשאיר כמשותפות',
        }).then(function (wipe) {
            if (wipe === null) return null;   // retreat: don't remove at all
            return wipe ? WIPE : KEEP;
        });
    }

    function send(url, method, body) {
        return fetch(url, {
            method:  method,
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(body || {}),
        }).then(function (r) {
            return r.json().then(function (d) { return { ok: r.ok, data: d }; });
        });
    }

    /* Personal projects of whoever leaves. Until now they vanished: recorded
     * under someone no longer in the family, so hidden from everyone, and the
     * money in them counted nowhere.
     *
     * Only someone leaving by themselves is asked: these are their projects.
     * When the manager removes someone, they are always deleted (Matan's
     * decision), and the first sheet says so upfront. The question comes from
     * the server (409 with the number), because only the database knows whether
     * there are any.
     *
     * As in askAboutTransactions: deleting is the confirm button, and a retreat
     * (Escape, a tap outside) cancels the whole action. "Keep as shared" loses
     * nothing. */
    function askAboutProjects(title, count) {
        const what = count === 1 ? 'פרויקט אישי אחד' : count + ' פרויקטים אישיים';
        return window.appConfirm({
            title: title,
            message: 'יש ' + what + '. אם תמחקו, יימחקו גם העסקאות שבהם. '
                   + 'אם תשאירו, כל המשפחה תראה אותם.',
            confirmText: 'למחוק אותם',
            cancelText:  'להשאיר כמשותפים',
        }).then(function (wipe) {
            if (wipe === null) return null;
            return wipe ? 'delete' : 'share';
        });
    }

    // Sends; and if the server answers that projects are awaiting a decision,
    // asks and sends again.
    // `null` = the user backed out of the question, and nothing was sent.

    function sendDeparture(url, method, body, projectsTitle) {
        return send(url, method, body).then(function (res) {
            if (res.ok || !res.data || !res.data.needs_choice) return res;
            return askAboutProjects(projectsTitle, res.data.project_count)
                .then(function (projects) {
                    if (!projects) return null;
                    return send(url, method, Object.assign({}, body, { projects: projects }));
                });
        });
    }

    // ── Removing a family member (manager only, under "advanced options") ──
    // Three questions before anything happens: a warning, what to do with the
    // transactions, and a final confirmation. A retreat at any of them: nothing
    // is sent.

    const removeBtn    = document.getElementById('removeMemberBtn');
    const removeSelect = document.getElementById('removeMemberSelect');
    if (removeBtn && removeSelect) {
        removeBtn.addEventListener('click', function () {
            const id  = removeSelect.value;
            const opt = removeSelect.options[removeSelect.selectedIndex];
            const name = (opt && opt.textContent.trim()) || 'בן המשפחה';
            if (!id) return;
            let choice = null;

            window.appConfirm({
                title: 'להסיר את ' + name + ' מהמשפחה?',
                // Gender-neutral (Matan, 1.10): this could be Or

                message: 'הגישה של ' + name + ' לתקציב המשפחתי תיפסק מיד, ותיפתח משפחה '
                       + 'חדשה וריקה. אפשר לצרף שוב בקוד הזמנה.\n\n'
                       + 'פרויקטים אישיים של ' + name + ', אם יש, יימחקו יחד עם העסקאות שבהם.',
                confirmText: 'המשך להסרה',
            }).then(function (ok) {
                if (!ok) return null;
                return askAboutTransactions('העסקאות של ' + name,
                    'העסקאות של ' + name + ' נרשמו מהתקציב המשותף.');
            }).then(function (c) {
                if (!c) return null;
                choice = c;
                return window.appConfirm({
                    title: 'אישור אחרון',
                    message: 'להסיר את ' + name + ' עכשיו? '
                           + (choice === WIPE ? 'העסקאות של ' + name + ' יימחקו. ' : '')
                           + 'את זה אי אפשר לבטל.',
                    confirmText: 'הסרה',
                });
            }).then(function (ok) {
                if (!ok) return;
                removeBtn.disabled = true;
                return send('/api/family/members/' + id, 'DELETE',
                            { keep_transactions: choice === KEEP })
                    .then(function (res) {
                        if (res.ok) {
                            window.showToast(name + ' כבר לא במשפחה');
                            setTimeout(function () { window.location.reload(); }, 700);
                        } else {
                            removeBtn.disabled = false;
                            window.showToast(res.data.error || 'ההסרה נכשלה — נסו שוב', 'error');
                        }
                    })
                    .catch(function () {
                        removeBtn.disabled = false;
                        window.showToast(window.sfNetError(), 'error');
                    });
            });
        });
    }

    // ── Leaving the family ──

    const leaveBtn = document.getElementById('leaveFamilyBtn');
    if (leaveBtn) {
        leaveBtn.addEventListener('click', function () {
            window.appConfirm({
                title: 'לעזוב את המשפחה?',
                message: 'לא תראו עוד את התקציב המשותף. החשבון שלכם נשאר, ותוכלו '
                       + 'לפתוח משפחה חדשה או להצטרף למשפחה אחרת.',
                confirmText: 'המשך לעזיבה',
            }).then(function (ok) {
                if (!ok) return null;
                return askAboutTransactions('העסקאות שלכם',
                    'העסקאות שרשמתם נרשמו מהתקציב המשותף ויישארו אצל המשפחה.');
            }).then(function (choice) {
                if (!choice) return;
                leaveBtn.disabled = true;
                return sendDeparture('/api/family/leave', 'POST',
                                     { keep_transactions: choice === KEEP },
                                     'הפרויקטים האישיים שלך')
                    .then(function (res) {
                        if (!res) { leaveBtn.disabled = false; return; }
                        if (res.ok) {
                            // Out of the family for good: back to the very first
                            // choice, a new family or joining one (Matan, 7.12)
                            window.location.href = '/onboarding';
                        } else {
                            leaveBtn.disabled = false;
                            window.showToast(res.data.error || 'העזיבה נכשלה — נסו שוב', 'error');
                        }
                    })
                    .catch(function () {
                        leaveBtn.disabled = false;
                        window.showToast(window.sfNetError(), 'error');
                    });
            });
        });
    }

    // ── Replacing the invite code ──

    const rotateBtn = document.getElementById('rotateCodeBtn');
    if (rotateBtn) {
        rotateBtn.addEventListener('click', function () {
            window.appConfirm({
                title: 'ליצור קוד הזמנה חדש?',
                message: 'הקוד הנוכחי יפסיק לעבוד מיד. מי שכבר הצטרף נשאר במשפחה.',
                confirmText: 'יצירת קוד חדש',
            }).then(function (ok) {
                if (!ok) return;
                rotateBtn.disabled = true;
                return send('/api/family/invite-code', 'POST')
                    .then(function (res) {
                        rotateBtn.disabled = false;
                        if (res.ok && res.data.invite_code) {
                            document.getElementById('inviteCode').textContent = res.data.invite_code;
                            window.showToast('נוצר קוד חדש');
                        } else {
                            window.showToast(res.data.error || 'ההחלפה נכשלה — נסו שוב', 'error');
                        }
                    })
                    .catch(function () {
                        rotateBtn.disabled = false;
                        window.showToast(window.sfNetError(), 'error');
                    });
            });
        });
    }
})();


// ── Notifications: an on/off switch (Matan, 1.11); the logic is in `js/push.js` ──

(function () {
    const toggle = document.getElementById('pushToggle');
    const status = document.getElementById('pushStatus');
    const push = window.sfPush;
    if (!toggle || !push) return;
    function say(text) { status.textContent = text || ''; status.hidden = !text; }
    function show(st) {
        toggle.checked = st === 'on';
        toggle.disabled = st === 'blocked' || st === 'unsupported';
        say(st === 'blocked' ? 'חסומות בהגדרות הטלפון'
          : st === 'unsupported' ? (push.iOS && !push.standalone ? 'זמינות מהאפליקציה שבמסך הבית' : 'לא נתמכות בדפדפן הזה')
          : '');
    }
    push.state().then(show);
    toggle.addEventListener('change', function () {
        const on = toggle.checked;
        toggle.disabled = true;
        (on ? push.enable() : push.disable())
            .then(function () { toggle.disabled = false; say(''); })
            .catch(function (err) {
                toggle.disabled = false;
                push.state().then(show);
                say((err && err.message) || window.sfNetError());
            });
    });
})();


// ── Appearance: light / dark (Matan, 30.9, round 6, item 4) ──
// Kept on the phone only. `data-theme` on `<html>` swaps every colour right away,
// with no refresh; the rest (charts) is set by theme.js on the next load of each
// page.

(function () {
    const buttons = document.querySelectorAll('.theme-choice');
    if (!buttons.length) return;
    function show(theme) {
        buttons.forEach(function (b) {
            const on = b.dataset.themeChoice === theme;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }
    // What was chosen, not what is on screen now: "following the phone" can be
    // either colour
    let saved = null;
    try { saved = localStorage.getItem('sf_theme'); } catch (e) { /* as on screen */ }
    show(saved === 'auto' ? 'auto'
        : document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    buttons.forEach(function (b) {
        b.addEventListener('click', function () {
            const theme = b.dataset.themeChoice;
            try { localStorage.setItem('sf_theme', theme); } catch (e) { /* not remembered: for this page only */ }
            if (window.sfApplyTheme) window.sfApplyTheme();
            else if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
            else document.documentElement.removeAttribute('data-theme');
            show(theme);
        });
    });
})();


// ── Text size (Matan, 30.9, round 6, item 9) ──

(function () {
    const buttons = document.querySelectorAll('.text-size-choice');
    if (!buttons.length) return;
    function show(size) {
        buttons.forEach(function (b) {
            const on = b.dataset.size === size;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }
    show(document.documentElement.getAttribute('data-text-size') || 'normal');
    buttons.forEach(function (b) {
        b.addEventListener('click', function () {
            const size = b.dataset.size;
            if (size === 'normal') document.documentElement.removeAttribute('data-text-size');
            else document.documentElement.setAttribute('data-text-size', size);
            try { localStorage.setItem('sf_text_size', size); } catch (e) { /* for this page only */ }
            show(size);
        });
    });
})();


// ── Picking a colour for a family member (Matan, 30.9, round 6, item 13) ──
// The "pick a colour" button on my row opens a sheet; each colour shows my name
// tag in that colour.

(function () {
    const openBtn = document.getElementById('memberColorOpen');
    const sheet   = document.getElementById('memberColorSheet');
    if (!openBtn || !sheet) return;
    // To the top of the page: inside the settings group `position: fixed` is
    // trapped under the bottom menu

    document.body.appendChild(sheet);
    function close() { sheet.hidden = true; openBtn.focus({ preventScroll: true }); }
    openBtn.addEventListener('click', function () {
        sheet.hidden = false;
        const cur = sheet.querySelector('.color-option.is-current') || sheet.querySelector('.color-option');
        if (cur) cur.focus({ preventScroll: true });
    });
    document.getElementById('memberColorClose').addEventListener('click', close);
    sheet.addEventListener('click', function (e) { if (e.target === sheet) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) close(); });

    sheet.addEventListener('click', function (e) {
        const btn = e.target.closest('.color-option');
        if (!btn || btn.disabled || btn.classList.contains('is-current')) return;
        btn.disabled = true;
        fetch('/api/family/member-color', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ member_id: btn.dataset.member, color: parseInt(btn.dataset.color, 10) }),
        })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
            .then(function (res) {
                if (!res.ok) { btn.disabled = false; window.showToast(res.d.error || 'שמירת הצבע נכשלה — נסו שוב', 'error'); return; }
                try { window.sfToastAfterReload('הצבע נשמר'); } catch (err) { /* without a toast */ }
                window.location.reload();
            })
            .catch(function () { btn.disabled = false; window.showToast(window.sfNetError(), 'error'); });
    });
})();



// ── Arriving from an invite link (`/join/<code>` → `/settings?join=…`, idea 43) ──
// Open "my family" and fill in the code. Don't join by ourselves: switching
// family is a decision, and the "join" button asks before cutting off from the
// current family.

(function () {
    let code = null;
    try { code = new URLSearchParams(location.search).get('join'); } catch (err) { return; }
    const input = document.getElementById('joinCodeInput');
    if (!code || !input) return;
    input.value = code.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase();
    // The code sits in the "leave/join" panel: open it

    const moveForm = document.getElementById('familyMoveForm');
    // The panel is folded with the rare actions: unfold them first
    const folded = moveForm && moveForm.closest('details');
    if (folded) folded.open = true;
    if (moveForm && !moveForm.classList.contains('visible')) {
        moveForm.classList.add('visible');
        const moveBtn = document.getElementById('toggleFamilyMoveBtn');
        if (moveBtn) moveBtn.setAttribute('aria-expanded', 'true');
    }
    const group = input.closest('.settings-group');
    if (group && !group.classList.contains('open')) {
        const header = group.querySelector('.settings-group-header');
        if (header) header.click();
    }
    requestAnimationFrame(function () {
        const row = document.getElementById('join-family');
        if (row) row.scrollIntoView({ block: 'center' });
        input.focus({ preventScroll: true });
    });
})();

// ── "/settings?series=<id>": from "part of a recurring transaction" in the edit
// sheet (Matan, 12.10) ──
// Open "recurring transactions", scroll to the series, and open it for editing:
// the same tap as on the row itself (`transactions.js`). The parameter is removed
// from the URL: a refresh doesn't open it again.

(function () {
    let id;
    try { id = new URLSearchParams(location.search).get('series'); } catch (e) { return; }
    if (!id) return;
    history.replaceState(null, '', location.pathname + location.hash);
    const row = Array.prototype.find.call(document.querySelectorAll('#recurringList .recurring-row'),
                                          function (r) { return r.dataset.id === id; });
    if (!row) return;
    const group = row.closest('.settings-group');
    if (group && !group.classList.contains('open')) {
        const header = group.querySelector('.settings-group-header');
        if (header) header.click();
    }
    // After `load`: `transactions.js` (which opens the edit sheet) loads after
    // this file

    const open = function () {
        row.scrollIntoView({ block: 'center' });
        row.click();
    };
    if (document.readyState === 'complete') requestAnimationFrame(open);
    else window.addEventListener('load', function () { requestAnimationFrame(open); });
})();

// ── Confirmation before signing out (Matan, 12.10) ──
// "Sign out" at the bottom of settings signed out with one tap. The form stays
// POST (protection from another site; see the note in the template); only the
// submission waits for confirmation.

(function () {
    const form = document.querySelector('form.logout-form');
    if (!form) return;
    let confirmed = false;
    form.addEventListener('submit', function (e) {
        if (confirmed) return;
        e.preventDefault();
        window.appConfirm({
            title: 'להתנתק?',
            message: 'להתנתק מ-SmartFin+\u200e בטלפון הזה?',
            confirmText: 'התנתקות',
            cancelText: 'ביטול',
            danger: false,
        }).then(function (ok) {
            if (!ok) return;
            confirmed = true;
            form.submit();
        });
    });
})();


// ── "Save" is enabled only when something changed (Matan, 13.10) ──
// In every edit form in settings: disabled when everything matches the saved
// state, enabled when something changed. The label doesn't change. See
// `sfSaveWhenChanged` in core.js.

(function () {
    if (!window.sfSaveWhenChanged) return;
    [['familyNameEdit', 'saveFamilyNameBtn'], ['profileEdit', 'saveProfileBtn'],
     ['emailForm', 'saveEmailBtn'], ['phoneForm', 'savePhoneBtn'], ['passwordForm', 'changePasswordBtn']]
        .forEach(function (pair) {
            window.sfSaveWhenChanged(document.getElementById(pair[0]), document.getElementById(pair[1]));
        });
})();
}


/* ═══ The page that loads its own data (`settings_view.html`) ═══
 *
 * The page arrives with nothing of the family in it. This asks
 * `/api/screens/settings`, fills the page in (every sentence arrives ready
 * from the server), removes the parts this family doesn't have (`data-part`),
 * and only then starts everything above: it binds to the elements as it
 * starts, and the "save" buttons measure change from the values they find,
 * so the fields get theirs as defaults too (`defaultValue`, `defaultChecked`).
 *
 * Opened directly, the cards enter as the data arrives (`sf:view-entered`);
 * entered from another tab, the page announces `sf:refreshed`, as the
 * server-built page did after the swap. There is no refresh in place: this
 * page holds forms being edited, and every save here already updates what it
 * shows, or reloads the page.
 *
 * Everything is written with `textContent`: names, emails and descriptions
 * are the user's own text. A failed load says so and offers another try. */
(function () {
const holder = document.getElementById('settingsView');
if (!holder) return;
const byId = id => document.getElementById(id);
const slot = (root, name) => root.querySelector('[data-slot="' + name + '"]');
const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
};
const clone = id => byId(id).content.firstElementChild.cloneNode(true);
function drop(part) { holder.querySelectorAll('[data-part="' + part + '"]').forEach(el => el.remove()); }
function setValue(id, value) {
    const el = byId(id);
    el.value = value;
    el.defaultValue = value;
}

function fillFamily(f) {
    byId('familyNameDisplay').textContent = f.name;
    setValue('familyNameInput', f.name);

    if (f.members.length) {
        byId('membersList').replaceChildren.apply(byId('membersList'), f.members.map(function (m) {
            const li = clone('tplMemberRow');
            if (m.me) li.classList.add('is-me');
            slot(li, 'initial').textContent = m.initial;
            const name = slot(li, 'name');
            name.textContent = m.name;
            if (m.me) name.setAttribute('data-my-name', '');
            if (m.me) name.parentNode.append(' ', clone('tplMeBadge'));
            if (m.manager) name.parentNode.append(' ', clone('tplManagerBadge'));
            slot(li, 'email').textContent = m.email;
            return li;
        }));
    } else drop('members');

    if (f.invite) {
        const hint = byId('inviteHint');
        const base = 'קוד הזמנה למשפחה.';
        const expiry = f.invite.expiry || {};
        hint.textContent = expiry.text ? base + ' ' + expiry.text : expiry.strong ? base + ' ' : base;
        if (expiry.strong) hint.append(make('strong', '', expiry.strong));
        byId('inviteCode').textContent = f.invite.code;
        if (!f.invite.rotate) drop('rotate');
    } else drop('invite');

    // Someone alone in the family doesn't "leave": the row is only joining
    byId('familyMoveLabel').textContent = f.alone ? 'הצטרפות למשפחה אחרת' : 'עזיבת המשפחה';
    byId('familyMoveHint').textContent = f.alone ? 'קיבלתם קוד הזמנה? מצטרפים איתו כאן'
        : 'יציאה מהתקציב המשותף. החשבון שלכם נשאר.';
    if (f.alone) drop('leave');
    // In a family with others the panel is the leave button alone: whoever leaves
    // lands on the first choice, where joining with a code already is (Matan,
    // 7.12). The code field shows only for someone who came from an invite link.
    let invited = null;
    try { invited = new URLSearchParams(location.search).get('join'); } catch (err) { /* no link */ }
    if (!f.alone && !invited) byId('familyMoveForm').classList.add('leave-only');

    byId('resetAccountForm').dataset.txCount = f.tx_count;
    // Deleting the whole family's history is the manager's only
    if (!f.manager) {
        drop('manager');
        byId('resetScopeMine').classList.add('active');
    }
    if (f.removable) {
        byId('removeMemberSelect').replaceChildren.apply(byId('removeMemberSelect'), f.removable.map(function (m) {
            const o = make('option', '', m.name);
            o.value = m.id;
            return o;
        }));
    } else drop('remove');
}

function fillCategories(categories, manager) {
    // Deleting a category is the manager's: for anyone else the sheet doesn't offer it
    if (!manager) byId('catSheet').dataset.noDelete = '1';
    ['expense', 'income', 'savings'].forEach(function (type) {
        const tpl = byId('newCategoryRow-' + type);
        const list = byId(type + 'CatList');
        list.replaceChildren.apply(list, categories[type].map(function (c) {
            const li = clone('newCategoryRow-' + type);
            li.dataset.id = c.id;
            li.dataset.custom = c.custom ? 'true' : 'false';
            li.dataset.name = c.name;
            li.dataset.icon = c.icon;
            li.querySelectorAll('[data-id]').forEach(el => { el.dataset.id = c.id; });
            li.querySelector('.cat-row-icon').textContent = c.icon;
            const name = li.querySelector('.cat-row-name');
            name.textContent = c.name;
            if (c.avg) name.after(make('span', 'cat-row-avg', c.avg));
            if (!c.custom) li.querySelectorAll('.edit-cat-btn').forEach(b => b.remove());
            const link = li.querySelector('.cat-budget-link');
            if (link && c.budget) showBudget(link, c.name, c.budget.amount || 0, c.budget.alert);
            return li;
        }));
    });
}

/* A `.recurring-row` with the same `data-*` as the server-built one: tapping it
 * opens editing through `transactions.js` with no extra code. */
function recurringRow(r) {
    const li = clone('tplRecurringRow');
    Object.keys(r.data).forEach(function (k) {
        li.dataset[k.replace(/_([a-z])/g, (m, c) => c.toUpperCase())] = r.data[k];
    });
    slot(li, 'icon').textContent = r.icon;
    const name = slot(li, 'name');
    // One text node with its space, as the server wrote it: split in two, the
    // tag moved by a fraction of a pixel
    name.textContent = r.owner ? r.name + ' ' : r.name;
    if (r.owner) name.append(make('span', 'owner-pill owner-pill-sm owner-' + r.owner.color, r.owner.name));
    // An installment purchase in two lines (Matan, 7.12; it was three): how far
    // along it is and what is left, then the next charge and the last month
    const lines = [];
    if (r.installment) {
        const p = make('p', 'recurring-next');
        p.append(make('span', 'installment-tag', r.installment.tag), r.left ? ' · ' + r.left : '');
        lines.push(p);
        const when = (r.next || '') + r.installment.until;          // `until` comes as " · עד …"
        if (when) lines.push(make('p', 'recurring-next', when.replace(/^ · /, '')));
    } else if (r.next) lines.push(make('p', 'recurring-next', r.next));
    if (r.change) lines.push(make('p', 'recurring-price-change', r.change));
    name.after.apply(name, lines);
    const amount = slot(li, 'amount');
    amount.classList.add(r.data.type);
    amount.textContent = r.amount;
    return li;
}

function fillRecurring(rec) {
    if (!rec) { drop('recurring'); return; }
    drop('no-recurring');
    const list = byId('recurringList');
    list.replaceChildren();
    // The month's total of each list sits beside its own heading: the group's
    // ("הכנסות"), or the part's when it has no groups (the installments)
    function heading(tag, cls, text, sum) {
        const el = make(tag, cls, text);
        if (sum) el.append(make('span', 'recurring-title-sum', sum));
        return el;
    }
    rec.sections.forEach(function (s) {
        if (s.part) list.appendChild(heading('h3', 'recurring-part-title' + (s.part.line ? ' has-line' : ''),
                                             s.part.title, s.title ? null : s.sum));
        if (s.title) list.appendChild(heading('p', 'recurring-group-title', s.title, s.sum));
        const ul = make('ul', 'recurring-list');
        s.rows.forEach(r => ul.appendChild(recurringRow(r)));
        list.appendChild(ul);
    });
}

function fillAccount(a, color) {
    byId('accountNameDisplay').textContent = a.full_name;
    const workplace = byId('accountWorkplaceDisplay');
    workplace.textContent = a.workplace;
    if (!a.workplace) workplace.style.display = 'none';
    setValue('editFirstName', a.first_name);
    setValue('editLastName', a.last_name);
    setValue('editWorkplace', a.workplace);
    byId('accountEmailValue').textContent = a.email;
    if (a.pending_email) {
        byId('emailPendingValue').textContent = a.pending_email;
        byId('emailPendingNote').hidden = false;
    }
    byId('accountPhoneValue').textContent = a.phone || 'לא הוזן';
    setValue('newPhone', a.phone);

    if (!color) { drop('color'); return; }
    byId('memberColorSwatch').style.background = color.swatch;
    byId('memberColorGrid').replaceChildren.apply(byId('memberColorGrid'), color.options.map(function (o) {
        const btn = clone('tplColorOption');
        if (o.current) btn.classList.add('is-current');
        btn.dataset.member = color.member;
        btn.dataset.color = o.idx;
        btn.setAttribute('aria-pressed', o.current ? 'true' : 'false');
        btn.disabled = o.taken;
        const swatch = slot(btn, 'swatch');
        swatch.classList.add('owner-' + o.idx);
        if (o.current) swatch.appendChild(make('b', '', '✓'));
        const name = slot(btn, 'name');
        name.classList.add('owner-' + o.idx);
        name.textContent = o.name;
        slot(btn, 'note').textContent = o.note;
        return btn;
    }));
}

function fill(view) {
    byId('settingsFamilyName').textContent = view.hero.family;
    byId('heroAvatar').textContent = view.hero.initial;
    byId('heroProfileName').textContent = view.hero.name;
    byId('heroEmail').textContent = view.hero.email;
    fillFamily(view.family);
    fillCategories(view.categories, view.family.manager);
    fillRecurring(view.recurring);
    ['expense', 'income', 'savings'].forEach(function (t) {
        const box = holder.querySelector('[data-pref-type="' + t + '"]');
        box.checked = box.defaultChecked = view.attribution[t];
    });
    if (!view.push) drop('push');
    fillAccount(view.account, view.color);
}

// Opening the page, or arriving from another tab without a full load?
const opening = document.readyState === 'loading';
let started = false;

function load() {
    if (started || holder.dataset.loading) return;
    holder.dataset.loading = '1';
    byId('settingsError').hidden = true;
    window.sfViewData.get(holder.dataset.viewUrl)
        .then(function (r) {
            // 401: `auth-guard.js` is already sending the user to sign in
            if (r.status === 401) return null;
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        })
        .then(function (view) {
            if (!view || byId('settingsView') !== holder) return;
            fill(view);
            byId('settingsBody').hidden = false;
            holder.removeAttribute('aria-busy');
            started = true;
            sfStartSettings();
            window.dispatchEvent(opening ? new CustomEvent('sf:view-entered', { detail: { root: holder } })
                                         : new CustomEvent('sf:refreshed'));
        })
        .catch(function () {
            if (started) throw arguments[0];
            byId('settingsErrorText').textContent = window.sfNetError ? window.sfNetError() : 'נסו שוב';
            byId('settingsError').hidden = false;
            holder.removeAttribute('aria-busy');
        })
        .finally(function () { delete holder.dataset.loading; });
}

byId('settingsRetry').addEventListener('click', load);
load();
})();
