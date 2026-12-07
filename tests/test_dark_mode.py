"""Dark mode and text size. Both follow the phone's own settings since 7.12
(Matan); until then they were a setting under settings → appearance."""
import re
from pathlib import Path

import pytest
from tests._screens import screen_source

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
_PAGES = ["base", "error", "landing", "onboarding", "login", "terms", "reset_password", "privacy"]


@pytest.mark.parametrize("page", _PAGES)
def test_every_page_sets_the_theme_before_it_paints(page):
    """In <head>, after the CSS and before the body; otherwise a white flash on
    every load."""
    html = (_ROOT / f"frontend/templates/{page}.html").read_text(encoding="utf-8")
    head = html[:html.index("</head>")]
    assert "js/theme.js" in head


_FAKE_PAGE = r"""
const attrs = {}, listeners = {};
let phoneListener = null;
const phone = { matches: DARK, addEventListener: (_, fn) => { phoneListener = fn; } };
const el = () => {
    const kids = []; let css = '';
    const me = { children: kids, appendChild: k => kids.push(k), removeChild: () => {}, id: '', asked: '',
                 style: { set cssText(v) { me.asked = v;
                                           css = (KNOWS.some(k => v.startsWith(k)) || v.startsWith('position')) ? v : ''; },
                          get cssText() { return css; } } };
    return me;
};
global.window = { matchMedia: () => phone, addEventListener: (n, fn) => { listeners[n] = fn; } };
global.document = {
    hidden: false, createElement: el, addEventListener: (n, fn) => { listeners[n] = fn; },
    documentElement: { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: k => { delete attrs[k]; },
                       appendChild: () => {}, removeChild: () => {} },
};
// What each probe answers: the iPhone's body font, then Android's scale
// (a rule the browser dropped still "answers", with whatever the page's size is)
global.getComputedStyle = k => ({ fontSize: (k.asked === 'font:-apple-system-body' ? SIZES[0]
    : k.asked.includes('env(preferred-text-scale, 1)') ? SIZES[1] : 16) + 'px' });
global.localStorage = { getItem: k => STORED[k] || null };
require(FILE);
const out = [JSON.stringify(attrs)];
phone.matches = !phone.matches; phoneListener();
SIZES[0] = 17; SIZES[1] = 17; listeners.visibilitychange();
out.push(JSON.stringify(attrs));
console.log(out.join('|'));
"""


def _run_theme(dark=False, iphone=17, android=17, knows=("font:", "font-size:"), stored=None):
    """theme.js in a fake page. Returns the attributes on `<html>` right after
    the load, and again after the phone flipped its colour and went back to the
    regular text size."""
    import json, shutil, subprocess
    node = shutil.which("node")
    if not node:
        pytest.skip("node isn't installed")
    head = (f"const DARK = {json.dumps(dark)}, SIZES = [{iphone}, {android}], KNOWS = {json.dumps(list(knows))}, "
            f"STORED = {json.dumps(stored or {})}, "
            f"FILE = {json.dumps(str(_ROOT / 'frontend/static/js/theme.js'))};")
    done = subprocess.run([node, "-e", head + _FAKE_PAGE], capture_output=True, text=True, timeout=20)
    assert done.returncode == 0, done.stderr
    return [json.loads(part) for part in done.stdout.strip().split("|")]


def test_the_colour_follows_the_phone():
    """Matan (7.12): dark when the phone is dark, light when it is light, with no
    setting of our own. The colours still come from `data-theme`, never from a
    media query in the CSS."""
    assert _run_theme(dark=True) == [{"data-theme": "dark"}, {}]
    assert _run_theme(dark=False) == [{}, {"data-theme": "dark"}], "the evening switch while the app is open"
    assert "prefers-color-scheme: dark" not in _CSS


def test_an_old_choice_no_longer_counts():
    """Whoever picked "כהה" or "גדול מאוד" in the old setting follows the phone
    like everyone else."""
    old = {"sf_theme": "dark", "sf_text_size": "xlarge"}
    assert _run_theme(dark=False, stored=old)[0] == {}


@pytest.mark.parametrize("px, expected", [(14, None), (17, None), (18, None), (19, "large"), (20, "large"),
                                          (21, "xlarge"), (23, "xlarge"), (53, "xlarge")])
def test_the_text_size_follows_the_iphone(px, expected):
    """The iPhone's body text is 17px at the regular size; its steps above are
    19, 21, 23 and the accessibility sizes up to 53. The site has two enlarged
    sizes, so everything from 21 up lands on the larger one."""
    first, later = _run_theme(iphone=px)
    assert first.get("data-text-size") == expected
    assert "data-text-size" not in later, "back at the regular size without a refresh"


def test_the_text_size_follows_android_where_the_browser_tells():
    assert _run_theme(android=17 * 1.3)[0] == {"data-text-size": "xlarge"}
    assert _run_theme(android=17 * 1.15)[0] == {"data-text-size": "large"}


def test_a_browser_that_knows_neither_probe_stays_regular():
    """A desktop browser drops `font: -apple-system-body`; the probe then answers
    with the page's own size, which must not be read as the phone's."""
    assert _run_theme(iphone=40, android=17, knows=("font-size:",))[0] == {}


def test_the_display_setting_is_gone():
    tpl = screen_source("settings")
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    for leftover in ("theme-choice", "text-size-choice", "display-settings", "sf_theme", "sf_text_size"):
        assert leftover not in tpl and leftover not in js, leftover
    sw = (_ROOT / "frontend/static/sw.js").read_text(encoding="utf-8")
    assert "sf_theme" not in sw and 'matchMedia("(prefers-color-scheme: dark)").matches' in sw


def _dark_block():
    start = _CSS.index(':root[data-theme="dark"] {')
    return _CSS[start:_CSS.index("}", start)]


@pytest.mark.parametrize("token", ["--color-bg", "--color-card", "--color-input", "--color-text",
                                   "--color-text-muted", "--color-income", "--color-expense",
                                   "--ink-rgb", "--dock-bg", "--alert-danger-bg", "--border-subtle"])
def test_the_dark_palette_covers_the_surfaces(token):
    assert f"{token}:" in _dark_block()


def test_no_ink_tint_is_left_hardcoded():
    """A line or subtle background in the ink colour, written directly: disappears
    on a dark background."""
    assert not re.findall(r"rgba\(28, ?25, ?23", _CSS)
    assert "background: rgba(255, 255, 255, 0.97)" not in _CSS


def test_charts_follow_the_theme():
    js = (_ROOT / "frontend/static/js/chart-setup.js").read_text(encoding="utf-8")
    assert "getAttribute('data-theme') === 'dark'" in js
    for f in ("month.js", "project-detail.js"):
        src = (_ROOT / "frontend/static/js" / f).read_text(encoding="utf-8")
        assert "borderColor:     '#FFFFFF'" not in src, f


# ── Text size (round 6, item 9): in the same loading file ──

def test_text_size_is_set_before_paint_and_scales_everything():
    assert 'html[data-text-size="large"]  { font-size: 112.5%; }' in _CSS
    assert 'html[data-text-size="xlarge"] { font-size: 125%; }' in _CSS
    # a size in pixels doesn't grow with the rest
    assert not re.findall(r"font-size:\s*\d+px", _CSS)


def test_the_settings_titles_say_what_is_inside():
    """Matan (11.10): no line under the headings: the heading itself says what is
    inside. "Family settings" didn't, so it is now called "transaction
    attribution"."""
    tpl = screen_source("settings")
    assert 'class="group-sub"' not in tpl
    assert "בטלפון הזה בלבד" not in tpl
    assert '<span class="group-title">שיוך עסקאות</span>' in tpl
    assert '<span class="group-title">העדפות משפחה</span>' not in tpl


def test_there_is_no_sound_and_so_no_sound_toggle():
    """Matan (11.10): the sound on save was removed, and only a silent vibration
    remains, so the "sound and vibration" switch was removed from "appearance"
    too. No sound is left that can't be turned off."""
    tpl = screen_source("settings")
    assert 'id="feedbackToggle"' not in tpl
    core = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
    assert "AudioContext" not in core and "createOscillator" not in core
    assert "navigator.vibrate" in core
