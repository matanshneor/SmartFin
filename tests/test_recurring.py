"""
Tests for the recurring transactions engine: _recurring_occurrences.

This is the most bug-prone logic in the system: it runs automatically in the
background, creates financial records, and if it is wrong the user sees wrong
numbers in the budget without understanding why.

The function is pure (template + date in, list of dates out), so these tests
don't touch Supabase at all: no sign-in, no network, and no risk to the 429 limit.
Hence also the @pytest.mark.unit marker on the whole file.
"""
from datetime import date

import pytest

from backend.supabase_config import _recurring_occurrences as occurrences

pytestmark = pytest.mark.unit


def _template(start, freq=None, end=None):
    """A minimal template: only the fields _recurring_occurrences actually reads."""
    tmpl = {"date": start}
    if freq:
        tmpl["recurring_frequency"] = freq
    if end:
        tmpl["recurring_end_date"] = end
    return tmpl


# ─── Monthly on the day of the month (monthly_same) ──────────────────────────

def test_monthly_same_clamps_to_short_month_then_recovers():
    """The classic case: a template from 31 January.

    February must shorten to 28, but March must go back to 31: that is, the
    clamping derives from the current month and doesn't "stick" to the template.
    That is exactly what a naive refactor could break."""
    result = occurrences(_template("2026-01-31", "monthly_same"), date(2026, 7, 1))

    assert result == [
        date(2026, 2, 28),
        date(2026, 3, 31),
        date(2026, 4, 30),
        date(2026, 5, 31),
        date(2026, 6, 30),
    ]


def test_monthly_same_hits_february_29_in_leap_year():
    """2028 is a leap year: the clamping must give 29 and not 28."""
    result = occurrences(_template("2028-01-31", "monthly_same"), date(2028, 4, 1))

    assert result == [date(2028, 2, 29), date(2028, 3, 31)]


def test_monthly_same_excludes_the_template_date_itself():
    """The source date is the transaction the user already entered: a duplicate of it
    must not be produced."""
    result = occurrences(_template("2026-03-10", "monthly_same"), date(2026, 5, 31))

    assert date(2026, 3, 10) not in result
    assert result == [date(2026, 4, 10), date(2026, 5, 10)]


# ─── Monthly on a fixed date (monthly_1 / monthly_15) ────────────────────────

def test_monthly_1_skips_occurrence_before_start_date():
    """A template created on 15 January with frequency "the 1st of the month": 1
    January already passed, so the first occurrence must be 1 February and not 1
    January."""
    result = occurrences(_template("2026-01-15", "monthly_1"), date(2026, 4, 30))

    assert result == [date(2026, 2, 1), date(2026, 3, 1), date(2026, 4, 1)]


def test_monthly_15_starting_exactly_on_the_15th():
    """When the source date is exactly the target day, that month's occurrence is
    skipped (it is the original transaction), and counting starts from the next
    month."""
    result = occurrences(_template("2026-01-15", "monthly_15"), date(2026, 4, 30))

    assert result == [date(2026, 2, 15), date(2026, 3, 15), date(2026, 4, 15)]


def test_missing_frequency_falls_back_to_monthly_1():
    """An old template without recurring_frequency shouldn't blow up: the default in
    the code is monthly_1."""
    result = occurrences(_template("2026-01-10"), date(2026, 4, 1))

    assert result == [date(2026, 2, 1), date(2026, 3, 1), date(2026, 4, 1)]


# ─── Weekly and biweekly ─────────────────────────────────────────────────────

def test_weekly_steps_by_seven_days():
    result = occurrences(_template("2026-01-01", "weekly"), date(2026, 2, 1))

    assert result == [
        date(2026, 1, 8),
        date(2026, 1, 15),
        date(2026, 1, 22),
        date(2026, 1, 29),
    ]


def test_biweekly_crosses_the_year_boundary():
    """A year boundary: a point where manual date calculations tend to break."""
    result = occurrences(_template("2025-12-20", "biweekly"), date(2026, 2, 1))

    assert result == [date(2026, 1, 3), date(2026, 1, 17), date(2026, 1, 31)]


# ─── Boundaries: until and recurring_end_date ────────────────────────────────

def test_end_date_is_inclusive():
    """An occurrence falling exactly on recurring_end_date is included."""
    result = occurrences(
        _template("2026-01-01", "weekly", end="2026-01-22"), date(2026, 3, 1)
    )

    assert result[-1] == date(2026, 1, 22)


def test_until_is_inclusive():
    """The same rule for the upper bound 'until' (usually: today)."""
    result = occurrences(_template("2026-01-01", "weekly"), date(2026, 1, 22))

    assert result[-1] == date(2026, 1, 22)


def test_the_form_calls_it_the_last_date_and_it_is():
    """The form calls the end date "מועד אחרון" (Matan, 29.11), so a charge on
    that very day must happen, and the one after it must not."""
    from pathlib import Path
    html = (Path(__file__).resolve().parent.parent / "frontend/templates/base.html").read_text(encoding="utf-8")
    assert '<label class="form-label" for="txEndDate">מועד אחרון (אופציונלי)</label>' in html
    result = occurrences(_template("2026-01-10", "monthly_same", end="2026-03-10"), date(2026, 6, 1))
    assert result == [date(2026, 2, 10), date(2026, 3, 10)]


def test_end_date_before_first_occurrence_yields_nothing():
    result = occurrences(
        _template("2026-01-01", "monthly_same", end="2026-01-15"), date(2026, 6, 1)
    )

    assert result == []


def test_until_before_start_yields_nothing():
    """materialize_recurring runs until today: a future template produces nothing."""
    result = occurrences(_template("2026-05-01", "weekly"), date(2026, 1, 1))

    assert result == []


# ─── The 500-occurrence ceiling ──────────────────────────────────────────────

def test_long_weekly_series_is_silently_truncated_at_500():
    """Documenting existing behaviour, not approving it.

    The code has a hard ceiling of 500 occurrences. A weekly template from 2015
    should produce ~610 occurrences; in practice it stops at 500, meaning the last
    occurrence is in August 2024 and more than two years are missing. No error, no
    log, and the user just sees their recurring transaction stopped appearing
    midway.

    If the ceiling is removed or accompanied by an alert, this test will fail, and
    that is exactly the intent."""
    result = occurrences(_template("2015-01-01", "weekly"), date(2026, 9, 14))

    assert len(result) == 500
    assert result[-1] == date(2024, 8, 1)
    assert result[-1] < date(2026, 9, 14), "the ceiling stops the series far in the past"


def test_monthly_series_stays_under_the_cap():
    """Control: a monthly frequency doesn't reach the ceiling even over decades, so
    the problem is focused on the dense frequencies (weekly and biweekly)."""
    result = occurrences(_template("1990-01-01", "monthly_1"), date(2026, 9, 14))

    assert len(result) < 500
    assert result[-1] == date(2026, 9, 1)


# ─── "החודש זו הפעם האחרונה" (Matan, 29.11) ──────────────────────────────────

def test_this_month_is_the_last_time_button():
    """One tap fills "מועד אחרון" with the month's last day. Offered only on a
    series opened from settings, that is charged at least once a month."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    html = (root / "frontend/templates/base.html").read_text(encoding="utf-8")
    js = (root / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert '<button type="button" class="title-link tx-last-time" id="txLastTime" hidden>החודש זו הפעם האחרונה</button>' in html
    assert html.index('id="txLastTime"') > html.index('id="txEndDate"')
    assert "txEndDate.value = monthEndIso();" in js
    # day 0 of next month is the last day of this one
    assert "new Date(now.getFullYear(), now.getMonth() + 1, 0)" in js
    assert "editId && editingSeries && !editingInstallment && recurringCb.checked && monthly" in js
    assert "['monthly_same', 'monthly_1', 'monthly_15', 'weekly', 'biweekly']" in js   # not every two months, not yearly
    assert "if (lastTimeBtn) lastTimeBtn.hidden = true;" in js                          # a new transaction


def test_ending_at_the_months_last_day_keeps_this_months_charge():
    """What the button relies on: with the end date on 30.11, the charge of 15.11
    happens (and one on the 30th itself would too), and December's doesn't."""
    assert occurrences(_template("2026-08-15", "monthly_same", end="2026-11-30"), date(2027, 3, 1))[-1] == date(2026, 11, 15)
    assert occurrences(_template("2026-08-30", "monthly_same", end="2026-11-30"), date(2027, 3, 1))[-1] == date(2026, 11, 30)
    assert occurrences(_template("2026-08-01", "weekly", end="2026-11-30"), date(2027, 3, 1))[-1] == date(2026, 11, 28)


def test_the_button_on_this_months_charge():
    """From the month page or home (Matan, 29.11: "it must be more reachable"): on
    this month's occurrence, one question, and the series ends with the month."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    html = (root / "frontend/templates/base.html").read_text(encoding="utf-8")
    js = (root / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert '<button type="button" class="tx-series-btn" id="txStopAfter" hidden>פעם אחרונה החודש</button>' in html
    assert html.index('id="txStopAfter"') > html.index('id="txSeriesBox"')
    assert "isCharge && !editingInstallment && String(tx.date || '').slice(0, 7) === thisMonth" in js   # this month's charge only
    assert "'/last-month', { method: 'PUT' }" in js
    assert "if (stopAfterBtn) stopAfterBtn.hidden = true;" in js             # a new transaction


def test_a_charge_is_edited_like_any_transaction_and_saving_asks():
    """Matan (29.11): "it should just be an ordinary edit. When I finish, it asks:
    only this month, or all of them? That's all." The charge has no mode of its
    own and no way to a second sheet; the question comes on saving."""
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent
    html = (root / "frontend/templates/base.html").read_text(encoding="utf-8")
    js = (root / "frontend/static/js/transactions.js").read_text(encoding="utf-8")
    assert 'id="txSeriesBox"' in html and 'id="txSeriesLink"' not in html
    # no link of the script's own leads to settings; and a link that does ("צפוי השבוע"
    # on the home page) opens the series in place
    assert "location.href = '/settings" not in js and ".href = '/settings" not in js
    assert """e.target.closest('a[href*="/settings?series="]')""" in js and "openSeries(id, null);" in js
    # the charge keeps the ordinary title; only the series itself, from settings, has its own
    assert "editingSeries ? (isInst ? 'עריכת העסקה בתשלומים' : 'עריכת העסקה הקבועה') : 'עריכת עסקה';" in js
    # "edit all the payments" is for an installment purchase only
    assert 'id="txSeriesEdit" hidden>עריכת כל התשלומים</button>' in html
    assert "seriesEditBtn.hidden = !(isCharge && isInst);" in js
    # the question, its two answers, and how the answer reaches the server
    assert "title:        'לשנות גם את החודשים הבאים?'," in js
    assert "confirmText:  'רק את ' + month," in js and "extraText:    'גם את החודשים הבאים'," in js
    assert "chosenScope = answer === true ? 'one' : 'following';" in js
    assert "myScope ? 'scope=' + myScope : ''" in js
    # not asked after the save any more, and not only about the amount
    assert "amount !== originalAmount" not in js and "/sync'" not in js
    # a past month changes alone; for the series' first transaction that still has to be said
    assert "return isTemplate ? 'one' : '';" in js
    # a projected charge in a future month still opens the series in place
    projected = (root / "frontend/static/js/projected.js").read_text(encoding="utf-8")
    assert "if (window.sfOpenSeries) window.sfOpenSeries(row.dataset.templateId);" in projected
    core = (root / "frontend/static/js/core.js").read_text(encoding="utf-8")
    assert "if (extraBtn) extraBtn.classList.toggle('confirm-yes-neutral', opts.extraNeutral === true);" in core


