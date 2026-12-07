"""The add sheet and the summary card in the new design (Matan, 11.10).

From a complete design mockup Matan chose only two things: one summary card on
home, and the add sheet: a large amount in the centre in the department's
colour, tall categories with the full name, the details in one block and a
dark, wide button. Receipt scanning moved to the header row.
"""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_TPL = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
_FORM = _TPL[_TPL.index('<form class="tx-form" id="txForm"'):_TPL.index("</form>")]


def _rule(selector):
    css = re.sub(r"/\*.*?\*/", "", _CSS, flags=re.S)
    # The last one that starts a line is the one that counts (and not
    # `:root[…] #modalOverlay …`, which contains it)
    start = [m.start() for m in re.finditer(r"(?m)^" + re.escape(selector) + r" \{", css)][-1]
    body = css[start:]
    return body[:body.index("}")]


def test_the_receipt_scan_sits_in_the_title_row():
    row = _TPL[_TPL.index('<div class="modal-title-row">'):]
    row = row[:row.index('<div class="type-toggle')]
    assert 'id="modalTitle"' in row and 'id="scanBtn"' in row
    assert _TPL.count('id="scanBtn"') == 1
    assert "min-height: 44px" in _rule("#modalOverlay .scan-btn")


def test_the_amount_is_big_centered_and_takes_the_type_color():
    assert 'class="form-group amount-group"' in _FORM
    assert "font-size: 2.25rem" in _rule("#modalOverlay .amount-input")
    assert "text-align: left" in _rule("#modalOverlay .amount-input")      # next to the ₪, the field centred
    for mode, color in (("expense", "--color-expense"), ("income", "--color-income"), ("savings", "--color-savings")):
        assert f"var({color})" in _rule(f"#modalOverlay .modal-sheet.{mode}-mode .amount-group")


def test_the_amount_field_is_as_wide_as_what_is_in_it():
    """After every change of the value or of the placeholder text; otherwise the ₪
    drifts away from the number."""
    body = _JS[_JS.index("function fitAmount()"):]
    assert "txAmount.style.width = (text.length + 0.3) + 'ch';" in body[:500]
    for line in ("txAmount.value       = plainAmount(tx.amount);", "txAmount.value = data.amount;",
                 "txAmount.placeholder = 'מפענח נתונים…';", "txForm.reset();"):
        assert _JS[_JS.index(line):][:len(line) + 40].count("fitAmount();") == 1, line
    listener = _JS[_JS.index("txAmount.addEventListener('input'"):][:200]
    assert "fitAmount();" in listener


def test_the_details_are_one_block():
    block = _FORM[_FORM.index('<div class="tx-details">'):_FORM.index("</div>{# ‎.tx-details‎ #}")]
    for field in ('id="txDescription"', 'id="ownerGroup"', 'id="txDate"', 'id="txRecurring"', 'id="recurringFields"'):
        assert field in block, field
    assert 'id="projectGroup"' not in block and 'id="categoryGrid"' not in block
    # Description, whose, date, recurring transaction, and installments (Matan, 12.10)
    assert block.count('class="form-group detail-row') == 5
    assert 'id="txInstallments"' in block


def test_the_project_is_chosen_above_the_categories():
    """Matan (7.12): choosing a project replaces the categories, so it can't come
    after them and after the details. Between the amount and the grid."""
    assert _FORM.index('id="txAmount"') < _FORM.index('id="projectGroup"') < _FORM.index('id="categoryLabel"')
    group = _FORM[_FORM.index('id="projectGroup"'):_FORM.index('id="categoryLabel"')]
    assert '<span class="project-pick-label" id="projectLabel">פרויקט</span>' in group
    assert 'id="projectTabs" role="radiogroup" aria-labelledby="projectLabel"' in group
    # the select is still what the form reads, but nobody sees or reaches it
    assert '<select id="txProject" hidden aria-hidden="true" tabindex="-1">' in group
    assert "שייך לפרויקט (אופציונלי)" not in _FORM


def test_the_projects_are_words_with_a_gold_line():
    """His pick of three looks: no boxes, the chosen one bold on a gold line."""
    tab, on = _rule("#modalOverlay .project-tab"), _rule("#modalOverlay .project-tab.active")
    assert "border: 0;" in tab and "background: none;" in tab
    assert "border-bottom: 2px solid transparent;" in tab and "min-height: 44px;" in tab
    assert "border-bottom-color: var(--color-gold);" in on and "font-weight: 700;" in on
    # the bold width is kept, so the neighbours don't move when the choice does
    spare = _rule("#modalOverlay .project-tab::after")
    assert "content: attr(data-label);" in spare and "font-weight: 700;" in spare and "height: 0;" in spare
    assert "overflow-x: auto;" in _rule("#modalOverlay .project-tabs")


def _project_js():
    import shutil
    node = shutil.which("node")
    if not node:
        pytest.skip("node isn't installed")
    def fn(name):
        body = _JS[_JS.index("    function " + name + "("):]
        return body[:body.index("\n    }\n") + 7]
    return node, fn("syncProjectTabs") + fn("chooseProject")


def test_tapping_a_project_chooses_it():
    import json, subprocess
    node, code = _project_js()
    out = subprocess.run([node, "-e", """
        const mk = v => ({ dataset: { value: v }, attrs: {}, on: false, tabIndex: null,
            classList: { toggle(c, f) { this.o.on = f; } }, setAttribute(k, x) { this.attrs[k] = x; },
            getBoundingClientRect: () => ({ left: 0 }) });
        const tabs = ['', 'p1', 'p2'].map(mk); tabs.forEach(t => t.classList.o = t);
        const projectTabs = { scrollWidth: 100, clientWidth: 100, scrollLeft: 0, flags: {},
            querySelectorAll: () => tabs, getBoundingClientRect: () => ({ left: 0 }),
            classList: { toggle(c, f) { projectTabs.flags[c] = f; }, contains: c => !!projectTabs.flags[c] } };
        let events = 0;
        const txProject = { value: '', dispatchEvent() { events++; syncProjectTabs(); } };
        class Event { constructor(t) { this.type = t; } }
        """ + code + """
        const snap = () => tabs.map(t => [t.on, t.attrs['aria-checked'], t.tabIndex]);
        const got = {};
        syncProjectTabs(); got.start = snap();
        chooseProject(tabs[1]); got.picked = [txProject.value, events, snap()];
        chooseProject(tabs[1]); got.again = events;
        chooseProject(null); got.miss = events;
        chooseProject(tabs[0]); got.none = [txProject.value, events, snap()];
        got.fade = projectTabs.flags.scrolls;
        projectTabs.scrollWidth = 300; syncProjectTabs(); got.fadeLong = projectTabs.flags.scrolls;
        console.log(JSON.stringify(got));"""], capture_output=True, text=True, timeout=20)
    assert out.returncode == 0, out.stderr
    off, on = [False, "false", -1], [True, "true", 0]
    assert json.loads(out.stdout) == {
        "start": [on, off, off],
        "picked": ["p1", 1, [off, on, off]],
        "again": 1,          # the chosen one again: nothing to change
        "miss": 1,           # a tap between the words
        "none": ["", 2, [on, off, off]],
        "fade": False, "fadeLong": True,
    }


def test_the_words_are_built_from_the_projects_on_offer():
    build = _JS[_JS.index("    function buildProjectSelect("):_JS.index("    function syncProjectTabs(")]
    assert "projectTabs.innerHTML = Array.from(txProject.options).map(" in build
    assert 'data-value="${escapeHtml(o.value)}"' in build and "${escapeHtml(o.textContent)}</button>" in build
    assert build.rstrip().endswith("syncProjectTabs();\n    }")
    assert "projectTabs.innerHTML = ''; return; }" in build, "no projects: no words left behind"
    assert "projectTabs.addEventListener('click', function (e) { chooseProject(e.target.closest('.project-tab')); });" in _JS


def test_the_amount_has_no_heading_on_screen():
    """Matan (7.12): the big number under the type already says it. Still there
    for the screen reader."""
    assert '<label class="form-label sr-only" for="txAmount">סכום</label>' in _FORM


def test_the_description_example_fits_the_type():
    """Matan (7.12): "למשל: שופרסל, משכורת…" under an expense. An example per
    type, without "למשל" (the wording rules)."""
    import json, shutil, subprocess
    js = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert "למשל" not in js[js.index("DESCRIPTION_PLACEHOLDERS"):][:400]
    assert 'placeholder="שופרסל, דלק…"' in _FORM, "the page opens on an expense"
    start = js.index("const DESCRIPTION_PLACEHOLDERS")
    lines = js[start:js.index("\n", js.index("function descriptionPlaceholder", start))]
    node = shutil.which("node")
    if not node:
        pytest.skip("node isn't installed")
    out = subprocess.run([node, "-e", "let currentType;" + lines + """
        const got = {};
        for (const t of ['expense', 'income', 'savings', 'other']) { currentType = t; got[t] = descriptionPlaceholder(); }
        console.log(JSON.stringify(got));"""], capture_output=True, text=True, timeout=20)
    assert out.returncode == 0, out.stderr
    assert json.loads(out.stdout) == {"expense": "שופרסל, דלק…", "income": "משכורת, מתנה…",
                                      "savings": "קופת גמל, פיקדון…", "other": "שופרסל, דלק…"}
    # switching the type switches the example, and closing the window puts it back
    fn = js[js.index("    function setType("):]
    assert "txDescription.placeholder = descriptionPlaceholder();" in fn[:fn.index("buildProjectSelect(")]
    assert js.count("txDescription.placeholder = descriptionPlaceholder();") == 2
    assert "border-top" in _rule("#modalOverlay .tx-details .detail-row + .detail-row")


def test_recurring_is_a_switch():
    # since 22.11 it is the settings switch itself (`.pref-switch`), not a second
    # copy of its CSS under #modalOverlay
    base = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")
    for field in ("txRecurring", "txInstallments"):
        assert f'<span class="pref-switch"><input type="checkbox" id="{field}" class="checkbox-input"><span class="pref-slider"></span></span>' in base
    assert "#modalOverlay .recurring-group .checkbox-custom" not in _CSS
    assert "transform: translateX(-20px)" in _rule(".pref-switch input:checked + .pref-slider::before")


def test_the_save_button_is_dark_for_every_type():
    """No red/green by department. `#modalOverlay` beats `.modal-sheet.expense-mode`."""
    assert "var(--hero-bg)" in _rule("#modalOverlay .submit-btn")
    assert "var(--gradient-gold)" in _rule(':root[data-theme="dark"] #modalOverlay .submit-btn')


def test_the_summary_is_one_card_with_dividers():
    cards = _rule(".summary-cards")
    assert "gap" not in cards and "box-shadow: var(--shadow-card)" in cards and "overflow: hidden" in cards
    cell = _rule(".summary-card")
    assert "box-shadow" not in cell and "border-radius" not in cell
    assert "border-inline-start" in _rule(".summary-card + .summary-card")
    motion = (_ROOT / "frontend/static/js/motion.js").read_text(encoding="utf-8")
    assert "'.summary-cards, .chart-card," in motion      # the card rises as one unit, not three cells

