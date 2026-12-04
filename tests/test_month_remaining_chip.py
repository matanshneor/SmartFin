""""מאזן חודשי" (formerly "נשאר בעו״ש") on the month page: no red while there is
no income yet, and no "-₪0".

The home page already knew: a month with no income isn't a deficit, because there
is nothing to subtract from yet. The month page, in exactly the same state, showed
"₪-800" in red. And without JS (or before the count-up animation ran) the minus
stood after the ₪.
"""
import pytest

from tests.test_project_only_month import month_page, _row  # noqa: F401 (fixture)

pytestmark = pytest.mark.unit


def _chip(view):
    """The balance's box: its colour and what it says."""
    return view["hero"]["net"]


def _expense(amount, kind="expense"):
    row = _row(f"{kind}-{amount}", project=False)
    return {**row, "id": f"{kind}-{amount}", "amount": float(amount), "type": kind}


def test_spending_before_any_income_is_not_a_deficit(month_page):
    chip = _chip(month_page([_expense(800)]))

    assert chip["kind"] != "deficit", "red deficit before any income came in"
    assert "-" not in chip["text"]


def test_a_real_deficit_is_red_with_the_minus_before_the_shekel(month_page):
    """Control, and in the same touch: -₪300 and not ₪-300."""
    chip = _chip(month_page([_expense(500, "income"), _expense(800)]))

    assert chip["kind"] == "deficit"
    assert chip["text"] == "-₪300"


def test_forty_agorot_short_is_not_minus_zero(month_page):
    chip = _chip(month_page([_expense(500, "income"), _expense(500.40)]))

    assert chip["kind"] != "deficit" and chip["text"] == "₪0"


