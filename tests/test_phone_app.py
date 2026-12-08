"""The server side of the phone app (Matan, 5.12).

The app from the store talks to the same `/api/` routes as the site. What it
cannot share with a browser is here: a session that travels in headers and not
in a cookie, sign-in and signup that answer with data and not with a page, and
a way to retire an old version."""
import time
from pathlib import Path

import pytest

from backend import app as app_module
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_IOS = {"X-SF-Client": "ios/1.0.0"}
_USER = "00000000-0000-0000-0000-00000000000a"


class _Obj:
    def __init__(self, **fields):
        self.__dict__.update(fields)


def _auth_answer(access="access-1", refresh="refresh-1"):
    return _Obj(user=_Obj(id=_USER, email="dana@example.com"),
                session=_Obj(access_token=access, refresh_token=refresh,
                             expires_at=time.time() + 3000))


@pytest.fixture(autouse=True)
def _clean_rate_limit_counters():
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def server(monkeypatch):
    """A database that knows one person, `dana@example.com` / `050-1234567`,
    with the password `right`."""
    db = app_module.db
    calls = []
    monkeypatch.setattr(db, "set_auth_token", lambda _t: None)
    monkeypatch.setattr(db, "log_login_event", lambda *a, **k: None)
    monkeypatch.setattr(db, "get_email_by_phone",
                        lambda phone: "dana@example.com" if phone == "0501234567" else None)
    monkeypatch.setattr(db, "sign_in", lambda email, password: (
        (_auth_answer(), None) if (email, password) == ("dana@example.com", "right")
        else (None, "Invalid login credentials")))
    monkeypatch.setattr(db, "fetch_profile", lambda _uid: (
        {"name": "דנה לוי", "avatar_initial": "ד", "family_id": "fam-1"}, True))
    monkeypatch.setattr(db, "web_session_open", lambda sid, *a: calls.append(("open", sid)))
    monkeypatch.setattr(db, "web_session_close", lambda sid: calls.append(("close", sid)))
    monkeypatch.setattr(db, "web_session_get", lambda _sid: None)
    monkeypatch.setattr(db, "push_unsubscribe_on_signout", lambda e: calls.append(("unsubscribe", e)))
    monkeypatch.setattr(db, "sign_out_session",
                        lambda access, refresh: calls.append(("revoke", access, refresh)))
    app.config["TESTING"] = True
    return calls


def _noop():
    from flask import session
    return {"user": session.get("user_id")}


app.add_url_rule("/api/__test/whoami", "test_app_whoami", app_module.login_required(_noop))


def _sign_in(client, **over):
    body = {"identifier": "dana@example.com", "password": "right", **over}
    return client.post("/api/auth/login", json=body, headers=_IOS)


def _bearer(token, client="ios/1.0.0"):
    return {"X-SF-Client": client, "Authorization": f"Bearer {token}"}


# ─── Signing in ─────────────────────────────────────────────────────────────

def test_signing_in_answers_with_data_and_a_session_in_a_header(server):
    answer = _sign_in(app.test_client())

    assert answer.status_code == 200
    assert answer.get_json() == {"status": "ok", "user": {"name": "דנה", "avatar_initial": "ד"}}
    assert answer.headers.get("X-SF-Session"), "the app got nothing to keep"
    assert "Set-Cookie" not in answer.headers, "the app's session must not also live in a cookie"
    assert answer.headers["Cache-Control"] == "no-store"


def test_the_session_from_the_header_opens_every_api_route(server):
    client = app.test_client()
    token = _sign_in(client).headers["X-SF-Session"]

    fresh = app.test_client()      # no cookies at all, like the app
    answer = fresh.get("/api/__test/whoami", headers=_bearer(token))

    assert answer.status_code == 200 and answer.get_json() == {"user": _USER}


def test_a_phone_number_signs_in_too(server):
    assert _sign_in(app.test_client(), identifier="050-1234567").status_code == 200


def test_a_wrong_password_is_a_401_with_the_site_s_own_message(server):
    answer = _sign_in(app.test_client(), password="wrong")

    assert answer.status_code == 401
    assert answer.get_json() == {"error": app_module._login_error("Invalid login credentials")}
    assert not answer.headers.get("X-SF-Session")


def test_an_empty_form_is_refused_before_asking_the_database(server, monkeypatch):
    monkeypatch.setattr(app_module.db, "sign_in",
                        lambda *a: pytest.fail("asked the database about an empty form"))
    for body in ({}, {"identifier": "dana@example.com"}, {"identifier": 5, "password": ["x"]}):
        answer = app.test_client().post("/api/auth/login", json=body, headers=_IOS)
        assert answer.status_code == 422 and answer.get_json()["error"]


def test_the_sign_in_route_is_limited_like_the_form(server):
    client = app.test_client()
    codes = [_sign_in(client, password="wrong").status_code for _ in range(12)]
    assert 429 in codes and codes[:10] == [401] * 10


def test_a_browser_is_not_served_here(server):
    """These routes hand the session back in a header. A browser would lose it,
    and a cross-site form must not be able to sign anyone in."""
    client = app.test_client()
    for path in ("/api/auth/login", "/api/auth/signup", "/api/auth/logout"):
        answer = client.post(path, json={"identifier": "dana@example.com", "password": "right"})
        assert answer.status_code == 400, path
        assert "Set-Cookie" not in answer.headers and not answer.headers.get("X-SF-Session")


# ─── The session itself ─────────────────────────────────────────────────────

def test_a_forged_or_missing_session_is_just_a_guest(server):
    client = app.test_client()
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    for headers in (_IOS, _bearer("made-up"), _bearer(token[:-3] + "abc"),
                    {**_IOS, "Authorization": f"Basic {token}"}):
        answer = client.get("/api/__test/whoami", headers=headers)
        assert answer.status_code == 401, headers


def test_the_app_never_borrows_a_browser_cookie(server):
    """One device, one place the session lives: an app request with a cookie but
    no `Authorization` is a guest."""
    client = app.test_client()
    with client.session_transaction() as sess:
        sess["user_id"] = _USER
    assert client.get("/api/__test/whoami").status_code == 200
    assert client.get("/api/__test/whoami", headers=_IOS).status_code == 401


def test_a_browser_cannot_use_the_header_instead_of_its_cookie(server):
    """Without `X-SF-Client` an `Authorization` header means nothing, so the
    site's behaviour is exactly what it was."""
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    answer = app.test_client().get("/api/__test/whoami",
                                   headers={"Authorization": f"Bearer {token}"})
    assert answer.status_code == 401


def test_the_header_session_is_only_for_api_routes(server):
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    answer = app.test_client().get("/settings", headers=_bearer(token))
    assert answer.status_code in (301, 302), "a page address was opened by an app session"


def test_a_refreshed_token_goes_back_to_the_app(server, monkeypatch):
    """Supabase's token lives an hour. The refresh happens on the server; the app
    must get the new session or its next request carries a dead token."""
    serializer = app.session_interface.get_signing_serializer(app)
    data = serializer.loads(_sign_in(app.test_client()).headers["X-SF-Session"])
    data["token_expires_at"] = 0                       # the hour is over
    token = serializer.dumps(data)
    monkeypatch.setattr(app_module.db, "web_session_rotate", lambda *a: None)
    monkeypatch.setattr(app_module.db, "refresh_session",
                        lambda _t: (_auth_answer("access-2", "refresh-2"), None, False))

    answer = app.test_client().get("/api/__test/whoami", headers=_bearer(token))

    renewed = answer.headers.get("X-SF-Session")
    assert answer.status_code == 200 and renewed and renewed != token
    assert serializer.loads(renewed)["refresh_token"] == "refresh-2"


def test_a_failed_refresh_does_not_overwrite_what_the_app_holds(server, monkeypatch):
    """The same freeze as the cookie's: a refresh that failed for a moment must
    not replace a good session on the phone."""
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    serializer = app.session_interface.get_signing_serializer(app)
    data = serializer.loads(token)
    data["token_expires_at"] = time.time() + 60        # inside the refresh window, still valid
    token = serializer.dumps(data)
    monkeypatch.setattr(app_module.db, "refresh_session", lambda _t: (None, "timeout", False))

    answer = app.test_client().get("/api/__test/whoami", headers=_bearer(token))

    assert answer.status_code == 200
    assert "X-SF-Session" not in answer.headers


def test_a_session_older_than_ninety_days_is_over(server, monkeypatch):
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    from datetime import timedelta
    assert app.permanent_session_lifetime == timedelta(days=90)
    # The window itself can't be waited out in a test: shrink it to nothing
    monkeypatch.setattr(app, "permanent_session_lifetime", timedelta(seconds=-1))
    assert app.test_client().get("/api/__test/whoami", headers=_bearer(token)).status_code == 401


# ─── Signing out ────────────────────────────────────────────────────────────

def test_signing_out_closes_the_session_and_tells_the_app_to_forget_it(server):
    calls = server
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    sid = next(sid for kind, sid in calls if kind == "open")

    answer = app.test_client().post("/api/auth/logout", headers=_bearer(token))

    assert answer.status_code == 200 and answer.get_json() == {"status": "ok"}
    assert answer.headers.get("X-SF-Session") == "", "the app was not told to forget its session"
    assert ("close", sid) in calls


def test_signing_out_revokes_the_session_at_supabase(server):
    """The value the phone held contains a refresh token. Forgetting it on the
    phone is not enough: a copy of it (a backup, a proxy) could be renewed for
    90 days (security review, 5.12)."""
    calls = server
    token = _sign_in(app.test_client()).headers["X-SF-Session"]

    app.test_client().post("/api/auth/logout", headers=_bearer(token))

    assert ("revoke", "access-1", "refresh-1") in calls


def test_the_site_s_sign_out_revokes_it_too(server):
    calls = server
    client = app.test_client()
    client.post("/login", data={"identifier": "dana@example.com", "password": "right"})

    client.post("/logout")

    assert ("revoke", "access-1", "refresh-1") in calls


def test_a_revocation_that_fails_still_signs_out(server, monkeypatch):
    def broken(*_a):
        return False
    monkeypatch.setattr(app_module.db, "sign_out_session", broken)
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    answer = app.test_client().post("/api/auth/logout", headers=_bearer(token))
    assert answer.status_code == 200 and answer.headers.get("X-SF-Session") == ""


class _FakeAuth:
    """Supabase's auth client, as far as `sign_out_session` uses it."""

    def __init__(self, live):
        self.live, self.seen = set(live), []
        self.admin = self

    def sign_out(self, jwt, scope):
        self.seen.append(("sign_out", jwt, scope))
        if jwt not in self.live:
            raise RuntimeError("token is expired")

    def refresh_session(self, refresh):
        self.seen.append(("refresh", refresh))
        if refresh != "refresh-1":
            raise RuntimeError("Invalid Refresh Token")
        self.live.add("access-2")
        return _Obj(session=_Obj(access_token="access-2", refresh_token="refresh-2"))


def _supabase(monkeypatch, live):
    from backend import supabase_config as real_db
    auth = _FakeAuth(live)
    monkeypatch.setattr(real_db, "get_client", lambda: _Obj(auth=auth))
    monkeypatch.setattr(real_db, "_forget_auth_session", lambda _c: None)
    return real_db, auth


def test_revoking_ends_this_session_only(monkeypatch):
    """`local`: the person's other devices stay signed in."""
    real_db, auth = _supabase(monkeypatch, live={"access-1"})
    assert real_db._real_sign_out_session("access-1", "refresh-1") is True
    assert auth.seen == [("sign_out", "access-1", "local")]


def test_an_access_token_that_ran_out_is_renewed_to_revoke(monkeypatch):
    """Supabase revokes only for a live access token, and signing out an hour
    after the last use is the common case, not the rare one."""
    real_db, auth = _supabase(monkeypatch, live=set())
    assert real_db._real_sign_out_session("access-1", "refresh-1") is True
    assert auth.seen == [("sign_out", "access-1", "local"), ("refresh", "refresh-1"),
                         ("sign_out", "access-2", "local")]


def test_a_session_supabase_no_longer_knows_is_not_an_error(monkeypatch):
    real_db, _auth = _supabase(monkeypatch, live=set())
    assert real_db._real_sign_out_session("access-1", "refresh-gone") is False


def test_signing_out_twice_is_not_an_error(server):
    assert app.test_client().post("/api/auth/logout", headers=_IOS).status_code == 200


def test_signing_in_over_an_open_session_closes_the_old_one(server):
    """Another family member signs in on the same phone: the first session must
    not stay alive in the database with nobody holding it."""
    calls = server
    client = app.test_client()
    token = _sign_in(client).headers["X-SF-Session"]
    first = calls[-1][1]

    answer = client.post("/api/auth/login", json={"identifier": "dana@example.com", "password": "right"},
                         headers=_bearer(token))

    assert answer.status_code == 200
    assert ("close", first) in calls


def test_nothing_of_the_previous_person_stays_in_the_new_session(server, monkeypatch):
    """A shared phone: the first person's notification subscription and
    half-finished email change must not ride along into the next person's
    session, and their notifications must stop reaching this phone."""
    calls = server
    serializer = app.session_interface.get_signing_serializer(app)
    data = serializer.loads(_sign_in(app.test_client()).headers["X-SF-Session"])
    data.update(push_endpoint="https://push.example/first", pending_email="first@example.com",
                recurring_synced="2026-12-01")
    monkeypatch.setattr(app_module.db, "sign_in", lambda *_a: (_auth_answer("access-2", "refresh-2"), None))

    answer = app.test_client().post("/api/auth/login",
                                    json={"identifier": "dana@example.com", "password": "right"},
                                    headers=_bearer(serializer.dumps(data)))

    held = serializer.loads(answer.headers["X-SF-Session"])
    assert answer.status_code == 200
    assert not {"push_endpoint", "pending_email", "recurring_synced"} & set(held)
    assert held["refresh_token"] == "refresh-2" and held["user_id"] == _USER and held["sid"] != data["sid"]
    assert ("unsubscribe", "https://push.example/first") in calls
    assert ("revoke", "access-1", "refresh-1") in calls
    assert ("revoke", "access-2", "refresh-2") not in calls


def test_a_failed_sign_in_leaves_the_open_session_alone(server):
    calls = server
    token = _sign_in(app.test_client()).headers["X-SF-Session"]
    answer = app.test_client().post("/api/auth/login",
                                    json={"identifier": "dana@example.com", "password": "wrong"},
                                    headers=_bearer(token))
    assert answer.status_code == 401
    assert not [c for c in calls if c[0] in ("close", "revoke")]


# ─── Signing up ─────────────────────────────────────────────────────────────

_NEW = {"first_name": "נועה", "last_name": "כהן", "email": "noa@example.com",
        "phone": "052-9876543", "password": "Tr0ub4dor&3xyz"}


@pytest.fixture
def signups(server, monkeypatch):
    made = []

    def sign_up(email, password, name, phone, **_):
        made.append({"email": email, "name": name, "phone": phone})
        return _auth_answer(), None
    monkeypatch.setattr(app_module.db, "sign_up", sign_up)
    return made


def test_signing_up_opens_the_account_and_signs_in(signups):
    answer = app.test_client().post("/api/auth/signup", json=_NEW, headers=_IOS)

    assert answer.status_code == 200
    assert answer.get_json()["signed_in"] is True and answer.get_json()["user"]["name"]
    assert answer.headers.get("X-SF-Session")
    assert signups == [{"email": "noa@example.com", "name": "נועה כהן", "phone": "0529876543"}]


@pytest.mark.parametrize("change", [
    {"email": "noa@gmail"}, {"phone": "1"}, {"password": "123"}, {"first_name": " "},
    {"last_name": None},
])
def test_signup_checks_what_the_form_checks(signups, change):
    answer = app.test_client().post("/api/auth/signup", json={**_NEW, **change}, headers=_IOS)

    assert answer.status_code == 422 and answer.get_json()["error"]
    assert signups == [], "an account was opened from details the site would refuse"


def test_signup_with_an_invite_code_joins_that_family(signups, monkeypatch):
    joined = []
    monkeypatch.setattr(app_module.db, "join_family_by_code",
                        lambda code: (joined.append(code) or "fam-9", None))
    monkeypatch.setattr(app_module, "_notify_owner_about_family", lambda *a, **k: None)

    answer = app.test_client().post("/api/auth/signup",
                                    json={**_NEW, "invite_code": " ab12-cd "}, headers=_IOS)

    assert answer.status_code == 200 and joined == ["AB12CD"]


def test_an_account_that_exists_gets_the_site_s_careful_message(server, monkeypatch):
    monkeypatch.setattr(app_module.db, "sign_up", lambda *a, **k: (None, "User already registered"))
    answer = app.test_client().post("/api/auth/signup", json=_NEW, headers=_IOS)
    assert answer.status_code == 422 and "ייתכן שכבר יש חשבון" in answer.get_json()["error"]


def test_signup_without_a_session_sends_the_app_to_sign_in(server, monkeypatch):
    """Email confirmation turned on one day: the account exists, nobody is signed
    in, and the app must say so instead of opening an empty home."""
    monkeypatch.setattr(app_module.db, "sign_up",
                        lambda *a, **k: (_Obj(user=_Obj(id=_USER, email="noa@example.com"), session=None), None))
    answer = app.test_client().post("/api/auth/signup", json=_NEW, headers=_IOS)

    body = answer.get_json()
    assert answer.status_code == 200 and body["signed_in"] is False and body["message"]
    assert body["needs_code"] is True and body["email"] == "noa@example.com"
    assert "noa@example.com" in body["message"]
    assert not answer.headers.get("X-SF-Session")


# ─── Retiring an old version ────────────────────────────────────────────────

def test_the_app_can_ask_which_version_is_needed(monkeypatch):
    monkeypatch.setenv("APP_MIN_VERSION_IOS", "1.2.0")
    monkeypatch.setenv("APP_STORE_URL_IOS", "https://apps.apple.com/app/id1")
    answer = app.test_client().get("/api/app/config")

    assert answer.status_code == 200
    assert answer.get_json()["ios"] == {"min_version": "1.2.0", "latest_version": None,
                                        "store_url": "https://apps.apple.com/app/id1"}
    assert answer.get_json()["android"]["min_version"] is None


def test_an_old_version_is_told_to_update(server, monkeypatch):
    monkeypatch.setenv("APP_MIN_VERSION_IOS", "1.2.0")
    monkeypatch.setenv("APP_STORE_URL_IOS", "https://apps.apple.com/app/id1")
    old = {"X-SF-Client": "ios/1.1.9"}

    answer = app.test_client().post("/api/auth/login",
                                    json={"identifier": "dana@example.com", "password": "right"},
                                    headers=old)

    assert answer.status_code == 426
    assert answer.get_json() == {"error": "צריך לעדכן את האפליקציה כדי להמשיך",
                                 "update_required": True,
                                 "store_url": "https://apps.apple.com/app/id1"}
    # …and the one route that says which version is needed still answers
    assert app.test_client().get("/api/app/config", headers=old).status_code == 200


@pytest.mark.parametrize("version", ["1.2.0", "1.2", "1.10.0", "2.0.0"])
def test_a_current_version_passes(server, monkeypatch, version):
    monkeypatch.setenv("APP_MIN_VERSION_IOS", "1.2.0")
    answer = app.test_client().get("/api/__test/whoami", headers={"X-SF-Client": f"ios/{version}"})
    assert answer.status_code == 401, "blocked, or let in without a session"


def test_nothing_is_blocked_until_a_minimum_is_set(server, monkeypatch):
    monkeypatch.delenv("APP_MIN_VERSION_IOS", raising=False)
    assert _sign_in(app.test_client()).status_code == 200


def test_the_minimum_never_touches_the_site(monkeypatch):
    monkeypatch.setenv("APP_MIN_VERSION_IOS", "9.0.0")
    assert app.test_client().get("/health").status_code == 200
    # a header that is not the app's exact form is not the app
    for odd in ("ios", "ios/abc", "web/1.0.0", "ios/1.0.0; drop"):
        assert app.test_client().get("/api/app/config", headers={"X-SF-Client": odd}).status_code == 200


# ─── The site is untouched ──────────────────────────────────────────────────

def test_the_site_still_signs_in_with_a_cookie_and_a_redirect(server):
    client = app.test_client()
    answer = client.post("/login", data={"identifier": "dana@example.com", "password": "right"})

    assert answer.status_code == 302
    assert any("session=" in c for c in answer.headers.getlist("Set-Cookie"))
    assert "X-SF-Session" not in answer.headers
    assert client.get("/api/__test/whoami").status_code == 200


def test_the_site_s_wrong_password_still_returns_the_form(server):
    answer = app.test_client().post("/login", data={"identifier": "dana@example.com", "password": "no"})
    assert answer.status_code == 200 and "text/html" in answer.content_type


def test_the_app_document_lists_every_route_made_for_the_app():
    doc = (_ROOT / "docs/app-api.md").read_text(encoding="utf-8")
    for path in ("/api/auth/login", "/api/auth/signup", "/api/auth/logout", "/api/app/config",
                 "X-SF-Client", "X-SF-Session", "Authorization: Bearer"):
        assert path in doc, f"docs/app-api.md does not mention {path}"
