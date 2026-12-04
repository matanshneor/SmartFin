"""A future month and the current month: what appears in them.

The current month (Matan, 4.10, and still so on 1.11): a recurring transaction
appears only from the day it is charged, when the engine creates it as a real
transaction.

A future month (Matan, 1.11): the recurring transactions expected in it appear
and are counted in the totals, until the series ends, "like a forecast". Marked
"expected" and not opened for editing. (From 4.10 to 1.11 a future month didn't
show them either.)

A transaction entered by hand with a future date is an ordinary row in a future
month: it appears, is counted, and opens for editing.

The current month as of today (Matan, 1.12): what is dated after today, entered
by hand or a recurring one the engine hasn't created yet, is counted in none of
the month's sums, and appears under "עוד צפוי החודש", marked expected.
"""
import json
import datetime
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME  = "22222222-2222-2222-2222-222222222222"
_TODAY = datetime.date(2026, 10, 4)


def _row(id_, amount, date, name, icon, recurring=False):
    return {"id": id_, "family_id": _FAM, "amount": amount, "type": "expense", "date": date,
            "description": name, "user_id": None, "category_id": "c1", "project_id": None,
            "project_category_id": None, "is_recurring": recurring, "recurring_parent_id": None,
            "recurring_frequency": "monthly_15" if recurring else None,
            "recurring_end_date": None, "receipt_path": None, "workplace": None,
            "categories": {"name": name, "icon": icon},
            "project_categories": None, "profiles": None, "projects": None}


@pytest.fixture
def month_page(monkeypatch):
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "materialize_recurring", lambda fid: (0, True))
    monkeypatch.setattr(db, "get_family", lambda *a, **k: {"id": _FAM})
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime.datetime(2026, 10, 4, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: _TODAY)
    monkeypatch.setattr(db, "projected_recurring_rows", lambda *a, **k: [])

    def render(real_rows, url):
        monkeypatch.setattr(db, "fetch_month_page", lambda fid, y, m: {
            "family": {"id": _FAM}, "settings": dict(db.DEFAULT_FAMILY_SETTINGS),
            "members": [{"id": _ME, "name": "מתן"}],
            "categories": [{"id": "c1", "name": "שכר דירה", "icon": "🏠", "type": "expense"}],
            "rows": real_rows, "archive": []})
        with app.test_client() as c:
            with c.session_transaction() as sess:
                sess["user_id"] = _ME
                sess["family_id"] = _FAM
            res = c.get(url)
            assert res.status_code == 200
            return res.get_data(as_text=True)
    return render


def test_the_current_month_counts_nothing_before_its_date(month_page, monkeypatch):
    """The current month (Matan, 1.12): what is still to come is asked for, for
    "עוד צפוי החודש", and counted in none of the month's sums. Today is 4.10:
    a rent on the 15th is still to come; one on the 2nd would already have been
    created by the engine, and is not asked for again."""
    rent = dict(_row("projected-rent-2026-10-15", 5500, "2026-10-15", "שכר דירה", "🏠"),
                recurring_parent_id="rent", projected=True)
    early = dict(_row("projected-gym-2026-10-02", 255, "2026-10-02", "חדר כושר", "🏋️"),
                 recurring_parent_id="gym", projected=True)
    monkeypatch.setattr(db, "projected_recurring_rows", lambda *a, **k: [rent, early])
    view = _api(month_page, [])

    assert view["empty"] is True, "nothing has happened yet this month"
    assert "₪5,500" not in json.dumps(view["hero"], ensure_ascii=False), "not counted in the hero"


def _rows(view):
    """Every transaction row of the month's "all transactions"."""
    a = view.get("all") or {}
    return list(a.get("preview") or []) + list((a.get("screen") or {}).get("rows") or [])


def test_a_future_month_shows_and_counts_what_is_expected(month_page, monkeypatch):
    rent = dict(_row("projected-rent-2026-11-15", 5500, "2026-11-15", "שכר דירה", "🏠"),
                recurring_parent_id="rent", projected=True)
    asked = []
    monkeypatch.setattr(db, "projected_recurring_rows",
                        lambda fid, viewer, y, m: asked.append((fid, viewer, y, m)) or [rent])
    view = json.loads(month_page([], "/api/screens/month?year=2026&month=11"))

    assert asked == [(_FAM, _ME, 2026, 11)]
    chips = {c["kind"]: c["value"] for c in view["hero"]["chips"]}
    assert chips["expense"] == "₪5,500"
    row, = [r for r in _rows(view) if r["projected"]]
    # not a transaction yet: nothing to open, and the row keeps its "צפוי" tag
    assert ["id", "projected-rent-2026-11-15"] not in row["attrs"]
    root = Path(__file__).resolve().parent.parent
    assert '<span class="projected-tag" data-slot="projected">צפוי</span>' in \
        (root / "frontend/templates/month_view.html").read_text(encoding="utf-8")
    assert "if (!r.projected && !r.expected) slot(box, 'projected').remove();" in \
        (root / "frontend/static/js/month-view.js").read_text(encoding="utf-8")


def test_a_one_time_future_transaction_shows_in_its_month(month_page):
    trip = _row("trip", 1400, "2026-11-20", "טיסה", "✈️")
    view = json.loads(month_page([trip], "/api/screens/month?year=2026&month=11"))

    row, = [r for r in _rows(view) if ["id", "trip"] in r["attrs"]]
    # a real transaction: opens for editing
    assert row["day"] == "20.11" and row["amount"].endswith("₪1,400") and not row["projected"]


# ─── The calculation itself ─────────────────────────────────────────────────

class _Templates:
    def __init__(self, rows): self.rows = rows
    def table(self, name): return self
    def select(self, *a, **k): return self
    def eq(self, *a): return self
    def limit(self, n): return self
    def execute(self):
        class R: pass
        r = R(); r.data = self.rows; return r


def _tpl(**over):
    t = {"id": "rent", "family_id": _FAM, "amount": 5500, "type": "expense", "date": "2026-01-15",
         "description": "שכר דירה", "user_id": None, "category_id": "c1", "project_id": None,
         "is_recurring": True, "recurring_frequency": "monthly_same", "recurring_end_date": None,
         "categories": {"name": "שכר דירה", "icon": "🏠"}, "projects": None}
    t.update(over)
    return t


def _projected(monkeypatch, templates, y, m):
    monkeypatch.setattr(db, "get_client", lambda: _Templates(templates))
    return db.projected_recurring_rows(_FAM, _ME, y, m)


def test_a_monthly_series_lands_on_its_day(monkeypatch):
    rows = _projected(monkeypatch, [_tpl()], 2026, 12)
    assert [(r["date"], r["amount"], r["projected"], r["recurring_parent_id"]) for r in rows] == \
        [("2026-12-15", 5500, True, "rent")]


def test_until_the_series_ends(monkeypatch):
    t = _tpl(recurring_end_date="2026-12-31")
    assert len(_projected(monkeypatch, [t], 2026, 12)) == 1
    assert _projected(monkeypatch, [t], 2027, 1) == []


def test_a_skipped_occurrence_stays_skipped(monkeypatch):
    t = _tpl(recurring_skips=["2026-12-15"])
    assert _projected(monkeypatch, [t], 2026, 12) == []


def test_installments_show_the_regular_payment_and_its_number(monkeypatch):
    t = _tpl(id="ace", date="2026-10-12", amount=400.01, installments=3, installment_total=1200.01,
             installment_no=1, recurring_end_date="2026-12-12")
    rows = _projected(monkeypatch, [t], 2026, 12)
    assert [(r["amount"], r["installment_no"]) for r in rows] == [(400.0, 3)]


def test_weekly_shows_every_week(monkeypatch):
    t = _tpl(date="2026-11-30", recurring_frequency="weekly")
    assert [r["date"] for r in _projected(monkeypatch, [t], 2026, 12)] == \
        ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]


def test_someone_elses_personal_project_stays_hidden(monkeypatch):
    t = _tpl(project_id="p1", projects={"owner_id": "someone-else", "name": "x", "icon": "🔒"})
    assert _projected(monkeypatch, [t], 2026, 12) == []


def test_expected_rows_sit_in_date_order_among_real_ones(month_page, monkeypatch):
    rent = dict(_row("projected-rent-2026-11-10", 5500, "2026-11-10", "שכר דירה", "🏠"),
                recurring_parent_id="rent", projected=True)
    monkeypatch.setattr(db, "projected_recurring_rows", lambda *a, **k: [rent])
    trip = _row("trip", 1400, "2026-11-20", "טיסה", "✈️")
    early = _row("early", 90, "2026-11-02", "מונית", "🚕")
    view = json.loads(month_page([trip, early], "/api/screens/month?year=2026&month=11"))

    assert [r["day"] for r in _rows(view)][:3] == ["20.11", "10.11", "02.11"]


# ─── The current month as of today (Matan, 1.12) ─────────────────────────────

def _api(month_page, rows):
    return json.loads(month_page(rows, "/api/screens/month"))


def _deposit():
    """Entered on the 29th of the month before, for the 10th: like Matan's."""
    return dict(_row("deposit", 2000, "2026-10-10", "פיקדון", "🏦"), type="savings")


def test_split_by_today_keeps_today_and_sets_aside_what_is_later():
    rows = [{"date": "2026-10-03"}, {"date": "2026-10-04"}, {"date": "2026-10-05T00:00:00"}]
    happened, ahead = db.split_by_today(rows, _TODAY)
    assert [r["date"] for r in happened] == ["2026-10-03", "2026-10-04"]
    assert [r["date"] for r in ahead] == ["2026-10-05T00:00:00"]


def test_a_transaction_dated_later_this_month_is_not_counted_yet(month_page):
    rent = _row("rent", 5500, "2026-10-01", "שכר דירה", "🏠")
    view = _api(month_page, [rent, _deposit()])
    chips = {c["kind"]: c["value"] for c in view["hero"]["chips"]}
    assert chips == {"income": "₪0", "expense": "₪5,500", "savings": "₪0"}, "the deposit moves on the 10th"
    listed = [r["attrs"] for r in view["all"]["preview"]] if view.get("all") else []
    assert not any(["id", "deposit"] in a for a in listed), "not among what happened"


def test_what_is_still_to_come_this_month_is_shown_apart(month_page, monkeypatch):
    gym = dict(_row("projected-gym-2026-10-20", 255, "2026-10-20", "חדר כושר", "🏋️"),
               recurring_parent_id="gym", projected=True)
    past = dict(_row("projected-x-2026-10-02", 99, "2026-10-02", "כבר נוצר", "💳"),
                recurring_parent_id="x", projected=True)
    monkeypatch.setattr(db, "projected_recurring_rows", lambda *a, **k: [gym, past])
    view = _api(month_page, [_row("rent", 5500, "2026-10-01", "שכר דירה", "🏠"), _deposit()])

    ahead = view["ahead"]
    assert ahead["title"] == "עוד צפוי החודש"
    parts = {p["kind"]: p for p in ahead["parts"]}
    assert set(parts) == {"expense", "savings"}
    assert parts["savings"]["total"] == "₪2,000" and parts["expense"]["total"] == "₪255"
    gym_row, = parts["expense"]["rows"]
    assert gym_row["projected"] and gym_row["expected"], "a recurring one not created yet"
    deposit_row, = parts["savings"]["rows"]
    assert not deposit_row["projected"] and deposit_row["expected"], "already entered: opens for editing"
    assert ["id", "deposit"] in deposit_row["attrs"]
    assert all("כבר נוצר" not in r["text"] for p in ahead["parts"] for r in p["rows"]), \
        "an occurrence on or before today is the engine's, not expected"


def test_an_empty_month_still_says_what_is_coming(month_page):
    view = _api(month_page, [_deposit()])
    assert view["empty"] is True and view["ahead"]["parts"][0]["kind"] == "savings"


def test_a_past_month_has_nothing_ahead(month_page):
    view = json.loads(month_page([_row("rent", 5500, "2026-09-01", "שכר דירה", "🏠")],
                                 "/api/screens/month?year=2026&month=9"))
    assert view.get("ahead") is None


def test_the_comparison_page_counts_the_current_month_as_of_today_in_sql():
    """It sums in SQL (`get_months_page`), so the rule is in the migration."""
    from pathlib import Path
    mig = (Path(__file__).resolve().parent.parent /
           "backend/supabase/migrations/20261201112940_months_page_as_of_today.sql").read_text(encoding="utf-8")
    assert "and not (date > (now() at time zone 'Asia/Jerusalem')::date and date < p_to)" in mig
    assert "and t.date <= (now() at time zone 'Asia/Jerusalem')::date" in mig
    assert "where p_family_id = public.get_my_family_id();" in mig, "the access check stays"


def test_home_counts_the_month_as_of_today(monkeypatch):
    """Home's balance comes from `get_home_page` (`fetch_home_page`): the same rule."""
    class _RPC:
        def __init__(self, data): self.data = data
        def execute(self): return self

    class _Client:
        def rpc(self, name, params):
            assert name == "get_home_page"
            return _RPC({"family": {}, "members": [], "categories": [], "recent": [], "week_rows": [],
                         "rows": [dict(_row("rent", 5500, "2026-10-01", "שכר דירה", "🏠")),
                                  dict(_deposit())]})
    monkeypatch.setattr(db, "get_client", lambda: _Client())
    page = db._real_fetch_home_page(_FAM, _TODAY, 10, _ME)   # the real one (conftest replaces it)
    assert page["summary"]["expense"] == 5500 and page["summary"]["savings"] == 0
    assert len(page["rows"]) == 2, "the rows themselves stay whole (alerts split them too)"


def test_home_without_its_batch_counts_the_month_as_of_today_too(monkeypatch):
    """When `get_home_page` is unavailable, home sums the month in
    `get_monthly_summary`: up to today, so the deposit on the 10th is not in
    the balance on the 4th, as on the main path."""
    from tests._fake_db import FakeSupabase
    rows = [dict(_row("rent", 5500, "2026-10-01", "שכר דירה", "🏠"), project_id=None),
            dict(_deposit(), project_id=None)]
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(transactions=rows))
    summary = db.get_monthly_summary(_FAM, 2026, 10, until=_TODAY)
    assert summary["expense"] == 5500 and summary["savings"] == 0
    assert db.get_monthly_summary(_FAM, 2026, 10)["savings"] == 2000, "without `until`: the whole month"
    import inspect
    assert "db.get_monthly_summary(family_id, now.year, now.month, until=clock.today())" in \
        inspect.getsource(app_module._home_page_separately)
