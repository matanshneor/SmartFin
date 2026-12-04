""""All transactions" on the month page (Matan, 5.10).

The latest appear right away, and the full list (with search and filter) on its
own screen. Until then it was all one "show all" row that opened in place.
"""
from pathlib import Path

import pytest

from tests.test_empty_states import _TX, _render_month

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent


def _txs(n):
    return [dict(_TX, id=f"t{i}", description=f"עסקה {i}", date=f"2026-09-{28 - i:02d}") for i in range(n)]


_PAGE = (_ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")


def _all(transactions):
    """The month's "all transactions", as `/api/screens/month` sends it."""
    return _render_month(transactions)["all"]


def _template(name):
    part = _PAGE[_PAGE.index(f'<template id="{name}">'):]
    return part[:part.index("</template>")]


def _texts(rows):
    return [r["text"].split(" ", 1)[1] for r in rows]     # after the icon


def test_the_latest_five_show_right_away():
    preview = _all(_txs(12))["preview"]

    assert len(preview) == 5
    assert "עסקה 0" in _texts(preview) and "עסקה 4" in _texts(preview) and "עסקה 5" not in _texts(preview)
    assert 'class="cat-tx-list cat-tx-list-standalone tx-preview"' in _template("tplAllCard")


def test_the_rest_with_search_and_filters_is_on_its_own_screen():
    screen = _all(_txs(12))["screen"]
    page = _template("tplTxScreen")

    assert 'id="txScreenOpen"' in page and "לכל עסקאות החודש" in page
    assert 'id="txScreen" role="dialog"' in page
    assert len(screen["rows"]) == 12 and screen["count"] == 12
    assert 'id="txSearch"' in page and 'id="txScreenClose"' in page
    # search only on the screen, not in the preview
    assert page.index('id="txSearch"') > page.index('id="txScreen"')
    assert 'id="txSearch"' not in _template("tplAllCard")


def test_five_or_fewer_need_no_second_screen():
    a = _all(_txs(5))

    assert len(a["preview"]) == 5
    assert a["screen"] is None
    assert "if (!s) return card;\n    card.appendChild(clone('tplTxScreen'));" in _JS


def test_the_search_filters_the_screen_and_survives_an_edit():
    js = (_ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")

    assert "document.querySelectorAll('#txScreen .tx-screen-list .cat-tx-row')" in js
    # The phone's back button closes the screen, and a refresh after editing
    # opens it again
    assert "history.pushState({ sfTxScreen: true }, '', '#all-tx')" in js
    assert "window.addEventListener('sf:refreshed'" in js and "restoreTxState();" in js


def test_the_search_also_knows_the_category_name():
    """"סופר" finds "רמי לוי" in the "סופר ומזון" category (Matan, 5.10)."""
    tx = dict(_TX, description="רמי לוי", category_name="סופר ומזון", project_name="שיפוץ")
    screen = _all([tx] * 6)["screen"]
    assert all(["search", "סופר ומזון שיפוץ"] in r["attrs"] for r in screen["rows"])
    js = (_ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")
    assert "+ ' ' + (row.dataset.search || '');" in js
