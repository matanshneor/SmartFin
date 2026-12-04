"""A link to a deleted project leads to the project list, not to an error page.

`.single()` on zero rows raises, and the exception became `DataUnavailable`: "we
couldn't load the data, try refreshing", on a project that simply doesn't exist,
and refreshing will never help. It happened to anyone who was on the screen of a
project a family member deleted, or went back in the browser to a project they
deleted themselves.
"""
import pytest

from backend import supabase_config as db
from backend.app import app, limiter

from tests._fake_db import FakeSupabase

pytestmark = pytest.mark.unit

_FAM  = "11111111-1111-1111-1111-111111111111"
_ME   = "22222222-2222-2222-2222-222222222222"
_GONE = "44444444-4444-4444-4444-444444444444"


def test_a_project_that_is_gone_is_none_not_a_failure(monkeypatch):
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(projects=[], transactions=[]))

    assert db.get_project_detail(_GONE, _FAM, _ME) is None


def test_a_malformed_id_is_not_sent_to_the_database(monkeypatch):
    """PostgREST rejects an id that isn't a UUID with an error, and that would turn
    into a 503."""
    fake = FakeSupabase(projects=[])
    monkeypatch.setattr(db, "get_client", lambda: fake)

    assert db.get_project_detail("abc", _FAM, _ME) is None
    assert fake.reads == []


def test_a_real_failure_is_still_a_failure(monkeypatch):
    """Control: "not found" isn't "we couldn't check"."""
    class Down:
        def table(self, _):
            raise ConnectionError("down")
    monkeypatch.setattr(db, "get_client", lambda: Down())

    with pytest.raises(db.DataUnavailable):
        db.get_project_detail(_GONE, _FAM, _ME)


@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "get_project_detail", lambda *a: None)
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"] = _ME
            sess["family_id"] = _FAM
        yield c


@pytest.mark.parametrize("path,script", [(f"/projects/{_GONE}", "project-detail.js"),
                                         (f"/projects/{_GONE}/edit", "project-edit.js")],
                         ids=["view", "edit"])
def test_the_page_goes_to_the_list_and_says_why(client, path, script):
    """The page is a fixed page that asks its API: the API says where to go and
    why, and the script goes there and says it on the list."""
    r = client.get("/api/screens/project/" + path[len("/projects/"):])

    assert r.status_code == 404 and r.get_json()["redirect"].endswith("/projects")
    assert r.get_json()["error"] == "הפרויקט הזה כבר לא קיים"
    from pathlib import Path
    js = (Path(__file__).resolve().parent.parent / "frontend/static/js" / script).read_text(encoding="utf-8")
    assert js.index("window.sfToastAfterReload(d.error)") < js.index("window.location.replace(d.redirect")


