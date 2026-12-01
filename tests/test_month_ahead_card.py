""""עוד צפוי החודש" on the month's page reads as one list (Matan, 1.12).

Some rows were dark and some light, and only one said "כל חודש": a transaction
already entered with a date still to come was drawn as a real one, and a charge
of a series not made yet as a dimmed forecast. To the reader they are the same
thing, so they look the same.
"""
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_APP = (_ROOT / "backend/app.py").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
_VIEW = (_ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
_OLD = (_ROOT / "frontend/templates/month.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")


def test_a_charge_not_made_yet_says_how_often_too():
    """And an installment says which one it is, "תשלום 4 מתוך 10"."""
    row = _APP[_APP.index('        if tx.get("projected"):\n            row = base(tx, text, signed(tx), ['):]
    row = row[:row.index("return row")]
    assert "recurring_mark(tx, row)" in row
    mark = _APP[_APP.index("    def recurring_mark(tx, row):"):_APP.index("    def receipt(tx):")]
    assert 'row["installment"] = inst' in mark and 'tx.get("recurring_parent_id")' in mark
    # The server-rendered page says the same
    projected = _OLD[_OLD.index("{% if tx.projected %}"):_OLD.index("{% else %}", _OLD.index("{% if tx.projected %}"))]
    assert "{% elif tx.is_recurring or tx.recurring_parent_id %}" in projected
    assert "freq_labels.get(tx.recurring_frequency, 'חודשי')" in projected


def test_every_row_in_the_card_looks_the_same():
    card = _CSS[_CSS.index(".month-ahead-card .projected-tag {"):]
    assert card.startswith(".month-ahead-card .projected-tag { display: none; }")
    assert ".month-ahead-card .cat-tx-row.is-projected .cat-tx-amount { opacity: 1; }" in card[:300]


def test_one_transaction_is_its_own_total():
    assert "if (part.rows.length === 1) total.remove();" in _JS


def test_the_note_says_it_plainly():
    assert '<p class="month-ahead-note">העסקאות האלה ייכנסו לחשבון החודש בתאריך שלהן</p>' in _VIEW
    assert "לא נספר בסכומים" not in _VIEW


def test_an_installment_reads_like_every_month_on_every_row():
    """Matan, 1.12: not on a line of its own and not in gold, the same as a
    recurring one, everywhere a transaction's row shows it. And never cut: with
    no room it drops whole to the next line (option 2 of three)."""
    rule = _CSS[_CSS.index(".cat-tx-desc .installment-tag { display: table;"):]
    rule = rule[:rule.index(".recurring-next .installment-tag")]
    assert "color: inherit; font-weight: inherit; font-size: inherit; line-height: inherit;" in rule
    assert ".cat-tx-desc:has(.installment-tag) {" in rule and "flex-wrap: wrap;" in rule and "white-space: normal;" in rule
    assert "white-space: nowrap;" in rule[rule.index(".cat-tx-desc .installment-tag { display: block;"):]
    # The dot sits in the gap before it, so it is clipped away at a line's start
    assert 'content: "·"; position: absolute; inset-inline-end: 100%;' in rule
    # One rule for every row: the card has none of its own
    assert ".month-ahead-card .cat-tx-desc .installment-tag" not in _CSS
