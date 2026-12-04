""""₪1,850 a month on average" next to each category in settings (Matan, 3.10,
idea 38).

The last three whole months, divided by 3 (like the overage alerts), without
projects, and in every department.
"""
import datetime

import pytest

from backend import supabase_config as db
from tests._fake_db import FakeSupabase
from tests._screens import screen_source
from tests.test_screen_settings_api import client, _api  # noqa: F401 (fixture)
from pathlib import Path

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_TODAY = datetime.date(2026, 10, 3)          # the window: July–September


def _tx(amount, date, cat="food", type_="expense", project=None):
    return {"id": f"{cat}-{date}-{amount}", "family_id": _FAM, "amount": amount, "type": type_,
            "date": date, "category_id": cat, "project_id": project}


def _avg(rows, monkeypatch):
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(transactions=rows))
    # `conftest` replaces the function with an empty default for page tests;
    # here the real one is tested
    return db._real_category_monthly_averages(_FAM, today=_TODAY)


def test_three_full_months_divided_by_three(monkeypatch):
    rows = [_tx(1500, "2026-07-10"), _tx(2100, "2026-08-05"), _tx(1950, "2026-09-20")]
    assert _avg(rows, monkeypatch) == {"food": 1850}


def test_the_current_month_and_older_months_are_outside_the_window(monkeypatch):
    rows = [_tx(900, "2026-07-01"), _tx(5000, "2026-10-02"), _tx(5000, "2026-06-30")]
    assert _avg(rows, monkeypatch) == {"food": 300}


def test_a_quiet_month_counts_as_zero_not_skipped(monkeypatch):
    """A yearly insurance of ₪1,200 in one month is ₪400 a month on average, not ₪1,200."""
    assert _avg([_tx(1200, "2026-08-15", cat="insurance")], monkeypatch) == {"insurance": 400}


def test_project_money_is_not_counted(monkeypatch):
    assert _avg([_tx(3000, "2026-08-01", project="p1")], monkeypatch) == {}


def test_every_department(monkeypatch):
    rows = [_tx(30000, "2026-08-01", cat="salary", type_="income"),
            _tx(1500, "2026-09-01", cat="fund", type_="savings")]
    assert _avg(rows, monkeypatch) == {"salary": 10000, "fund": 500}


def test_settings_shows_it_under_the_name_and_a_rename_keeps_it(client):
    """The average is worded by the server (`_settings_payload`) and written by
    `settings.js` beside the name, not into it."""
    client.state["view"]["cat_averages"] = {"c1": 1850}
    rows = {c["id"]: c for c in _api(client)["categories"]["expense"]}
    assert rows["c1"]["avg"] == "בממוצע ₪1,850 בחודש"
    assert rows["c2"]["avg"] is None, "no history: no line"
    js = (Path(__file__).resolve().parent.parent / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "if (c.avg) name.after(make('span', 'cat-row-avg', c.avg));" in js
    # Renaming writes only into `.cat-row-name`; the average is beside it
    assert '<span class="cat-row-name"></span>' in screen_source("settings")


