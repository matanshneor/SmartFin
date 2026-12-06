"""The month page that loads its own data: the fifth screen of the
frontend/backend split (see `test_screen_months_api.py` for the first).

The month page decides the most of any page in its template: which sections
appear, which legend rows open, a budget's sentence, a type with nothing in it,
and on every transaction row its marks (instalments, recurring, a project,
whose it is, a receipt, "צפוי") and its `data-*`, which the edit window, the
filters and the projected-occurrence sheet read. `_month_view` is given one
rich month, and the page built on the server and `/api/screens/month` were read
side by side: every row, in the order a person scrolls past them. Since the
server-built page was deleted (12.2026), what the API sent then is kept in
`tests/golden/month.json` (`tests/_golden.py`) and checked here instead.
"""
import html as html_lib
import re
from pathlib import Path

import pytest

from datetime import date

from _address import month_page, view_url

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter
from tests._golden import golden

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_FAM = "fam-1"
_ME, _OR = "u0", "u1"


def _tx(n, typ, amount, date, cat, icon, cat_id="c-food", **over):
    base = {"id": f"t{n}", "type": typ, "amount": float(amount), "description": f"עסקה {n}", "date": date,
            "category_id": cat_id, "project_category_id": None, "category_name": cat, "category_icon": icon,
            "user_id": _ME, "user_name": "מתן", "workplace": None, "is_recurring": False,
            "recurring_frequency": None, "installments": None, "installment_no": None, "installment_total": None,
            "recurring_end_date": None, "recurring_parent_id": None, "project_id": None, "created_by": _ME,
            "project_name": None, "project_icon": None, "has_receipt": False, "projected": False}
    base.update(over)
    return base


def _month(is_current=True, empty=False):
    txs = [] if empty else [
        _tx(1, "expense", 1200.5, "2026-11-20", "אוכל", "🍽️", description="סופר <b>שכונתי</b>", has_receipt=True),
        _tx(2, "expense", 300, "2026-11-18", "אוכל", "🍽️", installments=3, installment_no=2),
        _tx(3, "expense", 80, "2026-11-10", "תחבורה", "🚗", cat_id="c-car", is_recurring=True,
            recurring_frequency="weekly", user_id=None, user_name="משותפת"),
        _tx(4, "income", 12000, "2026-11-05", "משכורת", "💼", cat_id="c-sal", workplace="אינטל",
            user_id=_OR, user_name="אור"),
        _tx(5, "expense", 45.25, "2026-11-04", "תחבורה", "🚗", cat_id="c-car", description="",
            recurring_parent_id="t3", recurring_frequency="odd"),
        _tx(6, "savings", 700, "2026-11-03", "קרן", "🐷", cat_id="c-fund", user_id=_OR, user_name="אור"),
        _tx(7, "expense", 500, "2026-11-25", "אוכל", "🍽️", projected=True, recurring_parent_id="tpl-1",
            description="", installments=12, installment_no=4),
        _tx(8, "income", 400, "2026-11-02", "החזר", "💸", cat_id="c-ref"),
    ]
    project_txs = [] if empty else [
        _tx(20, "expense", 950, "2026-11-12", "טיסות", "✈️", cat_id=None, project_category_id="pc-1",
            project_id="p1", project_name="חופשה", project_icon="✈️", installments=2, installment_no=1),
        _tx(21, "income", 100, "2026-11-13", "החזר", "💸", cat_id=None, project_category_id="pc-2",
            project_id="p1", project_name="חופשה", project_icon="✈️"),
    ]
    chips = db.category_filter_chips(txs + project_txs)
    expense = [] if empty else [
        {"name": "אוכל", "icon": "🍽️", "category_id": "c-food", "total": 2000.5, "pct": 60, "color_idx": 0,
         "budget": 1500, "budget_over": True, "budget_excess": 500.5, "budget_left": 0, "budget_pct": 133.4},
        {"name": "תחבורה", "icon": "🚗", "category_id": "c-car", "total": 125.25, "pct": 4, "color_idx": 3,
         "budget": 400, "budget_over": False, "budget_excess": 0, "budget_left": 274.75, "budget_pct": 31.3},
        {"name": "חופשה", "icon": "✈️", "is_project": True, "project_id": "p1", "total": 950, "pct": 30,
         "color_idx": 17},
        {"name": "פרויקט ישן", "icon": "🎯", "is_project": True, "project_id": None, "total": 200, "pct": 6,
         "color_idx": 5},
        {"name": "ביגוד", "icon": "👕", "category_id": "c-wear", "total": 0, "pct": 0, "color_idx": 1},
        {"name": "בריאות", "icon": "💊", "category_id": "c-health", "total": 0, "pct": 0, "color_idx": 2},
    ]
    sources = [] if empty else [
        {"label": "משכורת · אור", "icon": "💼", "total": 12000, "pct": 97, "color": "#2E8B6E",
         "transactions": [txs[3]], "who": "אור", "kind": "משכורת"},
        {"label": "הכנסות נוספות", "icon": "💸", "total": 400, "pct": 3, "color": "#9CA3AF",
         "transactions": [txs[7]], "who": None, "kind": "אחר"},
    ]
    savings_home = [] if empty else [{"name": "קרן", "icon": "🐷", "total": 700, "share": 100, "color": "#A67C00"}]
    members = [] if empty else [{"type": "expense", "label": "הוצאות", "rows": [
        {"name": "מתן", "user_id": _ME, "expense": 1545.75, "color": "#A67C00", "transactions": [txs[0], txs[1]]},
        {"name": "משותפת", "user_id": None, "expense": 80, "color": "#78716C", "transactions": []}]}]
    summary = {"income": 0 if empty else 12400, "expense": 0 if empty else 2125.75, "savings": 0 if empty else 700,
               "remaining": 0 if empty else 9574.25}
    cal = app_module._month_calendar(2026, 11 if is_current else 9)
    return dict(
        summary=summary, expense_breakdown=expense,
        income_breakdown=[] if empty else [{"name": "חופשה", "icon": "✈️", "is_project": True, "project_id": "p1",
                                            "total": 100}],
        income_sources=sources, savings_home=savings_home,
        savings_breakdown=[] if empty else [{"name": "קרן", "icon": "🐷", "total": 700},
                                            {"name": "חיסכון לרכב", "icon": "🚗", "is_project": True,
                                             "project_id": None, "total": 250}],
        member_breakdowns=members,
        fixed_split=None if empty else {"fixed": 625.25, "variable": 1500.5},
        month_transactions=txs, tx_cat_chips=chips,
        project_month={"expense": 950, "income": 100, "savings": 0, "transactions": project_txs,
                       "projects": [] if empty else [{"project_id": "p1", "name": "חופשה", "icon": "✈️",
                                                       "expense": 950, "income": 100, "savings": 0,
                                                       "transactions": project_txs}]},
        member_colors={_ME: 0, _OR: 1}, **cal, strip_months=[], hebrew_months=app_module._HEBREW_MONTHS,
        summary_data=summary, expense_data=[c for c in expense if c["total"] > 0],
        income_data=[], savings_data=[], members_data=members,
    )


@pytest.fixture
def client(monkeypatch):
    from datetime import date, datetime
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(2026, 11, 28, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: date(2026, 11, 28))
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_family_members",
                        lambda fid: [{"id": _ME, "name": "מתן"}, {"id": _OR, "name": "אור"}])
    state = {"view": _month()}
    monkeypatch.setattr(app_module, "_month_view", lambda user, y, m: state["view"])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    c.state = state
    return c


def _api(client, query=""):
    r = client.get("/api/screens/month" + query)
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _as_proven(client, case, *parts, query=""):
    """The API's payload, checked part by part against what it sent when the
    page built on the server was still there and read the same."""
    api = _api(client, query)
    want = golden("month", case, api, parts)
    for part in parts:
        assert api[part] == want[part], part
    return api


# ─── The hero ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize("summary,kind,text", [
    ({"income": 12400, "expense": 2125.75, "savings": 700, "remaining": 9574.25}, "surplus", "₪9,574"),
    ({"income": 1000, "expense": 1800.6, "savings": 0, "remaining": -800.6}, "deficit", "-₪801"),
    ({"income": 0, "expense": 800, "savings": 0, "remaining": -800}, "", "—"),
    ({"income": 100, "expense": 100.4, "savings": 0, "remaining": -0.4}, "surplus", "₪0"),
], ids=["surplus", "deficit", "no-income-yet", "rounds-to-zero"])
def test_the_balance_reads_as_on_the_old_page(client, summary, kind, text):
    client.state["view"] = dict(_month(), summary=summary, summary_data=summary)
    net = _as_proven(client, "balance-" + (kind or "none") + "-" + text, "hero")["hero"]["net"]
    assert (net["kind"], net["text"]) == (kind, text)


def test_the_tiles_and_where_they_lead(client):
    """Each tile's label, colour, count-up, value, and the link it is."""
    _as_proven(client, "default", "hero")


# ─── Every row, in the order a person scrolls past them ─────────────────────

def _rows_in_order(api):
    """The rows as `month-view.js` builds them, section by section."""
    out = []
    for item in api["expense"]["items"]:
        out += item.get("rows", [])
    for src in (api["income"] or {}).get("sources", []):
        out += src["rows"]
    for c in (api["savings"] or {}).get("items", []):
        out += c["rows"]
    for mb in api["members"]:
        for r in mb["rows"]:
            out += r["rows"]
    if api["all"]:
        out += api["all"]["preview"]
        if api["all"]["screen"]:
            out += api["all"]["screen"]["rows"]
    for p in api["projects"]:
        out += p["rows"]
    return out


@pytest.mark.parametrize("current", [True, False], ids=["current-month", "past-month"])
def test_every_row_reads_and_opens_as_on_the_old_page(client, current):
    """Every row, in the order a person scrolls past them: what it reads, its
    marks, its colour, whose it is, its receipt, and the `data-*` the edit
    window reads."""
    client.state["view"] = _month(is_current=current)
    api = _api(client)
    rows = _rows_in_order(api)
    assert len(rows) > 20
    want = golden("month", "current" if current else "past", api,
                  ("expense", "income", "savings", "members", "all", "projects"))
    assert rows == _rows_in_order(want)


def test_the_marks_a_row_can_carry(client):
    rows = {dict(r["attrs"]).get("id") or "projected": r for r in _api(client)["all"]["screen"]["rows"]}
    assert rows["t2"]["installment"] == "תשלום 2 מתוך 3"
    assert rows["t3"]["recurring"] == "כל שבוע" and rows["t5"]["recurring"] == "חודשי"
    assert rows["t4"]["text"] == "💼 עסקה 4 · אינטל" and rows["t4"]["amount"] == "+₪12,000"
    assert rows["t1"]["receipt"] == "/receipts/t1" and rows["t1"]["amount"] == "-₪1,200.50"
    assert rows["projected"]["projected"] and rows["projected"]["installment"] == "תשלום 4 מתוך 12"
    assert dict(rows["projected"]["attrs"])["template-id"] == "tpl-1"
    assert rows["t3"]["owner"] == {"color": "shared", "name": "משותפת"}
    assert rows["t6"]["owner"] is None, "savings aren't attributed by default"


# ─── The legend rows ────────────────────────────────────────────────────────

def test_every_legend_row_reads_as_on_the_old_page(client):
    """Each legend row as a person reads it, in order: categories with their
    budget's sentence, the ones with nothing, income sources, savings, projects."""
    _as_proven(client, "default", "expense", "income", "savings", "projects")


def test_which_legend_rows_open_and_which_lead_to_a_project(client):
    api = _as_proven(client, "default", "expense")
    items = api["expense"]["items"]
    assert [i.get("href") for i in items if i["kind"] == "project"] == ["/projects/p1", None]
    cats = [i for i in items if i["kind"] == "category"]
    assert [i["anchor"] for i in cats] == ["cat-c-food", "cat-c-car"]
    assert cats[0]["more_href"] == "/months?cat=c-food#cat-trend"


def test_budgets_say_over_left_or_out_of(client):
    cats = [i for i in _api(client)["expense"]["items"] if i["kind"] == "category"]
    assert [c["budget"] for c in cats] == [
        # 500.5 → 500: `| round` rounds a half to even, as Python does
        {"over": True, "text": "₪500 מעל התקציב של ₪1,500", "width": 100},
        {"over": False, "text": "נשאר ₪275 מתוך ₪400", "width": 31.3}]
    client.state["view"] = _month(is_current=False)
    past = [i for i in _api(client, "?year=2026&month=9")["expense"]["items"] if i["kind"] == "category"]
    assert past[1]["budget"]["text"] == "₪125 מתוך תקציב של ₪400"
    assert _api(client, "?year=2026&month=9")["expense"]["budgets"] is None, "budgets are set in the current month only"


def test_the_sections_the_old_page_shows(client):
    api = _as_proven(client, "default", "expense", "savings", "members", "all", "projects")
    assert api["expense"]["chart"] == {"total": "₪2,126", "split": {"fixed": "₪625", "variable": "₪1,500"}}
    assert api["savings"]["total"] == {"value": "₪700", "of_income": "6% מההכנסות החודש"}
    assert api["expense"]["zero"]["label"] == "עוד 2 קטגוריות ללא פעילות"
    assert api["members"][0]["title"] == "הוצאות לפי בן משפחה"
    screen = api["all"]["screen"]
    assert screen["count"] == 8
    assert [t[0] for t in screen["types"]] == ["expense", "income", "savings"]
    assert api["projects"][0]["amounts"] == [{"kind": "expense", "word": "יצאו", "value": "₪950"},
                                             {"kind": "income", "word": "נכנסו", "value": "₪100"}]


def test_an_empty_type_is_one_row_and_an_empty_month_is_said(client):
    view = _month()
    view.update(income_sources=[], income_breakdown=[])
    client.state["view"] = view
    assert _api(client)["income"] is None
    assert "if (!inc) return first('tplEmptyIncome');" in _JS
    client.state["view"] = _month(empty=True)
    api = _api(client)
    assert api["empty"] is True and api["charts"] is None
    assert 'data-sf-cal="empty"' in _VIEW and month_page()["empty"] == "אין עדיין עסקאות החודש"
    assert all(c["href"] is None for c in api["hero"]["chips"]), "nowhere to lead"


def test_the_charts_get_what_the_old_page_gave_them(client):
    _as_proven(client, "default", "charts")


# ─── The calendar, and who may ask ──────────────────────────────

def test_the_page_asks_for_the_month_in_its_address(client):
    # One file for every month: `js/address.js` writes the address it asks
    assert client.get("/month").get_data(as_text=True) == client.get("/month?year=2026&month=9").get_data(as_text=True)
    assert view_url("/month") == "/api/screens/month"
    assert view_url("/month?year=2026&month=9") == "/api/screens/month?year=2026&month=9"


def test_the_fixed_page_says_only_what_the_calendar_says(client, monkeypatch):
    """The month's name, the arrows, "back to the current month" and the date +
    starts from, and no family data."""

    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the month")
    monkeypatch.setattr(app_module, "_month_view", boom)
    new = client.get("/month?year=2026&month=9").get_data(as_text=True)
    region = re.search(r'<header class="page-hero">.*?</main>', new, re.S).group(0)
    # The `<template>`s hold fixed words ("₪0" on a category with nothing in it)
    region = re.sub(r"<template.*?</template>", "", region, flags=re.S)
    # The empty month's second sentence ("…את העסקה הראשונה") is fixed words
    region = re.sub(r'<p class="empty-sub" data-sf-cal="current">.*?</p>', "", region, flags=re.S)
    assert "₪" not in region and "עסקה" not in region
    top = re.search(r'<div class="hero-top">.*?</div>\s*</div>', new, re.S).group(0)
    assert 'aria-label="חודש קודם"' in top and 'aria-label="חודש הבא"' in top
    assert 'data-sf-cal="prev"' in top and 'data-sf-cal="next"' in top and 'data-sf-cal="label"' in top
    # What the address writes into it (`js/address.js`; in a browser:
    # tests/test_two_services.py)
    m = month_page("year=2026&month=9", date(2026, 12, 4))
    assert m["label"] == "ספטמבר 2026" and m["title"] == "SmartFin+\u200e – ספטמבר 2026"
    assert m["prev"] == "/month?year=2026&month=8" and m["next"] == "/month?year=2026&month=10"
    assert m["default_month"] == "2026-09"


def test_the_api_refuses_whoever_is_not_signed_in():
    limiter.reset()
    assert app.test_client().get("/api/screens/month").status_code == 401


def test_a_failed_query_is_a_failure_and_not_an_empty_month(client, monkeypatch):
    registered = next(c for c in app.error_handler_spec[None][None] if c.__name__ == "DataUnavailable")

    def down(*a, **k):
        raise registered("down")
    monkeypatch.setattr(app_module, "_month_view", down)
    r = client.get("/api/screens/month")
    assert r.status_code == 503 and "empty" not in r.get_json()


# ─── The fixed page and its scripts ─────────────────────────────────────────

_VIEW = (_ROOT / "frontend/templates/month_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/month-view.js").read_text(encoding="utf-8")
_MONTH_JS = (_ROOT / "frontend/static/js/month.js").read_text(encoding="utf-8")
_ADDRESS_JS = (_ROOT / "frontend/static/js/address.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_family():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    calendar = ()       # the calendar is the address's (`js/address.js`)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon|empty_illus)\(", expr) or expr.strip() in calendar, \
            f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock", "set", "if", "else", "endif", "include"), f"{tag}{rest}"
        assert "summary" not in rest and "transactions" not in rest, f"{tag}{rest}"


def test_what_month_js_and_the_styles_hold_on_to_is_in_the_fixed_page():
    for hook in ('id="expense-breakdown"', 'id="income-breakdown"', 'id="savings-breakdown"', 'id="allTx"',
                 'id="month-projects"', 'id="budgetsOpen"', 'id="txScreen"', 'id="txScreenOpen"',
                 'id="txScreenClose"', 'id="txSearch"', 'id="txSearchEmpty"', 'class="all-tx-count"',
                 'id="expenseChart"', 'id="incomeChart"', 'class="month-net"', "kpi-chips kpi-chips-three",
                 'class="tx-sort-chips"', 'class="zero-toggle"', 'class="member-bars"', "data-add-type=",
                 "data-soft-reload", 'aria-label="חודש קודם"', 'aria-label="חודש הבא"',
                 'data-sf-cal="subtitle"', 'id="searchOpen"', "_search_screen.html", "projected.js", "month.js"):
        assert hook in _VIEW, hook
    # "back to the current month" is written by the address
    assert "back.className = 'back-to-current';" in _ADDRESS_JS


def test_the_script_writes_text_and_never_html_from_the_api():
    code = re.sub(r"/\*.*?\*/", "", _JS, flags=re.S)
    assert "innerHTML" not in code and "insertAdjacentHTML" not in code


def test_after_a_save_and_on_another_month_the_page_asks_its_api():
    assert "window.sfViews[VIEW] = function" in _JS
    assert "window.addEventListener('sf:refreshed', function () { load(false); });" in _JS
    guard = _JS[_JS.index("function load(opening)"):_JS.index("// After a save")]
    assert "holder.dataset.filled" in guard, "the event this script raises must not make it load again"
    prefetch = _MONTH_JS[_MONTH_JS.index("function prefetch(url)"):]
    assert prefetch.index("window.sfMonthPrefetch(url)") < prefetch.index("window.sfFetchPage(url)")


def test_month_js_does_again_what_it_did_on_load_once_the_data_arrived():
    """Charts, the sticky header, `#cat-…`/`#all-tx` and `?budgets=1` all ran
    as the document loaded, over sections a self-loading page hasn't built yet."""
    for line in ("window.addEventListener('sf:view-entered', paint);",
                 "window.addEventListener('sf:view-entered', build);",
                 "window.addEventListener('sf:view-entered', function () { arrive(true); });",
                 "window.addEventListener('sf:view-entered', openOnArrival);",
                 "window.addEventListener('sf:view-entered', later);"):
        assert line in _MONTH_JS, line
    assert "net.hidden ||" in _MONTH_JS, "no sticky balance over a balance not known yet"


def test_hidden_holds_for_the_balance_and_the_tiles():
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert ".month-net[hidden], .kpi-chips[hidden] { display: none !important; }" in css
