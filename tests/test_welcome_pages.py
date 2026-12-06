"""
The pages before the app: the landing page and the sign-in page (Matan, 4.12).

"זה דף נחיתה, הוא לא יכול להיות אותו הדף של הכניסה או הרשמה. זה צריך להיראות
אחרת, כמו אפליקציה אמיתית." Both were a dark backdrop with gold; the landing
page's brand row also sat under the iPhone's clock and couldn't be read.

Three things are pinned here:

  1. which of the two a visitor gets (the rule existed, spread over three test
     files; here it is one table, the same one the README states);
  2. the sign-in page's states: a new device gets the full form, a device that
     signed in before gets only the password to type, and "החלפת חשבון"
     brings the full form back. The page stays the same file for everyone;
  3. the landing page's first screen: light, one phone screen tall, with both
     ways in, and clear of the clock.
"""
import re
from pathlib import Path

import pytest

from backend.app import app, limiter

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CSS = re.sub(r"/\*.*?\*/", "", (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8"), flags=re.S)
_JS = (_ROOT / "frontend/static/js/login.js").read_text(encoding="utf-8")
_LOGIN = re.sub(r"\{#.*?#\}", "", (_ROOT / "frontend/templates/login.html").read_text(encoding="utf-8"), flags=re.S)
_LANDING = re.sub(r"\{#.*?#\}", "", (_ROOT / "frontend/templates/landing.html").read_text(encoding="utf-8"), flags=re.S)


def _rule(selector, css=_CSS):
    i = css.index(selector + " {")
    return css[i:css.index("}", i)]


@pytest.fixture
def guest():
    limiter.reset()
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


# ─── 1. Which page opens ─────────────────────────────────────────────────────

_LANDING_PAGE, _TO_LOGIN = "landing", "login"


@pytest.mark.parametrize("known,url,expected", [
    # a device that never signed in here: the landing page
    (False, "/",               _LANDING_PAGE),
    # it signed in here before: straight to the sign-in form
    (True,  "/",               _TO_LOGIN),
    # opened from the icon of the installed app, known or not
    (False, "/?app=1",         _TO_LOGIN),
    (True,  "/?app=1",         _TO_LOGIN),
    # `?intro=1` asks for the landing page and always gets it
    (False, "/?intro=1",       _LANDING_PAGE),
    (True,  "/?intro=1",       _LANDING_PAGE),
    (False, "/?app=1&intro=1", _LANDING_PAGE),
    (True,  "/?app=1&intro=1", _LANDING_PAGE),
])
def test_which_page_a_signed_out_visitor_gets(guest, known, url, expected):
    if known:
        guest.set_cookie("sf_returning", "1")

    response = guest.get(url)

    if expected == _LANDING_PAGE:
        assert response.status_code == 200 and "lp-hero" in response.get_data(as_text=True)
    else:
        assert response.status_code == 302 and response.headers["Location"].endswith("/login")
    # the same address answers differently per device: never from a cache
    assert "no-store" in response.headers["Cache-Control"] and "Cookie" in response.headers["Vary"]


def test_only_the_exact_cookie_value_counts(guest):
    guest.set_cookie("sf_returning", "yes")

    assert guest.get("/").status_code == 200


def test_the_remembered_identifier_alone_does_not_skip_the_landing_page(guest):
    """`sf_last_id` fills the form; it is `sf_returning` that decides the page."""
    guest.set_cookie("sf_last_id", "dana@example.com")

    assert guest.get("/").status_code == 200


def test_a_signed_in_visitor_gets_home_whatever_the_address_says(guest, monkeypatch):
    from backend import app as app_module
    monkeypatch.setattr(app_module.db, "get_categories", lambda *a, **k: [])
    monkeypatch.setattr(app_module.db, "ensure_family", lambda *a, **k: None)
    with guest.session_transaction() as sess:
        sess["user_id"]        = "00000000-0000-0000-0000-000000000000"
        sess["user_name"]      = "בדיקה"
        sess["avatar_initial"] = "ב"
        sess["family_id"]      = None

    for url in ("/", "/?intro=1", "/?app=1"):
        response = guest.get(url)
        assert "lp-hero" not in response.get_data(as_text=True), url
        assert not response.headers.get("Location", "").endswith("/login"), url


def test_the_links_between_the_two_pages(guest):
    """Landing → the two forms; the forms → back to the landing page, on purpose
    (`intro=1`), or a known device would be bounced straight back."""
    landing = guest.get("/").get_data(as_text=True)
    hero = landing[landing.index('class="lp-actions"'):landing.index("</header>")]
    assert re.search(r'class="lp-btn" href="/signup">פתיחת חשבון<', hero)
    assert re.search(r'class="lp-btn-quiet" href="/login">יש לי כבר חשבון<', hero)

    for path in ("/login", "/signup"):
        body = guest.get(path).get_data(as_text=True)
        back = body[body.index('class="auth-back"'):]
        assert re.search(r'href="([^"]+)"', back).group(1) == "/?intro=1", path
        assert "חזרה" in back[:back.index("</a>")]


def test_the_readme_states_the_rule():
    readme = (_ROOT / "README.md").read_text(encoding="utf-8")
    section = readme[readme.index("### Landing page or sign-in page"):]
    section = section[:section.index("\n### ", 5)]
    for part in ("sf_returning", "?app=1", "?intro=1", "tests/test_welcome_pages.py"):
        assert part in section, part


# ─── 2. The sign-in page ─────────────────────────────────────────────────────

def test_the_page_is_light_and_the_shared_dark_backdrop_is_untouched():
    """The dark `.auth-body` still serves the error page; the sign-in page, and
    since 6.12 the wizard and the new-password page, opt out with a class of
    their own."""
    assert '<body class="auth-body auth-light">' in _LOGIN
    light = _rule(".auth-body.auth-light")
    assert "background: var(--color-bg);" in light
    assert "--hero-bg" not in light
    assert "var(--hero-bg" in _rule(".auth-body"), "the other auth pages lost their backdrop"
    for page, body in (("reset_password.html", '<body class="auth-body auth-light">'),
                       ("onboarding.html", '<body class="auth-body auth-light">'),
                       ("error.html", '<body class="auth-body">')):
        html = (_ROOT / "frontend/templates" / page).read_text(encoding="utf-8")
        assert body in html, page


def test_a_new_device_gets_the_full_form(guest):
    body = guest.get("/login").get_data(as_text=True)

    assert 'data-view="login"' in body
    # the logo and the name are the header (Matan, 6.12): no greeting, and the
    # heading is there for screen readers only
    head = body[body.index('<header class="auth-head">'):body.index("</header>")]
    assert '<p class="auth-wordmark" dir="ltr">SmartFin+&lrm;</p>' in head
    assert ">התחברות</h1>" in head and "טוב לראות" not in body and 'id="authSub"' not in body
    hidden = _rule('[data-view="login"] .auth-title, [data-view="known"] .auth-title')
    assert "clip-path: inset(50%);" in hidden and "display: none" not in hidden
    assert "width: 112px;" in _rule(':is([data-view="login"], [data-view="known"], [data-view="setup"], [data-view="reset"]) .auth-logo-icon')
    assert re.search(r'<input class="form-input" type="text" id="identifier" name="identifier"', body)
    assert 'autocomplete="username"' in body and 'autocomplete="current-password"' in body
    assert ">התחברות</button>" in body
    assert "שכחתי סיסמה" in body and "מוצפן" not in body
    assert re.search(r'>אין לכם חשבון\?\s*<a class="auth-link" id="tabSignup" href="/signup">להרשמה</a>', body)
    assert re.search(r'>כבר יש לכם חשבון\?\s*<a class="auth-link" id="tabLogin" href="/login">להתחברות</a>', body)
    # what a remembered device shows is in the page, and hidden until JS says so
    assert '<p class="auth-known" id="knownBox" hidden><bdi id="knownId" dir="ltr"></bdi></p>' in body
    assert '<p class="auth-notyou" id="switchRow" hidden>' in body


def test_the_page_carries_nothing_of_the_device(guest):
    """One file for everyone (the frontend/backend split): what a remembered
    device sees is put there by `login.js`."""
    plain = guest.get("/login").get_data()
    guest.set_cookie("sf_last_id", "dana@example.com")
    guest.set_cookie("sf_returning", "1")

    assert guest.get("/login").get_data() == plain
    assert guest.get("/api/auth/remembered").get_json() == {"identifier": "dana@example.com"}


def test_a_remembered_device_is_asked_only_for_the_password():
    """The identifier moves to the chip; its field leaves the screen and stays in
    the form, because it is what is submitted and what the phone's password
    manager reads the user name from."""
    known = _JS[_JS.index("function setView(view)"):_JS.index("function announce()")]
    assert "knownBox.hidden = !known;" in known and "switchRow.hidden = !known;" in known
    # "שכחתי סיסמה" under the button, and "לא אתם?" after it
    assert "if (known) loginPanel.insertBefore(forgotRow, switchRow);" in known
    assert "display: none" in _rule(".auth-known[hidden], .auth-notyou[hidden]")
    assert "idRow.classList.toggle('auth-offscreen', known);" in known
    assert "identifier.tabIndex = -1;" in known, "the hidden field is still a keyboard stop"
    off = _rule(".auth-offscreen")
    assert "position: absolute;" in off and "display: none" not in off
    # the wording of the short form
    # the wording of the short form: no greeting (Matan, 6.12); the heading is
    # for screen readers, as on the full form
    assert "ברוכים השבים" not in _LOGIN and _LOGIN.count('data-known="כניסה"') == 2
    assert _rule('[data-view="login"] .auth-title, [data-view="known"] .auth-title').count("clip-path: inset(50%);") == 1
    # nothing is invented about the person: the logo, as on the full form
    head = _LOGIN[_LOGIN.index('<header class="auth-head">'):_LOGIN.index("</header>")]
    assert head.count("<svg") == 1 and "avatar" not in head


def test_the_remembered_state_never_overrides_the_person():
    fill = _JS[_JS.index("fetch('/api/auth/remembered'"):]
    fill = fill[:fill.index(".catch(")]
    assert "if (document.activeElement === identifier) return;" in fill, "it would type over the person"
    assert "if (identifier.value && identifier.value !== id) return;" in fill, \
        "never over what was typed before a failed attempt, or what a password manager filled in"
    assert fill.index("identifier.value = id;") < fill.index("setView('known');")
    # a password manager may fill another account while the field is off screen
    assert "identifier.addEventListener('input', followField);" in _JS


def test_switching_accounts_brings_the_full_form_back_empty_and_focused():
    i = _JS.index("getElementById('switchIdBtn').addEventListener('click'")
    handler = _JS[i:_JS.index("});", i)]
    assert "remembered = '';" in handler, "going to sign-up and back would bring the old account back"
    assert "identifier.value = '';" in handler
    assert handler.index("setView('login');") < handler.index("identifier.focus();")
    assert re.search(r'>לא אתם\?\s*<button type="button" class="auth-link" id="switchIdBtn">החלפת חשבון</button>', _LOGIN)
    assert '<button type="button" class="auth-link" id="switchIdBtn">' in _LOGIN, "it must not submit the form"


def test_the_wrong_form_does_not_flash():
    """The form is held back until the answer about this device comes, and shows
    by itself when it never does: no JS, or no network."""
    assert "auth-pending{% endif %}" in _LOGIN
    assert "{% if active_tab != 'signup' %} auth-pending" in _LOGIN, "sign-up has nothing to wait for"
    pending = _rule(".auth-pending .auth-main")
    assert "opacity: 0;" in pending
    assert re.search(r"animation: auth-reveal [0-9.]+s ease [0-9.]+s forwards;", pending), \
        "without JS the form would stay invisible"
    assert "setTimeout(reveal, 900)" in _JS, "a slow network would hold the form back"
    assert ".then(function () { clearTimeout(giveUp); reveal(); });" in _JS


def test_both_forms_are_real_links_to_each_other(guest):
    """No tabs any more: "להרשמה" and "להתחברות" are links, so each address works
    without JS; with it the move is in place and the address follows."""
    for path in ("/login", "/signup"):
        body = guest.get(path).get_data(as_text=True)
        assert '<a class="auth-link" id="tabSignup" href="/signup">להרשמה</a>' in body
        assert '<a class="auth-link" id="tabLogin" href="/login">להתחברות</a>' in body
    assert 'data-view="signup"' in guest.get("/signup").get_data(as_text=True)
    assert "history.replaceState(" in _JS
    assert "e.metaKey || e.ctrlKey" in _JS, "a tap asking for a new tab is the browser's"
    assert '[data-view="signup"] .auth-switch-signup' in _CSS


def test_the_page_height_does_not_follow_the_keyboard():
    """Matan, 4.12: the page jumped while iPhone's password autofill was open.
    The footer is pushed to the bottom of this height, so it must be a fixed one."""
    shell = _rule(".auth-shell")
    assert "min-height: 100svh;" in shell and "dvh" not in shell
    assert "safe-area-inset-top" in shell and "safe-area-inset-bottom" in shell


def test_the_status_bar_stays_readable_on_the_light_pages():
    """In the installed app on iPhone the clock is white, drawn over the page."""
    band = _rule(".auth-light::before, .lp::before")
    assert "height: env(safe-area-inset-top, 0px);" in band
    assert "background: var(--hero-bg);" in band and "position: fixed;" in band


# ─── 3. The landing page's first screen ──────────────────────────────────────

def test_the_brand_row_clears_the_iphone_clock():
    """The reported bug: "החלק העליון מטושטש ולא רואים מה כתוב בו"."""
    hero = _rule(".lp-hero")
    assert "padding: calc(16px + env(safe-area-inset-top, 0px))" in hero
    assert "env(safe-area-inset-bottom, 0px)" in hero


def test_the_first_screen_is_one_phone_screen_and_light():
    hero = _rule(".lp-hero")
    assert "min-height: 100svh;" in hero and "dvh" not in hero
    assert "color: var(--color-text);" in hero
    assert "--hero-bg" not in hero, "the dark hero is what made it look like the sign-in page"


def test_the_glow_does_not_start_at_the_top_edge():
    """The status bar above the page is the page's colour; a glow from the very
    edge made it a pale strip."""
    hero = _rule(".lp-hero")
    assert hero.index("linear-gradient(to bottom, var(--color-bg), transparent 96px)") < hero.index("radial-gradient(")


def test_the_first_screen_has_the_product_one_sentence_and_both_ways_in():
    first = _LANDING[_LANDING.index('<header class="lp-hero">'):_LANDING.index("</header>")]
    order = [first.index(part) for part in ('class="lp-brand"', 'class="lp-phone"', 'class="lp-h1"',
                                            'class="lp-lede"', 'class="lp-btn"', 'class="lp-btn-quiet"')]
    assert order == sorted(order)
    assert "תקציב אחד<br><em>לכל המשפחה</em>" in first
    assert "data-sf-now-month" in first
    assert first.count("<p class=\"lp-lede\">") == 1


def test_a_short_phone_still_fits_both_buttons():
    """iPhone SE: the picture takes only the height that is left and is cut
    there, so the headline and both buttons never leave the screen."""
    show = _rule(".lp-showcase")
    assert "flex: 1 1 0;" in show and "min-height: 200px;" in show
    assert "overflow: hidden;" in show
    assert "flex-shrink: 0;" in _rule(".lp-phone")


def test_the_sentence_under_the_headline_is_an_invitation_to_start():
    """Matan, 5.12: an invitation to start, no full stop, and no small line
    under the buttons."""
    assert '<p class="lp-lede">החודש הזה מתחילים אחרת</p>' in _LANDING
    assert "lp-micro" not in _LANDING and "lp-micro" not in _CSS


def test_a_shared_link_carries_the_same_sentence(guest):
    """What WhatsApp shows under the title is the sentence on the page, not the
    one that was removed from it (Matan, 5.12)."""
    html = guest.get("/?intro=1").get_data(as_text=True)
    assert '<meta property="og:description" content="החודש הזה מתחילים אחרת">' in html


def test_the_month_in_the_picture_is_written_by_the_page():
    """The picture has no month of its own: an old date on a marketing page
    reads like an abandoned project (`test_landing_truth`)."""
    shot = _LANDING[_LANDING.index('class="lp-shot"'):_LANDING.index('class="lp-hero-copy"')]
    assert '<span class="lp-shot-month" data-sf-now-month></span>' in shot
    month = _rule(".lp-shot-month")
    assert "position: absolute;" in month and "var(--shot-w)" in month


def test_dark_mode_shows_the_dark_screen():
    """In dark mode the app itself is dark, so a light screenshot in the frame
    shows a product the visitor will not get. The dark one is lazy: hidden
    pictures that are lazy are not downloaded, so light mode pays nothing."""
    shot = _LANDING[_LANDING.index('class="lp-shot"'):_LANDING.index('class="lp-hero-copy"')]
    dark = shot[shot.index('class="lp-shot-dark"'):]
    assert "img/landing-month-dark.webp" in dark and 'loading="lazy"' in dark[:dark.index(">")]
    assert (_ROOT / "frontend/static/img/landing-month-dark.webp").stat().st_size < 60_000
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert ".lp-shot-dark { display: none !important; }" in css
    assert '[data-theme="dark"] .lp-shot-dark { display: block !important; }' in css
    assert '[data-theme="dark"] .lp-shot-light { display: none; }' in css


def test_the_page_is_one_screen_and_the_legal_links_are_on_it():
    """Matan, 5.12: a way in like an app's first screen, with no explanation
    under it. The privacy policy and the terms must stay within reach of
    whoever is about to sign up."""
    assert "<main>" not in _LANDING and "lp-section" not in _LANDING and "lp-footer" not in _LANDING
    assert "lp-section" not in _CSS and "lp-footer" not in _CSS
    first = _LANDING[_LANDING.index('<header class="lp-hero">'):_LANDING.index("</header>")]
    legal = first[first.index('class="lp-legal"'):]
    assert first.index('class="lp-btn-quiet"') < first.index('class="lp-legal"')
    assert "url_for('privacy')" in legal and "url_for('terms')" in legal
