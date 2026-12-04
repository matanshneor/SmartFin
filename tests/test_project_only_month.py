"""A month with only project transactions looked empty.

The month page's transaction list is filtered of project transactions (they are
shown separately), and the template checked "no transactions" on the filtered
list. A month that was all renovation showed "לא נרשמו עסקאות", and the
"פרויקטים החודש" area, which sits inside the else, wasn't shown at all. All the
month's money exists, and there is no way to see it from the month page.
"""
import json
from pathlib import Path

import pytest

from _address import address

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME  = "22222222-2222-2222-2222-222222222222"


def _row(desc, project=True):
    return {"id": f"t-{desc}", "family_id": _FAM, "amount": 4000.0, "type": "expense",
            "date": "2026-03-10", "description": desc, "user_id": None,
            "category_id": None if project else "c1",
            "project_id": "p1" if project else None,
            "project_category_id": "pc1" if project else None,
            "is_recurring": False, "recurring_parent_id": None, "recurring_frequency": None,
            "recurring_end_date": None, "receipt_path": None, "workplace": None,
            "categories": None if project else {"name": "מכולת", "icon": "🛒"},
            "project_categories": {"name": "חומרים", "icon": "🧱"} if project else None,
            "profiles": None,
            "projects": {"owner_id": None, "name": "שיפוץ", "icon": "🔨"} if project else None}


@pytest.fixture
def month_page(monkeypatch):
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "materialize_recurring", lambda fid: (0, True))
    monkeypatch.setattr(db, "get_family", lambda *a, **k: {"id": _FAM})
    monkeypatch.setattr(app_module, "family_settings",
                        lambda: dict(db.DEFAULT_FAMILY_SETTINGS))

    def render(rows):
        """The month as `/api/screens/month` sends it, for these rows."""
        monkeypatch.setattr(db, "fetch_month_page", lambda fid, y, m: {
            "family": {"id": _FAM}, "settings": dict(db.DEFAULT_FAMILY_SETTINGS),
            "members": [{"id": _ME, "name": "מתן"}],
            "categories": [{"id": "c1", "name": "מכולת", "icon": "🛒", "type": "expense"}],
            "rows": rows, "archive": [{"year": 2026, "month": 3}]})
        with app.test_client() as c:
            with c.session_transaction() as sess:
                sess["user_id"] = _ME
                sess["family_id"] = _FAM
            res = c.get("/api/screens/month?year=2026&month=3")
            assert res.status_code == 200
            return res.get_json()
    return render


def _texts(view):
    """Every row's text the month sends, in every section."""
    return json.dumps(view, ensure_ascii=False)


_PAGE = (Path(__file__).resolve().parent.parent / "frontend/templates/month_view.html").read_text(encoding="utf-8")


def test_a_month_of_only_project_spending_shows_it(month_page):
    view = month_page([_row("קבלן")])

    assert view["empty"] is False, "not \"לא נרשמו עסקאות\""
    assert [p["name"] for p in view["projects"]] == ["שיפוץ"]     # "פרויקטים החודש"
    assert "פרויקטים החודש" in _PAGE[_PAGE.index('<template id="tplProjectsCard">'):]
    assert "קבלן" in _texts(view)


def test_a_truly_empty_month_still_says_so(month_page):
    """Control."""
    view = month_page([])

    assert view["empty"] is True and "projects" not in view
    assert 'data-sf-cal="empty"' in _PAGE
    assert address("monthPage", "?year=2026&month=8", {"year": 2026, "month": 12, "day": 4})["empty"] \
        == "לא נרשמו עסקאות באוגוסט 2026"


