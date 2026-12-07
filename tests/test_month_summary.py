"""A month's summary, the year's screen for one month (Matan, 1.12).

A tap on "נובמבר נסגר" on the home page opens the same screen as "2026 שלכם",
for that month: the three numbers, the balance, the biggest categories, the
month's biggest expenses, who brought in and who spent, the projects, and the
month before when it has data.
"""
import datetime
from pathlib import Path

import pytest

from datetime import date

from _address import month_page

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parent.parent
_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"
_n = 0


def _r(date, typ, amount, cat=None, project=None, owner=None, user=None, text=None):
    global _n
    _n += 1
    names = {"food": ("סופר", "🛒"), "rent": ("דירה", "🏠"), "fun": ("בילויים", "🥂")}
    return {"id": f"r{_n}", "date": date, "type": typ, "amount": amount, "category_id": cat,
            "project_id": project, "user_id": user, "description": text,
            "profiles": {"name": {"u1": "מתן שניאור", "u2": "אור לוי"}[user]} if user else None,
            "categories": {"name": names[cat][0], "icon": names[cat][1]} if cat else None,
            "projects": {"owner_id": owner, "name": "חופשה", "icon": "🏖️"} if project else None}


def _summary(monkeypatch, rows, year=2026, month=11, today=datetime.date(2026, 12, 1), **kw):
    monkeypatch.setattr(db, "get_client", lambda: object())
    monkeypatch.setattr(db, "_fetch_all", lambda make: rows)
    return db.month_summary(_FAM, _ME, year, month, today, **kw)


def test_the_month_in_numbers(monkeypatch):
    rows = [_r("2026-11-01", "income", 10000), _r("2026-11-05", "expense", 2000, "food", text="שופרסל"),
            _r("2026-11-06", "savings", 1000), _r("2026-11-07", "expense", 5000, "rent"),
            _r("2026-11-09", "expense", 300, "food", text="  "), _r("2026-11-10", "expense", 100, "fun"),
            _r("2026-11-12", "expense", 3000, None, "p1")]
    d = _summary(monkeypatch, rows)
    assert (d["year"], d["month"], d["partial"]) == (2026, 11, False)
    assert (d["income"], d["expense"], d["savings"], d["remaining"]) == (10000, 7400, 1000, 1600)   # without the project
    assert d["savings_rate"] == 10 and d["count"] == 7
    assert [(c["name"], c["share"]) for c in d["top"]] == [("דירה", 68), ("סופר", 31), ("בילויים", 1)]
    # The biggest single expenses: the description, and without one, the category
    assert d["biggest"] == [{"name": "דירה", "icon": "🏠", "day": 7, "total": 5000.0},
                            {"name": "שופרסל", "icon": "🛒", "day": 5, "total": 2000.0},
                            {"name": "סופר", "icon": "🛒", "day": 9, "total": 300.0}]
    assert d["projects"] == [{"name": "חופשה", "icon": "🏖️", "spent": 3000.0, "saved": 0.0, "total": 3000.0}]
    assert d["compare"] is None                         # nothing in October


def test_against_the_month_before(monkeypatch):
    rows = [_r("2026-10-03", "expense", 1000, "food"), _r("2026-10-04", "expense", 400, "fun"),
            _r("2026-10-05", "expense", 50, "rent"), _r("2026-10-06", "savings", 500),
            _r("2026-11-03", "expense", 1500, "food"), _r("2026-11-04", "expense", 100, "fun"),
            _r("2026-11-05", "expense", 500, "rent"), _r("2026-11-06", "savings", 800)]
    k = _summary(monkeypatch, rows)["compare"]
    assert (k["year"], k["month"]) == (2026, 10)
    assert k["expense_diff"] == 650 and k["savings_diff"] == 300 and k["income_diff"] == 0
    # Both amounts, not only the difference (Matan, 1.12: "not clear at all")
    assert k["before"] == {"income": 0, "expense": 1450, "savings": 500}
    assert (k["up"]["now"], k["up"]["before"]) == (1500, 1000)
    assert (k["down"]["now"], k["down"]["before"]) == (100, 400)
    assert (k["up"]["name"], k["up"]["pct"]) == ("סופר", 50)
    assert (k["down"]["name"], k["down"]["pct"]) == ("בילויים", -75)
    # ₪50 → ₪500 on rent isn't "+900%": too little went there before


def test_january_is_compared_with_december(monkeypatch):
    rows = [_r("2025-12-10", "expense", 900, "food"), _r("2026-01-10", "expense", 600, "food")]
    k = _summary(monkeypatch, rows, year=2026, month=1, today=datetime.date(2026, 2, 1))["compare"]
    assert (k["year"], k["month"], k["expense_diff"]) == (2025, 12, -300)


def test_the_current_month_is_a_checkpoint(monkeypatch):
    """Up to today, against the same days of the month before."""
    rows = [_r("2026-11-05", "expense", 400, "food"), _r("2026-11-25", "expense", 5000, "rent"),
            _r("2026-12-03", "expense", 700, "food"), _r("2026-12-20", "expense", 9000, "rent")]
    d = _summary(monkeypatch, rows, year=2026, month=12, today=datetime.date(2026, 12, 10))
    assert d["partial"] and d["expense"] == 700 and d["count"] == 1
    assert d["compare"]["expense_diff"] == 300


def test_who_only_for_the_types_the_family_shows(monkeypatch):
    rows = [_r("2026-11-01", "income", 9000, user="u1"), _r("2026-11-02", "income", 3000, user="u2"),
            _r("2026-11-05", "expense", 800, "food", user="u1"), _r("2026-11-06", "expense", 200, "food")]
    assert _summary(monkeypatch, rows)["members"] is None
    m = _summary(monkeypatch, rows, attribution={"income": True, "expense": False})["members"]
    assert list(m) == ["income"]
    assert [(p["name"], p["share"]) for p in m["income"]] == [("מתן", 75), ("אור", 25)]


def test_another_members_personal_project_stays_out(monkeypatch):
    rows = [_r("2026-11-05", "expense", 800, None, "p9", owner="someone-else"),
            _r("2026-11-06", "expense", 200, "food")]
    d = _summary(monkeypatch, rows)
    assert d["projects"] == [] and d["count"] == 1


# ─── The route ───────────────────────────────────────────────────────────────

@pytest.fixture
def client(monkeypatch):
    app.config["TESTING"] = True
    limiter.reset()
    monkeypatch.setattr(app_module.clock, "today", lambda: datetime.date(2026, 12, 1))
    monkeypatch.setattr(app_module, "family_settings", lambda: {"owner_attribution": {}})
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    yield c
    limiter.reset()


def _data(**kw):
    return {"year": 2026, "month": 11, "members": None, **kw}


def test_without_a_month_the_one_that_just_closed(client, monkeypatch):
    asked = []
    monkeypatch.setattr(app_module.db, "month_summary",
                        lambda fam, me, y, m, today, attribution=None: asked.append((fam, me, y, m)) or _data())
    assert client.get("/api/month-recap").status_code == 200
    assert client.get("/api/month-recap?year=2026&month=3").status_code == 200
    assert asked == [(_FAM, _ME, 2026, 11), (_FAM, _ME, 2026, 3)]


@pytest.mark.parametrize("query", ["year=2027&month=1", "year=2026&month=13", "year=1999&month=5"])
def test_no_summary_for_a_month_that_isnt(client, monkeypatch, query):
    monkeypatch.setattr(app_module.db, "month_summary", lambda *a, **k: pytest.fail("asked the database"))
    r = client.get("/api/month-recap?" + query)
    assert r.status_code == 422 and r.get_json()["error"] == "אין סיכום לחודש הזה"


def test_a_guest_gets_nothing():
    assert app.test_client().get("/api/month-recap").status_code in (302, 401)


def test_the_database_down_is_said(client, monkeypatch):
    def down(*a, **k):
        raise db.DataUnavailable("x")
    monkeypatch.setattr(app_module.db, "month_summary", down)
    r = client.get("/api/month-recap")
    assert r.status_code == 503 and "נסו שוב" in r.get_json()["error"]


# ─── The card on the home page, and the screen ───────────────────────────────

def test_only_the_button_opens_the_summary_on_both_home_pages():
    """Matan, 1.12: "only a tap on the button should open the summary"."""
    old = (ROOT / "frontend/templates/index.html").read_text(encoding="utf-8")
    new = (ROOT / "frontend/templates/index_view.html").read_text(encoding="utf-8")
    home = (ROOT / "frontend/static/js/home.js").read_text(encoding="utf-8")
    css = (ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert ('<button type="button" class="recap-more" data-month-recap="{{ recap.year }}-{{ recap.month }}">'
            'לסיכום החודש המלא</button>') in old
    assert '<button type="button" class="recap-more">לסיכום החודש המלא</button>' in new
    assert "node.querySelector('.recap-more').dataset.monthRecap = r.month;" in home
    # The screen is always on the page: the notification opens it on any day
    assert '\n{% include "_year_recap.html" %}' in old and "{% if year_recap_year or recap %}" not in old
    # The card itself is not a button and carries no month to open
    assert '<section class="recap-card" aria-label="סיכום {{ rm }}">' in old and '<section class="recap-card">' in new
    assert "recap-card[data-month-recap]" not in css and ".dataset.monthRecap" not in home.replace(".recap-more').dataset.monthRecap", "")
    # It looks like a button: a full-width gold one (option ג)
    look = css[css.index(".recap-more {"):]
    assert "width: 100%; min-height: 44px;" in look
    assert "background: var(--color-gold-dim); border: 1px solid var(--color-gold-border);" in look


def test_the_screen_draws_a_month():
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "e.target.closest('[data-month-recap]')" in js
    assert "'/api/month-recap?year=' + year + '&month=' + month" in js
    draw = js[js.index("function renderMonth(d) {"):js.index("function render(d) {")]
    for title in ("'סיכום החודש'", "מאזן החודש", "'ההוצאות הגדולות של החודש'", "'הפרויקטים של החודש'"):
        assert title in draw


def test_the_month_closed_notification_opens_the_summary():
    """Matan, 1.12: a tap on the notification opens the monthly summary."""
    from backend import push
    assert push.month_closed(11, 1, 1, 0, year=2026)["url"] == "/?month_recap=2026-11"
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    land = js[js.index("new URLSearchParams(location.search).get('month_recap')"):]
    land = land[:land.index("})();")]
    assert "url.searchParams.delete('month_recap');" in land and "history.replaceState(" in land
    assert "openMonthOf(asked, null);" in land
    # Without a month in the address, the server picks the one that just closed
    assert "open('/api/month-recap', 'סיכום החודש', renderMonth, trigger);" in js
    # The service worker keeps the address's query on the tap
    sw = (ROOT / "frontend/static/sw.js").read_text(encoding="utf-8")
    assert "target = u.pathname + u.search;" in sw


def test_the_comparison_says_what_is_compared():
    """Matan, 1.12: "the difference from October isn't clear at all". Each row
    names what is measured, both months' amounts, and the difference in words."""
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    cmp = js[js.index("function compareMonthCard(d) {"):js.index("// The projects in a card of their own")]
    for said in ("row('הכנסות', k.income_diff, d.income, k.before.income, true)",
                 "row('הוצאות', k.expense_diff, d.expense, k.before.expense, false)",
                 "row('חיסכון', k.savings_diff, d.savings, k.before.savings, true)",
                 "' יותר' : ' פחות'", "'ללא שינוי'", ">הקטגוריות שהשתנו הכי הרבה<", "'עלה ב-' : 'ירד ב-'",
                 "both(c.now, c.before)", "'בהשוואה ל'"):
        assert said in cmp, said
    assert "html += compareMonthCard(d);" in js


def test_who_brought_in_and_who_spent_leads_to_the_months_page():
    """Matan, 1.12: a tap on the split by family member opens that split on the
    month's page."""
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "membersCard(d.members, '/month?year=' + d.year + '&month=' + d.month)" in js
    assert """href="' + to + '#members-' + type + '">""" in js
    assert "html += membersCard(d.members);" in js            # the year's summary: no link
    # The month's page: each "by family member" card is where the link lands
    view = (ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")
    assert "if (mb.type) card.id = 'members-' + mb.type;" in view
    month = (ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")
    assert "'members-income', 'members-expense', 'members-savings'];" in month
    app_py = (ROOT / "backend/app.py").read_text(encoding="utf-8")
    assert 'members.append({"type": mb["type"], "title":' in app_py


def test_a_month_that_ended_has_a_button_to_its_summary():
    """Matan, 1.12 (option א of three): a wide button under the three numbers
    on the month's page, for months that have ended."""
    page = (ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
    hero = page[page.index("{% block hero %}"):page.index("{% endblock %}", page.index("{% block hero %}"))]
    assert 'class="month-recap-btn" id="monthRecapBtn" data-sf-cal="recap"' in hero
    assert "סיכום החודש</button>" in hero
    # The summary's screen is on the page
    assert '{% include "_year_recap.html" %}' in page
    # Not on the current month (it isn't over), nor a future one (the address
    # knows from the calendar, `js/address.js`), nor an empty one (the script,
    # once the numbers arrive)
    today = date(2026, 12, 4)
    assert month_page("year=2026&month=11", today)["recap"] == "2026-11"
    assert month_page("", today)["recap"] is None
    assert month_page("year=2027&month=1", today)["recap"] is None
    view = (ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")
    assert "recap.hidden = !hero.chips.some(function (c) { return Number(c.countup) > 0; });" in view


@pytest.mark.parametrize("value, asked", [("2026-10", "year=2026&month=10"), ("2026-05", "year=2026&month=5"),
                                          ("2026-5", "year=2026&month=5")])
def test_the_month_is_read_with_or_without_a_leading_zero(value, asked):
    import json
    import shutil
    import subprocess
    if not shutil.which("node"):
        pytest.skip("node isn't installed")
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "parseInt(ym[0], 10), month = parseInt(ym[1], 10)" in js
    out = subprocess.run(["node", "-e", "const ym = %s.split('-'); console.log('year=' + parseInt(ym[0], 10) + '&month=' + parseInt(ym[1], 10))"
                          % json.dumps(value)], capture_output=True, text=True, check=True).stdout.strip()
    assert out == asked


# ─── A category opens its expenses; the link goes somewhere (Matan, 4.12) ────

def test_each_top_category_carries_its_expenses_newest_first(monkeypatch):
    rows = [_r("2026-11-01", "income", 10000), _r("2026-11-05", "expense", 2000, "food", text="שופרסל"),
            _r("2026-11-07", "expense", 5000, "rent"), _r("2026-11-09", "expense", 300, "food", text="  "),
            _r("2026-11-12", "expense", 3000, "food", "p1"), _r("2026-11-03", "savings", 500, "food")]
    d = _summary(monkeypatch, rows)
    by = {c["name"]: c["rows"] for c in d["top"]}
    assert by["סופר"] == [{"name": "סופר", "day": 9, "total": 300.0},
                          {"name": "שופרסל", "day": 5, "total": 2000.0}], \
        "newest first; no description: the category; no project, no savings"
    assert by["דירה"] == [{"name": "דירה", "day": 7, "total": 5000.0}]


def test_a_years_category_opens_to_its_expenses_by_description():
    """Matan, 7.12: "a tap on a category should open the expenses that make it
    up". One by one a year's would be hundreds of rows: the same description is
    one row with how many times it came, biggest first."""
    rows = [{"description": "שופרסל", "amount": 300}, {"description": " שופרסל ", "amount": 200},
            {"description": "רמי לוי", "amount": 450}, {"description": None, "amount": 40},
            {"description": "  ", "amount": 10}]
    shown, more = db._recap_year_rows(rows, "סופר ומזון")
    assert shown == [{"name": "שופרסל", "count": 2, "total": 500.0},
                     {"name": "רמי לוי", "count": 1, "total": 450.0},
                     {"name": "סופר ומזון", "count": 2, "total": 50.0}]      # no description: the category's name
    assert more is None


def test_a_long_list_ends_in_one_sum_of_what_is_left():
    rows = [{"description": f"חנות {i}", "amount": 100 - i} for i in range(db._YEAR_ROWS + 3)]
    rows.append({"description": f"חנות {db._YEAR_ROWS}", "amount": 1})      # a second expense in a row left out
    shown, more = db._recap_year_rows(rows, "אחר")
    assert [g["name"] for g in shown] == [f"חנות {i}" for i in range(db._YEAR_ROWS)]
    # Expenses, not descriptions: 3 single ones and one more
    assert more == {"count": 4, "total": float(sum(100 - i for i in range(db._YEAR_ROWS, db._YEAR_ROWS + 3)) + 1)}


def test_the_year_recap_sends_each_top_category_its_rows():
    """Household expenses of that category only, as the month's summary picks them."""
    code = (ROOT / "backend/supabase_config.py").read_text(encoding="utf-8")
    year = code[code.index("def year_recap("):code.index("def month_summary(")]
    assert '"id, amount, type, date, description, category_id,' in year
    assert ('c["rows"], c["more"] = _recap_year_rows(\n'
            '            [r for r in _household_rows(cur) if r["type"] == "expense" and (r.get("category_id") or "") == key],\n'
            '            c["name"])') in year


def test_the_years_rows_say_how_many_times_and_what_is_left():
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "const times = n => n === 2 ? 'פעמיים' : n + ' פעמים';" in js
    # The month's rows keep their day; the year's say how often, and once says nothing
    assert "const note = month ? r.day + '.' + month : (r.count > 1 ? times(r.count) : '');" in js
    assert "if (c.more) list += '<li class=\"yr-rank-more\"><span>עוד ' + c.more.count + ' הוצאות</span><b>' + money(c.more.total) + '</b></li>';" in js


def test_a_projects_amount_says_it_went_out_and_the_screen_closes_at_the_top_only():
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "(p.spent ? '<b><small>יצאו</small> ' + money(p.spent) + '</b>' : '')" in js
    assert "(p.saved ? '<b class=\"saved\"><small>נחסכו</small> ' + money(p.saved) + '</b>' : '')" in js
    assert "yr-done" not in js and "סגירה</button>" not in js
    assert "e.target.closest('#yrClose, [data-yr-close]')" in js       # the ✕ still closes


def test_a_savings_project_is_in_the_summary_too():
    """Matan, 7.12: summing expenses alone left a savings project out altogether."""
    def row(pid, typ, amount, name):
        return {"project_id": pid, "type": typ, "amount": amount, "projects": {"name": name, "icon": "🎯"}}
    got = db._recap_projects([row("a", "expense", 400, "חופשה"), row("b", "savings", 1500, "קרן"),
                              row("b", "savings", 500, "קרן"), row("a", "income", 9000, "חופשה"),
                              row("c", "expense", 100, "שיפוץ"), row("c", "savings", 50, "שיפוץ"),
                              row(None, "savings", 7000, "-")])
    assert got == [{"name": "קרן", "icon": "🎯", "spent": 0.0, "saved": 2000.0, "total": 2000.0},      # biggest first
                   {"name": "חופשה", "icon": "🎯", "spent": 400.0, "saved": 0.0, "total": 400.0},      # income isn't summed
                   {"name": "שיפוץ", "icon": "🎯", "spent": 100.0, "saved": 50.0, "total": 100.0}]


def test_the_open_list_sits_on_the_cards_white():
    """Matan, 7.12: the grey box under an open category "doesn't fit the app"."""
    css = (ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    rule = css[css.index(".yr-rank .yr-rank-rows {"):]
    rule = rule[:rule.index("}")]
    assert "background" not in rule and "border-inline-start: 2px solid var(--color-gold-border)" in rule


def test_a_category_row_opens_and_closes_in_the_summary():
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    assert "html += topCard(d.top, d.month);" in js, "the month's summary only"
    click = js[js.index("const cat = e.target.closest && e.target.closest('.yr-rank-btn');"):][:400]
    assert "cat.setAttribute('aria-expanded', String(opened));" in click
    assert "cat.nextElementSibling.hidden = !opened;" in click
    assert "esc(r.name)" in js, "a description is the user's own text"


def test_the_link_to_the_month_page_closes_the_summary_and_finds_its_part():
    """Opened from that month's own page, the link only moved the page behind the
    summary, which stayed open; and "by family member" exists only for the types
    the family attributes, so `#members-income` could lead nowhere."""
    js = (ROOT / "frontend/static/js/year-recap.js").read_text(encoding="utf-8")
    go = js[js.index("const go = e.target.closest && e.target.closest('.yr-who-link');"):][:700]
    assert "u.pathname === location.pathname && u.search === location.search" in go
    assert go.index("close();") < go.index("window.sfGoToBreakdown(u.hash.slice(1))")
    month = (ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")
    assert "window.sfGoToBreakdown = function (id)" in month
    fallback = month[month.index("function breakdownOf(id)"):][:400]
    assert "m[1] + '-breakdown'" in fallback, "missing per-person part: the type's own breakdown"
    assert month.index("function breakdownOf(id)") < month.index("function flashBreakdown(id)")


def test_the_sign_in_page_is_centered_in_a_height_that_does_not_move():
    """Matan, 4.12: the sign-in page jumped while iPhone's password autofill was
    open. `100dvh` moves with the screen; the card was centered in it."""
    css = (ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    rule = css[css.index(".auth-body {"):]
    rule = rule[:rule.index("\n}")]
    assert "min-height: 100svh;" in rule and "100dvh" not in rule.split("*/")[-1]
