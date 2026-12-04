"""Speed between tabs on the screens that load their own data (Matan, 28.11:
"moving between screens the background loads and it takes a second until the
data comes up").

A fixed page needs two answers: its page and its data. One after the other
they were a second of blank screen on a phone. What makes them one wait, and
what keeps that from ever showing an old number, is checked here; the timings
themselves were measured in a browser at 300ms per request (see README).
"""
import re
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CORE = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
_SW = (_ROOT / "frontend/static/sw.js").read_text(encoding="utf-8")
_BASE = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")


def _layer():
    return _CORE[_CORE.index("window.sfViewData = (function () {"):_CORE.index("function sfFetchPage(url) {")]


# ─── Which tabs can be asked for ahead ──────────────────────────────────────

def test_every_tab_is_listed_for_every_family():
    """Every tab is a page that loads its own data since 12.2026: the list is
    the five, for any family (it used to follow the switch, family by family)."""
    with app.test_request_context("/"):
        from flask import session
        for family in ("fam-1", "fam-2"):
            session["family_id"] = family
            assert app_module._tab_views()["tab_views"]() == {
                "/": "/api/screens/home", "/month": "/api/screens/month",
                "/months": "/api/screens/months", "/projects": "/api/screens/projects",
                "/settings": "/api/screens/settings"}


def test_the_page_carries_the_list_and_preloads_its_own_data(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_family_members", lambda fid: [{"id": "u0", "name": "מתן"}])

    def no_rpc(*a, **k):
        raise db.DataUnavailable("no rpc in this test")
    monkeypatch.setattr(app_module.db, "fetch_projects_page", no_rpc)
    monkeypatch.setattr(app_module.db, "get_projects", lambda fid, uid, archived=False: [])
    monkeypatch.setattr(app_module.db, "project_last_activity", lambda fid: {})
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = "u0"
        sess["family_id"] = "fam-1"
    page = c.get("/projects").get_data(as_text=True)
    assert ("""data-tab-views='{"/": "/api/screens/home", "/month": "/api/screens/month", """
            """"/months": "/api/screens/months", "/projects": "/api/screens/projects", """
            """"/settings": "/api/screens/settings"}'""") in page
    # Its own data: asked for from `<head>` by `js/address.js` (the page is one
    # file for every address), as the `<link rel="preload">` the server wrote
    assert 'js/address.js' in page and 'data-view-page></script>' in page
    assert page.index("data-view-page></script>") < page.index("</head>")
    address_js = (_ROOT / "frontend/static/js/address.js").read_text(encoding="utf-8")
    assert "link.rel = 'preload';" in address_js and "link.as = 'fetch';" in address_js
    assert "link.crossOrigin = 'anonymous';" in address_js
    # and the frame's (`/api/frame`, the split's step 2): the same for every
    # page, so the HTML carries nothing of the family
    assert '<link rel="preload" href="/api/frame" as="fetch" crossorigin="anonymous">' in page
    assert page.count('rel="preload" href="/api/') == 1, "only the frame's, written"


# ─── The data layer: one request, and never an old number shown as fresh ────

def test_every_screen_asks_through_the_layer():
    for name in ("home", "month-view", "months", "projects-list", "project-detail", "project-edit", "settings"):
        js = (_ROOT / f"frontend/static/js/{name}.js").read_text(encoding="utf-8")
        assert "window.sfViewData.get(" in js, name
        assert "fetch(holder.dataset.viewUrl" not in js, f"{name} asks around the layer"


def test_an_answer_that_arrived_is_never_handed_out_again_as_new():
    layer = _layer()
    assert "if (flying[k]) return flying[k];" in layer
    assert "const done = function () { if (flying[k] === answer) delete flying[k]; };" in layer


def test_a_last_answer_is_shown_again_only_for_a_minute_and_is_kept_in_memory_only():
    layer = _layer()
    assert "const FRESH = 60 * 1000;" in layer
    assert "Date.now() - kept.at < FRESH" in layer
    assert "localStorage" not in layer and "sessionStorage" not in layer, "a family's money stays off the phone"


def test_a_save_forgets_every_answer_before_redrawing():
    reload = _CORE[_CORE.index("window.softReload = function"):_CORE.index("window.softNavigate = function")]
    assert reload.index("window.sfViewData.forget()") < reload.index("window.sfViews[view.id]")


@pytest.mark.parametrize("name", ["home", "month-view", "projects-list"])
def test_a_last_answer_is_corrected_and_a_failed_check_is_said(name):
    js = (_ROOT / f"frontend/static/js/{name}.js").read_text(encoding="utf-8")
    load = js[js.index("function load(opening)"):]
    assert "const before = window.sfViewData.peek(holder.dataset.viewUrl);" in load
    assert "JSON.stringify(view) === JSON.stringify(before)" in load, "redrawn only when something changed"
    catch = load[load.index(".catch(function () {"):][:300]
    assert "if (byId(VIEW) !== holder) return;" in catch and "|| before" not in catch, \
        "an answer that couldn't be checked must not be left looking fresh"


# ─── Asked on touch, by the service worker ──────────────────────────────────

def test_a_tab_touch_asks_for_its_data():
    touch = _CORE[_CORE.index("// ── A tab's data, asked for as the finger touches the tab ──"):]
    assert "document.addEventListener('pointerdown'" in touch[:900]
    assert "window.sfViewData.prefetchTab(url.pathname)" in touch[:900]
    layer = _layer()
    assert "sw.postMessage({ type: 'prefetch', url: views[path] });" in layer


def test_the_service_worker_asks_for_a_screens_data_and_no_other_api():
    handler = _SW[_SW.index("self.addEventListener('message'"):]
    assert "const screen = url.pathname.startsWith('/api/screens/');" in handler
    assert "(url.pathname.startsWith('/api/') && !screen)) return;" in handler


def test_a_screens_data_is_asked_anew_on_every_touch_but_once_per_gesture():
    assert "const SAME_GESTURE = 1000;" in _SW
    assert "if (asked && (!screen || now - asked.at < SAME_GESTURE)) return;" in _SW


def test_what_the_touch_asked_for_never_outlives_a_write_or_a_few_seconds():
    serve = _SW[_SW.index("function screenAskedOnTouch(request) {"):]
    serve = serve[:serve.index("\n}\n")]
    assert "Date.now() - hit.at > PREFETCH_TTL" in serve and "res.clone()" in serve
    assert "prefetched.clear();" in _SW[_SW.index("if (e.request.method !== 'GET') {"):][:600]


# ─── A tab switch itself ────────────────────────────────────────────────────

def test_a_tab_tapped_during_a_switch_is_kept_not_dropped():
    switch = _CORE[_CORE.index("window.sfSwitchTab = function (url) {"):]
    switch = switch[:switch.index("\n    };")]
    assert "if (switching) { next = url; return Promise.resolve('queued'); }" in switch
    assert "window.sfSwitchTab(then)" in switch


def test_a_pages_scripts_download_together_and_run_in_order():
    load = _CORE[_CORE.index("function loadScripts(urls) {"):]
    load = load[:load.index("\n    }\n")]
    assert "el.async = false;" in load and "Promise.all(" in load


def test_a_screen_waiting_shows_a_skeleton_from_the_start():
    wait = _CORE[_CORE.index("function shapeWhileWaiting() {"):]
    assert "setTimeout(shapeWhileWaiting, 150);" in wait
    assert "DOMContentLoaded" not in wait[:wait.index("})();")], "not after the page's scripts: too late"
    sk = (_ROOT / "frontend/static/js/skeleton.js").read_text(encoding="utf-8")
    assert "window.sfSkeletonBody = function (path)" in sk


def test_arriving_at_a_tab_shows_its_numbers_at_once_and_a_save_counts_again():
    """Matan, 28.11: after adding a transaction, "the month" seemed slow. Its data
    was there in a quarter of a second; its numbers then counted for a whole one,
    from the value last read there to the new one."""
    motion = (_ROOT / "frontend/static/js/motion.js").read_text(encoding="utf-8")
    assert "if (reduceMotion || from === target || window.sfTabArrival) {" in motion
    switch = _CORE[_CORE.index("window.sfSwitchTab = function (url) {"):]
    assert switch.index("window.sfTabArrival = true;") < switch.index("sfApplyHtml(html, SF_RELOAD_REGIONS, true, url)")
    reload = _CORE[_CORE.index("window.softReload = function"):_CORE.index("window.softNavigate = function")]
    assert "window.sfTabArrival = false;" in reload[:200], "a save on the screen: the count shows the change"
    paging = _CORE[_CORE.index("window.softNavigate = function"):]
    assert "window.sfTabArrival = false;" in paging[:120], "paging months counts as it always did"


# ─── Older phones ───────────────────────────────────────────────────────────

def test_the_screens_build_even_where_replace_children_is_missing():
    """Matan, 1.12: the split must work on every phone. `replaceChildren` came
    in iOS 14 and Chrome 86; without it the converted screens stayed empty
    (checked in a browser with it removed: 6 of 7 broken before, 7 of 7 after)."""
    head = _CORE[:_CORE.index("window.sfData = function")]
    assert "!type.prototype.replaceChildren" in head, "only where it is missing"
    assert "type.prototype.append" in head, "built on what those phones have"
    for name in ("home", "month-view", "projects-list", "project-detail", "project-edit", "settings"):
        js = (_ROOT / f"frontend/static/js/{name}.js").read_text(encoding="utf-8")
        if "replaceChildren" in js:
            assert "replaceChildren = " not in js, f"{name} must not bring its own copy"


def test_newer_browser_features_are_checked_before_use():
    """Everything newer than iOS 12 / Chrome 70 that the code calls is either
    given to older phones (above) or checked for first."""
    js_dir = _ROOT / "frontend/static/js"
    guards = {
        r"\.animate\(": r"(\.animate\)|!\w+\.animate\b|\w+\.animate &&|els\[0\]\.animate)",
        r"\bResizeObserver\(": r"window\.ResizeObserver",
        r"\brequestIdleCallback\(": r"(window\.requestIdleCallback|'requestIdleCallback' in window)",
        r"\.getAnimations\(": r"\.getAnimations\)",
    }
    for f in sorted(js_dir.glob("*.js")):
        lines = f.read_text(encoding="utf-8").splitlines()
        for i, line in enumerate(lines):
            for use, guard in guards.items():
                if re.search(use, re.sub(r"//.*$", "", line)):
                    window = "\n".join(lines[max(0, i - 25):i + 1])
                    assert re.search(guard, window), f"{f.name}:{i + 1} uses {use} without checking for it"


def test_after_a_delete_the_numbers_follow_at_once_where_the_page_redraws_in_place():
    """Matan, 5.12: "I deleted a transaction and the numbers didn't update at
    once, I had to refresh". The totals waited 6 seconds for "undo" (a full
    reload would have taken it off the screen); a page that redraws in place
    takes nothing away. In a browser: 0.4s on the month page and on the home,
    with "undo" still there."""
    tx = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert "return document.querySelector('main[data-soft-reload]') ? 350 : whenReloading;" in tx
    assert tx.count("setTimeout(refreshAfterDelete, refreshDelay(") == 3
    assert not re.search(r"setTimeout\(refreshAfterDelete, \d", tx), "a delete that waits whole seconds"
