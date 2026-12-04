""""September closed" on the home page (Matan, 13.10).

"This should appear on the first day of the new month, and can be dismissed with
an X, but the day after it disappears by itself."
"""
from datetime import date
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME  = "22222222-2222-2222-2222-222222222222"
_CATS = [{"id": "food", "name": "סופר", "icon": "🛒", "type": "expense"},
         {"id": "fuel", "name": "דלק", "icon": "⛽", "type": "expense"},
         {"id": "sal", "name": "משכורת", "icon": "💼", "type": "income"}]


def _row(amount, type_, cat, project=None):
    return {"amount": amount, "type": type_, "category_id": cat, "project_id": project,
            "categories": None}


_SEPT = [_row(18400, "income", "sal"), _row(3180, "expense", "food"), _row(900, "expense", "fuel"),
         _row(1500, "savings", None),
         # project: not counted, as in every monthly summary
         _row(9999, "expense", "food", project="p1")]


@pytest.fixture
def recap_for(monkeypatch):
    asked = []
    monkeypatch.setattr(db, "month_recap", db._real_month_recap)

    def run(today, sept=_SEPT, aug_expense=5320.0):
        monkeypatch.setattr(db, "fetch_month_rows",
                            lambda fid, y, m: (asked.append((y, m)) or list(sept)))
        monkeypatch.setattr(db, "get_monthly_summary",
                            lambda fid, y, m: (asked.append((y, m)) or dict(db._empty_summary(), expense=aug_expense)))
        return db.month_recap(_FAM, today, _CATS)
    run.asked = asked
    return run


def test_only_on_the_first_of_the_month(recap_for):
    assert recap_for(date(2026, 10, 2)) is None
    assert recap_for(date(2026, 10, 31)) is None
    assert recap_for.asked == [], "on the other days there isn't even a query"
    assert recap_for(date(2026, 10, 1)) is not None


def test_the_figures(recap_for):
    r = recap_for(date(2026, 10, 1))

    assert (r["year"], r["month"]) == (2026, 9)
    assert recap_for.asked == [(2026, 9), (2026, 8)]
    assert (r["income"], r["expense"], r["balance"], r["savings"]) == (18400, 4080, 14320, 1500)
    # 4,080 − 5,320: you spent less
    assert r["diff"] == -1240
    assert r["top"]["name"] == "סופר" and r["top"]["total"] == 3180


def test_january_looks_back_at_december(recap_for):
    r = recap_for(date(2027, 1, 1))

    assert (r["year"], r["month"]) == (2026, 12)
    assert recap_for.asked[-1] == (2026, 11)


def test_no_comparison_with_an_empty_month(recap_for):
    assert recap_for(date(2026, 10, 1), aug_expense=0.0)["diff"] is None


def test_nothing_to_close_when_last_month_was_empty(recap_for):
    assert recap_for(date(2026, 10, 1), sept=[_row(500, "expense", "food", project="p1")]) is None


@pytest.fixture
def home(monkeypatch):
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "materialize_recurring", lambda fid: (0, True))
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    payload = {"family": {"id": _FAM}, "settings": dict(db.DEFAULT_FAMILY_SETTINGS),
               "members": [{"id": _ME, "name": "מתן"}], "categories": _CATS, "rows": [],
               "summary": db.summary_from_rows([]), "recent": [], "week": None, "is_new": False}
    monkeypatch.setattr(db, "fetch_home_page", lambda *a, **k: payload)

    def render(recap):
        """The home page as `/api/screens/home` sends it."""
        monkeypatch.setattr(db, "month_recap", lambda *a, **k: recap)
        with app.test_client() as c:
            with c.session_transaction() as sess:
                sess["user_id"] = _ME
                sess["family_id"] = _FAM
            r = c.get("/api/screens/home")
            assert r.status_code == 200, r.get_data(as_text=True)
            return r.get_json()
    return render


_ROOT = Path(__file__).resolve().parent.parent
_PAGE = (_ROOT / "frontend/templates/index_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/home.js").read_text(encoding="utf-8")


def _template(name):
    part = _PAGE[_PAGE.index(f'<template id="{name}">'):]
    return part[:part.index("</template>")]


_RECAP = {"year": 2026, "month": 9, "income": 18400.0, "expense": 14950.0, "balance": 3450.0,
          "savings": 1500.0, "diff": -1240.0, "top": {"name": "סופר", "icon": "🛒", "total": 3180.0}}


def test_the_card_on_the_home_page(home):
    """Matan (1.11): income · expenses · savings, and the two rows: "that's it"."""
    import re
    r = home(_RECAP)["recap"]

    assert r["title"] == "ספטמבר נסגר"
    card = _template("tplRecap")
    labels = re.findall(r'recap-fig-label">([^<]+)<', card)
    assert labels == ["הכנסות", "הוצאות", "חיסכון"]
    assert (r["income"], r["expense"], r["savings"]) == ("₪18,400", "₪14,950", "₪1,500")
    assert "₪3,450" not in str(r)                                 # without "נשאר"
    assert r["diff"] == {"amount": "₪1,240 פחות", "before": "מאוגוסט", "good": True}
    assert 'הוצאתם <span data-slot="amount"></span>' in _template("tplRecapDiff")
    assert r["top"] == {"icon": "🛒", "name": "סופר", "total": " — ₪3,180"}
    assert 'הכי הרבה הלך על <b data-slot="name"></b>' in _template("tplRecapTop")
    assert "חסכתם" not in card and "חסכתם" not in str(r)       # already in the tiles
    assert "recap-link" not in card and "/month?" not in card    # without a link


def test_x_hides_it_on_this_phone(home):
    """The same mechanism as the notifications (core.js): a key by the month that closed."""
    assert home(_RECAP)["recap"]["key"] == "recap|2026-9"
    assert "wrap.dataset.alertKey = r.key;" in _JS
    card = _template("tplRecap")
    assert '<div class="alert-wrap recap-wrap">' in card
    assert 'class="alert-dismiss recap-close"' in card


def test_a_month_that_ended_in_the_red(home):
    """Without "נשאר" there is no deficit to show: only the numbers, and "יותר" in red."""
    r = home(dict(_RECAP, balance=-600.0, diff=800.0, savings=0.0))["recap"]

    assert "-₪600" not in str(r) and "recap-fig bad" not in _template("tplRecap")
    assert r["diff"] == {"amount": "₪800 יותר", "before": "מאוגוסט", "good": False}
    assert "cls = r.diff.good ? 'good' : 'bad';" in _JS
    assert "חסכתם" not in str(r)


def test_no_card_on_other_days(home):
    assert home(None)["recap"] is None
    assert "if (view.recap) out.push(recapCard(view.recap));" in _JS


