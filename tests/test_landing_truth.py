"""
The landing page promised two things the product doesn't deliver.

**A hard-coded month.** "ספטמבר 2026" was written fixed in the mockup. Right on
the day it was written, and wrong from October 1st, and an old date on a
marketing page reads like an abandoned project.

**An alert at a sensitivity that doesn't exist.** The main example showed "18%
above average", while the real alert fires only from 50% above the three-month
average **and** ₪300 above it. I.e. we demonstrated a feature that won't work, and
whoever signed up because of it would wait for an alert that never comes.
"""
import re
from pathlib import Path

import pytest

from _address import address

from backend import clock
from backend.app import app, _month_label

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_HTML = (_ROOT / "frontend/templates/landing.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/address.js").read_text(encoding="utf-8")


@pytest.fixture
def anon():
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


# ─── The month ──────────────────────────────────────────────────────────────

def test_the_month_is_not_hard_coded():
    assert "ספטמבר 2026" not in _HTML
    # Written from the address's day (`js/address.js`): the page is one file
    assert "data-sf-now-month" in _HTML and "js/address.js" in _HTML


def test_the_landing_page_shows_the_current_month(anon):
    """Derived from the same Israel clock as the rest of the app."""
    html = anon.get("/?intro=1").get_data(as_text=True)
    now = clock.now()

    assert "data-sf-now-month" in html and "js/address.js" in html
    t = {"year": now.year, "month": now.month, "day": now.day}
    assert address("monthLabel", now.year, now.month, t) == _month_label(now.year, now.month)
    # Israel's day, as `clock`: not the phone's own time zone
    assert "timeZone: 'Asia/Jerusalem'" in _JS


# ─── The alert ──────────────────────────────────────────────────────────────
#
# Until 5.12 the mockup showed a budget overage alert, and tests here kept its
# numbers and wording the product's own. The mockup was replaced with a picture
# of the real month screen, without an alert (Matan: no overage as the example),
# so what is left to guard is that no text promises the alert that was removed.

def test_nothing_promises_the_removed_average_alert():
    visible = re.sub(r"\{#.*?#\}", "", _HTML, flags=re.S)
    assert "מעל הממוצע" not in visible and "מהממוצע" not in visible
