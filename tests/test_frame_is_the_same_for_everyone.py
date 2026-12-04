"""Every signed-in page is the same HTML for every user (the frontend/backend
split, step 2).

The screens' data come from `/api/screens/...` (step 1); what the frame itself
knew about the user and the family (whether the add window asks "whose?", its
categories and members, whether the app was installed, a one-time notice) comes
from `/api/frame`. So the page a family gets must be byte for byte the page
another family gets: two users, two families, with different settings,
different members, one with the app installed and a notice waiting, and the
HTML of every signed-in page compared whole.

Nothing is allowed to differ. There is no CSP nonce and no CSRF token in the
pages; the asset versions (`?v=`) are the files' hashes, the same for both. If a
per-request value is ever added, it belongs in the list below, with a reason.
"""
import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter

pytestmark = pytest.mark.unit

# The one value a page may carry that is not the same for everyone: none today.
_ALLOWED_TO_DIFFER = []

_PROJECT = "11111111-2222-3333-4444-555555555555"
_PAGES = ["/", "/month", "/month?year=2026&month=9", "/month?year=2027&month=1", "/months",
          "/projects", f"/projects/{_PROJECT}", f"/projects/{_PROJECT}/edit",
          "/projects/new", "/projects/new?icon=%E2%9C%88%EF%B8%8F&name=%D7%98%D7%99%D7%95%D7%9C",
          "/settings"]

_PEOPLE = {
    "a": {"user_id": "aaaaaaaa-0000-0000-0000-000000000001", "family_id": "fam-a", "user_name": "צופיה",
          "avatar_initial": "מ",
          "settings": dict(db.DEFAULT_FAMILY_SETTINGS,
                           owner_attribution={"expense": True, "income": True, "savings": True},
                           app_installed={"aaaaaaaa-0000-0000-0000-000000000001": "2026-11-01"}),
          "notice": "המשפחה שלך השתנתה"},
    "b": {"user_id": "bbbbbbbb-0000-0000-0000-000000000002", "family_id": "fam-b", "user_name": "נחמיה",
          "avatar_initial": "א",
          "settings": dict(db.DEFAULT_FAMILY_SETTINGS,
                           owner_attribution={"expense": False, "income": False, "savings": False}),
          "notice": None},
}


@pytest.fixture
def page_for(monkeypatch):
    from datetime import date, datetime
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(2026, 12, 4, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: date(2026, 12, 4))
    current = {}
    monkeypatch.setattr(app_module, "family_settings", lambda: current["settings"])
    monkeypatch.setattr(db, "get_family_settings", lambda fid: current["settings"])
    monkeypatch.setattr(db, "get_family_members",
                        lambda fid: [{"id": current["user_id"], "name": current["user_name"]}])

    def render(who, path):
        person = _PEOPLE[who]
        current.update(person)
        c = app.test_client()
        with c.session_transaction() as sess:
            sess["user_id"] = person["user_id"]
            sess["family_id"] = person["family_id"]
            sess["user_name"] = person["user_name"]
            sess["avatar_initial"] = person["avatar_initial"]
            if person["notice"]:
                sess["sf_notice"] = person["notice"]
        r = c.get(path)
        assert r.status_code == 200, (who, path, r.status_code)
        html = r.get_data(as_text=True)
        with c.session_transaction() as sess:
            left = sess.get("sf_notice")
        return html, left
    return render


@pytest.mark.parametrize("path", _PAGES)
def test_two_families_get_the_same_page(page_for, path):
    a, notice_left = page_for("a", path)
    b, _ = page_for("b", path)
    assert not _ALLOWED_TO_DIFFER
    assert a == b, f"{path}: the page carries something of the user or the family"
    for word in ("צופיה", "נחמיה", "fam-a", "fam-b", "aaaaaaaa", "bbbbbbbb", "המשפחה שלך השתנתה", "2026-11-01"):
        assert word not in a, f"{path}: {word!r} is inside the page"
    # The notice waits for the frame's data (`/api/frame`), not taken by the page
    assert notice_left == "המשפחה שלך השתנתה"


def test_what_the_page_left_out_comes_with_the_frame(page_for, monkeypatch):
    monkeypatch.setattr(db, "get_categories", lambda fid: [{"id": "c1", "name": "סופר", "type": "expense"}])
    monkeypatch.setattr(db, "get_projects", lambda fid, uid, archived=False: [])
    for who, expect in (("a", (True, True)), ("b", (False, False))):
        person = _PEOPLE[who]
        page_for(who, "/projects/new")      # sets the current person
        c = app.test_client()
        with c.session_transaction() as sess:
            sess["user_id"] = person["user_id"]
            sess["family_id"] = person["family_id"]
            if person["notice"]:
                sess["sf_notice"] = person["notice"]
        frame = c.get("/api/frame").get_json()
        assert (frame["attribution"]["expense"], frame["installed"]) == expect
        assert frame["notice"] == person["notice"]
        assert frame["single_member"] is True
        assert frame["lists"]["members"] == [{"id": person["user_id"], "name": person["user_name"]}]


def test_the_frame_is_for_whoever_is_signed_in():
    limiter.reset()
    assert app.test_client().get("/api/frame").status_code == 401
