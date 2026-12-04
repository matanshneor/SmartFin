"""
Tests for the sign-up wizard: the first screen a new user sees.

The wizard is built from six <section class="onboarding-step"> on the same page,
and the JS switches between them. Hiding was a style="display:none" written by
hand on each step separately, and on one of them it was forgotten, so a new user
got the choice screen and the family-name question on top of each other, at the
most sensitive moment in the product.

The tests here don't check "does step1 have display:none" but the property
itself: exactly one step visible. That is what will also catch the seventh step
someone adds in the future and forgets to hide, and that is why this bug was
possible in the first place.
"""
import re

import pytest

pytestmark = pytest.mark.unit

_TEMPLATE = "frontend/templates/onboarding.html"
_STYLESHEET = "frontend/static/css/style.css"

_STEP = re.compile(
    r'<section[^>]*class="[^"]*\bonboarding-step\b[^"]*"[^>]*>', re.IGNORECASE
)


_CSS_BLOCK = re.compile(r"\.onboarding-step#(\w+)")

_FAM = "11111111-1111-1111-1111-111111111111"


def _render(repo_root, waiting_for):
    """Renders the page as it is actually served.

    The page is the same for everyone (the frontend/backend split, step 3):
    both opening screens are in it, and `onboarding.js` switches to the
    waiting one when `/api/screens/onboarding` says so. What reaches the
    browser on arrival is checked for both kinds of arrival, and must be the
    same page."""
    from backend import app as app_module
    from backend.app import app

    app.config["TESTING"] = True
    real = {}
    for name, fake in (
        ("family_needs_onboarding", lambda fid: True),
        ("get_family", lambda fid: {"id": _FAM, "name": "שניאור", "invite_code": "K4F2QX"}),
        ("get_family_members", lambda fid: [{"id": "me", "name": "מתן"}] +
            ([{"id": "other", "name": waiting_for}] if waiting_for else [])),
    ):
        real[name] = getattr(app_module.db, name)
        setattr(app_module.db, name, fake)
    try:
        with app.test_client() as c:
            with c.session_transaction() as sess:
                sess["user_id"] = "me"; sess["family_id"] = _FAM; sess["user_name"] = "מתן"
            return c.get("/onboarding").get_data(as_text=True)
    finally:
        for name, fn in real.items():
            setattr(app_module.db, name, fn)


def _steps(repo_root, waiting_for=None):
    tags = _STEP.findall(_render(repo_root, waiting_for))
    assert tags, "no wizard step was found: the structure probably changed and the test no longer tests anything"
    return tags


def _shown_by_css(repo_root, tag):
    """A step without inline display:none is still hidden if it has no CSS rule:
    that is how the waiting screen was born completely empty."""
    css = (repo_root / _STYLESHEET).read_text(encoding="utf-8")
    shown = set(_CSS_BLOCK.findall(css))
    ident = re.search(r'id="(\w+)"', tag)
    return bool(ident) and ident.group(1) in shown


@pytest.fixture
def repo_root():
    from pathlib import Path
    return Path(__file__).resolve().parent.parent


def _is_hidden_inline(tag: str) -> bool:
    return re.search(r'style="[^"]*display\s*:\s*none', tag, re.IGNORECASE) is not None


def _visible(repo_root, waiting_for):
    """On arrival: not hidden inline, and shown by a rule of the stylesheet
    (whose default hides every step)."""
    return [t for t in _steps(repo_root, waiting_for)
            if not _is_hidden_inline(t) and _shown_by_css(repo_root, t)]


@pytest.mark.parametrize("waiting_for", [None, "אור"])
def test_exactly_one_step_is_visible_on_arrival(repo_root, waiting_for):
    """The heart: a new user sees one screen, not two on top of each other."""
    visible = _visible(repo_root, waiting_for)

    assert len(visible) == 1, (
        f"{len(visible)} steps visible on load instead of one: "
        f"a new user will see them on top of each other. The visible steps: {visible}"
    )


@pytest.mark.parametrize("waiting_for", [None, "אור"])
def test_the_visible_step_is_the_first_one(repo_root, waiting_for):
    """Control: one visible step isn't enough if it is the wrong step. On
    arrival it is the wizard's opening screen for everyone; whoever joined a
    family still being set up is switched to the waiting screen by the script
    (below)."""
    visible = _visible(repo_root, waiting_for)

    assert 'id="step0"' in visible[0], f"the visible step isn't the opening screen but: {visible[0]}"


def test_the_waiting_screen_replaces_the_wizard_when_the_data_says_so(repo_root):
    """The waiting screen has no rule of its own in the stylesheet (it would show
    under the wizard for everyone): the script shows it, and hides the
    wizard's opening screen, both the way every step is switched."""
    js = (repo_root / "frontend/static/js/onboarding.js").read_text(encoding="utf-8")
    switch = js[js.index("if (d.waiting_for) {"):]
    switch = switch[:switch.index("const name = document.getElementById('familyName');")]
    assert "step0.style.display = 'none'" in switch
    assert "document.getElementById('stepWaiting').style.display = 'block'" in switch
    assert _STEP.search((repo_root / _TEMPLATE).read_text(encoding="utf-8")), "the template still has steps"


def test_hiding_a_step_does_not_depend_on_remembering(repo_root):
    """What prevents the bug from returning: hiding is the CSS default, and not
    something to remember to write on each new step separately."""
    css = (repo_root / _STYLESHEET).read_text(encoding="utf-8")

    assert re.search(r"\.onboarding-step\s*\{[^}]*display\s*:\s*none", css), \
        "no CSS rule hides a step by default: a new step that is forgotten will show up again"
    assert "step0" in _CSS_BLOCK.findall(css), \
        "the opening screen isn't made visible again, so the wizard will open empty"
