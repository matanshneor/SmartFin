"""Sign-up (Matan, 13.10): go straight in, every problem below its own field, and
no "אימות סיסמה"."""
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend import app as app_module
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_NEW = "44444444-4444-4444-4444-444444444444"


@pytest.fixture
def anon():
    app.config["TESTING"] = True
    limiter.reset()
    yield app.test_client()
    limiter.reset()


def _form(**extra):
    form = {"first_name": "דנה", "last_name": "כהן", "email": "dana@gmail.com",
            "phone": "054-1234567", "password": "sixchars8"}
    form.update(extra)
    return form


def _response(with_session=True):
    sess = SimpleNamespace(access_token="tok", refresh_token="ref", expires_at=9999999999) \
        if with_session else None
    return SimpleNamespace(user=SimpleNamespace(id=_NEW, email="dana@gmail.com"), session=sess)


def test_after_signup_you_are_in(anon, monkeypatch):
    begun = []
    monkeypatch.setattr(app_module.db, "sign_up", lambda *a, **k: (_response(), None))

    def begin(uid, email, access, refresh, exp):
        begun.append((uid, access, refresh))
        from flask import session
        session["user_id"] = uid
        return None
    monkeypatch.setattr(app_module, "_begin_session", begin)

    res = anon.post("/signup", data=_form())

    assert res.status_code == 302 and res.headers["Location"].endswith("/")
    assert begun == [(_NEW, "tok", "ref")]
    assert "sf_device" in (res.headers.get("Set-Cookie") or "") or res.headers.getlist("Set-Cookie")


def test_an_invite_that_failed_is_still_said_out_loud(anon, monkeypatch):
    monkeypatch.setattr(app_module.db, "sign_up", lambda *a, **k: (_response(), None))
    monkeypatch.setattr(app_module.db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(app_module.db, "join_family_by_code", lambda code: (None, "הקוד פג"))
    monkeypatch.setattr(app_module, "_begin_session", lambda *a: None)

    with anon as c:
        c.post("/signup", data=_form(invite_code="OLD123"))
        from flask import session
        assert "הקוד פג" in session.get("sf_notice", "")


def test_if_sign_in_fails_it_is_the_login_screen_like_before(anon, monkeypatch):
    monkeypatch.setattr(app_module.db, "sign_up", lambda *a, **k: (_response(True), None))
    monkeypatch.setattr(app_module, "_begin_session", lambda *a, **k: "לא הצלחנו")

    html = anon.post("/signup", data=_form()).get_data(as_text=True)

    assert "נרשמתם בהצלחה. אפשר להתחבר." in html


def test_with_email_confirmation_it_goes_to_the_code_screen(anon, monkeypatch):
    """8.12.2026: confirmation is on, so no session: the site asks for the code
    from the email instead of saying "you can sign in now"."""
    seen = {}
    monkeypatch.setattr(app_module.db, "sign_up",
                        lambda *a, **k: (seen.update(k) or (_response(False), None)))
    monkeypatch.setattr(app_module.db, "join_family_by_code",
                        lambda code: pytest.fail("joined without a session"))
    monkeypatch.setattr(app_module, "_begin_session", lambda *a, **k: pytest.fail("signed in"))

    answer = anon.post("/signup", data=_form(invite_code="AB12CD"))

    assert answer.status_code == 302
    assert "/verify-email" in answer.headers["Location"] and "dana@gmail.com" in answer.headers["Location"]
    assert seen["invite_code"] == "AB12CD"
    assert seen["email_redirect_to"].endswith("/login?confirmed=1")


def test_the_password_is_typed_twice(anon, monkeypatch):
    """The second field is back (Matan, 6.12): the server compares the two, and
    the page says so under the field before anything is sent."""
    monkeypatch.setattr(app_module.db, "sign_up", lambda *a, **k: pytest.fail("signed up"))

    html = anon.post("/signup", data=_form(password_confirm="different")).get_data(as_text=True)

    assert "הסיסמאות אינן תואמות" in html
    tpl = (_ROOT / "frontend/templates/login.html").read_text(encoding="utf-8")
    assert re.search(r'<input class="form-input" type="password" id="signup_password_confirm" name="password_confirm"\s+'
                     r'required autocomplete="new-password">', tpl)
    assert '<p class="field-error" id="signup_password_confirm_error" role="alert" hidden></p>' in tpl
    js = (_ROOT / "frontend/static/js/login.js").read_text(encoding="utf-8")
    rule = js[js.index("signup_password_confirm: function (v) {"):js.index("function signupChecks(form)")]
    assert "if (!v) return 'נא להקליד את הסיסמה שוב';" in rule
    assert "return v === document.getElementById('signup_password').value ? '' : 'הסיסמאות אינן תואמות';" in rule
    # fixing the first password clears the message under the second
    assert "if (touched.signup_password_confirm) check('signup_password_confirm');" in js


def test_required_fields_are_marked_and_no_field_comes_filled_with_an_example():
    """Matan, 6.12: a star beside what must be filled, and empty boxes."""
    tpl = (_ROOT / "frontend/templates/login.html").read_text(encoding="utf-8")
    star = '<span class="form-req" aria-hidden="true"> *</span></label>'
    for fid in ("first_name", "last_name", "signup_email", "phone", "signup_password", "signup_password_confirm"):
        label = re.search(rf'<label class="form-label" for="{fid}">[^<]+(.*)', tpl).group(1)
        assert label == star, fid
        assert re.search(rf'id="{fid}"[^>]*\brequired\b', tpl), f"{fid} is starred and not required"
    for fid in ("identifier", "password", "forgotEmail"):
        assert re.search(rf'<label class="form-label" for="{fid}">[^<]+</label>', tpl), fid
    assert tpl.count(star) == 6
    assert "placeholder" not in tpl


def test_every_field_has_its_own_message_line():
    tpl = (_ROOT / "frontend/templates/login.html").read_text(encoding="utf-8")
    for fid in ("first_name", "last_name", "signup_email", "phone", "signup_password"):
        assert f'<p class="field-error" id="{fid}_error" role="alert" hidden></p>' in tpl


def test_the_live_checks_use_the_server_rules():
    js = (_ROOT / "frontend/static/js/login.js").read_text(encoding="utf-8")
    src = (_ROOT / "backend/app.py").read_text(encoding="utf-8")
    assert r"const EMAIL_RE = /^[^@\s]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;" in js
    assert r'_EMAIL_RE = re.compile(r"^[^@\s]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$")' in src
    assert r"const PHONE_RE = /^0(5\d|7\d|[2-4689])\d{7}$/;" in js
    assert r'_PHONE_RE = re.compile(r"^0(5\d|7\d|[2-4689])\d{7}$")' in src
    # the button lock doesn't lock when the check stopped the submit
    assert "if (e.defaultPrevented || btn.disabled) return;" in js
    assert js.index("signupChecks(document.getElementById('signupPanel'));") < \
        js.index("guardSubmit(document.getElementById('signupPanel')")


def test_a_new_family_starts_with_matans_categories():
    """Matan (13.10): expenses and income as he has them today, and in savings:
    investments and a bank deposit."""
    from backend.app import _DEFAULT_CATEGORIES as cats
    by = lambda t: [c["name"] for c in cats if c["type"] == t]
    assert by("expense") == ["דיור ושכירות", "חשבונות ומנויים", "רכב ותחבורה", "בריאות",
                             "סופר ומזון", "מסעדות ובילויים", "שופינג וקניות", "טיפוח",
                             "ריהוט ואביזרים לבית", "חופשות", "אירועים ומתנות", "אחר"]
    assert by("income") == ["משכורת", "הכנסה נוספת"]
    assert by("savings") == ["השקעות", "פיקדון בנקאי"]


# ─── Joining the family at the first sign-in (email confirmation, 8.12.2026) ──

def _first_sign_in(monkeypatch, profile_family, join_answer):
    calls = {"joined": [], "cleared": [], "ensured": []}
    monkeypatch.setattr(app_module.db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(app_module.db, "log_login_event", lambda *a: None)
    monkeypatch.setattr(app_module.db, "fetch_profile",
                        lambda uid: ({"name": "דנה כהן", "family_id": profile_family}, True))
    monkeypatch.setattr(app_module.db, "join_family_by_code",
                        lambda code: (calls["joined"].append(code) or join_answer))
    monkeypatch.setattr(app_module.db, "clear_pending_invite",
                        lambda tok: calls["cleared"].append(tok))
    monkeypatch.setattr(app_module.db, "ensure_family",
                        lambda uid: (calls["ensured"].append(uid) or "own-fam"))
    monkeypatch.setattr(app_module.db, "web_session_open", lambda *a: None)
    monkeypatch.setattr(app_module, "_notify_owner_about_family", lambda *a, **k: None)
    return calls


def test_the_saved_invite_joins_the_family_at_first_sign_in(monkeypatch):
    calls = _first_sign_in(monkeypatch, None, ("fam-9", None))
    with app.test_request_context("/login"):
        from flask import session
        assert app_module._begin_session(_NEW, "dana@gmail.com", "tok", "ref", 1,
                                         pending_invite="AB12CD") is None
        assert session["family_id"] == "fam-9"
    assert calls == {"joined": ["AB12CD"], "cleared": ["tok"], "ensured": []}


def test_a_failed_join_still_signs_in_with_a_family_and_says_so(monkeypatch):
    calls = _first_sign_in(monkeypatch, None, (None, "הקוד פג"))
    with app.test_request_context("/login"):
        from flask import session
        assert app_module._begin_session(_NEW, "dana@gmail.com", "tok", "ref", 1,
                                         pending_invite="OLD123") is None
        assert session["family_id"] == "own-fam"
        assert "הקוד פג" in session["sf_notice"]
    assert calls["cleared"] == ["tok"]


def test_someone_with_a_family_never_rejoins_by_an_old_code(monkeypatch):
    calls = _first_sign_in(monkeypatch, "my-fam", ("other-fam", None))
    with app.test_request_context("/login"):
        from flask import session
        app_module._begin_session(_NEW, "dana@gmail.com", "tok", "ref", 1, pending_invite="AB12CD")
        assert session["family_id"] == "my-fam"
    assert calls["joined"] == [] and calls["cleared"] == ["tok"]
