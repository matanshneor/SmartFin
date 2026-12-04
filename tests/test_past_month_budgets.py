"""A month that ended showed a budget as if it were still open.

Matan asked: "on the past months page, should 'set a budget for the category'
appear for each category? I don't think you set a budget for past months."

He was right, and the root beneath it is bigger than the link: **the budget is
stored as a global map by category** (families.settings.limits), with no month
and no history. Hence two separate faults on one page:

1. The link promised something that doesn't happen. Tapping from March opens
   settings and sets an amount that applies **from today on**; March won't
   change. The screen implies you are budgeting the month you are looking at.

2. And even when there already is a budget, a past month said "נשאר ₪500 מתוך
   ₪2,000". A month that ended has no "remaining": there is nothing to spend.
   The ₪2,000 is also today's budget, not necessarily what it was then.

The tests here build the real payload the month page is filled from and check
the words it carries, not the code that is supposed to produce it.
"""

from pathlib import Path

import pytest

from backend.app import app
from backend import supabase_config as db

pytestmark = pytest.mark.unit

_CAT = "cat-groceries"


# The template reads item.name/icon and filters to total > 0.
def _row(spent):
    return {"category_id": _CAT, "name": "מכולת", "icon": "🛒",
            "total": spent, "pct": 40, "is_project": False}


def _breakdown(spent, budget=2000):
    """A real breakdown row, through the same function production runs."""
    settings = {"limits": {_CAT: {"amount": budget, "alert": True}}}
    return db.apply_budgets([_row(spent)], settings)


def _render(breakdown, is_current):
    """The month as `/api/screens/month` sends it (`_month_payload`): the same
    view the server gathers, with this expense breakdown."""
    from backend import app as app_module
    from tests.test_screen_month_api import _month
    view = _month(is_current=is_current)
    view.update(expense_breakdown=breakdown, is_current=is_current, is_future=False)
    with app.test_request_context("/month"):
        return app_module._month_payload(view)


_JS = (Path(__file__).resolve().parent.parent / "frontend/static/js/month-view.js").read_text(encoding="utf-8")
_PAGE = (Path(__file__).resolve().parent.parent / "frontend/templates/month_view.html").read_text(encoding="utf-8")


# ─── The link ────────────────────────────────────────────────────────────────

def test_a_closed_month_does_not_offer_to_budget_it():
    """Matan's question."""
    rows = [_row(1240)]

    view = _render(rows, is_current=False)
    assert view["expense"]["budgets"] is None
    # No budgets to send: the page removes the button
    assert "if (e.budgets) title.after(json('sf-budgets', e.budgets));\n    else card.querySelector('#budgetsOpen').remove();" in _JS
    assert "קביעת תקציב לקטגוריה" not in _PAGE


def test_the_current_month_still_offers_it():
    """This is the moment a person realises they need a budget: they see ₪1,240 on
    groceries. Removing it from the current month would bury the central feature
    back behind four screens."""
    rows = [_row(1240)]

    # one button at the top of the card (Matan, 30.9), not a link after each row
    view = _render(rows, is_current=True)
    assert [c["category_id"] for c in view["expense"]["budgets"]] == [_CAT]
    assert 'id="budgetsOpen"' in _PAGE


# ─── The wording ─────────────────────────────────────────────────────────────

def _budget_text(view):
    """Only the budget row's sentence, as the page writes it into
    `.cat-budget-text`."""
    rows = [i for i in view["expense"]["items"] if i.get("budget")]
    assert rows, "the budget row wasn't sent at all"
    return " ".join(rows[0]["budget"]["text"].split())


def test_a_closed_month_does_not_say_what_is_left_to_spend():
    """The heart. "נשאר ₪500" on March is a sentence about today, stuck onto the
    past."""
    text = _budget_text(_render(_breakdown(spent=1500), is_current=False))

    assert "נשאר" not in text, f"still present tense: {text}"
    assert text == "₪1,500 מתוך תקציב של ₪2,000"


def test_the_current_month_still_says_what_is_left():
    html = _render(_breakdown(spent=1500), is_current=True)

    assert _budget_text(html) == "נשאר ₪500 מתוך ₪2,000"


def test_an_overrun_reads_the_same_either_way():
    """"חריגה של ₪300" is true in both tenses, and there is no reason to word it
    twice."""
    over_now = _render(_breakdown(spent=2300), is_current=True)
    over_then = _render(_breakdown(spent=2300), is_current=False)

    for html in (over_now, over_then):
        assert _budget_text(html) == "₪300 מעל התקציב של ₪2,000"


def test_a_closed_month_shows_the_sentence_without_a_bar():
    """Matan (13.10): "the line isn't useful and isn't informative": only the
    sentence. In a month that ended the sentence still says how much went out
    against the budget, so you can look back."""
    view = _render(_breakdown(spent=1500), is_current=False)
    tpl = _PAGE[_PAGE.index('<div class="cat-budget">'):]
    tpl = tpl[:tpl.index("</div>")]
    assert "cat-budget-track" not in tpl and "cat-budget-fill" not in tpl
    assert _budget_text(view) == "₪1,500 מתוך תקציב של ₪2,000"


def test_the_number_shown_is_what_was_actually_spent():
    """budget_left is what remains, not what went out. Using it in the new wording
    would turn "הוצאת ₪1,500" into "הוצאת ₪500"."""
    text = _budget_text(_render(_breakdown(spent=1500, budget=2000), is_current=False))

    assert "₪1,500 מתוך" in text
    assert "₪500 מתוך" not in text
