"""Notifications for the phone app (Matan approved, 6.12.2026).

The app from the store has no Web Push: its device has one token of Expo's
push service, kept in `app_push_devices`. The database returns those devices
beside the browsers' subscriptions, the token in `endpoint`, and the server
tells them apart by the token's shape.

  · Unit: what goes to Expo and what comes back; the route that registers a
    device; signing out forgets it.
  · Against the real database: a device is its owner's alone, and only the
    server's secret removes it without a user.
"""
import os
import secrets as _secrets

import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from backend import app as app_module
from backend import push
from backend import supabase_config as db
from backend.app import app, limiter

_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"
_TOKEN = "ExponentPushToken[abcDEF123_-xyz456]"
_MESSAGE = {"title": "נובמבר נסגר", "body": "הכנסות ₪1", "url": "/?month_recap=2026-11", "tag": "month-closed"}


def _expo(monkeypatch, tickets=None, status=200):
    """Stands in for both services; records what was posted where."""
    posts = []

    class _Client:
        def __init__(self, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): return False

        def post(self, url, json=None, content=None, headers=None):
            posts.append((url, json))
            answer = {"data": tickets if tickets is not None else [{"status": "ok"} for _ in json or []]}
            code = status if json is not None else 201
            return type("R", (), {"status_code": code, "json": staticmethod(lambda: answer)})()
    monkeypatch.setattr(push.httpx, "Client", _Client)
    return posts


# ─── Unit: sending ────────────────────────────────────────────────────────────

@pytest.mark.unit
@pytest.mark.parametrize("value,ok", [
    (_TOKEN, True),
    ("ExponentPushToken[]", False),
    ("ExponentPushToken[abc def 123]", False),
    ("https://exp.host/ExponentPushToken[abcDEF123456]", False),
    ("ExponentPushToken[abcDEF123456]\nx", False),
    ("https://fcm.googleapis.com/x", False),
    (None, False),
])
def test_only_a_real_token_counts_as_an_app_device(value, ok):
    assert push.is_app_token(value) is ok


@pytest.mark.unit
def test_an_app_device_gets_the_message_without_the_browsers_keys(monkeypatch):
    monkeypatch.delenv("VAPID_PRIVATE_KEY", raising=False)
    posts = _expo(monkeypatch)
    dead = push.send([{"endpoint": _TOKEN, "p256dh": "", "auth": ""},
                      {"endpoint": _TOKEN, "p256dh": "", "auth": ""},          # the same phone twice: one message
                      {"endpoint": "https://fcm.googleapis.com/x", "p256dh": "a", "auth": "b"}], _MESSAGE)
    assert dead == []
    assert posts == [("https://exp.host/--/api/v2/push/send", [
        {"to": _TOKEN, "title": "נובמבר נסגר", "body": "הכנסות ₪1", "sound": "default",
         "data": {"url": "/?month_recap=2026-11"}}])]


@pytest.mark.unit
def test_a_phone_that_removed_the_app_is_reported(monkeypatch):
    other = "ExponentPushToken[otherDevice000]"
    _expo(monkeypatch, tickets=[{"status": "ok"},
                                {"status": "error", "details": {"error": "DeviceNotRegistered"}}])
    assert push.send([{"endpoint": _TOKEN}, {"endpoint": other}], _MESSAGE) == [other]


@pytest.mark.unit
def test_another_error_from_the_service_forgets_nobody(monkeypatch):
    _expo(monkeypatch, tickets=[{"status": "error", "details": {"error": "MessageRateExceeded"}}])
    assert push.send([{"endpoint": _TOKEN}], _MESSAGE) == []
    _expo(monkeypatch, status=500)
    assert push.send([{"endpoint": _TOKEN}], _MESSAGE) == []


@pytest.mark.unit
def test_browsers_and_phones_are_each_sent_their_own_way(monkeypatch):
    private, _ = push.generate_vapid_keys()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    ua = ec.generate_private_key(ec.SECP256R1())
    sub = {"p256dh": push.b64u(push._point(ua.public_key())), "auth": push.b64u(b"0123456789abcdef")}
    posts = _expo(monkeypatch)
    push.send([dict(sub, endpoint="https://fcm.googleapis.com/ok"), {"endpoint": _TOKEN, "p256dh": "", "auth": ""}],
              _MESSAGE)
    assert [url for url, _ in posts] == ["https://exp.host/--/api/v2/push/send", "https://fcm.googleapis.com/ok"]


@pytest.mark.unit
def test_the_background_send_goes_out_for_a_phone_without_the_browsers_keys(monkeypatch):
    monkeypatch.delenv("VAPID_PRIVATE_KEY", raising=False)
    started = []

    class _Thread:
        def __init__(self, target, args, daemon): started.append(args)
        def start(self): pass
    monkeypatch.setattr(push.threading, "Thread", _Thread)
    push.send_in_background([{"endpoint": "https://fcm.googleapis.com/x"}], _MESSAGE)
    assert started == []
    push.send_in_background([{"endpoint": _TOKEN}], _MESSAGE)
    assert len(started) == 1


# ─── Unit: the route ──────────────────────────────────────────────────────────

@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"], sess["family_id"] = _ME, _FAM
        yield c
    limiter.reset()


@pytest.mark.unit
def test_registering_validates_and_remembers_the_device(client, monkeypatch):
    calls = []
    monkeypatch.setattr(app_module.db, "app_push_register", lambda token: calls.append(token) or True)
    assert client.post("/api/push/app-device", json={"token": _TOKEN}).status_code == 200
    with client.session_transaction() as sess:
        assert sess["push_endpoint"] == _TOKEN
    for bad in ("https://fcm.googleapis.com/x", "ExponentPushToken[]", "", None):
        assert client.post("/api/push/app-device", json={"token": bad}).status_code == 422
    assert calls == [_TOKEN]


@pytest.mark.unit
def test_a_failed_registration_is_said_and_not_remembered(client, monkeypatch):
    monkeypatch.setattr(app_module.db, "app_push_register", lambda token: False)
    answer = client.post("/api/push/app-device", json={"token": _TOKEN})
    assert answer.status_code == 500 and "נסו שוב" in answer.get_json()["error"]
    with client.session_transaction() as sess:
        assert "push_endpoint" not in sess


@pytest.mark.unit
def test_registering_needs_a_session():
    app.config["TESTING"] = True
    with app.test_client() as c:
        assert c.post("/api/push/app-device", json={"token": _TOKEN}).status_code in (401, 302)


@pytest.mark.unit
def test_signing_out_forgets_the_phone(client, monkeypatch):
    gone = []
    monkeypatch.setattr(app_module.db, "app_push_register", lambda token: True)
    monkeypatch.setattr(app_module.db, "push_unsubscribe_on_signout", gone.append)
    client.post("/api/push/app-device", json={"token": _TOKEN})
    client.post("/logout")
    assert gone == [_TOKEN]


@pytest.mark.unit
def test_turning_off_deletes_from_the_table_the_device_is_in(monkeypatch):
    tables = []

    class _Client:
        def table(self, name):
            tables.append(name)
            return self

        def delete(self): return self
        def eq(self, column, value):
            tables.append((column, value))
            return self

        def execute(self): return None
    monkeypatch.setattr(db, "get_client", lambda: _Client())
    db.push_unsubscribe(_TOKEN)
    db.push_unsubscribe("https://fcm.googleapis.com/x")
    assert tables == ["app_push_devices", ("token", _TOKEN),
                      "push_subscriptions", ("endpoint", "https://fcm.googleapis.com/x")]


# ─── Against the real database ───────────────────────────────────────────────

def _mine(family, token):
    db.set_auth_token(family["token"])
    return db.get_client().table("app_push_devices").select("token").eq("token", token).execute().data


@pytest.fixture
def phone_of_a(family_a):
    token = f"ExponentPushToken[pytest{_secrets.token_hex(8)}]"
    db.set_auth_token(family_a["token"])
    assert db.app_push_register(token)
    yield token
    db.set_auth_token(family_a["token"])
    db.push_unsubscribe(token)


def test_a_device_is_its_owners_alone(phone_of_a, family_a, family_b):
    try:
        assert len(_mine(family_a, phone_of_a)) == 1
        assert _mine(family_b, phone_of_a) == []
        db.push_unsubscribe(phone_of_a)                      # as B: not theirs to delete
        assert len(_mine(family_a, phone_of_a)) == 1
        # Another family's notifications never reach it
        db.set_auth_token(family_b["token"])
        assert phone_of_a not in [row["endpoint"] for row in db.push_family_targets()]
    finally:
        db.set_auth_token(family_a["token"])


def test_the_database_refuses_what_is_not_a_token(family_a):
    db.set_auth_token(family_a["token"])
    assert db.app_push_register("https://evil.example.com/x") is False


def test_only_the_secret_removes_a_device_without_a_user(phone_of_a, family_a):
    if not os.environ.get("LOGIN_LOOKUP_SECRET"):
        pytest.skip("no LOGIN_LOOKUP_SECRET in the local .env")
    try:
        db.set_auth_token("")
        client = db.get_client()
        assert client.rpc("push_unsubscribe_endpoint", {"p_endpoint": phone_of_a, "p_secret": "wrong"}).execute().data == 0
        client.rpc("push_forget", {"p_secret": "wrong", "p_endpoints": [phone_of_a]}).execute()
        assert len(_mine(family_a, phone_of_a)) == 1
        db.set_auth_token("")
        db.push_unsubscribe_on_signout(phone_of_a)
        assert _mine(family_a, phone_of_a) == []
    finally:
        db.set_auth_token(family_a["token"])
