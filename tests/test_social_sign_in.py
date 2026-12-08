"""Sign in with Apple / Google (8.12.2026).

The app sends the ID token from the system's sheet to /api/auth/oauth; the site
goes through Google's redirect (PKCE). A first sign-in has no phone and maybe
no name, so it answers a short screen before its first page."""
import pytest

from backend import app as app_module
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_USER = "66666666-6666-6666-6666-666666666666"
_IOS = {"X-SF-Client": "ios/1.0.0"}
_SESSION = {"access_token": "acc", "refresh_token": "ref", "expires_at": 9999999999,
            "user": {"id": _USER, "email": "or@privaterelay.appleid.com", "user_metadata": {}}}


@pytest.fixture(autouse=True)
def fresh():
    app.config["TESTING"] = True
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def world(monkeypatch):
    state = {"profile": {"name": "משתמש", "phone": None, "workplace": None}, "updates": [], "joined": []}

    def begin(user_id, email, *a, **k):
        from flask import session
        session["user_id"] = user_id
        session["family_id"] = "own-fam"
        session["user_name"] = "משתמש"
        return None

    def update(uid, name, phone=None, workplace=None):
        state["updates"].append((name, phone))
        state["profile"].update(name=name, phone=phone)
        return True, None

    monkeypatch.setattr(app_module, "_begin_session", begin)
    monkeypatch.setattr(app_module.db, "get_profile", lambda uid: dict(state["profile"]))
    monkeypatch.setattr(app_module.db, "update_profile", update)
    monkeypatch.setattr(app_module.db, "join_family_by_code",
                        lambda code: (state["joined"].append(code) or ("fam-9", None)))
    monkeypatch.setattr(app_module, "_notify_owner_about_family", lambda *a, **k: None)
    monkeypatch.setattr(app_module, "get_current_user",
                        lambda: {"id": _USER, "name": state["profile"]["name"], "avatar_initial": "א",
                                 "family_id": "own-fam"})
    monkeypatch.setattr(app_module, "_app_user", lambda: {"name": state["profile"]["name"], "avatar_initial": "א"})
    return state


def test_a_first_apple_sign_in_keeps_the_name_and_asks_for_the_rest(monkeypatch, world):
    seen = []
    monkeypatch.setattr(app_module.db, "sign_in_with_id_token",
                        lambda p, t, n=None: (seen.append((p, t, n)) or (_SESSION, None)))
    answer = app.test_client().post("/api/auth/oauth", headers=_IOS, json={
        "provider": "apple", "id_token": "tok", "nonce": "raw-nonce", "name": "אור  שניאור"})
    body = answer.get_json()
    assert answer.status_code == 200 and body["needs_profile"] is True
    assert seen == [("apple", "tok", "raw-nonce")]
    assert world["updates"] == [("אור שניאור", None)]


def test_a_returning_user_goes_straight_in(monkeypatch, world):
    world["profile"].update(name="אור שניאור", phone="0501234567")
    monkeypatch.setattr(app_module.db, "sign_in_with_id_token", lambda *a: (_SESSION, None))
    body = app.test_client().post("/api/auth/oauth", headers=_IOS, json={
        "provider": "google", "id_token": "tok", "name": "Someone Else"}).get_json()
    assert body["needs_profile"] is False
    assert world["updates"] == []  # an existing name is never overwritten


@pytest.mark.parametrize("payload", [
    {"provider": "facebook", "id_token": "tok"},
    {"provider": "apple", "id_token": ""},
])
def test_unknown_providers_and_empty_tokens_never_reach_supabase(monkeypatch, world, payload):
    monkeypatch.setattr(app_module.db, "sign_in_with_id_token", lambda *a: pytest.fail("asked Supabase"))
    assert app.test_client().post("/api/auth/oauth", headers=_IOS, json=payload).status_code == 400


def test_a_rejected_token_signs_nobody_in(monkeypatch, world):
    monkeypatch.setattr(app_module.db, "sign_in_with_id_token", lambda *a: (None, "Bad ID token"))
    monkeypatch.setattr(app_module, "_begin_session", lambda *a, **k: pytest.fail("signed in"))
    answer = app.test_client().post("/api/auth/oauth", headers=_IOS, json={"provider": "apple", "id_token": "x"})
    assert answer.status_code == 401 and "לא הצליחה" in answer.get_json()["error"]


def test_completing_the_profile_saves_and_joins_the_family(monkeypatch, world):
    c = app.test_client()
    with c.session_transaction() as s:
        s["user_id"] = _USER
        s["family_id"] = "own-fam"
    answer = c.post("/api/auth/complete-profile", json={
        "first_name": "אור", "last_name": "שניאור", "phone": "050-1234567", "invite_code": "ab12cd"})
    assert answer.status_code == 200
    assert world["updates"][-1] == ("אור שניאור", "0501234567")
    assert world["joined"] == ["AB12CD"]
    with c.session_transaction() as s:
        assert s["family_id"] == "fam-9"


@pytest.mark.parametrize("body,expected", [
    ({"first_name": "אור", "last_name": "", "phone": "0501234567"}, "נא למלא"),
    ({"first_name": "אור", "last_name": "ש", "phone": "123"}, "אינו תקין"),
])
def test_completing_the_profile_checks_the_fields(world, body, expected):
    c = app.test_client()
    with c.session_transaction() as s:
        s["user_id"] = _USER
    answer = c.post("/api/auth/complete-profile", json=body)
    assert answer.status_code == 422 and expected in answer.get_json()["error"]


def test_the_site_goes_to_google_with_pkce_and_comes_back_signed_in(monkeypatch, world):
    import base64
    import hashlib
    from urllib.parse import parse_qs, urlparse
    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    c = app.test_client()
    go = c.get("/auth/google")
    assert go.status_code == 302
    q = parse_qs(urlparse(go.headers["Location"]).query)
    assert q["provider"] == ["google"] and q["code_challenge_method"] == ["s256"]
    assert q["redirect_to"][0].endswith("/auth/callback")
    with c.session_transaction() as s:
        verifier = s["oauth_verifier"]
    expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    assert q["code_challenge"] == [expected]

    seen = []
    monkeypatch.setattr(app_module.db, "exchange_oauth_code",
                        lambda code, v: (seen.append((code, v)) or (_SESSION, None)))
    back = c.get("/auth/callback?code=abc")
    assert seen == [("abc", verifier)]
    assert back.status_code == 302 and back.headers["Location"].endswith("/complete-profile")


def test_a_callback_without_the_verifier_does_not_sign_in(monkeypatch, world):
    monkeypatch.setattr(app_module.db, "exchange_oauth_code", lambda *a: pytest.fail("exchanged"))
    page = app.test_client().get("/auth/callback?code=abc")
    assert page.status_code == 200 and "Google" in page.get_data(as_text=True)


def test_the_site_completion_page_saves_and_goes_home(monkeypatch, world):
    monkeypatch.setattr(app_module.db, "get_family_settings", lambda *a, **k: {})
    c = app.test_client()
    with c.session_transaction() as s:
        s["user_id"] = _USER
        s["family_id"] = "own-fam"
    page = c.get("/complete-profile")
    assert page.status_code == 200 and 'name="phone"' in page.get_data(as_text=True)
    done = c.post("/complete-profile", data={"first_name": "אור", "last_name": "שניאור",
                                             "phone": "0501234567", "invite_code": ""})
    assert done.status_code == 302 and world["joined"] == []
