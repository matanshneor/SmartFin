"""The month page that loads its own data: the fifth screen of the
frontend/backend split (see `test_screen_months_api.py` for the first).

The month page decides the most of any page in its template: which sections
appear, which legend rows open, a budget's sentence, a type with nothing in it,
and on every transaction row its marks (instalments, recurring, a project,
whose it is, a receipt, "צפוי") and its `data-*`, which the edit window, the
filters and the projected-occurrence sheet read. Here `_month_view` is given
one rich month, and the page built on the server and `/api/screens/month` are
read side by side: every row, in the order a person scrolls past them.
"""
import html as html_lib
import re
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter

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
    monkeypatch.delenv("SF_API_SCREENS", raising=False)
    monkeypatch.delenv("SF_API_SCREENS_PREVIEW", raising=False)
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


def _old(client, query=""):
    r = client.get("/month" + query)
    assert r.status_code == 200
    return r.get_data(as_text=True)


def _main(page):
    return page[page.index('<main class="main-content"'):page.index("</main>")]


def _read(fragment: str) -> str:
    return re.sub(r"\s+", "", html_lib.unescape(re.sub(r"<[^>]+>", "", fragment)))


def _plain(*texts) -> str:
    return re.sub(r"\s+", "", "".join(str(t) for t in texts if t))


# ─── The hero ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize("summary,kind,text", [
    ({"income": 12400, "expense": 2125.75, "savings": 700, "remaining": 9574.25}, "surplus", "₪9,574"),
    ({"income": 1000, "expense": 1800.6, "savings": 0, "remaining": -800.6}, "deficit", "-₪801"),
    ({"income": 0, "expense": 800, "savings": 0, "remaining": -800}, "", "—"),
    ({"income": 100, "expense": 100.4, "savings": 0, "remaining": -0.4}, "surplus", "₪0"),
], ids=["surplus", "deficit", "no-income-yet", "rounds-to-zero"])
def test_the_balance_reads_as_on_the_old_page(client, summary, kind, text):
    client.state["view"] = dict(_month(), summary=summary, summary_data=summary)
    net, old = _api(client)["hero"]["net"], _old(client)
    assert (net["kind"], net["text"]) == (kind, text)
    block = re.search(r'<div class="month-net ?([^"]*)">.*?<p class="month-net-value"([^>]*)>(.*?)</p>', old, re.S)
    assert block.group(1).strip() == net["kind"]
    assert _read(block.group(3)) == _plain(net["text"])
    countup = re.search(r'data-countup="(\d+)"', block.group(2))
    assert (int(countup.group(1)) if countup else None) == net["countup"]
    assert ('data-prefix="-"' in block.group(2)) == (net["prefix"] == "-")


def test_the_tiles_and_where_they_lead(client):
    chips, old = _api(client)["hero"]["chips"], _old(client)
    found = re.findall(r'<(a|div) class="kpi-chip[^"]*"(?: href="([^"]*)")?>\s*<p class="kpi-label">(.*?)</p>\s*'
                       r'<p class="kpi-value (\w+)" data-countup="(\d+)">(.*?)</p>', old, re.S)
    assert [(h or None, label, kind, int(n), _read(v)) for _, h, label, kind, n, v in found] == \
           [(c["href"], c["label"], c["kind"], c["countup"], _plain(c["value"])) for c in chips]


# ─── Every row, in the order a person scrolls past them ─────────────────────

_ROW = re.compile(r'<div class="cat-tx-row( is-projected)?" role="button" tabindex="0"(.*?)>(.*?)</div>', re.S)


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


def _as_read(r) -> str:
    return _plain(r["day"], r["text"], r["installment"], " · " + r["recurring"] if r["recurring"] else "",
                  r["project_tag"], "צפוי" if r["projected"] else "", r["owner"]["name"] if r["owner"] else "",
                  r["amount"])


@pytest.mark.parametrize("current", [True, False], ids=["current-month", "past-month"])
def test_every_row_reads_and_opens_as_on_the_old_page(client, current):
    client.state["view"] = _month(is_current=current)
    api, old = _api(client), _main(_old(client))
    rows, markup = _rows_in_order(api), _ROW.findall(old)
    assert len(markup) == len(rows) > 20
    for (projected, attrs, body), row in zip(markup, rows):
        assert bool(projected) == row["projected"]
        assert dict(re.findall(r'data-([a-z-]+)="([^"]*)"', attrs)) == \
               {k: html_lib.escape(v) for k, v in row["attrs"]}, "the data-* the edit window reads"
        assert _read(body) == _as_read(row)
        amount = re.search(r'class="cat-tx-amount (\w+)"', body).group(1)
        assert amount == row["kind"]
        owner = re.search(r'owner-pill owner-pill-sm owner-([^"]+)"', body)
        assert (owner.group(1) if owner else None) == (row["owner"]["color"] if row["owner"] else None)
        receipt = re.search(r'class="receipt-badge" data-href="([^"]*)"', body)
        assert (receipt.group(1) if receipt else None) == row["receipt"]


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

def _legend_read(api):
    """Each legend row as a person reads it, in order."""
    out = []
    for item in api["expense"]["items"]:
        out.append(_plain(item["icon"], item["name"], f'{item["pct"]}%', item["amount"],
                          (item.get("budget") or {}).get("text")))
    out += [_plain(z["icon"], z["name"], "0%", "₪0") for z in (api["expense"]["zero"] or {}).get("items", [])]
    for src in api["income"]["sources"]:
        out.append(_plain(src["icon"], src["name"], f'{src["pct"]}%', src["amount"]))
    out += [_plain(p["icon"], p["name"], "פרויקט", p["amount"]) for p in api["income"]["projects"]]
    for c in api["savings"]["items"]:
        out.append(_plain(c["icon"], c["name"], f'{c["pct"]}%', c["amount"]))
    out += [_plain(p["icon"], p["name"], "פרויקט", p["amount"]) for p in api["savings"]["projects"]]
    for p in api["projects"]:
        out.append(_plain(p["icon"], p["name"], " ".join(a["word"] + " " + a["value"] for a in p["amounts"])))
    return out


def test_every_legend_row_reads_as_on_the_old_page(client):
    api, old = _api(client), _main(_old(client))
    heads = re.findall(r'<(?:div|a) class="legend-item[^"]*"[^>]*>(.*?)</(?:div|a)>\s*'
                       r'(?:<div class="cat-budget[^"]*">(.*?)</div>)?', old, re.S)
    assert [_read(h + (b or "")) for h, b in heads] == _legend_read(api)


def test_which_legend_rows_open_and_which_lead_to_a_project(client):
    api, old = _api(client), _main(_old(client))
    items = api["expense"]["items"]
    assert [i.get("href") for i in items if i["kind"] == "project"] == ["/projects/p1", None]
    assert 'href="/projects/p1"' in old and "rotate(90 12 12)" in old
    cats = [i for i in items if i["kind"] == "category"]
    assert [i["anchor"] for i in cats] == ["cat-c-food", "cat-c-car"]
    assert all(f'id="{i["anchor"]}"' in old for i in cats)
    assert cats[0]["more_href"] == "/months?cat=c-food#cat-trend" and cats[0]["more_href"] in old
    assert old.count('class="legend-item clickable" role="button"') == \
        sum(1 for i in cats if i["rows"]) + len(api["income"]["sources"]) + \
        sum(1 for c in api["savings"]["items"] if c["rows"]) + len(api["projects"])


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
    api, old = _api(client), _main(_old(client))
    assert api["expense"]["chart"] == {"total": "₪2,126", "split": {"fixed": "₪625", "variable": "₪1,500"}}
    assert "has-split" in old and "₪625" in old
    assert api["savings"]["total"] == {"value": "₪700", "of_income": "6% מההכנסות החודש"}
    assert api["expense"]["zero"]["label"] == "עוד 2 קטגוריות ללא פעילות" and "עוד 2 קטגוריות ללא פעילות" in old
    assert api["members"][0]["title"] == "הוצאות לפי בן משפחה"
    widths = re.findall(r'<span class="member-bar-track" aria-hidden="true"><span style="width: ([\d.]+)%;', old)
    assert [float(w) for w in widths] == [r["width"] for r in api["members"][0]["rows"]]
    screen = api["all"]["screen"]
    assert screen["count"] == 8 and f'data-total="{screen["count"]}"' in old
    assert [t[0] for t in screen["types"]] == ["expense", "income", "savings"]
    chips_old = re.findall(r'data-for-type="(\w+)" role="group" aria-label="([^"]*)"\s*(hidden)?', old)
    assert [(c["type"], c["label"], c["hidden"]) for c in screen["cat_rows"]] == \
           [(t, label, bool(h)) for t, label, h in chips_old]
    cat_chips = re.findall(r'class="date-chip tx-cat-chip" data-cat="([^"]*)" aria-pressed="false">(.*?)</button>', old, re.S)
    assert [(k, _read(t)) for k, t in cat_chips] == \
           [(c["key"], _plain(c["text"], c["amount"])) for row in screen["cat_rows"] for c in row["chips"]]
    assert api["all"]["csv_href"] in old.replace("&amp;", "&")
    assert api["projects"][0]["amounts"] == [{"kind": "expense", "word": "יצאו", "value": "₪950"},
                                             {"kind": "income", "word": "נכנסו", "value": "₪100"}]


def test_an_empty_type_is_one_row_and_an_empty_month_is_said(client):
    view = _month()
    view.update(income_sources=[], income_breakdown=[])
    client.state["view"] = view
    assert _api(client)["income"] is None and 'class="empty-row" id="income-breakdown"' in _old(client)
    client.state["view"] = _month(empty=True)
    api = _api(client)
    assert api["empty"] is True and api["charts"] is None
    assert "אין עדיין עסקאות החודש" in _old(client)
    assert all(c["href"] is None for c in api["hero"]["chips"]), "nowhere to lead"


def test_the_charts_get_what_the_old_page_gave_them(client):
    old = _old(client)
    data = re.search(r'<script type="application/json" id="sf-view-data">(.*?)</script>', old, re.S).group(1)
    import json
    assert json.loads(data) == _api(client)["charts"]


# ─── The switch, the calendar, and who may ask ──────────────────────────────

def test_the_switch_decides_which_page_is_served(client, monkeypatch):
    assert 'id="monthView"' not in _old(client)
    monkeypatch.setenv("SF_API_SCREENS", "month")
    assert 'data-view-url="/api/screens/month"' in _old(client)
    page = _old(client, "?year=2026&month=9")
    view_url = html_lib.unescape(re.search(r'data-view-url="([^"]*)"', page).group(1))
    assert view_url in ("/api/screens/month?year=2026&month=9", "/api/screens/month?month=9&year=2026")
    monkeypatch.setenv("SF_API_SCREENS", "months")
    assert 'id="monthView"' not in _old(client), "the comparison page is a screen of its own"


def test_the_fixed_page_says_only_what_the_calendar_says(client, monkeypatch):
    """The month's name, the arrows, "back to the current month" and the date +
    starts from: the same as the old page's, and no family data."""
    monkeypatch.setenv("SF_API_SCREENS", "month")

    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the month")
    monkeypatch.setattr(app_module, "_month_view", boom)
    new = client.get("/month?year=2026&month=9").get_data(as_text=True)
    region = re.search(r'<header class="page-hero">.*?</main>', new, re.S).group(0)
    # The `<template>`s hold fixed words ("₪0" on a category with nothing in it)
    region = re.sub(r"<template.*?</template>", "", region, flags=re.S)
    assert "₪" not in region and "עסקה" not in region
    monkeypatch.delenv("SF_API_SCREENS")
    monkeypatch.setattr(app_module, "_month_view", lambda user, y, m: _month(is_current=False))
    old = client.get("/month?year=2026&month=9").get_data(as_text=True)
    top = lambda page: re.sub(r"\s+", " ", re.search(r'<div class="hero-top">.*?</div>\s*</div>', page, re.S).group(0))
    assert top(new) == top(old)
    for page in (new, old):
        assert 'data-default-month="2026-09"' in page and "<title>SmartFin – ספטמבר 2026</title>" in page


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


def test_nothing_in_the_fixed_page_belongs_to_a_family():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    calendar = ("month_label", "view_url", "'%04d-%02d' % (year, month)",
                "'אין עדיין עסקאות החודש' if is_current else 'לא נרשמו עסקאות ב' ~ month_label")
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
                 "data-soft-reload", 'aria-label="חודש קודם"', 'aria-label="חודש הבא"', "back-to-current",
                 'id="searchOpen"', "_search_screen.html", "projected.js", "month.js"):
        assert hook in _VIEW, hook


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
