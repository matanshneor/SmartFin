"""Settings, "recurring transactions and installments" (Matan, 7.12): no grey
boxes; each list's monthly total beside its heading; bare icons; an installment
purchase in two lines; the parts are "עסקאות קבועות" and "עסקאות בתשלומים"."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parents[1]
_VIEW = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")


def _fill():
    start = _JS.index("function fillRecurring(rec) {")
    return _JS[start:_JS.index("\nfunction fillAccount", start)]


def test_the_three_boxes_above_the_list_are_gone():
    for gone in ("recurringSummary", "tplRecurringSum", "recurring-sum"):
        assert gone not in _VIEW and gone not in _JS and gone not in _CSS, gone


def test_each_total_sits_beside_its_own_heading():
    """The group's heading carries it; the installments have no groups, so there
    the part's heading does, and a part with groups shows none of its own."""
    fill = _fill()
    assert "if (sum) el.append(make('span', 'recurring-title-sum', sum));" in fill
    assert "s.part.title, s.title ? null : s.sum));" in fill
    assert "heading('p', 'recurring-group-title', s.title, s.sum)" in fill
    rule = _CSS[_CSS.index(".recurring-part-title, .recurring-group-title {"):]
    assert "justify-content: space-between" in rule[:rule.index("}")]


def test_the_icon_stands_bare_in_settings_only():
    assert "#recurringList .recurring-icon { width: auto; min-width: 26px; height: auto; background: none; }" in _CSS
    base = _CSS[_CSS.index("\n.recurring-icon {"):]
    assert "background: var(--color-input)" in base[:base.index("}")], "the month page keeps its tile"


def test_an_installment_purchase_is_two_lines():
    """Progress and what is left; then the next charge and the last month. A
    plain recurring row keeps its one line."""
    start = _JS.index("function recurringRow(r) {")
    row = _JS[start:_JS.index("\n}\n", start)]
    assert "p.append(make('span', 'installment-tag', r.installment.tag), r.left ? ' · ' + r.left : '');" in row
    assert "const when = (r.next || '') + r.installment.until;" in row
    assert "when.replace(/^ · /, '')" in row, "with no next charge the line must not open with a dot"
    assert "} else if (r.next) lines.push(make('p', 'recurring-next', r.next));" in row
