""""-₪0" in red on the home page.

The home page computed "left in the account" in a function that doesn't round
(`get_monthly_summary`), and the month page in one that does
(`summary_from_rows`). Floating-point fractions aren't exact: 513.92 minus 44.15 +
332.22 + 54.86 + 82.69 comes out as `-1.1e-13` and not 0. The template saw
"negative", coloured it red, and showed it rounded: "-₪0".

And in the same template, a real deficit of 40 agorot showed "-₪0" in red: the
colour says "deficit", the number says zero.
"""
import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app
from tests._fake_db import FakeSupabase

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME  = "22222222-2222-2222-2222-222222222222"


def _rows(income, *expenses):
    rows = [{"id": "i", "family_id": _FAM, "type": "income", "amount": income,
             "date": "2026-09-05", "project_id": None}]
    rows += [{"id": f"e{n}", "family_id": _FAM, "type": "expense", "amount": a,
              "date": "2026-09-06", "project_id": None} for n, a in enumerate(expenses)]
    return rows


def test_the_dashboard_summary_is_rounded_like_the_month_page(monkeypatch):
    monkeypatch.setattr(db, "get_client",
                        lambda: FakeSupabase(transactions=_rows(513.92, 44.15, 332.22, 54.86, 82.69)))

    summary = db.get_monthly_summary(_FAM, 2026, 9)

    assert summary["remaining"] == 0.0, summary["remaining"]


@pytest.fixture
def hero(monkeypatch):
    """The home page's balance, as `/api/screens/home` sends it, for a month
    with this income and these expenses. Through the path without
    `get_home_page` (conftest makes it unavailable): the month summed in
    `get_monthly_summary`, as of today."""
    import datetime
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "materialize_recurring", lambda fid: (0, True))
    monkeypatch.setattr(db, "get_family", lambda *a, **k: {"id": _FAM})
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime.datetime(2026, 9, 15, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: datetime.date(2026, 9, 15))
    for fn, val in (("get_family_settings", dict(db.DEFAULT_FAMILY_SETTINGS)),
                    ("get_categories", [{"id": "c", "name": "x", "type": "expense"}]),
                    ("get_family_members", []), ("family_has_no_transactions", False),
                    ("get_recent_transactions", []), ("week_spending", None)):
        monkeypatch.setattr(db, fn, lambda *a, _v=val, **k: _v)

    def render(income, expense):
        monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(transactions=_rows(income, expense)))
        with app.test_client() as c:
            with c.session_transaction() as sess:
                sess["user_id"] = _ME
                sess["family_id"] = _FAM
            r = c.get("/api/screens/home")
            assert r.status_code == 200, r.get_data(as_text=True)
        return r.get_json()["balance"]
    return render


def test_a_deficit_under_half_a_shekel_is_not_shown_as_minus_zero(hero):
    b = hero(1000.00, 1000.40)

    assert not b["deficit"], "a deficit colour on ₪0"
    assert b["amount"] == "₪0"


def test_a_real_deficit_is_still_red(hero):
    """Control."""
    b = hero(1000.00, 1001.20)

    assert b["deficit"]
    assert b["amount"] == "-₪1"


def test_a_month_with_no_income_is_not_shown_as_a_deficit(hero):
    """Almost every new user enters an expense before a salary, and their first
    screen was `-₪120` in red. (Moved here from test_ux_polish, which checked the
    source.)"""
    b = hero(0.0, 120.0)

    assert not b["deficit"]
    assert "-₪" not in b["amount"] and b["amount"] == "₪120"


# ─── The big number in whole shekels (Matan, 30.9) ─────────────────────────

@pytest.mark.parametrize("income,expense,shown,countup", [
    (34567.89, 33086.52, "₪1,481", 1481),    # 1,481.37
    (1000.00, 498.50, "₪502", 502),          # 501.50 → 502
    (1000.00, 1001.60, "-₪2", 2),            # a deficit of 1.60
], ids=["rounds-down", "half-rounds-up", "deficit"])
def test_the_big_balance_has_no_agorot(hero, income, expense, shown, countup):
    b = hero(income, expense)

    assert b["amount"] == shown
    assert "." not in b["amount"], "agorot in the big number"
    assert b["countup"] == countup


