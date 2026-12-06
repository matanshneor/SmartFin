"""Phone notifications (Matan, 31.10).

The encryption is implemented by us (backend/push.py), so it is tested against the
standard's own test vector (RFC 8291, appendix A): if the bytes are identical,
every phone will decrypt it.
"""
import json

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from backend import app as app_module
from backend import push
from backend import supabase_config as db
from backend.app import app, limiter
from tests._screens import screen_source

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"
_SALARY = "c-salary"


# ─── Encryption and signing ─────────────────────────────────────────────────

def test_encryption_matches_the_rfc_8291_test_vector():
    server = ec.derive_private_key(
        int.from_bytes(push.b64u_decode("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"),
        ec.SECP256R1())
    body = push.encrypt(
        b"When I grow up, I want to be a watermelon",
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        "BTBZMqHH6r4Tts7J_aSIgg",
        _server_key=server, _salt=push.b64u_decode("DGv6ra1nlYgDCS1FRnbzlw"))
    assert push.b64u(body) == (
        "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS"
        "6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Q"
        "ulcy4a-fN")


def test_the_vapid_token_is_a_valid_es256_signature(monkeypatch):
    private, public = push.generate_vapid_keys()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    monkeypatch.setenv("VAPID_SUBJECT", "mailto:test@example.com")
    header = push.vapid_header("https://fcm.googleapis.com/fcm/send/abc", now=1_800_000_000)
    token, key = header[len("vapid t="):].split(", k=")
    assert key == public == push.public_key()

    head, body, sig = token.split(".")
    claims = json.loads(push.b64u_decode(body))
    assert claims == {"aud": "https://fcm.googleapis.com", "exp": 1_800_000_000 + 12 * 3600,
                      "sub": "mailto:test@example.com"}
    raw = push.b64u_decode(sig)
    pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), push.b64u_decode(public))
    pub.verify(encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")),
               f"{head}.{body}".encode(), ec.ECDSA(hashes.SHA256()))


def test_without_a_key_nothing_is_sent(monkeypatch):
    monkeypatch.delenv("VAPID_PRIVATE_KEY", raising=False)
    assert push.enabled() is False and push.public_key() is None
    assert push.send([{"endpoint": "https://fcm.googleapis.com/x", "p256dh": "a", "auth": "b"}],
                     {"title": "x"}) == []


@pytest.mark.parametrize("endpoint,ok", [
    ("https://fcm.googleapis.com/fcm/send/abc", True),
    ("https://web.push.apple.com/QGx", True),
    ("https://updates.push.services.mozilla.com/wpush/v2/x", True),
    ("http://fcm.googleapis.com/x", False),                 # not https
    ("https://evil.example.com/x", False),                  # not a push service: SSRF
    ("https://fcm.googleapis.com.evil.com/x", False),
    ("https://169.254.169.254/latest", False),
])
def test_only_real_push_services_are_contacted(endpoint, ok):
    assert push._allowed_endpoint(endpoint) is ok


def test_dead_subscriptions_are_reported(monkeypatch):
    private, _ = push.generate_vapid_keys()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    ua = ec.generate_private_key(ec.SECP256R1())
    sub = {"p256dh": push.b64u(push._point(ua.public_key())), "auth": push.b64u(b"0123456789abcdef")}
    sent = []

    class _Client:
        def __init__(self, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def post(self, url, content, headers):
            sent.append((url, headers["Content-Encoding"]))
            class R: status_code = 410 if url.endswith("gone") else 201
            return R()
    monkeypatch.setattr(push.httpx, "Client", _Client)

    dead = push.send([dict(sub, endpoint="https://fcm.googleapis.com/ok"),
                      dict(sub, endpoint="https://fcm.googleapis.com/gone"),
                      dict(sub, endpoint="https://evil.example.com/x")], {"title": "t"})
    assert dead == ["https://fcm.googleapis.com/gone"]
    assert [u for u, _ in sent] == ["https://fcm.googleapis.com/ok", "https://fcm.googleapis.com/gone"]
    assert {e for _, e in sent} == {"aes128gcm"}


# ─── Wording (Matan, 1.11) ──────────────────────────────────────────────────

import re
_EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def _all_messages():
    return [push.month_closed(10, 14000, 11200, 800), push.member_joined("נועה"),
            push.salary(14000, 11), push.last_installment("ACE", 400),
            push.quiet_week(1), push.quiet_week(2), push.quiet_week(3)]


def test_no_emojis_anywhere():
    for m in _all_messages():
        assert not _EMOJI.search(m["title"] + m["body"]), m


def test_the_wording_matan_chose():
    assert push.month_closed(10, 14000, 11200, 800) == {
        "title": "אוקטובר נסגר", "body": "הכנסות ₪14,000 · הוצאות ₪11,200 · חיסכון ₪800",
        "url": "/?month_recap=last", "tag": "month-closed"}
    assert push.salary(14000, 11)["title"] == "משכורת נכנסה"
    assert push.salary(14000, 11)["body"] == "משכורת של ₪14,000 נרשמה לנובמבר"
    assert push.last_installment("ACE", 400)["title"] == "תשלום אחרון של ACE"
    assert push.last_installment("ACE", 400)["body"] == "₪400 פחות בחודש מעכשיו"
    assert push.member_joined("נועה")["title"] == "הצטרפות למשפחה"


def test_a_name_does_not_decide_gender():
    body = push.member_joined("נועה")["body"]
    assert body == "נועה הצטרף/ה לתקציב המשפחתי"


@pytest.mark.parametrize("weeks,title", [(1, "לא נרשמו עסקאות כבר שבוע"),
                                         (2, "לא נרשמו עסקאות כבר שבועיים"),
                                         (3, "לא נרשמו עסקאות כבר 3 שבועות")])
def test_quiet_week(weeks, title):
    m = push.quiet_week(weeks)
    assert m["title"] == title
    assert m["body"] == "היכנסו כדי להוסיף עסקאות ולעקוב אחר התקציב שלכם"


def test_a_series_without_a_name_still_reads():
    assert push.last_installment("", 400)["title"] == "תשלום אחרון"


# ─── The routes ─────────────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def _fresh_limits():
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def client(monkeypatch):
    app.config["TESTING"] = True
    private, _ = push.generate_vapid_keys()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"], sess["family_id"] = _ME, _FAM
        yield c


_KEYS = {"p256dh": "B" + "x" * 86, "auth": "y" * 22}


def test_subscribe_validates_and_remembers_the_device(client, monkeypatch):
    calls = []
    monkeypatch.setattr(app_module.db, "push_subscribe", lambda *a: calls.append(a) or True)
    ok = client.post("/api/push/subscribe", json={"endpoint": "https://fcm.googleapis.com/x", "keys": _KEYS})
    assert ok.status_code == 200 and calls == [("https://fcm.googleapis.com/x", _KEYS["p256dh"], _KEYS["auth"])]
    with client.session_transaction() as sess:
        assert sess["push_endpoint"] == "https://fcm.googleapis.com/x"

    bad = client.post("/api/push/subscribe", json={"endpoint": "https://evil.example.com/x", "keys": _KEYS})
    assert bad.status_code == 422 and len(calls) == 1


def test_logout_forgets_this_device(client, monkeypatch):
    gone = []
    monkeypatch.setattr(app_module.db, "push_subscribe", lambda *a: True)
    monkeypatch.setattr(app_module.db, "push_unsubscribe_on_signout", gone.append)
    client.post("/api/push/subscribe", json={"endpoint": "https://fcm.googleapis.com/x", "keys": _KEYS})
    client.post("/logout")
    assert gone == ["https://fcm.googleapis.com/x"]


def test_the_daily_route_needs_the_secret(client, monkeypatch):
    monkeypatch.setenv("PUSH_CRON_SECRET", "s3cret")
    monkeypatch.setattr(app_module.db, "push_daily", lambda *a: pytest.fail("called without a secret"))
    assert client.post("/internal/push/daily").status_code == 404
    assert client.post("/internal/push/daily", headers={"X-Cron-Secret": "nope"}).status_code == 404
    monkeypatch.delenv("PUSH_CRON_SECRET")
    assert client.post("/internal/push/daily", headers={"X-Cron-Secret": ""}).status_code == 404


def test_the_daily_route_sends_each_message_once_and_prunes(client, monkeypatch):
    monkeypatch.setenv("PUSH_CRON_SECRET", "s3cret")
    rows = [
        {"kind": "month_closed", "data": {"month": 10, "income": 100, "expense": 50, "savings": 0},
         "endpoint": "https://fcm.googleapis.com/a", "p256dh": "p", "auth": "a"},
        {"kind": "month_closed", "data": {"month": 10, "income": 100, "expense": 50, "savings": 0},
         "endpoint": "https://fcm.googleapis.com/b", "p256dh": "p", "auth": "a"},
        {"kind": "quiet_week", "data": {"weeks": 2},
         "endpoint": "https://fcm.googleapis.com/c", "p256dh": "p", "auth": "a"},
    ]
    seen = {}
    monkeypatch.setattr(app_module.db, "push_daily", lambda secret, today: seen.update(secret=secret) or rows)
    batches = []

    def _send(subs, msg):
        batches.append((msg["tag"], [s["endpoint"] for s in subs]))
        return ["https://fcm.googleapis.com/b"] if msg["tag"] == "month-closed" else []
    monkeypatch.setattr(app_module.push, "send", _send)
    forgot = []
    monkeypatch.setattr(app_module.db, "push_forget", lambda secret, eps: forgot.append((secret, eps)))

    res = client.post("/internal/push/daily", headers={"X-Cron-Secret": "s3cret"})
    assert res.get_json() == {"status": "ok", "sent": 3, "forgotten": 1}
    assert seen == {"secret": "s3cret"}
    assert sorted(batches) == [("month-closed", ["https://fcm.googleapis.com/a", "https://fcm.googleapis.com/b"]),
                               ("quiet-week", ["https://fcm.googleapis.com/c"])]
    assert forgot == [("s3cret", ["https://fcm.googleapis.com/b"])]


def test_a_salary_notifies_the_family_once_a_month(client, monkeypatch):
    cats = [{"id": _SALARY, "name": "משכורת", "icon": "💼", "type": "income"}]
    monkeypatch.setattr(app_module.db, "get_categories", lambda *a, **k: cats)
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_profile", lambda *a: {"workplace": None})
    monkeypatch.setattr(app_module.db, "add_transaction", lambda p: (dict(p, id="t1"), None))
    monkeypatch.setattr(app_module, "_budget_note", lambda *a: None)
    asked, sent = [], []
    monkeypatch.setattr(app_module.db, "push_family_targets", lambda *a: asked.append(a) or [{"endpoint": "e"}])
    monkeypatch.setattr(app_module.push, "send_in_background", lambda subs, msg: sent.append(msg["body"]))

    res = client.post("/api/transactions", json={"amount": 14000, "type": "income",
                                                 "date": "2026-11-10", "category_id": _SALARY})
    assert res.status_code == 201
    assert asked == [("salary", "2026-11")]
    assert sent == ["משכורת של ₪14,000 נרשמה לנובמבר"]


def test_the_settings_switch_is_just_on_or_off():
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    html = screen_source("settings")
    # The group shows only with a push key: the server sends `push`, and the
    # script takes the group out without it
    assert "if (!view.push) drop('push');" in html
    block = html[html.index('<div class="group-row" id="pushSettings">'):]
    block = block[:block.index("</section>")]
    assert 'id="pushToggle"' in block and 'class="pref-switch"' in block
    assert "<ul" not in block and "<li" not in block            # without an explanation list
    group = html[html.index('id="notification-settings"'):]
    assert '<span class="group-title">התראות</span>' in group[:group.index("</section>")]
    assert 'id="pushToggle"' in group[:group.index("</section>")]
    sw = (root / "frontend/static/sw.js").read_text(encoding="utf-8")
    assert "addEventListener('push'" in sw and "addEventListener('notificationclick'" in sw


def test_notifications_are_on_by_default_and_announced_once():
    """Default: on (Matan, 1.11): whoever already allowed is subscribed
    automatically, on every page. Whoever didn't gets one sheet on the home page
    that says what the notifications are (Matan, 5.12); it replaced a small bar
    that 3 of 15 people used. And whoever turned it off isn't asked again."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    base = (root / "frontend/templates/base.html").read_text(encoding="utf-8")
    assert "js/push.js" in base and 'id="pushBar"' not in base
    js = (root / "frontend/static/js/push.js").read_text(encoding="utf-8")
    # The key comes with the frame (`/api/frame`): the page is one file for everyone
    assert "frame.push_key" in js
    assert base.index("js/pwa.js") < base.index("js/push.js")   # `sfInstall` is there first
    assert "Notification.permission === 'granted'" in js and "sf_push_off" in js
    assert "pushBar" not in js and "sf_push_asked" not in js

    announce = js[js.index("api.announce = function"):]
    # once per device, whatever the answer, and never every week (Matan, 1.11)
    assert "read(NEWS) === '1'" in announce and "store(NEWS, '1');" in announce
    assert "WEEK" not in js and "snooze" not in js.lower()
    # not to whoever turned it off, not to a family with no data yet, not over another sheet
    assert "read(OFF) === '1'" in announce and "newFamily" in announce
    assert "document.querySelector('.color-sheet:not([hidden])')" in announce
    # only when the phone has not been asked: allowed and blocked see nothing
    assert "Notification.permission !== 'default'" in announce
    # whoever closed the old bar sees it once: its mark is not read any more
    assert announce.index("store(NEWS, '1');") < announce.index("sheet(needsInstall);")


def test_the_announcement_says_only_what_is_sent():
    """Each line in the sheet is a notification the server really sends."""
    from pathlib import Path
    from backend import push
    root = Path(__file__).resolve().parent.parent
    js = (root / "frontend/static/js/push.js").read_text(encoding="utf-8")
    for words in ("חדש: התראות לטלפון", "עוקבים אחרי התקציב גם בלי לפתוח את האפליקציה",
                  "סיכום שבועי: כמה הוצאתם בשבוע שעבר", "כשמשכורת נכנסת וכשהחודש נסגר",
                  "כשעסקה בתשלומים מגיעה לתשלום האחרון",
                  "הפעלת התראות", "לא עכשיו", "אפשר לכבות בכל רגע בהגדרות"):
        assert words in js, words
    for sender in ("week_summary", "salary", "month_closed", "last_installment"):
        assert callable(getattr(push, sender))


def test_an_iphone_outside_the_installed_app_is_shown_the_way_in():
    """There are no notifications there at all, so a "turn on" button would do
    nothing. The sheet says so and opens the "add to home screen" guide, also
    when that bar was closed earlier in the visit."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    js = (root / "frontend/static/js/push.js").read_text(encoding="utf-8")
    assert "const needsInstall = iOS && !standalone;" in js
    assert "באייפון ההתראות עובדות רק כש-SmartFin+\\u200e נמצאת על מסך הבית" in js
    assert "איך מוסיפים למסך הבית?" in js and "window.sfInstall()" in js
    pwa = (root / "frontend/static/js/pwa.js").read_text(encoding="utf-8")
    assert "window.sfInstall = install;" in pwa
    bar = pwa[pwa.index('"Add to home screen"'):pwa.index("window.sfInstall = install;")]
    assert "=== '1') return;" not in bar          # a closed bar does not take the guide with it
    assert "if (!hiddenThisVisit) show();" in pwa


def test_the_home_page_announces_after_its_own_sheets():
    """And whichever of the two files gets there first, the other finds it."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    home = (root / "frontend/static/js/home.js").read_text(encoding="utf-8")
    assert home.index("window.sfWelcomeInvite(sheet);") < home.index("window.sfPush.announce(")
    assert "window.sfHomeShown = { newFamily: !!view.info.new_family };" in home
    js = (root / "frontend/static/js/push.js").read_text(encoding="utf-8")
    assert "if (window.sfHomeShown) api.announce(window.sfHomeShown.newFamily);" in js


def test_the_sheet_reports_that_it_was_shown_and_what_was_answered(client, monkeypatch):
    """So the owner can tell "said not now" from "has not seen it yet"."""
    calls = []
    monkeypatch.setattr(app_module.db, "push_prompt", lambda *a: calls.append(a))
    pid = "0b0e9f6e-3d0f-4c58-9f43-5f1f6f0a7a11"
    assert client.post("/api/push/prompt", json={"id": pid, "variant": "enable"}).status_code == 200
    assert client.post("/api/push/prompt", json={"id": pid, "variant": "enable", "answer": "later"}).status_code == 200
    assert calls == [(pid, "enable", None), (pid, "enable", "later")]
    for bad in ({"id": "nope", "variant": "enable"}, {"id": pid, "variant": "x"},
                {"id": pid, "variant": "enable", "answer": "maybe"}, {}):
        assert client.post("/api/push/prompt", json=bad).status_code == 422
    assert len(calls) == 2

    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    js = (root / "frontend/static/js/push.js").read_text(encoding="utf-8")
    for answer in ("later", "enabled", "refused", "install_guide"):
        assert "report('%s')" % answer in js
    sql = next((root / "backend/supabase/migrations").glob("*_push_prompts.sql")).read_text(encoding="utf-8")
    # nobody reads the answers through the API, and the owner's report is the owner's
    assert "enable row level security" in sql and "create policy" not in sql
    assert "revoke all on table public.push_prompts from anon, authenticated;" in sql
    assert "revoke execute on function public.admin_push_status() from public, anon, authenticated;" in sql
    # an answer lands only on the person's own row
    assert "where push_prompts.user_id = auth.uid()" in sql


def test_every_signed_in_page_gets_the_key(client, monkeypatch):
    """With the frame (`/api/frame`), which every signed-in page asks for: the
    page itself is one file for everyone (the frontend/backend split)."""
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    from flask import session
    with app.test_request_context():
        session["user_id"] = _ME
        assert "push_key" not in app_module.inject_family_settings()
    import inspect
    assert '"push_key": push.public_key()' in inspect.getsource(app_module.api_frame)


# ─── The week's summary (Matan, 22.11) ───────────────────────────────────────

@pytest.mark.parametrize("total,previous,title,body", [
    (1634, 1496, "בשבוע שעבר הוצאתם ₪1,634", "₪138 יותר מהשבוע שלפניו"),
    (900, 1496, "בשבוע שעבר הוצאתם ₪900", "₪596 פחות מהשבוע שלפניו"),
    (500, 500.4, "בשבוע שעבר הוצאתם ₪500", "כמו בשבוע שלפניו"),
    (320, 0, "בשבוע שעבר הוצאתם ₪320", "הוצאות שוטפות, בלי עסקאות קבועות ופרויקטים"),
], ids=["more", "less", "same", "no-previous"])
def test_week_summary(total, previous, title, body):
    m = push.week_summary(total, previous)
    assert (m["title"], m["body"], m["tag"], m["url"]) == (title, body, "week-summary", "/")


def test_the_daily_route_knows_the_week_summary():
    from backend import app as app_module
    m = app_module._daily_message("week_summary", {"total": 1634, "previous": 1496})
    assert m["title"] == "בשבוע שעבר הוצאתם ₪1,634"


def test_the_week_summary_migration_counts_what_the_week_card_counts():
    import pathlib
    sql = next(pathlib.Path(__file__).resolve().parent.parent.glob(
        "backend/supabase/migrations/*_push_week_summary.sql")).read_text(encoding="utf-8")
    assert "if extract(dow from p_today) = 0 then" in sql
    assert "t.type = 'expense' and t.project_id is null" in sql
    assert "t.is_recurring is not true and t.recurring_parent_id is null" in sql
    assert "'wk-' || to_char(p_today - 7, 'YYYY-MM-DD')" in sql


def test_month_closed_opens_that_months_summary():
    """Matan, 1.12: first the comparison page, then the month's page, and in the
    evening the month's summary on the home page."""
    assert push.month_closed(11, 1, 1, 0, year=2026)["url"] == "/?month_recap=2026-11"


@pytest.mark.parametrize("today,month,url", [
    ("2026-12-01", 11, "/?month_recap=2026-11"),
    ("2027-01-01", 12, "/?month_recap=2026-12"),   # December closes in the new year
], ids=["november", "december"])
def test_the_daily_route_points_month_closed_at_the_month_that_closed(client, monkeypatch, today, month, url):
    from datetime import date
    monkeypatch.setenv("PUSH_CRON_SECRET", "s3cret")
    monkeypatch.setattr(app_module.clock, "today", lambda: date.fromisoformat(today))
    rows = [{"kind": "month_closed", "data": {"month": month, "income": 1, "expense": 1, "savings": 0},
             "endpoint": "https://fcm.googleapis.com/a", "p256dh": "p", "auth": "a"}]
    monkeypatch.setattr(app_module.db, "push_daily", lambda secret, today: rows)
    sent = []
    monkeypatch.setattr(app_module.push, "send", lambda subs, msg: sent.append(msg) or [])
    monkeypatch.setattr(app_module.db, "push_forget", lambda secret, eps: None)
    assert client.post("/internal/push/daily", headers={"X-Cron-Secret": "s3cret"}).status_code == 200
    assert [m["url"] for m in sent] == [url]
