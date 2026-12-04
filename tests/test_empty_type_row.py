"""A type with no transactions on the month page: one row, not an empty card
(Matan, 11.10).

"No savings set aside this month" sat in a whole card half a screen tall. The
tile above already says ₪0, so all that is left for the card to do is confirm it
isn't a bug, and a row does that. "+ add" on the row opens the add sheet on its
type.
"""
from pathlib import Path

import pytest

from tests._screens import month_payload

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent


def _tx(type_):
    return {"id": type_, "type": type_, "amount": 50, "date": "2026-09-01", "description": "x",
            "category_name": "c", "category_icon": "🍔", "user_id": None, "user_name": "",
            "is_recurring": False, "project_id": None, "has_receipt": False,
            "recurring_parent_id": None, "workplace": None, "recurring_frequency": None,
            "project_name": None, "project_icon": None, "category_id": None,
            "project_category_id": None, "recurring_end_date": None}


def _render(transactions, income_sources=(), savings_home=(), income_breakdown=(), savings_breakdown=()):
    """The month as `/api/screens/month` sends it, with these transactions."""
    return month_payload(
        summary={"income": 0, "expense": 0, "savings": 0, "balance": 0, "remaining": 0, "expense_pct": 0},
        expense_breakdown=[], income_breakdown=list(income_breakdown),
        savings_breakdown=list(savings_breakdown), income_sources=list(income_sources),
        savings_home=list(savings_home), member_breakdowns=[], fixed_split=None,
        project_month={"transactions": [], "expense": 0, "income": 0, "savings": 0, "projects": []},
        month_transactions=transactions)


_PAGE = (_ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")


def _row(name):
    """The row the page puts in place of an empty card (`<template id="tpl…">`)."""
    start = _PAGE.index(f'<template id="{name}">')
    return _PAGE[start:_PAGE.index("</template>", start)]


def test_no_savings_is_one_row_with_add():
    assert _render([_tx("expense")])["savings"] is None
    assert "if (!sav) return first('tplEmptySavings');" in _JS
    row = _row("tplEmptySavings")
    # A line icon, not 💰 (design pass, 11.11)
    assert '<div class="empty-row" id="savings-breakdown">' in row
    assert "ui_icon('coins')" in row and "אין חיסכון החודש" in row
    assert 'data-add-type="savings"' in row and "+ הוספה" in row
    assert "אין הפרשות לחיסכון החודש" not in row     # not the old empty card


def test_no_income_is_one_row_with_add():
    assert _render([_tx("expense")])["income"] is None
    assert "if (!inc) return first('tplEmptyIncome');" in _JS
    row = _row("tplEmptyIncome")
    assert '<div class="empty-row" id="income-breakdown">' in row
    assert "ui_icon('wallet')" in row and "אין הכנסות החודש" in row and 'data-add-type="income"' in row


def test_a_type_with_data_keeps_its_card():
    src = {"label": "משכורת", "icon": "💼", "color": "#000", "pct": 100, "total": 9000, "transactions": []}
    sav = {"name": "קרן", "icon": "🏦", "color": "#000", "share": 100, "total": 500}
    view = _render([_tx("income"), _tx("savings")], income_sources=[src], savings_home=[sav])
    assert view["income"] is not None and view["savings"] is not None
    assert '<section class="chart-card" id="income-breakdown">' in _PAGE
    assert '<section class="chart-card" id="savings-breakdown">' in _PAGE


def test_project_only_savings_still_get_the_card():
    """Savings that are all in a project: the card shows the project row, so it stays."""
    proj = {"name": "טיול", "icon": "✈️", "total": 800, "is_project": True, "project_id": "p"}
    view = _render([_tx("expense")], savings_breakdown=[proj])
    assert view["savings"] is not None and [p["name"] for p in view["savings"]["projects"]] == ["טיול"]


def test_expenses_keep_their_card_even_when_empty():
    """The expense card holds "set budgets" and the category list: it isn't
    replaced with a row."""
    view = _render([_tx("income")])
    assert view["expense"] is not None
    assert "function expenseCard(e) {\n    const card = first('tplExpenseCard');" in _JS
    card = _row("tplExpenseCard")
    assert '<section class="chart-card" id="expense-breakdown">' in card
    assert 'data-add-type="expense"' not in card


def test_add_opens_the_window_on_that_type():
    js = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert "const preset = typeof presetType === 'string' ? presetType : null;" in js
    assert "const type = preset ? preset" in js
    assert "if (btn) openAddModal(btn.dataset.addType);" in js
