"""
The first screens a person sees (Matan, 6.12): "the face of the app", so simple
and clear. He went through them one at a time and approved each:

- one frame: the sign-in page's light screen, with the logo and the name at the
  same place and size on every one of them;
- one heading and one full-width button per screen; "חזרה" is the pill in the
  corner; no example text inside a field;
- the choice after signing up is the only screen with "התנתקות";
- a new family is two steps (its name, its categories): the "whose is it" step
  is gone and all three attributions start on;
- a category of your own is added from a sheet, with a name and an icon;
- signing up doesn't ask for an invite code (it is typed on the next screen),
  and what the person agrees to is said above the button, not under it.
"""
import re
from pathlib import Path

import pytest

from backend import app as app_module
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent


def _read(rel):
    return (_ROOT / rel).read_text(encoding="utf-8")


def _no_notes(html):
    return re.sub(r"\{#.*?#\}|<!--.*?-->", "", html, flags=re.S)


_WIZARD = _no_notes(_read("frontend/templates/onboarding.html"))
_WIZARD_JS = _read("frontend/static/js/onboarding.js")
_RESET = _no_notes(_read("frontend/templates/reset_password.html"))
_LOGIN = _no_notes(_read("frontend/templates/login.html"))
_CSS = re.sub(r"/\*.*?\*/", "", _read("frontend/static/css/style.css"), flags=re.S)

_BIG = ':is([data-view="login"], [data-view="known"], [data-view="setup"], [data-view="reset"])'


def _section(sid):
    i = _WIZARD.index(f'id="{sid}"')
    return _WIZARD[i:_WIZARD.index("</section>", i)]


# ─── One frame ──────────────────────────────────────────────────────────────

@pytest.mark.parametrize("page,view", [(_WIZARD, "setup"), (_RESET, "reset")])
def test_the_page_sits_in_the_sign_in_frame(page, view):
    assert '<body class="auth-body auth-light">' in page
    assert re.search(rf'class="auth-container auth-shell[^"]*" data-view="{view}"', page)
    head = page[page.index('<header class="auth-head">'):page.index("</header>")]
    assert '<p class="auth-wordmark" dir="ltr">SmartFin+&lrm;</p>' in head
    # the old dark card and its tagline are gone
    for old in ("auth-hero", "auth-form-card", "auth-tagline", "auth-app-name"):
        assert old not in page, old
    assert "placeholder" not in page


def test_the_logo_and_the_name_have_one_size_rule_for_all_of_them():
    """He checked this twice: the same place and the same size as on the sign-in
    page. One rule for the four views, so they can't drift apart."""
    for part, value in ((".auth-head", "margin-top: 44px;"), (".auth-logo-icon", "width: 112px; height: 112px;"),
                        (".auth-logo-icon svg", "width: 56px;"), (".auth-wordmark", "font-size: 1.9rem;")):
        rule = re.search(re.escape(f"{_BIG} {part} {{") + r"([^}]*)\}", _CSS)
        assert rule and value in rule.group(1), part
    # and nothing sets them again for one view alone
    assert not re.search(r'^\[data-view="[a-z]+"\] \.auth-(logo-icon|wordmark|head)', _CSS, flags=re.M)


def test_back_is_the_pill_in_the_corner_and_keeps_its_place_when_off():
    assert re.search(r'<button type="button" class="auth-back onboarding-back is-off" id="onboardingBack">', _WIZARD)
    # no grey "חזרה" button beside the main one any more
    assert "onboarding-actions" not in _WIZARD and _WIZARD.count("חזרה") == 1
    assert re.search(r"\.onboarding-back\.is-off \{ visibility: hidden; \}", _CSS), \
        "hidden with display:none, the logo under it jumps between screens"


def test_every_screen_has_one_heading_and_one_wide_button():
    for sid, heading, button in (("step0", "איך תרצו להתחיל?", None), ("stepJoin", "קוד ההזמנה", "הצטרפות"),
                                 ("step1", "שם המשפחה", "המשך"), ("step2", "הקטגוריות שלכם", "סיום"),
                                 ("stepInvite", "הכל מוכן", "כניסה")):
        sec = _section(sid)
        assert re.findall(r"<h1[^>]*>([^<]+)</h1>", sec) == [heading], sid
        assert re.findall(r'class="submit-btn"[^>]*>([^<]+)<', sec) == ([button] if button else []), sid
    assert ".onboarding-step .submit-btn { width: 100%; }" in _CSS


# ─── The screens, one by one ────────────────────────────────────────────────

def test_the_choice_says_what_each_way_is():
    sec = _section("step0")
    assert re.findall(r'class="onboarding-choice-(?:title|sub)">([^<]+)<', sec) == [
        "משפחה חדשה", "פותחים תקציב ומזמינים את בני המשפחה",
        "הצטרפות למשפחה קיימת", "עם קוד הזמנה שקיבלתם"]
    assert "ברוכים הבאים" not in _WIZARD and "בואו נגדיר" not in _WIZARD


def test_sign_out_is_at_the_bottom_and_only_before_anything_is_started():
    """ "They are in the middle of signing up": not on the code, the name or the
    categories. The waiting screen keeps it, being a screen with no other exit."""
    foot = _WIZARD[_WIZARD.index('<footer class="auth-foot" id="onboardingFoot">'):_WIZARD.index("</footer>")]
    assert 'method="post"' in foot and ">התנתקות</button>" in foot
    assert _WIZARD.count("התנתקות") == 1
    show_choice = _WIZARD_JS[_WIZARD_JS.index("function showChoice"):_WIZARD_JS.index("// ─── The fork")]
    assert "foot.hidden = which !== 'start';" in show_choice
    go = _WIZARD_JS[_WIZARD_JS.index("function goToStep"):_WIZARD_JS.index("function showChoice")]
    assert "foot.hidden = true;" in go
    assert ".onboarding-shell .auth-foot[hidden] { display: none; }" in _CSS


def test_the_join_screen_is_one_line_and_one_empty_field():
    sec = _section("stepJoin")
    assert re.findall(r'<p class="onboarding-sub">([^<]+)</p>', sec) == ["הזינו את הקוד שקיבלתם בהזמנה למשפחה"]
    assert "<label" not in sec and 'aria-labelledby="joinTitle"' in sec


def test_the_name_screen_is_a_heading_and_a_field():
    sec = _section("step1")
    assert "onboarding-sub" not in sec and "<label" not in sec
    assert 'id="familyName"' in sec and 'aria-labelledby="familyNameTitle"' in sec


def test_the_steps_are_two_thin_lines():
    assert re.findall(r'<span class="step-bar[^"]*" id="(\w+)">', _WIZARD) == ["dotStep1", "dotStep2"]
    assert re.search(r"\.step-bar \{[^}]*width: 34px;[^}]*height: 4px;", _CSS)
    assert ".step-bar.active { background: var(--color-gold); }" in _CSS


def test_the_whose_is_it_step_is_gone():
    for gone in ("איך תרצו לעקוב", "obAttr", "pref-switch", 'id="step3"'):
        assert gone not in _WIZARD, gone
    assert "owner_attribution" not in _WIZARD_JS and "obAttr" not in _WIZARD_JS


def test_the_categories_screen_has_no_explanations_and_a_way_to_add():
    sec = _section("step2")
    assert "<li" not in sec and "onboarding-sub" not in sec
    assert sec.count('class="onboarding-add-tile"') == 1 and "קטגוריה חדשה" in sec   # one per type, in a loop
    assert "onboarding-add-row" not in _WIZARD and "emoji-input" not in _WIZARD
    grid = re.search(r"\.onboarding-cat-grid \{([^}]*)\}", _CSS).group(1)
    assert "repeat(3, minmax(0, 1fr))" in grid
    # the longest name stays on one line
    assert re.search(r"\.onboarding-cat-btn > span:last-child \{[^}]*white-space: nowrap;", _CSS)
    # a wide screen keeps three in a row: the column is as narrow as a phone
    assert not re.search(r"\.onboarding-cat-grid \{ grid-template-columns: repeat\(5", _CSS)


def test_a_new_category_comes_from_a_sheet_with_a_name_and_an_icon():
    sheet = _WIZARD[_WIZARD.index('id="newCatSheet"'):]
    assert 'role="dialog" aria-modal="true" aria-labelledby="newCatTitle"' in sheet
    assert ">קטגוריה חדשה</h2>" in sheet
    assert re.search(r'<label class="form-label" for="newCatName">שם</label>', sheet)
    assert re.search(r'<p class="form-label" id="newCatIconLabel">אייקון</p>', sheet)
    assert re.search(r'id="newCatAddBtn">הוספה</button>', sheet)
    assert "אימוג" not in _WIZARD
    # the icons are the ones the settings offer, and that file is loaded first
    assert "window.sfIconGroups = GROUPS;" in _read("frontend/static/js/icon-picker.js")
    page = _read("frontend/templates/onboarding.html")
    assert page.index("js/icon-picker.js") < page.index("js/onboarding.js")
    add = _WIZARD_JS[_WIZARD_JS.index("function addCategory"):_WIZARD_JS.index("// Finish: collect")]
    assert "chip.className = 'cat-btn onboarding-cat-btn active';" in add
    assert "grid.insertBefore(chip, grid.querySelector('.onboarding-add-tile'));" in add
    assert "window.escapeHtml(nameVal)" in add


def test_the_last_screen_is_the_code_and_the_way_in():
    sec = _section("stepInvite")
    assert re.findall(r'<p class="onboarding-sub">([^<]+)</p>', sec) == ["הזמינו את בני המשפחה עם הקוד הזה"]
    assert re.search(r'id="copyInviteBtn">העתקה</button>', sec)
    assert "btn.textContent = 'העתקה';" in _WIZARD_JS and "העתקת ההזמנה" not in _WIZARD_JS
    done = _WIZARD_JS[_WIZARD_JS.index("stepInvite.style.display = 'block';"):]
    assert "setBack(null);" in done[:120], "a way back from a family that already exists"


def test_the_new_password_page_is_two_starred_fields_and_a_hint():
    assert re.findall(r"<h[12][^>]*>([^<]+)</h[12]>", _RESET) == ["סיסמה חדשה"]
    star = '<span class="form-req" aria-hidden="true"> *</span></label>'
    assert f'<label class="form-label" for="newPassword">סיסמה חדשה{star}' in _RESET
    assert f'<label class="form-label" for="passwordConfirm">אימות סיסמה{star}' in _RESET
    assert '<p class="field-hint" id="newPasswordHint">לפחות 8 תווים, עם אותיות וספרות</p>' in _RESET
    assert 'aria-describedby="newPasswordHint"' in _RESET
    assert ">עדכון הסיסמה</button>" in _RESET and 'class="auth-back"' in _RESET


# ─── Signing up ─────────────────────────────────────────────────────────────

def test_sign_up_does_not_ask_for_an_invite_code_but_still_carries_one():
    """The field and its hint are gone; a code from a `/join/<code>` link rides
    along unseen, so that link still lands the person in the right family."""
    assert "קוד הזמנה" not in _LOGIN and "תיפתח לכם משפחה חדשה" not in _LOGIN
    assert re.search(r'<input type="hidden" id="invite_code" name="invite_code"\s+value="\{\{ signup\.invite_code if signup else \'\' \}\}">',
                     _LOGIN)
    js = _read("frontend/static/js/login.js")
    assert "document.getElementById('invite_code')" in js and "p.get('invite')" in js


def test_a_code_from_the_link_reaches_the_server_with_the_sign_up(monkeypatch):
    seen = {}

    def _sign_up(*a, **k):
        seen["invite"] = k.get("invite_code") or (a[5] if len(a) > 5 else None)
        return "stop here", False, None
    monkeypatch.setattr(app_module, "_sign_up", _sign_up)
    limiter.reset()
    app.config["TESTING"] = True
    with app.test_client() as c:
        page = c.get("/signup?invite=K4F2QX").get_data(as_text=True)
        assert 'type="hidden" id="invite_code" name="invite_code"' in page
        c.post("/signup", data={"first_name": "א", "last_name": "ב", "email": "a@example.com", "phone": "0501234567",
                                "password": "abcd1234", "password_confirm": "abcd1234", "invite_code": "K4F2QX"})
    assert seen["invite"] == "K4F2QX"


def test_the_phone_has_no_hint_and_the_terms_line_is_above_the_button():
    assert "כניסה חלופית" not in _LOGIN
    form = _LOGIN[_LOGIN.index('id="signupPanel"'):]
    form = form[:form.index("</form>")]
    assert form.index('class="field-hint auth-legal-note"') < form.index('class="submit-btn">הרשמה</button>')
    assert form.rstrip().endswith('<button type="submit" class="submit-btn">הרשמה</button>')
    assert re.search(r"\.auth-legal-note \{[^}]*text-align: center;", _CSS)


# ─── A new family starts with all three attributions on ─────────────────────

_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"


@pytest.fixture
def finishing(monkeypatch):
    saved = {}
    monkeypatch.setattr(app_module.db, "family_needs_onboarding", lambda fid: True)
    monkeypatch.setattr(app_module.db, "update_family_name", lambda fid, name: None)
    monkeypatch.setattr(app_module.db, "update_family_settings",
                        lambda fid, patch: saved.update(patch) or (True, None))
    monkeypatch.setattr(app_module.db, "bulk_add_categories", lambda fid, cats: (len(cats), None))
    monkeypatch.setattr(app_module, "_notify_owner_about_family", lambda *a, **k: None)
    limiter.reset()
    app.config["TESTING"] = True
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"] = _ME; sess["family_id"] = _FAM; sess["user_name"] = "מתן"
        yield c, saved


_BODY = {"family_name": "לוי", "categories": [{"name": "סופר", "icon": "🛒", "type": "expense"}]}


def test_a_new_family_tracks_whose_it_is_for_all_three(finishing):
    """Savings used to start off, and the wizard had a screen of switches for it.
    The screen is gone; what it would have asked is simply on."""
    client, saved = finishing
    assert client.post("/api/onboarding/complete", json=_BODY).status_code == 200
    assert saved == {"owner_attribution": {"expense": True, "income": True, "savings": True}}


def test_a_client_that_still_asks_gets_what_it_asked_for(finishing):
    """The phone app's build that is already out has the switches."""
    client, saved = finishing
    body = dict(_BODY, owner_attribution={"expense": True, "income": False, "savings": False})
    assert client.post("/api/onboarding/complete", json=body).status_code == 200
    assert saved == {"owner_attribution": {"expense": True, "income": False, "savings": False}}
