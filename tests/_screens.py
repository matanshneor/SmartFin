"""Where a screen's decisions live, now that every signed-in screen is a fixed
page that loads its own data (4.12: the server-built templates were deleted).

A test that used to read `month.html` checked a decision the template made:
a wording, a class, which piece shows when. Each such decision now lives in one
of three places: the fixed page (`month_view.html`), the script that fills it
(`month-view.js`), or the server code that decides and words what it sends
(`_month_view` / `_month_payload` in app.py). `screen_source` returns the three
together, so the same check reads the same decision where it is made today.
"""
import inspect
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_TPL = _ROOT / "frontend/templates"
_JS = _ROOT / "frontend/static/js"

# screen → (fixed page, scripts that fill it, server functions that decide)
_SCREENS = {
    "month":          ("month_view.html", ("month-view.js", "month.js"), ("_month_view", "_month_payload")),
    "months":         ("months_view.html", ("months.js",), ("_months_view", "_months_payload")),
    "projects":       ("projects_view.html", ("projects-list.js",), ("_projects_view", "_projects_payload")),
    "project_detail": ("project_detail_view.html", ("project-detail.js",),
                       ("_project_detail_view", "_project_detail_payload")),
    "project_edit":   ("project_edit_view.html", ("project-edit.js",), ("_project_edit_view", "_project_edit_payload")),
    "settings":       ("settings_view.html", ("settings.js",), ("_settings_view", "_settings_payload")),
}


def screen_page(name: str) -> str:
    """The screen's fixed page alone."""
    return (_TPL / _SCREENS[name][0]).read_text(encoding="utf-8")


def screen_js(name: str) -> str:
    return "\n".join((_JS / f).read_text(encoding="utf-8") for f in _SCREENS[name][1])


def screen_server(name: str) -> str:
    from backend import app as app_module
    return "\n".join(inspect.getsource(getattr(app_module, fn)) for fn in _SCREENS[name][2])


def screen_source(name: str) -> str:
    """The page, its scripts and the server code that decides what it shows."""
    return "\n".join((screen_page(name), screen_js(name), screen_server(name)))


def month_payload(**over):
    """What `/api/screens/month` sends for a month: `_month_payload` over the
    rich month `test_screen_month_api._month` builds, with `over` replacing
    any of what `_month_view` gathered (the transactions, the breakdowns, the
    summary, `is_current`…)."""
    from backend import app as app_module
    from backend.app import app
    from tests.test_screen_month_api import _month
    view = _month(is_current=over.pop("is_current", True), empty=over.pop("empty", False))
    view.update(over)
    with app.test_request_context("/month"):
        return app_module._month_payload(view)
