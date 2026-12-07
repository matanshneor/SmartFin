"""One project's page that loads its own data: the third screen of the
frontend/backend split (see `test_screen_projects_api.py` for the list).

The page decides a lot in its template: which tiles the hero has (a goal or a
ceiling, "נשאר" or "חריגה"), how wide and how red the bar is, which mark a row
gets (instalments, recurring, "הוזנה ע״י", whose it is, a receipt), which rows
sit under which category. It was checked that `/api/screens/project/<id>`
reaches the same decisions, by reading both pages and comparing what a person
would read, and the `data-*` the edit window opens with. Since the server-built
page was deleted (12.2026), what the API sent then is kept in
`tests/golden/project.json` (`tests/_golden.py`) and checked here instead.
"""
import re
from pathlib import Path

import pytest

from _address import view_url

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter
from tests._golden import golden

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_FAM = "fam-1"
_PID = "11111111-2222-3333-4444-555555555555"
_ME, _OR, _GONE = "u0", "u1", "u9"


def _tx(n, typ, amount, date, cat="אוכל", icon="🍽️", **over):
    base = {"id": f"t{n}", "type": typ, "amount": float(amount), "description": f"עסקה {n}", "date": date,
            "category_id": None, "project_category_id": f"pc-{cat}", "category_name": cat, "category_icon": icon,
            "user_id": _ME, "user_name": "מתן", "workplace": None, "is_recurring": False,
            "recurring_frequency": None, "installments": None, "installment_no": None,
            "recurring_end_date": None, "recurring_parent_id": None, "project_id": _PID,
            "created_by": _ME, "has_receipt": False, "projected": False}
    base.update(over)
    return base


_TXS = [
    _tx(1, "expense", 1200.5, "2026-11-20", description="מלון <b>באתונה</b>", has_receipt=True),
    _tx(2, "expense", 300, "2026-11-18", cat="טיסות", icon="✈️", installments=3, installment_no=2),
    _tx(3, "expense", 80, "2026-11-10", is_recurring=True, recurring_frequency="weekly", user_id=None,
        user_name="משותפת"),
    _tx(4, "income", 5000, "2026-11-05", cat="משכורת", icon="💼", workplace="אינטל", user_id=_OR,
        user_name="אור", created_by=_OR),
    _tx(5, "expense", 45.25, "2026-10-30", description="", recurring_parent_id="t3",
        recurring_frequency="odd", created_by=_GONE),
    _tx(6, "expense", 60, "2026-10-01", cat="אחר", icon="📦", created_by=_OR),
    _tx(7, "savings", 700, "2026-09-12", cat="קרן", icon="🐷", user_id=_OR, user_name="אור"),
]


def _breakdown(txs):
    out = {}
    for typ in ("expense", "income", "savings"):
        cats = {}
        for t in txs:
            if t["type"] == typ:
                c = cats.setdefault(t["category_name"] or "אחר",
                                    {"name": t["category_name"] or "אחר", "icon": t["category_icon"], "total": 0.0})
                c["total"] += t["amount"]
        tot = sum(c["total"] for c in cats.values()) or 1
        items = sorted(cats.values(), key=lambda c: c["total"], reverse=True)
        for c in items:
            c["pct"] = round(c["total"] / tot * 100)
            c["total"] = round(c["total"], 2)
        out[typ] = items
    return out


def _project(txs=None, **over):
    txs = _TXS if txs is None else txs
    p = {"id": _PID, "name": "חופשה <i>ביוון</i>", "description": "שבוע באתונה", "icon": "✈️",
         "is_personal": False, "owner_id": None, "created_by": _ME,
         "track_expense": True, "track_income": True, "track_savings": True, "archived": False,
         "budget_target": 2000.0, "transactions": [dict(t) for t in txs]}
    p.update(over)
    totals = {k: round(sum(t["amount"] for t in p["transactions"] if t["type"] == k), 2)
              for k in ("expense", "income", "savings")}
    p.update(spent=totals["expense"], income=totals["income"], savings=totals["savings"],
             breakdown=_breakdown(p["transactions"]))
    p["remaining"] = round(p["budget_target"] - p["spent"], 2) if p["budget_target"] is not None else None
    return p


@pytest.fixture
def client(monkeypatch):
    from datetime import date, datetime
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(2026, 11, 28, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: date(2026, 11, 28))
    state = {"project": _project(), "settings": dict(db.DEFAULT_FAMILY_SETTINGS, pinned_projects={_ME: _PID})}
    monkeypatch.setattr(app_module, "family_settings", lambda: state["settings"])
    monkeypatch.setattr(app_module.db, "get_project_detail",
                        lambda pid, fid, uid: (dict(state["project"]) if state["project"] and pid == _PID else None))
    monkeypatch.setattr(app_module.db, "get_family_members",
                        lambda fid: [{"id": _ME, "name": "מתן"}, {"id": _OR, "name": "אור"}])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    c.state = state
    c.case_id = "default"
    return c


def _api(client):
    r = client.get(f"/api/screens/project/{_PID}")
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _as_proven(client, *parts):
    """The API's payload, checked part by part against what it sent when the
    page built on the server was still there and read the same."""
    api = _api(client)
    want = golden("project", client.case_id, api, parts)
    for part in parts:
        assert api[part] == want[part], part
    return api


# ─── The hero ───────────────────────────────────────────────────────────────

_KINDS = {
    "expense-under-budget": dict(track_savings=False, budget_target=9000.0),
    "expense-over-budget": dict(track_savings=False),
    "expense-only-no-target": dict(track_income=False, track_savings=False, budget_target=None),
    "savings-goal-missing": dict(track_expense=False, track_income=False, budget_target=1000.0),
    "savings-goal-passed": dict(track_expense=False, track_income=False, budget_target=500.0),
    "everything-no-target": dict(budget_target=None),
    "personal": dict(is_personal=True, owner_id=_ME, icon=None, description=None),
    "nothing-yet": dict(budget_target=None, txs=[]),
}


@pytest.fixture(params=list(_KINDS), ids=list(_KINDS))
def kind(request, client):
    over = dict(_KINDS[request.param])
    client.state["project"] = _project(over.pop("txs", None), **over)
    client.case_id = request.param
    return client


def test_the_hero_reads_as_on_the_old_page(kind):
    """The heading, the "אישי" badge, the subtitle and the edit link."""
    hero = _as_proven(kind, "hero")["hero"]
    assert hero["edit_href"] == f"/projects/{_PID}/edit"


def test_the_tiles_are_the_same_tiles_in_the_same_columns(kind):
    """How many columns, and per tile its label, value, colour and count-up."""
    _as_proven(kind, "hero")


def test_the_net_row_and_the_bar_match(kind):
    hero = _as_proven(kind, "hero")["hero"]
    if hero["bar"] is not None:
        assert 0 <= hero["bar"]["width"] <= 100


def test_the_pin_follows_the_family_settings_and_leaves_a_finished_project(client):
    assert _api(client)["hero"]["pin"] == {"pinned": True}
    assert "pin.dataset.pinned = hero.pin.pinned ? 'true' : 'false';" in _JS
    client.state["settings"] = dict(db.DEFAULT_FAMILY_SETTINGS)
    assert _api(client)["hero"]["pin"] == {"pinned": False}
    client.state["project"] = _project(archived=True)
    assert _api(client)["hero"]["pin"] is None
    assert "pin.hidden = !hero.pin;" in _JS and "delete pin.dataset.pinProject;" in _JS


# ─── The rows ───────────────────────────────────────────────────────────────

def test_every_transaction_row_reads_and_opens_as_on_the_old_page(client):
    """Every row: what it reads, its marks, whose it is, its receipt, and the
    `data-*` the edit window opens with; the first five shown, the rest behind
    "show all"."""
    new = _as_proven(client, "transactions")["transactions"]
    assert len(new) == len(_TXS)
    assert "return txRow(r, i >= shown);" in _JS and "const FIRST_SHOWN = 5;" in _JS


def test_the_rows_under_each_category_are_the_old_ones(client):
    """Per chart card: its title, total, and each category with its colour,
    percent, amount and rows."""
    _as_proven(client, "charts")


def test_the_marks_a_row_can_carry(client):
    rows = {r["data"]["id"]: r for r in _api(client)["transactions"]}
    in_cats = {r["data"]["id"]: r for c in _api(client)["charts"] for i in c["items"] for r in i["rows"]}
    assert in_cats["t2"]["installment"] == "תשלום 2 מתוך 3"
    assert in_cats["t3"]["recurring"] == "כל שבוע"
    assert in_cats["t5"]["recurring"] == "חודשי", "an unknown frequency reads as monthly"
    assert in_cats["t4"]["text"] == "עסקה 4 · אינטל"
    assert rows["t1"]["amount"] == "-₪1,200.50" and in_cats["t1"]["amount"] == "₪1,200.50"
    assert rows["t4"]["amount"] == "+₪5,000" and rows["t7"]["amount"] == "₪700"
    assert rows["t3"]["owner"] == {"color": "shared", "name": "משותפת"}
    assert rows["t7"]["owner"] is None, "savings aren't attributed by default"
    assert all(r["entered_by"] is None for r in rows.values()), "only in a personal project"


def test_in_a_personal_project_others_rows_say_who_entered_them(client):
    client.state["project"] = _project(is_personal=True, owner_id=_ME)
    rows = {r["data"]["id"]: r for r in _api(client)["transactions"]}
    assert rows["t4"]["entered_by"] == "הוזנה ע״י אור"
    assert rows["t5"]["entered_by"] == "הוזנה ע״י בן משפחה לשעבר"
    assert rows["t1"]["entered_by"] is None
    client.case_id = "personal-rows"
    _as_proven(client, "transactions", "charts")


def test_whose_disappears_in_a_family_of_one(client, monkeypatch):
    monkeypatch.setattr(app_module.db, "get_family_members", lambda fid: [{"id": _ME, "name": "מתן"}])
    api = _api(client)
    assert all(r["owner"] is None for r in api["transactions"])
    assert all(r["owner"] is None for c in api["charts"] for i in c["items"] for r in i["rows"])


# ─── The banners, the empty project, the bottom card ────────────────────────

def test_a_quiet_project_asks_if_it_is_finished(client):
    client.state["project"] = _project([_tx(1, "expense", 10, "2026-08-20")])
    text = _api(client)["quiet_since"]
    assert text == "לא נוספו כאן עסקאות מאז אוגוסט. לסמן שהפרויקט הסתיים?"
    assert "slot(banner, 'text').textContent = view.quiet_since;" in _JS
    client.state["project"] = _project([_tx(1, "expense", 10, "2025-08-20")])
    assert "אוגוסט 2025" in _api(client)["quiet_since"]


def test_an_active_project_is_not_quiet_and_a_finished_one_says_so(client):
    assert _api(client)["quiet_since"] is None
    client.state["project"] = _project([_tx(1, "expense", 10, "2026-01-01")], archived=True)
    api = _api(client)
    assert api["archived"] is True and api["quiet_since"] is None
    assert "archived.hidden = !view.archived;" in _JS and "finish.hidden = view.archived;" in _JS


def test_an_empty_project_invites_the_first_transaction(client):
    client.state["project"] = _project([], budget_target=None)
    client.case_id = "empty"
    api = _as_proven(client, "empty_sub")
    assert api["transactions"] == [] and api["charts"] == []
    assert api["count_title"] == "כל העסקאות (0)"
    assert "עדיין אין עסקאות" in _VIEW
    assert "byId('projectTxEmptySub').textContent = view.empty_sub;" in _JS


def test_the_show_all_button_counts_as_the_old_one(client):
    api = _as_proven(client, "show_all")
    assert "more.dataset.more = view.show_all;" in _JS
    assert api["count_title"] == f"כל העסקאות ({len(_TXS)})"


# ─── A project that isn't there, and who may ask ────────────────

def test_a_missing_project_sends_back_to_the_list_with_its_notice(client):
    client.state["project"] = None
    r = client.get(f"/api/screens/project/{_PID}")
    assert r.status_code == 404 and r.get_json()["redirect"] == "/projects"
    assert r.get_json()["error"] == "הפרויקט הזה כבר לא קיים"
    # Carried by the page (`sfToastAfterReload`), not left in the session: a
    # request running alongside could write the cookie back without it
    with client.session_transaction() as sess:
        assert "sf_notice" not in sess
    # The page itself is the same fixed page: its script reads the 404 and goes
    page = client.get(f"/projects/{_PID}")
    assert page.status_code == 200 and 'data-view-url=""' in page.get_data(as_text=True)
    assert view_url(f"/projects/{_PID}") == f"/api/screens/project/{_PID}"     # `js/address.js`


def test_the_fixed_page_fetches_no_project(client, monkeypatch):

    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the project")
    monkeypatch.setattr(app_module, "_project_detail_view", boom)
    page = client.get(f"/projects/{_PID}").get_data(as_text=True)
    region = re.search(r'<header class="page-hero">.*?</main>', page, re.S).group(0)
    assert "₪" not in region and "יוון" not in region and "עסקה" not in region
    assert "<title>SmartFin+&lrm; – פרויקט</title>" in page


def test_the_api_refuses_whoever_is_not_signed_in():
    limiter.reset()
    assert app.test_client().get(f"/api/screens/project/{_PID}").status_code == 401


def test_a_failed_query_is_a_failure_and_not_an_empty_project(client, monkeypatch):
    registered = next(c for c in app.error_handler_spec[None][None] if c.__name__ == "DataUnavailable")

    def down(*a, **k):
        raise registered("down")
    monkeypatch.setattr(app_module.db, "get_project_detail", down)
    r = client.get(f"/api/screens/project/{_PID}")
    assert r.status_code == 503 and "transactions" not in r.get_json()


# ─── The fixed page and its script ──────────────────────────────────────────

_VIEW = (_ROOT / "frontend/templates/project_detail_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/project-detail.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_project():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon|empty_illus)\(|\s*view_url\s*$", expr), \
            f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock"), f"logic inside the fixed page: {tag}{rest}"


def test_what_the_other_scripts_hold_on_to_is_in_the_fixed_page():
    """`core.js` (pin, finish, "not now"), `transactions.js` (+, editing a row),
    the show-all button and the styles all find the page by these."""
    for hook in ('id="sfPageProject"', 'id="projectTxList"', 'id="showAllProjectTx"', 'class="project-net"',
                 'class="hero-totals"', 'class="balance-bar-track"', 'class="project-archived-banner"',
                 'class="project-quiet-banner"', "data-quiet-later", "project-pin-btn", 'class="cat-tx-row"',
                 'class="legend-item-wrap"', 'class="doughnut-wrap"', "cat-tx-list-standalone", "data-less=",
                 "project-finish", "data-soft-reload"):
        assert hook in _VIEW, f"{hook} is missing from the page that loads its own data"
    for attr in ("dataset.archiveProject", "dataset.pinProject", "dataset.projectQuiet", "dataset.projectId",
                 "dataset.more", "receipt.dataset.href"):
        assert attr in _JS, attr


def test_the_script_writes_text_and_never_html_from_the_api():
    code = re.sub(r"/\*.*?\*/", "", _JS, flags=re.S)
    assert "innerHTML" not in code and "insertAdjacentHTML" not in code


def test_after_a_save_the_page_asks_its_api_and_redraws_its_charts():
    assert "window.sfViews[VIEW] = function" in _JS
    assert "Chart.getChart(ctx)" in _JS and "before.destroy()" in _JS, "a redraw must not leak the old charts"
    assert "new CustomEvent('sf:view-entered', { detail: { root: holder } })" in _JS
    assert "r.status === 404" in _JS and "window.location.replace(d.redirect" in _JS
    assert _JS.index("window.sfToastAfterReload(d.error)") < _JS.index("window.location.replace(d.redirect")


def test_not_now_is_honoured_on_a_banner_built_after_the_page_opened():
    core = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
    quiet = core[core.index("const KEY = 'sf_quiet_later';"):]
    assert "window.addEventListener('sf:view-entered', applyQuiet);" in quiet[:2000]


def test_without_the_chart_library_the_built_cards_say_so():
    setup = (_ROOT / "frontend/static/js/chart-setup.js").read_text(encoding="utf-8")
    assert "unavailable: unavailable" in setup
    assert "forEach(window.sfCharts.unavailable)" in _JS


def test_hidden_holds_for_the_pieces_in_the_hero():
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    rule = css[css.index(".page-hero .stats-nav-btn[hidden]"):][:200]
    assert ".project-net[hidden]" in rule and ".hero-totals[hidden]" in rule and "display: none !important" in rule


def test_a_categorys_sum_is_in_whole_shekels(client):
    """As on the month's page (Matan, 7.12): "אוכל ₪680.50" beside "₪3,760". The
    transactions under it keep their exact amount."""
    charts = _api(client)["charts"]
    amounts = [item["amount"] for chart in charts for item in chart["items"]]
    assert amounts and all(re.fullmatch(r"₪[\d,]+", a) for a in amounts), amounts
    assert any("." in row["amount"] for chart in charts for item in chart["items"] for row in item["rows"])
