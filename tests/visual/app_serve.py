"""The visual harness for the phone app: `serve.py`'s in-memory site, plus a
password check, so the app's routes can be tried over real HTTP.

    python -B tests/visual/app_serve.py [YYYY-MM-DD]     (from the repository root)

Serves on 127.0.0.1:8611. Sign in as `michal@example.com` with the password
`right`. Nothing here touches the network; see `serve.py`. The harness's clock
is pinned to 11.11.2026, so "the current month" on the server is November.
The app takes "today" from the phone, so with a simulator give the phone's
date, and the two agree on what the current month is.

Point the app at it with `EXPO_PUBLIC_API_URL=http://127.0.0.1:8611` (the
simulator), or serve a web export and proxy `/api/` to it
(`mobile/tools/shots.cjs`).

Receipts are kept in memory. A scan answers one fixed reading, whatever the
photo; `/__h/scan/fail` makes the next scans fail, `/__h/scan/slow` makes them
take six seconds (time to close the window under one), `/__h/scan/ok` puts it
back.

Other states of the home screen:

- `SF_SCENARIO=new` (or `onb`, `stress`) before the command serves that
  dataset of `demo.py` instead of `rich`: `new` is a family with nothing
  entered yet.
- A date on the 1st of a month shows "the month closed"; one in January 1-15,
  the year's card.
- `/__h/join` adds a family member while the app is open, as someone joining
  with the invite code would: the next load of the home screen says so, once.

Opening an account never reaches Supabase. Michal's own email answers "already
registered"; an email that starts with `later` opens the account with no
session (the app goes back to the sign-in form, as when email confirmation is
on); any other email signs in as Michal, so the app goes on to the home screen
(or the onboarding, with `SF_SCENARIO=onb`). "Forgot password" says it sent the
link, unless the email starts with `fail`.
"""
import os
import runpy
import struct
import sys
import time
import uuid
import zlib
from datetime import timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = ["serve.py", os.environ.get("SF_SCENARIO", "rich"), "8611"] + sys.argv[1:2]
ns = runpy.run_path(os.path.join(HERE, "serve.py"), run_name="harness")
db, demo, app, FAKE = ns["db"], ns["demo"], ns["app"], ns["FAKE"]
me = next(p for p in FAKE.tables["profiles"] if p["id"] == demo.ME)


class _Obj:
    def __init__(self, **fields):
        self.__dict__.update(fields)


def sign_in(email, password):
    if email == me["email"] and password == "right":
        return _Obj(user=_Obj(id=demo.ME, email=email),
                    session=_Obj(access_token="a1", refresh_token="r1", expires_at=time.time() + 3000)), None
    return None, "Invalid login credentials"


db.sign_in = sign_in
db.set_auth_token = lambda _token: None


def sign_up(email, _password, _name, _phone):
    if email == me["email"]:
        return None, "User already registered"
    user = _Obj(id=demo.ME, email=me["email"])
    if email.startswith("later"):
        return _Obj(user=user, session=None), None
    return _Obj(user=user, session=_Obj(access_token="a1", refresh_token="r1", expires_at=time.time() + 3000)), None


db.sign_up = sign_up
db.send_reset_email = lambda email, _to: (False, "smtp down") if email.startswith("fail") else (True, None)
db.log_login_event = lambda *a, **k: None
db.web_session_open = lambda *a: None
db.web_session_close = lambda *a: None
db.web_session_get = lambda *a: None
db.sign_out_session = lambda *a: False

# ── The account (settings): the auth service's answers, kept here ──

_account = {"password": "right", "pending": None}


def _sign_in_current(email, password):
    if email == me["email"] and password == _account["password"]:
        return sign_in(email, "right")
    return None, "Invalid login credentials"


def _update_password(_token, new_password):
    _account["password"] = new_password
    return True, None


def _request_email_change(_token, new_email, *a, **k):
    _account["pending"] = new_email
    return True, None


db.sign_in = _sign_in_current
db.get_auth_email = lambda _token: (me["email"], _account["pending"])
db.update_password = _update_password
db.request_email_change = _request_email_change
# Deleting the account answers as the service would; the data stays, so the
# harness can be signed in to again after a restart
db.delete_my_account = lambda: (True, None)

# ── The family (settings): the database functions answer as they would, and
# change nothing a later screen depends on. A code that is not "JOIN01" is
# not found; joining, leaving and resetting keep the family as it is ──


def _rotate_invite_code():
    code = uuid.uuid4().hex[:6].upper()
    for fam in FAKE.tables.get("families", []):
        if fam.get("id") == me.get("family_id"):
            fam["invite_code"] = code
    return code, None


def _remove_member(member_id, *a, **k):
    FAKE.tables["profiles"][:] = [p for p in FAKE.tables["profiles"] if p["id"] != member_id]
    return True, None


db.rotate_invite_code = _rotate_invite_code
db.join_family_by_code = lambda code: (me.get("family_id"), None) if code == "JOIN01" else (None, "קוד ההזמנה לא נמצא")
# The name shown while the code is typed, before joining
db.family_name_for_code = lambda code: "משפחת כהן" if code == "JOIN01" else None
db.leave_family = lambda *a, **k: (me.get("family_id"), None)
db.remove_family_member = _remove_member
db.reset_transactions = lambda *a, **k: (0, None)

# ── Receipts ──

_photos = {}
_scan = {"mode": "ok"}


def _drawn_receipt(width=360, height=560):
    """White paper with grey lines of "text", as a PNG: what a saved receipt shows as here."""
    rows = bytearray()
    for y in range(height):
        rows.append(0)
        line = 40 < y < height - 40 and 14 <= y % 36 < 20
        rows.extend((110 if line and 40 <= x < width - 40 - (y * 7) % 90 else 250) for x in range(width))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(rows))) + chunk(b"IEND", b""))


def scan_receipt(image_bytes, content_type, category_names):
    if _scan["mode"] == "slow":
        time.sleep(6)
    if _scan["mode"] == "fail":
        return None, "לא הצלחנו לקרוא את הקבלה — נסו שוב או הזינו ידנית"
    category = "סופר ומזון"
    return {"amount": 87.5, "merchant": "סופר השכונה", "date": (ns["today"] - timedelta(days=2)).isoformat(),
            "category_name": category if category in category_names else None}, None


def upload_receipt(access_token, family_id, image_bytes, content_type):
    path = f"{family_id}/{uuid.uuid4()}.jpg"
    _photos[path] = (image_bytes, content_type)
    return path, None


def delete_receipts(access_token, paths):
    for path in paths:
        _photos.pop(path, None)


def _receipt_path(tx_id, family_id):
    row = next((t for t in FAKE.tables["transactions"] if t["id"] == tx_id and t["family_id"] == family_id), None)
    return (row or {}).get("receipt_path")


def _show_receipt(path):
    body, kind = _photos.get(path) or (_drawn_receipt(), "image/png")
    return app.response_class(body, mimetype=kind)


def _scan_mode(mode):
    _scan["mode"] = mode
    return {"scan": mode}


def _join():
    """One more person in the family, as joining with the invite code leaves it."""
    joined = uuid.uuid4().hex
    FAKE.tables["profiles"].append({
        **me, "id": joined, "name": "נועה כהן", "avatar_initial": "נ", "email": f"noa-{joined[:6]}@example.com",
        "phone": "", "workplace": "", "created_at": ns["NOW"].isoformat() + "+00:00"})
    return {"joined": joined}


db.scan_receipt = scan_receipt
db.upload_receipt = upload_receipt
db.delete_receipts = delete_receipts
db.get_receipt_signed_url = lambda _token, path: (f"http://127.0.0.1:8611/__h/receipt/{path}", None)
db.get_transaction_receipt_path = _receipt_path
db.receipt_scans_this_month = lambda _family: 0
db.receipt_scans_globally_this_month = lambda: 0
db.record_receipt_scan = lambda *a: None
app.add_url_rule("/__h/receipt/<path:path>", "h_receipt", _show_receipt)
app.add_url_rule("/__h/scan/<mode>", "h_scan_mode", _scan_mode)
app.add_url_rule("/__h/join", "h_join", _join)

if __name__ == "__main__":
    print("email:", me["email"], "| password: right", flush=True)
    app.run(host="127.0.0.1", port=8611, use_reloader=False, threaded=False)
