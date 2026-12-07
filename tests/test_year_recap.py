""""2026 שלכם": the year recap (Matan, 1.11): opens on tap, only whoever taps
sees it; it has projects; and without a complete previous year, no comparison."""
import datetime
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app
from tests._screens import screen_source

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parent.parent
_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"
_n = 0


def _r(date, typ, amount, cat=None, project=None, owner=None, user=None):
    global _n
    _n += 1
    names = {"food": ("סופר", "🛒"), "rent": ("דירה", "🏠"), "fun": ("בילויים", "🥂")}
    return {"id": f"r{_n}", "date": date, "type": typ, "amount": amount, "category_id": cat,
            "project_id": project, "user_id": user,
            "profiles": {"name": {"u1": "מתן שניאור", "u2": "אור לוי"}[user]} if user else None,
            "categories": {"name": names[cat][0], "icon": names[cat][1]} if cat else None,
            "projects": {"owner_id": owner, "name": "חופשה", "icon": "🏖️"} if project else None}


def _recap(monkeypatch, rows, year=2026, today=datetime.date(2027, 1, 5), **kw):
    monkeypatch.setattr(db, "get_client", lambda: object())
    monkeypatch.setattr(db, "_fetch_all", lambda make: rows)
    return db.year_recap(_FAM, _ME, year, today, **kw)


def test_the_year_in_numbers(monkeypatch):
    rows = [_r("2026-03-01", "income", 10000), _r("2026-03-05", "expense", 2000, "food"),
            _r("2026-03-06", "savings", 1000),
            _r("2026-08-01", "income", 10000), _r("2026-08-05", "expense", 7000, "rent"),
            _r("2026-08-09", "expense", 3000, None, "p1")]
    d = _recap(monkeypatch, rows)
    assert (d["income"], d["expense"], d["savings"]) == (20000, 9000, 1000)   # without the project
    assert d["savings_rate"] == 5 and d["count"] == 6
    assert d["best"] == 3 and d["costliest"] == 8
    assert [c["name"] for c in d["top"]] == ["דירה", "סופר"]
    assert d["projects"] == [{"name": "חופשה", "icon": "🏖️", "spent": 3000.0, "saved": 0.0, "total": 3000.0}]


def test_no_comparison_without_a_full_previous_year(monkeypatch):
    rows = [_r("2025-06-01", "expense", 900, "food"), _r("2026-06-01", "expense", 1000, "food")]
    assert _recap(monkeypatch, rows)["compare"] is None


def test_comparison_with_a_full_previous_year(monkeypatch):
    rows = [_r("2025-01-03", "expense", 1000, "food"), _r("2025-05-03", "expense", 1000, "fun"),
            _r("2026-01-03", "expense", 1500, "food"), _r("2026-05-03", "expense", 500, "fun")]
    k = _recap(monkeypatch, rows)["compare"]
    assert k["year"] == 2025 and k["expense_diff"] == 0
    assert k["up"]["name"] == "סופר" and k["up"]["pct"] == 50
    assert k["down"]["name"] == "בילויים" and k["down"]["pct"] == -50


def test_someone_elses_private_project_is_left_out(monkeypatch):
    rows = [_r("2026-04-01", "expense", 800, None, "p9", owner="someone-else")]
    d = _recap(monkeypatch, rows)
    assert d["projects"] == [] and d["count"] == 0


@pytest.mark.parametrize("today,year", [
    (datetime.date(2027, 1, 1), 2026), (datetime.date(2027, 1, 15), 2026),
    (datetime.date(2026, 12, 31), None), (datetime.date(2026, 12, 20), None),
    (datetime.date(2027, 1, 16), None),
])
def test_when_the_home_card_shows(today, year):
    assert db.year_recap_due(today) == year


def test_the_api_returns_only_for_the_one_who_asks(monkeypatch):
    calls = []
    monkeypatch.setattr(app_module.clock, "today", lambda: datetime.date(2027, 1, 5))
    monkeypatch.setattr(app_module, "family_settings", lambda: {"owner_attribution": {}})
    monkeypatch.setattr(app_module.db, "year_recap",
                        lambda fam, viewer, year, today, **kw: calls.append((fam, viewer, year)) or {"year": year})
    app.config["TESTING"] = True
    with app.test_client() as c:
        with c.session_transaction() as s:
            s["user_id"], s["family_id"] = _ME, _FAM
        assert c.get("/api/year-recap").get_json() == {"year": 2026}
        assert c.get("/api/year-recap?year=2030").status_code == 422
    assert calls == [(_FAM, _ME, 2026)]


def test_the_closed_screen_does_not_block_the_page():
    """display: flex beat hidden: the closed, transparent screen blocked every tap."""
    css = (ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert ".yr-overlay[hidden] { display: none; }" in css


# ─── "2026 עד עכשיו": a check during the year (Matan, 1.11: option B) ────────

def test_during_the_year_it_is_up_to_today_against_the_same_period(monkeypatch):
    rows = [_r("2025-01-05", "expense", 1000, "food"), _r("2025-12-01", "expense", 9000, "food"),
            _r("2026-01-05", "expense", 1200, "food"), _r("2026-07-20", "expense", 300, "fun")]
    d = _recap(monkeypatch, rows, today=datetime.date(2026, 7, 10))
    assert d["partial"] is True and d["through"] == 7
    assert d["expense"] == 1200                         # 20.7 hasn't arrived yet
    assert d["compare"]["expense_diff"] == 200          # against January–10.7 of 2025, not against all of 2025


def test_at_the_end_of_the_year_it_is_the_full_summary(monkeypatch):
    d = _recap(monkeypatch, [_r("2026-12-24", "expense", 100, "food")])
    assert d["partial"] is False and d["through"] == 12 and d["expense"] == 100


@pytest.mark.parametrize("today,partial", [
    (datetime.date(2026, 7, 10), True), (datetime.date(2026, 12, 31), True),
    (datetime.date(2027, 1, 1), False),
])
def test_when_it_is_a_checkpoint(today, partial):
    assert db.year_recap_partial(2026, today) is partial


def test_no_emoji_and_not_at_the_top():
    html = screen_source("months")
    assert '"title": f"{recap_year} עד עכשיו" if partial else f"סיכום {recap_year}"' in html and "🎉" not in html
    assert html.index("data-year-recap") > html.index("{% block content %}")   # not in the hero
    assert "🎉" not in (ROOT / "frontend/templates/index.html").read_text(encoding="utf-8")
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert not any(e in js for e in ("🏆", "💸", "💪", "👏", "📈", "📉", "🐷"))


# ─── A summary in short cards (Matan, 29.11) ─────────────────────────────────

def test_the_balance_is_income_minus_expenses_minus_savings(monkeypatch):
    """The same balance as the home page and the comparison table. March has
    more left before savings, but April has more left after them."""
    rows = [_r("2026-03-01", "income", 10000), _r("2026-03-05", "expense", 2000, "food"),
            _r("2026-03-06", "savings", 5000),
            _r("2026-04-01", "income", 9000), _r("2026-04-05", "expense", 3000, "food")]
    d = _recap(monkeypatch, rows)
    assert d["remaining"] == 9000                      # 19,000 − 5,000 − 5,000
    assert d["best"] == 4 and d["peaks"]["balance"] == {"month": 4, "amount": 6000}
    assert d["months"][2]["remaining"] == 3000


def test_an_average_month_is_over_the_months_with_data(monkeypatch):
    rows = [_r("2026-07-01", "income", 9000), _r("2026-07-05", "expense", 4000, "food"),
            _r("2026-08-01", "income", 7000), _r("2026-08-05", "expense", 2000, "food"),
            _r("2026-08-06", "savings", 1000)]
    d = _recap(monkeypatch, rows)
    assert d["active_months"] == 2                     # not 12: the family started in July
    assert d["averages"] == {"income": 8000, "expense": 3000, "savings": 500}
    assert _recap(monkeypatch, [])["averages"] is None


def test_the_records_say_which_month_and_how_much(monkeypatch):
    rows = [_r("2026-03-01", "income", 10000), _r("2026-03-05", "expense", 2000, "food"),
            _r("2026-03-06", "savings", 1000),
            _r("2026-08-01", "income", 12000), _r("2026-08-05", "expense", 7000, "rent"),
            _r("2026-08-07", "expense", 500, "food"), _r("2026-08-08", "savings", 3000),
            _r("2026-08-09", "expense", 9000, None, "p1")]   # a project isn't a household expense
    p = _recap(monkeypatch, rows)["peaks"]
    assert p == {"income": {"month": 8, "amount": 12000}, "expense": {"month": 8, "amount": 7500},
                 "savings": {"month": 8, "amount": 3000}, "balance": {"month": 3, "amount": 7000}}


def test_the_same_amount_every_month_has_no_record_month(monkeypatch):
    rows = [_r("2026-03-06", "savings", 2000), _r("2026-04-06", "savings", 2000)]
    assert _recap(monkeypatch, rows)["peaks"]["savings"] is None


def test_the_screen_is_cards_and_not_a_month_chart():
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    html = (ROOT / "frontend/templates/_year_recap.html").read_text(encoding="utf-8")
    assert 'id="yrFigs"' in html and "kpi-chips-three" in html      # three equal numbers in the hero
    for title in ("בממוצע לחודש", "על מה הוצאתם הכי הרבה", "שיאי השנה", "הפרויקטים של השנה"):
        assert title in js
    assert "yr-bars" not in js and "מהכנסות" not in js              # no bars, no "saved 105% of income"
    # every record names its kind, and the balance is explained once
    assert "KINDS = { inc: 'הכנסות', exp: 'הוצאות', sav: 'חיסכון', bal: 'מאזן' }" in js
    assert js.count("מאזן הוא מה שנשאר מההכנסות אחרי ההוצאות והחיסכון") == 1
    assert "הכי גדולה" not in js                                    # no "biggest single expense" (Matan, 29.11)
    assert "מי הכניס ומי הוציא" in js


# ─── Who brought in and who spent (Matan, 29.11) ─────────────────────────────

_PEOPLE = [_r("2026-03-01", "income", 12000, user="u1"), _r("2026-03-02", "income", 8000, user="u2"),
           _r("2026-03-05", "expense", 1000, "food", user="u1"), _r("2026-03-06", "expense", 2500, "food", user="u2"),
           _r("2026-03-07", "expense", 500, "rent"),                       # no owner: shared
           _r("2026-03-08", "expense", 9000, None, "p1", user="u1")]       # a project isn't the household's


def test_who_brought_in_and_who_spent(monkeypatch):
    m = _recap(monkeypatch, _PEOPLE, attribution={"income": True, "expense": True})["members"]
    assert [(p["name"], p["total"], p["share"]) for p in m["income"]] == [("מתן", 12000, 60), ("אור", 8000, 40)]
    assert [(p["name"], p["total"], p["share"]) for p in m["expense"]] == [
        ("אור", 2500, 62), ("מתן", 1000, 25), ("משותפת", 500, 12)]


def test_only_the_types_the_family_shows_whose_for(monkeypatch):
    assert _recap(monkeypatch, _PEOPLE)["members"] is None
    m = _recap(monkeypatch, _PEOPLE, attribution={"income": False, "expense": True})["members"]
    assert list(m) == ["expense"]


def test_one_name_alone_is_not_a_comparison(monkeypatch):
    rows = [_r("2026-03-01", "income", 12000, user="u1"), _r("2026-04-01", "income", 12000, user="u1")]
    assert _recap(monkeypatch, rows, attribution={"income": True, "expense": True})["members"] is None


def test_the_api_sends_each_persons_colour_and_not_their_id(monkeypatch):
    monkeypatch.setattr(app_module.clock, "today", lambda: datetime.date(2027, 1, 5))
    monkeypatch.setattr(app_module, "family_settings", lambda: {"owner_attribution": {"expense": True}})
    monkeypatch.setattr(app_module.db, "get_family_members", lambda fid: [{"id": "u1"}, {"id": "u2"}])
    monkeypatch.setattr(app_module, "_member_colors", lambda fid: {"u1": 0, "u2": 1})
    asked = {}

    def fake(fam, viewer, year, today, attribution=None):
        asked.update(attribution)
        return {"members": {"expense": [{"user_id": "u2", "name": "אור", "total": 5, "share": 100},
                                        {"user_id": None, "name": "משותפת", "total": 0, "share": 0}]}}
    monkeypatch.setattr(app_module.db, "year_recap", fake)
    app.config["TESTING"] = True
    with app.test_client() as c:
        with c.session_transaction() as s:
            s["user_id"], s["family_id"] = _ME, _FAM
        people = c.get("/api/year-recap").get_json()["members"]["expense"]
    assert asked == {"income": False, "expense": True}
    assert people == [{"name": "אור", "total": 5, "share": 100, "color": 1},
                      {"name": "משותפת", "total": 0, "share": 0, "color": None}]
