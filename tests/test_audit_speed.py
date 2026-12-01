"""What the audit of 1.12 changed for speed and for staying up.

Measured on the live site: the home page answers in 0.1-0.17s at the median,
and about one open in ten takes a second or more. A slow open traced through
Supabase's logs spent 0.83s of its 1.26s on the hourly token refresh (three
round trips in a row). That refresh is Supabase's setting to shorten, not
code; what is here is what the code could do around it.
"""
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent


def test_a_static_file_never_starts_a_token_refresh(monkeypatch):
    """A stylesheet needs no database. Without this the refresh could land on
    whichever of a page's files asked first, and its answer, cached for a
    year, went out with a session cookie on it."""
    calls = []
    monkeypatch.setattr(app_module.db, "refresh_session", lambda t: calls.append("refresh") or (None, "x", False))
    monkeypatch.setattr(app_module.db, "web_session_get", lambda sid: calls.append("get") or None)
    monkeypatch.setattr(app_module.db, "set_auth_token", lambda t: calls.append("token"))
    app.config["TESTING"] = True
    c = app.test_client()
    with c.session_transaction() as s:
        s.update(user_id="u", family_id="f", sid="s", access_token="a", refresh_token="r", token_expires_at=1)
    r = c.get("/static/css/style.css")
    assert r.status_code == 200 and calls == []
    assert "Set-Cookie" not in r.headers


def test_a_hung_query_lets_go_of_its_worker():
    """The library waits 120 seconds, as long as gunicorn does before it kills
    the worker; four hung queries were the whole site."""
    src = (_ROOT / "backend/supabase_config.py").read_text(encoding="utf-8")
    assert db.DB_TIMEOUT_SECONDS == 30.0
    assert "timeout=httpx.Timeout(DB_TIMEOUT_SECONDS, connect=5.0)" in src


def test_the_browser_doesnt_report_every_page_as_an_open():
    """The database already skips a repeat within 5 minutes; the request itself
    still held a worker for a round trip, on every page and every return."""
    js = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
    block = js[js.index("const KEY = 'sf_app_open_at'"):js.index("document.addEventListener('visibilitychange'", js.index("const KEY = 'sf_app_open_at'"))]
    assert "QUIET_MS = 5 * 60 * 1000" in block
    assert "if (sentLately()) return;" in block
    # A clock set back, or no storage at all: the open is sent
    assert "at <= now && now - at < QUIET_MS" in block and "catch (e)" in block


def test_a_filtered_search_asks_the_database_only_for_what_passes(monkeypatch):
    """"This month" or "Daniel's" downloaded the family's whole history and
    threw most of it away in Python. The filters now go to the query too."""
    asked = []

    class Query:
        def __getattr__(self, name):
            def call(*args):
                asked.append((name,) + args)
                return self
            return call

    class Client:
        def table(self, name):
            return Query()

    monkeypatch.setattr(db, "get_client", lambda: Client())
    monkeypatch.setattr(db, "_fetch_all", lambda make: (make(), [])[1])
    db.search_transactions("fam", "me", "", filters={"who": "u1", "from": "2026-11-01", "to": "2026-11-30",
                                                      "min": 100.0, "max": 500.0})
    assert ("eq", "user_id", "u1") in asked
    assert ("gte", "date", "2026-11-01") in asked and ("lte", "date", "2026-11-30") in asked
    assert ("gte", "amount", 99.995) in asked and ("lte", "amount", 500.005) in asked
    asked.clear()
    db.search_transactions("fam", "me", "", filters={"who": "shared"})
    assert ("is_", "user_id", "null") in asked
    # Text alone: the whole history, as before (the names live in other tables)
    asked.clear()
    db.search_transactions("fam", "me", "ביטוח")
    assert not [a for a in asked if a[0] in ("gte", "lte", "is_")] and ("eq", "family_id", "fam") in asked
