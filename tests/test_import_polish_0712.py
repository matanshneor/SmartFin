"""The import screen, polished (Matan, 7.12): short texts without dashes, two
wide dark buttons, "whose card?" as one row with a picker, the category as a
quiet word on every row, and a tidy head above the list."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_TPL = re.sub(r"\{#.*?#\}", "", (_ROOT / "frontend/templates/import.html").read_text(encoding="utf-8"), flags=re.S)
_JS_RAW = (_ROOT / "frontend/static/js/import.js").read_text(encoding="utf-8")
_JS = re.sub(r"/\*.*?\*/", "", _JS_RAW, flags=re.S)
_JS = re.sub(r"(?m)^\s*//.*$", "", _JS)
_CSS = re.sub(r"/\*.*?\*/", "", (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8"), flags=re.S)


def _rule(selector):
    start = [m.start() for m in re.finditer(r"(?m)^" + re.escape(selector) + r" \{", _CSS)][-1]
    body = _CSS[start:]
    return body[:body.index("}")]


def test_no_dashes_in_what_the_user_reads():
    """The wording rules: short sentences, no dashes."""
    assert "—" not in _TPL and "למשל" not in _TPL
    # the one dash left in the code is the "none" option of a column picker
    assert _JS.count("—") == 1 and "new Option('—', '')" in _JS
    assert "לא הצלחנו לקרוא את הקובץ. נסו שוב" in _JS and "לא הצלחנו לייבא. נסו שוב" in _JS


def test_the_explanation_is_short():
    steps = re.findall(r"<li>(.*?)</li>", _TPL[_TPL.index('class="import-steps"'):_TPL.index("</ol>")], flags=re.S)
    assert steps == ["מורידים מחברת האשראי את <b>פירוט העסקאות</b>, כקובץ אקסל או PDF",
                     "בוחרים את הקובץ כאן", "בודקים את הקטגוריות ומאשרים"]
    privacy = re.findall(r"<li>(.*?)</li>", _TPL[_TPL.index('<ul class="import-privacy">'):_TPL.index("</ul>")])
    assert len(privacy) == 3 and all(len(line) < 90 for line in privacy)
    # what leaves to OpenAI is still said
    assert "OpenAI" in privacy[2] and "שמות בתי העסק" in privacy[2]


def test_the_two_main_buttons_are_wide_and_dark():
    assert '<label class="import-file-btn" for="importFile">בחירת קובץ</label>' in _TPL
    assert '<button type="button" class="import-commit" id="importCommit" disabled>ייבוא</button>' in _TPL
    rule = _CSS[_CSS.index(".import-file-btn, .import-commit {"):]
    rule = rule[:rule.index("}")]
    assert "width: 100%;" in rule and "var(--hero-bg-2)" in rule and "color: var(--hero-text);" in rule
    dark = _CSS[_CSS.index(':root[data-theme="dark"] .import-file-btn,'):]
    assert "background: var(--gradient-gold);" in dark[:dark.index("}")]
    # the shared button-height rule would flatten the padding
    shared = _CSS[_CSS.index(".project-save-cancel,"):]
    shared = shared[:shared.index("}")]
    assert "min-height: var(--btn-h-md);" in shared and "padding-block: 0;" in shared
    assert ".import-file-btn" not in shared


def test_the_head_of_the_review_is_in_order():
    review = _TPL[_TPL.index('id="importReview"'):_TPL.index('id="importList"')]
    order = [review.index(x) for x in ('class="import-restart" data-import-restart', 'id="importOwnerWrap"',
                                       'class="import-list-head"', 'id="importSummary"', 'id="importAll"', 'id="importNone"')]
    assert order == sorted(order)
    assert "btn-ghost" not in review, "no grey buttons in the head"
    assert review.count('class="import-link"') == 2
    assert "background: none;" in _rule(".import-restart, .import-link")
    assert "color: var(--color-text-muted);" in _rule(".import-restart")
    assert "color: var(--color-gold-text);" in _rule(".import-link")


def test_whose_card_is_one_row_with_a_picker():
    wrap = _TPL[_TPL.index('id="importOwnerWrap"'):_TPL.index('class="import-list-head"')]
    assert 'id="importOwnerToggle" role="radiogroup" aria-labelledby="importOwnerLabel"' in wrap
    assert '<select id="importOwner" hidden aria-hidden="true" tabindex="-1">' in wrap
    assert "display: flex;" in _rule(".import-owner") and "justify-content: space-between;" in _rule(".import-owner")
    # the import still sends what the select holds
    assert "if (owner) body.owner = owner.value;" in _JS


def test_tapping_a_name_chooses_whose_card():
    node = shutil.which("node")
    if not node:
        pytest.skip("node isn't installed")
    block = _JS_RAW[_JS_RAW.index("            const toggle = document.getElementById('importOwnerToggle');"):
                    _JS_RAW.index("            wrap.hidden = false;")]
    out = subprocess.run([node, "-e", """
        const made = [];
        let onClick;
        const fakeToggle = { appendChild(b) { made.push(b); }, querySelectorAll: () => made,
                         addEventListener(t, f) { onClick = f; } };
        const document = { getElementById: () => fakeToggle, createElement: () => {
            const b = { dataset: {}, attrs: {}, on: false, setAttribute(k, v) { this.attrs[k] = v; },
                        classList: { toggle(c, f) { b.on = f; } }, closest() { return b; } };
            return b; } };
        const select = { value: 'm1', options: [{ value: 'm1', textContent: 'A' }, { value: 'm2', textContent: 'B' },
                                                { value: 'shared', textContent: 'S' }] };
        """ + block + """
        const snap = () => made.map(b => [b.textContent, b.dataset.value, b.on, b.attrs['aria-checked'], b.attrs.role, b.type]);
        const got = { start: snap() };
        onClick({ target: made[2] }); got.shared = [select.value, snap().map(r => r[2])];
        onClick({ target: { closest: () => null } }); got.miss = select.value;
        console.log(JSON.stringify(got));"""], capture_output=True, text=True, timeout=20)
    assert out.returncode == 0, out.stderr
    assert json.loads(out.stdout) == {
        "start": [["A", "m1", True, "true", "radio", "button"], ["B", "m2", False, "false", "radio", "button"],
                  ["S", "shared", False, "false", "radio", "button"]],
        "shared": ["shared", [False, False, True]],
        "miss": "shared",
    }


def test_the_category_is_a_quiet_word_on_the_row():
    assert "sel.className = 'import-cat';" in _JS, "not a framed form field"
    rule = _rule(".import-cat")
    assert "border: 0;" in rule and "background-color: transparent;" in rule
    assert "field-sizing: content;" in rule, "the arrow sits beside the word"
    assert "polyline points='6 9 12 15 18 9'" in rule and "color: var(--color-text-muted);" in rule
    # a missing category is said in red on the word itself, there is no frame to colour
    assert "color: var(--color-expense);" in _rule(".import-row.needs-cat .import-cat")
    assert "align-items: center;" in _rule(".import-row")
