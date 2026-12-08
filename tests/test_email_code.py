"""Confirming a new account with the code from the email (8.12.2026).

Email confirmation is on, so sign-up opens no session. The code typed in the
app or on the site confirms the email and signs in at once, joining the
invited family if the person signed up with a code."""
from types import SimpleNamespace

import pytest

from backend import app as app_module
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_USER = "55555555-5555-5555-5555-555555555555"
_IOS = {"X-SF-Client": "ios/1.0.0"}
_SESSION = {"access_token": "acc", "refresh_token": "ref", "expires_at": 9999999999,
            "user": {"id": _USER, "email": "noa@example.com",
                     "user_metadata": {"invite_code": "ab12cd"}}}


@pytest.fixture(autouse=True)
def fresh():
    app.config["TESTING"] = True
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def begun(monkeypatch):
    calls = []

    def begin(*a, **k):
        calls.append((a, k))
        from flask import session
        session["user_id"] = a[0]
        session["family_id"] = "fam"
        return None
    monkeypatch.setattr(app_module, "_begin_session", begin)
    monkeypatch.setattr(app_module, "_app_user", lambda: {"name": "נועה", "avatar_initial": "נ"})
    return calls


def test_the_right_code_signs_in_and_carries_the_invite(monkeypatch, begun):
    seen = []
    monkeypatch.setattr(app_module.db, "verify_signup_code",
                        lambda email, code: (seen.append((email, code)) or (_SESSION, None)))
    answer = app.test_client().post("/api/auth/verify",
                                    json={"email": " noa@example.com ", "code": "4821 3590"},
                                    headers=_IOS)
    assert answer.status_code == 200 and answer.get_json()["user"]["name"]
    assert seen == [("noa@example.com", "48213590")]
    args, kwargs = begun[0]
    assert args[0] == _USER and args[2] == "acc" and kwargs["pending_invite"] == "AB12CD"


@pytest.mark.parametrize("err,expected", [
    ("Token has expired or is invalid", "הקוד שגוי"),
    ("For security purposes, rate limit exceeded", "יותר מדי ניסיונות"),
    ("http 500", "האימות נכשל"),
])
def test_a_wrong_code_says_why_and_signs_nobody_in(monkeypatch, begun, err, expected):
    monkeypatch.setattr(app_module.db, "verify_signup_code", lambda e, c: (None, err))
    answer = app.test_client().post("/api/auth/verify",
                                    json={"email": "noa@example.com", "code": "1"}, headers=_IOS)
    assert answer.status_code == 401 and expected in answer.get_json()["error"]
    assert begun == []


def test_an_empty_code_never_reaches_supabase(monkeypatch, begun):
    monkeypatch.setattr(app_module.db, "verify_signup_code",
                        lambda *a: pytest.fail("asked Supabase"))
    answer = app.test_client().post("/api/auth/verify",
                                    json={"email": "noa@example.com", "code": "  "}, headers=_IOS)
    assert answer.status_code == 401


def test_resend_always_says_sent(monkeypatch):
    asked = []
    monkeypatch.setattr(app_module.db, "resend_signup_code",
                        lambda email: (asked.append(email) or (False, "User not found")))
    answer = app.test_client().post("/api/auth/resend", json={"email": "x@example.com"}, headers=_IOS)
    assert answer.status_code == 200 and answer.get_json()["status"] == "ok"
    assert asked == ["x@example.com"]


def test_the_site_code_screen_signs_in(monkeypatch, begun):
    monkeypatch.setattr(app_module.db, "verify_signup_code", lambda e, c: (_SESSION, None))
    c = app.test_client()
    page = c.get("/verify-email?email=noa@example.com").get_data(as_text=True)
    assert "noa@example.com" in page and 'autocomplete="one-time-code"' in page
    answer = c.post("/verify-email", data={"email": "noa@example.com", "code": "48213590"})
    assert answer.status_code == 302 and begun


def test_the_site_code_screen_shows_a_wrong_code(monkeypatch, begun):
    monkeypatch.setattr(app_module.db, "verify_signup_code",
                        lambda e, c: (None, "Token has expired or is invalid"))
    answer = app.test_client().post("/verify-email", data={"email": "noa@example.com", "code": "1"})
    assert answer.status_code == 200 and "הקוד שגוי" in answer.get_data(as_text=True)
    assert begun == []


def test_the_site_can_send_a_new_code(monkeypatch):
    asked = []
    monkeypatch.setattr(app_module.db, "resend_signup_code", lambda e: (asked.append(e) or (True, None)))
    page = app.test_client().post("/verify-email", data={"email": "noa@example.com", "resend": "1"})
    assert "שלחנו קוד חדש" in page.get_data(as_text=True) and asked == ["noa@example.com"]


def test_verify_and_resend_send_the_users_address(monkeypatch):
    """Both go through `_auth_post`, so they get the forwarding too."""
    import httpx
    from backend import supabase_config as db
    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "anon")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_t")
    sent = []

    class R:
        status_code = 200

        def json(self):
            return _SESSION

    monkeypatch.setattr(httpx, "post", lambda url, headers=None, json=None, timeout=None:
                        (sent.append((url, headers, json)) or R()))
    with app.test_request_context("/", environ_base={"REMOTE_ADDR": "203.0.113.9"}):
        data, err = db.verify_signup_code("noa@example.com", "48213590")
    assert err is None and data["access_token"] == "acc"
    url, headers, body = sent[0]
    assert url.endswith("/auth/v1/verify") and body == {"type": "signup", "email": "noa@example.com",
                                                        "token": "48213590"}
    assert headers["Sb-Forwarded-For"] == "203.0.113.9" and headers["apikey"] == "sb_secret_t"


def test_signing_in_before_the_code_sends_a_new_one_and_asks_for_it(monkeypatch):
    sent = []
    monkeypatch.setattr(app_module.db, "sign_in", lambda e, p: (None, "Email not confirmed"))
    monkeypatch.setattr(app_module.db, "resend_signup_code", lambda e: (sent.append(e) or (True, None)))
    c = app.test_client()

    answer = c.post("/api/auth/login", json={"identifier": "noa@example.com", "password": "x"}, headers=_IOS)
    assert answer.status_code == 401
    assert answer.get_json()["needs_code"] is True and answer.get_json()["email"] == "noa@example.com"

    page = c.post("/login", data={"identifier": "noa@example.com", "password": "x"})
    assert page.status_code == 302 and "/verify-email" in page.headers["Location"]
    assert sent == ["noa@example.com", "noa@example.com"]


def test_a_wrong_password_is_still_just_a_wrong_password(monkeypatch):
    monkeypatch.setattr(app_module.db, "sign_in", lambda e, p: (None, "Invalid login credentials"))
    monkeypatch.setattr(app_module.db, "resend_signup_code", lambda e: pytest.fail("sent a code"))
    answer = app.test_client().post("/api/auth/login",
                                    json={"identifier": "noa@example.com", "password": "x"}, headers=_IOS)
    assert answer.status_code == 401 and "needs_code" not in answer.get_json()
