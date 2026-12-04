"""
Tests for empty states.

A new family lands on the month page straight from the dashboard and sees five
empty chart cards one after another, with no explanation: a screen that looks
broken. It happens once per family, and that once decides whether they stay.

Every other page already handles this state; the month page was the only one
forgotten. The last test here is the one that will catch the next page forgotten.
"""
from pathlib import Path

import pytest

from _address import month_page
from datetime import date

from backend.app import app
from backend import supabase_config as db
from tests.test_screen_month_api import client  # noqa: F401 (fixture)

pytestmark = pytest.mark.unit

_TPL = Path(__file__).resolve().parent.parent / "frontend/templates"
_MONTH_JS = (_TPL.parent / "static/js/month-view.js").read_text(encoding="utf-8")

_TX = {
    "id": "1", "type": "expense", "amount": 50, "date": "2026-09-01",
    "description": "x", "category_name": "מזון", "category_icon": "🍔",
    "user_id": None, "user_name": "משותף", "is_recurring": False,
    "project_id": None, "has_receipt": False, "recurring_parent_id": None,
    "workplace": None, "recurring_frequency": None, "project_name": None,
    "project_icon": None, "category_id": None, "project_category_id": None,
    "recurring_end_date": None,
}


def _render_month(transactions, is_current=True):
    """The month as `/api/screens/month` sends it (`_month_payload`) for a view
    with these transactions, and the fixed page as the server sends it."""
    from backend import app as app_module
    from tests.test_screen_month_api import _month
    view = _month(is_current=is_current, empty=not transactions)
    if transactions:
        view.update(month_transactions=transactions, income_sources=[], income_breakdown=[],
                    savings_breakdown=[], savings_home=[])
    with app.test_request_context("/month"):
        return app_module._month_payload(view)


def _page(client, query=""):
    return client.get("/month" + query).get_data(as_text=True)


def test_a_month_with_nothing_in_it_explains_itself(client):
    assert _render_month([])["empty"] is True
    html = _page(client)
    assert 'id="monthEmpty"' in html and "empty-state" in html
    # The words come from the address (the page is one file for every month,
    # `js/address.js`)
    assert 'data-sf-cal="empty"' in html
    assert month_page()["empty"] == "אין עדיין עסקאות החודש"
    assert "byId('monthEmpty').hidden = !view.empty;" in _MONTH_JS


def test_it_does_not_render_five_blank_charts():
    """This is what the user actually saw: five empty cards one after another. An
    empty month sends no cards, and the script builds none."""
    view = _render_month([])
    assert view["empty"] is True and view["charts"] is None and "expense" not in view
    assert "if (view.empty) { body.replaceChildren(); return; }" in _MONTH_JS


def test_a_past_month_offers_the_way_back(client):
    """'No transactions recorded in August' with no way back is a dead end."""
    html = _page(client, "?year=2026&month=8")
    assert "לחזור לחודש הנוכחי" in html and 'data-sf-cal="other"' in html
    words = month_page("year=2026&month=8", date(2026, 12, 4))
    assert words["empty"] == "לא נרשמו עסקאות באוגוסט 2026" and words["empty_sub"] == "other"


def test_a_month_with_data_is_untouched():
    """Control: the charts must come back as soon as there is something to show."""
    view = _render_month([_TX])

    assert view["empty"] is False and view["expense"]["chart"] is not None
    # "Expenses vs savings" was removed (30.9). A type with no transactions: one
    # row and not a card (Matan, 11.10): here there is only an expense, so income
    # and savings are rows.
    assert view["income"] is None and view["savings"] is None
    assert "if (!inc) return first('tplEmptyIncome');" in _MONTH_JS
    assert "if (!sav) return first('tplEmptySavings');" in _MONTH_JS


def test_every_page_that_can_be_empty_says_so():
    """This is the test that will catch the next page forgotten."""
    for page in ("index.html", "index_view.html", "month_view.html", "months_view.html",
                 "projects_view.html", "project_detail_view.html", "settings_view.html"):
        html = (_TPL / page).read_text(encoding="utf-8")
        # On projects the empty state is an invitation to start, with ideas
        # (Matan, 5.10)
        marker = "project-ideas-title" if page == "projects_view.html" else "empty-state"
        assert marker in html, f"{page} has no empty state"


