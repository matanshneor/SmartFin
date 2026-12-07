"""One rule for the arrow of every row that opens in place (the owner,
7.12.2026): closed, it points onward (to the left); open, it points down.
Before, some rows pointed down when closed and others sideways."""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parent.parent / "frontend"
CSS = (ROOT / "static" / "css" / "style.css").read_text(encoding="utf-8")


def _rule(selector: str) -> str:
    """The declarations of the one rule whose whole selector is exactly this."""
    found = []
    for m in re.finditer(re.escape(selector) + r"\s*\{([^}]*)\}", CSS):
        before = CSS[:m.start()].rstrip()
        # The start of a rule: nothing before it, or the end of a rule or a comment
        if not before or before.endswith(("}", "*/")):
            found.append(m.group(1))
    assert len(found) == 1, (selector, len(found))
    return found[0]


CLOSED = [".year-chevron", ".expand-chevron", ".group-chevron"]
OPEN = [
    ".year-block[open] > .year-title .year-chevron",
    ".legend-item-wrap.open .expand-chevron",
    ".zero-toggle.open .expand-chevron",
    ".settings-group.open .group-chevron",
    '.settings-collapse[aria-expanded="true"] .expand-chevron',
]


def test_a_closed_row_points_onward():
    # The drawn arrow points down; a quarter turn makes it point left
    for selector in CLOSED:
        assert "transform: rotate(90deg)" in _rule(selector), selector


def test_an_open_row_points_down():
    for selector in OPEN:
        assert "transform: rotate(0deg)" in _rule(selector), selector


def test_the_summary_category_arrow_follows_the_rule():
    # Drawn from two borders: 135deg points left, 45deg points down
    assert "rotate(135deg)" in _rule(".yr-rank-chev")
    assert "rotate(45deg)" in _rule('.yr-rank-btn[aria-expanded="true"] .yr-rank-chev')


def test_an_arrow_that_leads_to_a_page_is_not_turned():
    # It is drawn pointing on already; the quarter turn would point it up
    html = (ROOT / "templates" / "month_view.html").read_text(encoding="utf-8")
    side = re.search(r'<template id="tplChevronSide"><span class="([^"]*)"', html).group(1).split()
    assert "expand-chevron-side" in side
    assert "transform: none" in _rule(".expand-chevron.expand-chevron-side")
