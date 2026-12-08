"""Supabase Auth sees each user's own address (8.12.2026).

The server calls Supabase Auth on the user's behalf, so without forwarding every
user shares the server's per-IP rate limit. With SUPABASE_SECRET_KEY set, the
calls carry the secret key and `Sb-Forwarded-For: <client ip>`.
"""
import pytest
from gotrue.errors import AuthApiError

from backend import supabase_config as db

pytestmark = pytest.mark.unit

SECRET = "sb_secret_test"
# `apiKey`, as supabase-py 2.5.3 spells it
ANON_HEADERS = {"apiKey": "anon-jwt", "Authorization": "Bearer anon-jwt", "X-Client-Info": "x"}


class Auth:
    def __init__(self, fail_first_with=None):
        self._headers = dict(ANON_HEADERS)
        self.seen = []
        self.fail_first_with = fail_first_with

    def _call(self, name):
        self.seen.append((name, dict(self._headers)))
        if self.fail_first_with and len(self.seen) == 1:
            raise AuthApiError("rejected", self.fail_first_with, None)
        return name

    def sign_in_with_password(self, creds):
        return self._call("sign_in")

    def sign_up(self, creds):
        return self._call("sign_up")

    def refresh_session(self, token):
        return self._call("refresh")

    def _remove_session(self):
        pass


class Client:
    def __init__(self, auth):
        self.auth = auth


@pytest.fixture
def flask_request():
    from flask import Flask
    app = Flask(__name__)
    with app.test_request_context("/login", environ_base={"REMOTE_ADDR": "203.0.113.7"}):
        yield


def _use(monkeypatch, auth):
    client = Client(auth)
    monkeypatch.setattr(db, "get_client", lambda: client)
    return client


def test_without_the_key_nothing_changes(monkeypatch, flask_request):
    monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
    auth = Auth()
    _use(monkeypatch, auth)
    db.sign_in("a@b.c", "pw")
    assert auth.seen == [("sign_in", ANON_HEADERS)]


def test_a_legacy_key_is_not_used_for_forwarding(monkeypatch, flask_request):
    # Supabase honours the header only with sb_secret_ keys
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "eyJ-legacy-service-role")
    auth = Auth()
    _use(monkeypatch, auth)
    db.sign_in("a@b.c", "pw")
    assert auth.seen == [("sign_in", ANON_HEADERS)]


@pytest.mark.parametrize("call,name", [
    (lambda: db.sign_in("a@b.c", "pw"), "sign_in"),
    (lambda: db.sign_up("a@b.c", "pw", "n"), "sign_up"),
    (lambda: db.refresh_session("rt"), "refresh"),
])
def test_with_the_key_the_client_address_is_forwarded(monkeypatch, flask_request, call, name):
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    auth = Auth()
    _use(monkeypatch, auth)
    call()
    sent_name, sent = auth.seen[0]
    assert sent_name == name
    assert sent["apikey"] == SECRET
    assert sent["Sb-Forwarded-For"] == "203.0.113.7"
    assert "Authorization" not in sent
    # exactly one key, whatever the spelling
    assert [k for k in sent if k.lower() == "apikey"] == ["apikey"]
    assert sent["X-Client-Info"] == "x"
    # and the shared client is left exactly as it was
    assert auth._headers == ANON_HEADERS


def test_outside_a_request_nothing_is_forwarded(monkeypatch):
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    auth = Auth()
    _use(monkeypatch, auth)
    db.sign_in("a@b.c", "pw")
    assert auth.seen == [("sign_in", ANON_HEADERS)]


def test_a_rejected_key_falls_back_to_the_old_way(monkeypatch, flask_request):
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    auth = Auth(fail_first_with=401)
    _use(monkeypatch, auth)
    response, err = db.sign_in("a@b.c", "pw")
    assert err is None and response == "sign_in"
    assert len(auth.seen) == 2
    assert auth.seen[1][1] == ANON_HEADERS
    assert auth._headers == ANON_HEADERS


def test_a_wrong_password_is_not_retried(monkeypatch, flask_request):
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    auth = Auth(fail_first_with=400)
    _use(monkeypatch, auth)
    response, err = db.sign_in("a@b.c", "wrong")
    assert response is None and err
    assert len(auth.seen) == 1
    assert auth._headers == ANON_HEADERS


def test_password_reset_forwards_and_falls_back(monkeypatch, flask_request):
    import httpx
    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "anon-jwt")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    sent = []

    class R:
        def __init__(self, code):
            self.status_code = code

        def json(self):
            return {}

    def post(url, params=None, headers=None, json=None, timeout=None):
        sent.append(headers)
        return R(401 if len(sent) == 1 else 200)

    monkeypatch.setattr(httpx, "post", post)
    ok, err = db.send_reset_email("a@b.c", "https://x/reset")
    assert ok and err is None
    assert sent[0]["apikey"] == SECRET and sent[0]["Sb-Forwarded-For"] == "203.0.113.7"
    assert sent[1]["apikey"] == "anon-jwt" and "Sb-Forwarded-For" not in sent[1]
