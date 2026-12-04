"""Stage 3 of the design pass (11.11.2026): consolidation, seen in screenshots.

Each change here is one Matan looked at side by side before it stayed.
"""
import re
from pathlib import Path

import pytest
from tests._screens import screen_page, screen_js, screen_server

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")


def _tpl(name):
    return (_ROOT / "frontend/templates" / name).read_text(encoding="utf-8")


def _rule(selector):
    i = _CSS.index(selector + " {")
    return _CSS[i:_CSS.index("}", i)]


# ─── 1. One balance, one look ─────────────────────────────────────────

def test_the_month_balance_matches_home():
    """₪14,856 in gold on home, ₪14,856.39 in green on the month page. Since
    29.11 (Matan) the one colour is green above zero and red below, not gold:
    gold is the colour of savings."""
    assert '<p class="month-net-value" id="monthNetValue"></p>' in screen_page("month")
    # Whole shekels, worded by the server (`whole`: `| round | int | money`)
    assert '"text": ("-" if deficit else "") + whole(abs(summary["remaining"])),' in screen_server("month")
    for rule in (".hero-amount.surplus", ".month-net.surplus .month-net-value", ".month-sticky-value.surplus"):
        assert "var(--color-income-light)" in _rule(rule)
    for rule in (".hero-amount.deficit", ".month-net.deficit .month-net-value", ".month-sticky-value.deficit"):
        assert "var(--color-expense-light)" in _rule(rule)
    assert "gold" not in _rule(".hero-amount")               # no income yet: neutral
    home = _tpl("index.html")
    assert '{% if deficit %}deficit{% elif not no_income_yet %}surplus{% endif %}' in home


# ─── 3. The expense total in the expense colour ───────────────────────

def test_the_expense_donut_total_is_red_not_gold():
    assert "var(--color-expense)" in _rule(".doughnut-total.expense")
    assert '<p class="doughnut-total expense" data-slot="total">' in screen_page("month")
    # The project page: the type's class on the total (`expense`, `income`, `savings`)
    assert '<p class="doughnut-total" data-slot="total">' in screen_page("project_detail")
    assert "total.classList.add(c.type);" in screen_js("project_detail")


# ─── 4. One segmented control ─────────────────────────────────────────

def test_the_chosen_tab_is_a_white_pill_everywhere():
    rule = _rule(".toggle-btn.active")
    assert "background: var(--color-card)" in rule
    assert "gradient" not in rule


@pytest.mark.parametrize("mode,color", [("income", "--color-income"), ("expense", "--color-expense"),
                                        ("savings", "--color-savings")])
def test_the_type_keeps_its_colour_in_the_text(mode, color):
    i = _CSS.index(f".modal-sheet.{mode}-mode .toggle-btn.active")
    rule = _CSS[i:_CSS.index("}", i)]
    assert f"color: var({color})" in rule and "background" not in rule


# ─── 5. "By family member" as rows ────────────────────────────────────

def test_members_are_rows_a_screen_reader_can_read():
    assert '<ul class="member-bars"></ul>' in screen_page("month")
    js = screen_js("month")
    assert "slot(bar, 'name').textContent = r.name;" in js and "slot(bar, 'amount').textContent = r.amount;" in js
    assert "membersChart" not in screen_page("month") and "membersChart" not in js


# ─── 2. Totals in whole shekels ───────────────────────────────────────

@pytest.mark.parametrize("screen,snippet", [
    ("month", '"chart": {"total": whole(summary["expense"]),'),
    ("month", '"total": {"value": whole(total),'),
    ("project_detail", '"total": shekels(totals[typ]),'),
])
def test_totals_are_whole_shekels(screen, snippet):
    """Totals at a glance in whole shekels, like the home balance; the rows keep
    their agorot (`format_money`), so every amount you can tap is exact. Worded
    by the server: `whole` / `shekels` are `| round | int | money`."""
    assert snippet in screen_server(screen)


def test_the_home_expense_total_is_whole_shekels_too():
    assert '<p class="card-amount">₪{{ summary.expense | round | int | money }}</p>' in _tpl("index.html")


# ═══ Stage 4: calmer screens ═══════════════════════════════════════════

def test_a_new_family_sees_one_way_to_start():
    """Three ₪0 tiles and an empty list under "בואו נתחיל" (11.11)"""
    tpl = _tpl("index.html")
    for marker in ('<section class="summary-cards"', '<section class="transactions-section">'):
        before = tpl[:tpl.index(marker)]
        assert before.rstrip().endswith("{% if not is_new_family %}") or \
            before[before.rindex("{% if not is_new_family %}"):].count("{% endif %}") == 0, marker


def test_the_week_card_is_lower():
    tpl = _tpl("_week_card.html")
    assert "d.total / week.max * 52" in tpl
    assert "height: 90px" in _rule(".week-bars")


def test_an_empty_day_is_one_line_without_zero():
    tpl = _tpl("_week_card.html")
    assert "data-empty" in tpl and "{% if d.total %}<span>₪{{ d.total | round | int | money }}</span>{% endif %}" in tpl
    assert "display: none" in _rule(".week-detail[hidden]")


def test_home_shows_one_announcement_per_visit():
    core = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
    i = core.index("One announcement per visit on home")
    block = core[i:core.index('"Project finished?"', i)]
    assert "['#memberJoined', '.recap-wrap', '.year-card-wrap']" in block
    # Waiting is not "seen": nothing here writes to storage
    assert "localStorage" not in block


def _txjs():
    return (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")


def test_no_category_is_chosen_silently():
    """The first category was preselected, so a quick save landed in "דיור ושכירות".
    Now: the last one used for the type on this phone, or nothing."""
    js = _txjs()
    assert "let fallbackBtn = null;" in js
    assert "localStorage.getItem('sf_last_cat_' + currentType)" in js
    assert "localStorage.setItem('sf_last_cat_' + currentType, payload.category_id)" in js
    assert "'נא לבחור קטגוריה'" in js


def test_a_new_single_transaction_can_be_undone():
    js = _txjs()
    assert "undo = { kind: 'delete', id: data.transaction.id, message: message };" in js
    assert "!payload.is_recurring && !payload.installments" in js
    assert "if (spec.kind === 'delete')" in js


def test_a_category_is_one_row_with_its_budget_switch():
    """The list was 5.6 screens: every category had a second line for the switch,
    and "מובנה" twelve times. The switch stays always visible (Matan's rule), on
    the category's own row."""
    tpl = screen_page("settings")
    assert '<span class="cat-system-badge">' not in tpl
    # since 22.11 the row carries a link to the month page's budget sheet instead
    # of the switch and its fields (one place to set a budget)
    assert 'class="cat-budget-link' in tpl
    assert "#categoriesArea.managing .cat-budget-link { display: none; }" in _CSS


def test_saving_a_budget_says_budget():
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "patch.limits ? 'התקציב נשמר' : 'ההעדפות נשמרו'" in js


def test_project_actions_live_in_the_header():
    tpl = screen_page("project_detail")
    hero = tpl[tpl.index("{% block hero %}"):tpl.index("{% endblock %}", tpl.index("{% block hero %}"))]
    assert 'id="projectPin"' in hero and 'id="projectEdit"' in hero
    js = screen_js("project_detail")
    assert "pin.dataset.pinProject = view.id;" in js and "edit.href = hero.edit_href;" in js
    assert 'style="display:flex; justify-content:flex-end' not in tpl


def test_the_projects_header_is_one_line_of_explanation():
    tpl = screen_page("projects")
    assert '<p class="hero-subtitle">' not in tpl
    assert '<p class="hero-note">העסקאות של הפרויקטים לא נכללות במאזן החודש</p>' in tpl


def test_the_month_recap_tiles_are_whole_shekels_too():
    tpl = _tpl("index.html")
    for k in ("income", "expense", "savings"):
        assert f'<span class="recap-fig-value">₪{{{{ recap.{k} | round | int | money }}}}</span>' in tpl
