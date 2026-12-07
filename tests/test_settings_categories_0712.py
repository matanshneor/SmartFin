"""Settings, "categories" (Matan, 7.12): the budget is set on the category's
own row; management mode is a drag handle and a pencil; a new category is the
sign-up screens' dashed row and sheet; restoring the defaults is a quiet link."""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parents[1]
_VIEW = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")


def _area():
    start = _VIEW.index('id="categoriesArea"')
    return _VIEW[start:_VIEW.index("</section>", start)]


def _fn(name):
    start = _JS.index(name)
    return _JS[start:_JS.index("\n});\n", start)]


def test_saving_the_rows_budget_stays_on_the_settings_page():
    """The row's field saves through the family settings, the route the month
    page's sheet uses, and never navigates."""
    submit = _fn("document.addEventListener('submit', function (e) {\n    const panel")
    assert "fetch('/api/family/settings'" in submit and "JSON.stringify({ limits: limits })" in submit
    assert "location" not in submit and "softReload" not in submit
    assert "showBudget(link, row.dataset.name, amount" in submit, "the row shows the new budget at once"


def test_an_empty_budget_field_removes_the_budget():
    """An empty field or 0 is sent as null: the server's way to remove one."""
    submit = _fn("document.addEventListener('submit', function (e) {\n    const panel")
    assert "const amount = (v === '' || n === 0) ? 0 : Math.round(n);" in submit
    assert "amount ? { amount: amount, alert: link.dataset.alert !== 'false' } : null" in submit


def test_one_budget_field_open_at_a_time_and_none_in_management():
    opener = _fn("const link = e.target.closest('#categoriesArea .cat-budget-link');")
    assert opener.index("closeBudgetPanels();") < opener.index("row.appendChild(panel);")
    manage = _fn("manageBtn.addEventListener('click'")
    assert "closeBudgetPanels();" in manage


def test_the_arrows_stay_for_the_keyboard_but_leave_the_screen():
    """The handle reorders by touch; the arrows are the keyboard's and the
    screen reader's way, so they stay in the row and show when focused."""
    for typ in ("expense", "income", "savings"):
        start = _VIEW.index(f'<template id="newCategoryRow-{typ}">')
        tpl = _VIEW[start:_VIEW.index("</template>", start)]
        assert 'class="cat-move-btn cat-move-up"' in tpl
        assert tpl.index("cat-reorder-btns") < tpl.index('class="edit-cat-btn"'), "the pencil ends the row"
    rule = _CSS[_CSS.index("#categoriesArea .cat-reorder-btns {"):]
    assert "clip-path: inset(50%)" in rule[:rule.index("}")]
    shown = _CSS[_CSS.index("#categoriesArea .cat-reorder-btns:focus-within {"):]
    assert "clip-path: none" in shown[:shown.index("}")]


def test_a_new_category_is_the_dashed_row_and_the_sheet():
    area = _area()
    assert 'class="onboarding-add-tile cat-add-tile" id="addCatBtn"' in area
    assert "addCatForm" not in _VIEW and "addCatForm" not in _JS
    assert "#categoriesArea:not(.managing) .cat-add-tile" in _CSS
    sheet = _VIEW[_VIEW.index('id="catSheet"'):]
    sheet = sheet[:sheet.index("<template")]
    assert re.search(r'<label class="form-label" for="catSheetName">שם</label>', sheet)
    assert '<p class="form-label" id="catSheetIconLabel">אייקון</p>' in sheet
    assert 'id="catSheetSave">הוספה</button>' in sheet


def test_the_sheet_sits_under_body_so_the_bottom_bar_does_not_cover_it():
    assert "document.body.appendChild(catSheet);" in _JS
    # and a copy from an earlier visit to the page doesn't pile up
    assert "document.querySelectorAll('#catSheet').forEach(function (el) { if (el !== catSheet) el.remove(); });" in _JS


def test_editing_keeps_an_icon_the_grid_does_not_offer():
    """A category whose icon isn't one of the grid's gets it as an extra choice,
    already picked: opening and saving must not swap it silently."""
    pick = _JS[_JS.index("function pickIcon(icon, reveal) {"):_JS.index("function pickedIcon()")]
    assert "if (!found && icon) {" in pick and "catSheetGrid.insertBefore(found, catSheetGrid.firstChild);" in pick
    opened = _JS[_JS.index("function openCatSheet(row, opener) {"):_JS.index("function closeCatSheet()")]
    assert "catSheetGrid.querySelectorAll('[data-extra]').forEach(function (b) { b.remove(); });" in opened


def test_deleting_is_in_the_sheet_and_still_asks_where_the_transactions_go():
    assert 'id="catSheetDelete" hidden>מחיקת הקטגוריה</button>' in _VIEW
    delete = _fn("catSheetDel.addEventListener('click'")
    assert "window.sfDeleteCategory('/api/categories/' + row.dataset.id" in delete


def test_restoring_the_defaults_is_a_quiet_link():
    area = _area()
    assert '<button type="button" class="invite-rotate-link" id="restoreDefaultCatsBtn">החזרת קטגוריות ברירת המחדל</button>' in area
    row = area[area.index('id="restoreDefaultsRow"'):]
    assert "field-hint" not in row[:row.index("</div>")]
