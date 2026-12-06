"""Signing out forgets the device's push subscription even when the session has
already expired (Sentry PYTHON-FLASK-6, 6.12.2026).

With an expired session the request runs as anon, and RLS refused the plain
delete, so a shared phone went on getting the family's notifications. The
database function `push_unsubscribe_endpoint` deletes by the endpoint without
a user, and only with the server's secret.

  · Unit: sign-out goes through the function with the secret; without a
    secret it falls back to the plain delete.
  · Against the real database: anon without the secret, or with a wrong one,
    deletes nothing; anon with it deletes the row.
"""
import os
import secrets as _secrets

import pytest

from backend import supabase_config as db


# ─── Unit ─────────────────────────────────────────────────────────────────────

class _RecordingClient:
    def __init__(self):
        self.calls = []

    def rpc(self, name, params):
        self.calls.append(("rpc", name, params))
        return self

    def table(self, name):
        self.calls.append(("table", name))
        return self

    def delete(self):
        return self

    def eq(self, column, value):
        self.calls.append(("eq", column, value))
        return self

    def execute(self):
        return type("_Result", (), {"data": 1})()


@pytest.mark.unit
def test_signout_sends_the_secret(monkeypatch):
    client = _RecordingClient()
    monkeypatch.setattr(db, "get_client", lambda: client)
    monkeypatch.setenv("LOGIN_LOOKUP_SECRET", "s3cret")

    db.push_unsubscribe_on_signout("https://fcm.googleapis.com/x")
    assert client.calls == [("rpc", "push_unsubscribe_endpoint",
                             {"p_endpoint": "https://fcm.googleapis.com/x", "p_secret": "s3cret"})]


@pytest.mark.unit
def test_signout_without_secret_falls_back_to_the_plain_delete(monkeypatch):
    client = _RecordingClient()
    monkeypatch.setattr(db, "get_client", lambda: client)
    monkeypatch.delenv("LOGIN_LOOKUP_SECRET", raising=False)

    db.push_unsubscribe_on_signout("https://fcm.googleapis.com/x")
    assert client.calls == [("table", "push_subscriptions"), ("eq", "endpoint", "https://fcm.googleapis.com/x")]


# ─── Against the real database ───────────────────────────────────────────────

def _rows(family, endpoint):
    db.set_auth_token(family["token"])
    return db.get_client().table("push_subscriptions").select("endpoint").eq("endpoint", endpoint).execute().data


@pytest.fixture
def device_of_a(family_a):
    """A subscription of test account A, as the site registers one."""
    endpoint = "https://fcm.googleapis.com/fcm/send/pytest-" + _secrets.token_hex(8)
    db.set_auth_token(family_a["token"])
    assert db.push_subscribe(endpoint, "p" * 20, "a" * 10)
    yield endpoint
    db.set_auth_token(family_a["token"])
    db.push_unsubscribe(endpoint)


def test_anon_without_the_secret_deletes_nothing(device_of_a, family_a):
    try:
        db.set_auth_token("")
        for secret in (None, "", "wrong"):
            gone = db.get_client().rpc("push_unsubscribe_endpoint",
                                       {"p_endpoint": device_of_a, "p_secret": secret}).execute().data
            assert gone == 0
        assert len(_rows(family_a, device_of_a)) == 1
    finally:
        db.set_auth_token(family_a["token"])


def test_an_expired_session_still_forgets_the_device(device_of_a, family_a):
    if not os.environ.get("LOGIN_LOOKUP_SECRET"):
        pytest.skip("no LOGIN_LOOKUP_SECRET in the local .env")
    try:
        db.set_auth_token("")          # what an expired session leaves: anon
        db.push_unsubscribe_on_signout(device_of_a)
        assert _rows(family_a, device_of_a) == []
    finally:
        db.set_auth_token(family_a["token"])
