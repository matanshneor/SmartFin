"""The budgets sheet and the shekel sign, design pass of 7.12.2026 (Matan).

· The sheet "has to be clearer": it says what the amount is and that it holds
  for every month, heads each column, shows whole shekels, leaves an empty
  field empty (the placeholder "אין" read as a typed value), and has one main
  button, with a ✕ to close.
· The shekel sign stands outside the amount box, to its left, on every amount
  field of the site; the box holds only the number, on its right side.
"""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
_MONTH = (_ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")
_SHEET = _MONTH[_MONTH.index("    function buildBudgets(rows) {"):_MONTH.index("    function closeBudgets() {")]


def _rule(selector):
    """The body of the first rule whose selector is exactly `selector`."""
    m = re.search(r"(?m)^" + re.escape(selector) + r"\s*\{([^}]*)\}", _CSS)
    assert m, selector
    return re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S)


# ─── The shekel sign ──────────────────────────────────────────────────────

def test_the_sign_stands_outside_the_box_on_its_left():
    wrap, sign = _rule(".amount-input-wrap"), _rule(".amount-currency")
    assert "display: flex" in wrap and "direction: ltr" in wrap     # the sign comes first in the markup: left
    # In the flow beside the box, not laid over it
    assert "position" not in sign and "inset" not in sign
    assert "flex: none" in sign


def test_the_box_holds_only_the_number_on_its_right_side():
    box = _rule(".amount-input")
    assert "padding-inline-start" not in box        # the room the sign took inside the box
    assert "text-align: right" in box and "direction: ltr" in box


@pytest.mark.parametrize("template", ["project_new.html", "project_edit_view.html"])
def test_the_project_forms_write_the_sign_before_the_field(template):
    html = (_ROOT / "frontend/templates" / template).read_text(encoding="utf-8")
    wrap = html[html.index('<div class="amount-input-wrap">'):]
    assert wrap.index('<span class="amount-currency">₪</span>') < wrap.index("<input")


def test_the_add_window_keeps_its_narrow_field():
    """There the sign already stood beside the number; the field must not stretch."""
    assert "#modalOverlay .amount-input {\n    flex: none; width: 5ch;" in _CSS


# ─── The budgets sheet ────────────────────────────────────────────────────

def test_the_sheet_says_what_the_amount_is():
    assert 'id="budgetSheetTitle">תקציבים חודשיים</p>' in _SHEET
    assert "כמה אתם מתכננים להוציא על כל קטגוריה בחודש. הסכום חל על כל חודש, עד שתשנו אותו." in _SHEET
    assert '<span>קטגוריה</span><span>תקציב לחודש</span>' in _SHEET


def test_what_went_out_is_named_and_in_whole_shekels():
    assert "spent.textContent = 'יצא החודש: ' + budgetMoney(Math.round(r.total || 0));" in _SHEET


def test_an_empty_field_is_empty():
    assert "placeholder" not in re.sub(r"//.*", "", _SHEET)


def test_one_main_button_and_a_close_at_the_top():
    assert _SHEET.count("data-save>") == 1 and '<button type="button" class="submit-btn" data-save>שמירה</button>' in _SHEET
    assert "ביטול" not in _SHEET
    assert '<button type="button" class="budget-sheet-close" data-cancel aria-label="סגירה">' in _SHEET
    # Still off until something changes
    assert "window.sfSaveWhenChanged(card, actions.querySelector('[data-save]'))" in _SHEET


def test_the_sheets_field_is_narrow_with_the_number_in_the_middle():
    box = _rule(".budget-sheet-amount .amount-input")
    assert "width: 92px" in box and "text-align: center" in box and "font-size: 1rem" in box   # 16px: no zoom on iPhone


def test_a_failed_save_speaks_in_the_products_voice():
    assert "'לא הצלחנו לשמור את התקציבים. נסו שוב'" in _SHEET and "נכשלה" not in _SHEET
