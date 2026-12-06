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
          "/settings", "/import"]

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



# ─── Step 3: the pages before the app, and the rest ─────────────────────────
#
# A sign-in page, the onboarding wizard, the import page and the home of
# someone with no family were still written by the server per visitor: the
# email saved on this device, the family's invite code and name, who it's
# waiting for, the import's categories and "whose card?". They come from APIs
# now (`/api/auth/remembered`, `/api/screens/onboarding`,
# `/api/screens/import`), and each page is compared whole for two visitors.
#
# What a page may carry that isn't the same for everyone, and why:
#   · what comes from its address (`?invite=` on the sign-up form, `?reset=` on
#     the sign-in form, `og:url`): the same for whoever opens that address.
#   · the answer to a form that was just sent (a wrong password, a sign-up
#     error with what was typed): a response to that submission, not a page.
#     It stays on the server so signing in works without JS, as it always did.
#   · error pages (`error.html`): the answer to one failure, its code and
#     message; nothing of the user in them.

_GUEST_PAGES = ["/login", "/signup", "/signup?invite=K4F2QX", "/reset-password",
                "/privacy", "/terms", "/?intro=1", "/login?reset=1"]


@pytest.mark.parametrize("path", _GUEST_PAGES)
def test_two_devices_get_the_same_page_before_signing_in(path):
    limiter.reset()
    app.config["TESTING"] = True
    pages = []
    for cookie in ("someone@example.com", None):
        c = app.test_client()
        if cookie:
            c.set_cookie("sf_last_id", cookie)
        r = c.get(path)
        assert r.status_code == 200, (path, r.status_code)
        pages.append(r.get_data(as_text=True))
    assert pages[0] == pages[1], f"{path}: the page carries something of the device"
    assert "someone@example.com" not in pages[0]


def test_the_device_s_saved_identifier_comes_from_its_own_api():
    limiter.reset()
    c = app.test_client()
    c.set_cookie("sf_last_id", "someone@example.com")
    assert c.get("/api/auth/remembered").get_json() == {"identifier": "someone@example.com"}
    assert app.test_client().get("/api/auth/remembered").get_json() == {"identifier": ""}


def test_two_families_get_the_same_onboarding_page(page_for, monkeypatch):
    families = {"fam-a": {"id": "fam-a", "name": "משפחת אלמוג", "invite_code": "AAAA11", "manager_id": "x"},
                "fam-b": {"id": "fam-b", "name": "המשפחה שלי", "invite_code": "BBBB22", "manager_id": None}}
    monkeypatch.setattr(db, "family_needs_onboarding", lambda fid: True)
    monkeypatch.setattr(db, "get_family", lambda fid: families[fid])
    a, _ = page_for("a", "/onboarding")
    b, _ = page_for("b", "/onboarding")
    assert a == b, "the onboarding page carries something of the family"
    for word in ("אלמוג", "AAAA11", "BBBB22", "צופיה", "נחמיה"):
        assert word not in a, word
    # and its data carries them (the family of one: nobody to wait for)
    monkeypatch.setattr(db, "get_family_members",
                        lambda fid: [{"id": _PEOPLE["a"]["user_id"], "name": _PEOPLE["a"]["user_name"]}])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _PEOPLE["a"]["user_id"]
        sess["family_id"] = "fam-a"
    state = c.get("/api/screens/onboarding").get_json()
    # The starter categories too, for the phone app, which has no page to read them from
    assert state.pop("default_categories") == app_module._DEFAULT_CATEGORIES
    assert state == {"waiting_for": None, "family_name": "משפחת אלמוג", "invite_code": "AAAA11"}


def test_the_onboarding_data_sends_on_whoever_has_nothing_to_set_up(page_for, monkeypatch):
    monkeypatch.setattr(db, "family_needs_onboarding", lambda fid: False)
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _PEOPLE["a"]["user_id"]
        sess["family_id"] = "fam-a"
    r = c.get("/api/screens/onboarding")
    assert r.status_code == 409 and r.get_json()["redirect"] == "/"
    assert app.test_client().get("/api/screens/onboarding").status_code == 401


def test_the_import_data_says_whose_card_only_when_it_means_something(page_for, monkeypatch):
    monkeypatch.setattr(app_module, "_expense_categories", lambda fid: [{"id": "c1", "name": "סופר", "icon": "🛒"}])
    monkeypatch.setattr(db, "get_family_members",
                        lambda fid: [{"id": "m1", "name": "מתן"}, {"id": "m2", "name": "אור"}])
    for who, show in (("a", True), ("b", False)):
        page_for(who, "/projects/new")      # sets the current person
        c = app.test_client()
        with c.session_transaction() as sess:
            sess["user_id"] = _PEOPLE[who]["user_id"]
            sess["family_id"] = _PEOPLE[who]["family_id"]
        data = c.get("/api/screens/import").get_json()
        assert data["show_owner"] is show
        assert data["categories"] == [{"id": "c1", "name": "סופר", "icon": "🛒"}]
        assert data["me"] == _PEOPLE[who]["user_id"]
    assert app.test_client().get("/api/screens/import").status_code == 401


def test_two_people_with_no_family_get_the_same_home(monkeypatch):
    """A family left behind on another device: the home of someone with no
    family (`index.html`), empty, and the same for both."""
    from datetime import date, datetime
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(2026, 12, 4, 12, 0))
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    pages = []
    for who in ("a", "b"):
        c = app.test_client()
        with c.session_transaction() as sess:
            sess["user_id"] = _PEOPLE[who]["user_id"]
            sess["family_id"] = None
            sess["user_name"] = _PEOPLE[who]["user_name"]
        r = c.get("/")
        assert r.status_code == 200
        pages.append(r.get_data(as_text=True))
    assert pages[0] == pages[1]
    for word in ("צופיה", "נחמיה", "aaaaaaaa", "bbbbbbbb"):
        assert word not in pages[0], word
