"""The month's page, design pass of 7.12.2026 (Matan).

· "עוד צפוי החודש" sat first and pushed the expense chart below the fold: it
  now comes right under the expenses. An empty month has no sections, so there
  it keeps its place above.
· "ייבוא מהאשראי" and "ייצוא לאקסל" were two buttons in a row of their own
  above the list, for something rarely used: quiet text links beside the
  heading, like "קביעת תקציבים".
"""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_VIEW = (_ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")
_FILL = _JS[_JS.index("function fill(view) {"):_JS.index("// ── Asking ──")]


def test_what_is_still_to_come_sits_right_under_the_expenses():
    order = [_FILL.index(part) for part in (
        "expenseCard(view.expense)", "if (view.ahead) parts.push(aheadCard(view.ahead));",
        "incomeCard(view.income)", "savingsCard(view.savings)")]
    assert order == sorted(order)


def test_it_is_not_drawn_twice():
    """Above the sections only in an empty month, which has no sections."""
    assert "view.ahead && view.empty ? [aheadCard(view.ahead)] : []" in _FILL
    assert _FILL.count("aheadCard(view.ahead)") == 2
    # The empty month returns before the sections are built
    assert _FILL.index("if (view.empty) { body.replaceChildren(); return; }") < _FILL.index("const parts =")


def test_import_and_export_are_quiet_links_beside_the_heading():
    card = _VIEW[_VIEW.index('<template id="tplAllCard">'):_VIEW.index('<template id="tplTxScreen">')]
    links = re.findall(r'<a class="([^"]*)"[^>]*>([^<]*)</a>', card)
    assert [text for _, text in links] == ["ייבוא מהאשראי", "ייצוא לאקסל"]
    for classes, _ in links:
        assert classes.split() == ["title-link", "export-link"]
