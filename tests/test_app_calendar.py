"""The app's own calendar in the add window (Matan, 1.12).

In the device's date picker, picking a month closed the picker. The date is now
picked in a calendar the app draws: a tap on a month opens its days, and only a
tap on a day picks and closes. `txDate` stays the field that holds the value.
"""
from pathlib import Path

import pytest

_ROOT = Path(__file__).resolve().parent.parent
_BASE = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")

pytestmark = pytest.mark.unit


def test_a_button_opens_the_calendar_and_the_field_only_holds_the_value():
    pick = _BASE[_BASE.index('<div class="date-pick">'):_BASE.index('id="txRecurring"')]
    assert 'type="date" id="txDate" required tabindex="-1" aria-hidden="true"' in pick
    assert 'id="datePickBtn"' in pick and 'aria-haspopup="dialog"' in pick
    assert ".date-pick-input { pointer-events: none; }" in _CSS
    # The device's picker is no longer opened from the code
    assert "showPicker" not in _JS
    assert "calFor(txDate, datePickBtn, false);" in _JS


def test_a_month_opens_its_days_and_only_a_day_closes():
    body = _JS[_JS.index("calBody.addEventListener('click'"):_JS.index("calPop.addEventListener('keydown'")]
    month, day = body.split("} else if (b.dataset.iso) {")
    assert "calView = 'days'" in month and "renderCal(" in month and "closeCal()" not in month
    assert "calSet(b.dataset.iso);" in day
    # Everything that listens to the date field hears the pick
    put = _JS[_JS.index("function calSet(value) {"):_JS.index("function calEl(")]
    assert "calTarget.value = value;" in put and "new Event('change', { bubbles: true })" in put and "closeCal();" in put


def test_the_calendar_closes_with_the_window_and_escape_closes_only_it():
    close = _JS[_JS.index("function closeModal() {"):]
    assert "closeCal();" in close[:120]
    assert "if (e.key === 'Escape') { e.stopPropagation(); closeCal(); return; }" in _JS


def test_the_series_last_date_uses_the_same_calendar_and_can_be_cleared():
    field = _BASE[_BASE.index('<div class="date-field">'):_BASE.index('id="txLastTime"')]
    assert 'type="date" id="txEndDate" tabindex="-1"' in field and 'id="endDateBtn"' in field
    assert ".date-field .form-input { pointer-events: none; }" in _CSS
    assert "calFor(txEndDate, document.getElementById('endDateBtn'), true);" in _JS
    # "ניקוי" only where the date is optional and there is one to clear
    assert "calClear.hidden = !(calOptional && target.value);" in _JS
    assert "calClear.addEventListener('click', function () { calSet(''); });" in _JS
