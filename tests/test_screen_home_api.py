"""The home page that loads its own data: the fifth screen of the
frontend/backend split (see `test_screen_projects_api.py` for the mechanism).

The home page decides more than any other in its template: the balance or "what
went out" (a month with no income isn't a deficit), red or not by the number
shown, the split bar, the month recap's lines, the pinned project's sentence,
the marks on a recent transaction. It was checked that `/api/screens/home`
reaches the same decisions, by giving both pages the same gathered data
(`_home_view`) and comparing what a person would read. Since the server-built
page was deleted (12.2026), what the API sent then is kept in
`tests/golden/home.json` (`tests/_golden.py`) and checked here instead.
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
_FAM, _ME, _OR = "fam-1", "u0", "u1"


def _tx(n, typ, amount, date, **over):
    base = {"id": f"t{n}", "type": typ, "amount": float(amount), "date": date, "description": f"עסקה {n}",
            "category_id": "c1", "project_category_id": None, "category_name": "סופר", "category_icon": "🛒",
            "user_id": _ME, "user_name": "מתן", "workplace": None, "is_recurring": False,
            "recurring_frequency": None, "recurring_end_date": None, "recurring_parent_id": None,
            "project_id": None, "installments": None, "installment_no": None, "has_receipt": False}
    base.update(over)
    return base


_TXS = [
    _tx(1, "expense", 86.5, "2026-11-11", description="רמי <b>לוי</b>", has_receipt=True),
    _tx(2, "income", 12000, "2026-11-10", category_name="משכורת", category_icon="💼", workplace="אינטל",
        user_id=_OR, user_name="אור"),
    _tx(3, "expense", 300, "2026-11-04", description="", installments=12, installment_no=3, user_id=None,
        user_name="משותפת"),
    _tx(4, "savings", 1000, "2026-10-20", is_recurring=True, recurring_frequency="monthly_1"),
]


def _days():
    out = []
    for i, label in enumerate(["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"]):
        out.append({"day": 8 + i, "month": 11, "label": label, "today": i == 3, "future": i > 3,
                    "selected": i == 3, "total": 120.0 if i == 1 else 0.0,
                    "transactions": [{"id": "w1", "amount": 120.0, "date": "2026-11-09", "icon": "🛒",
                                      "name": "סופר", "description": "שוק", "category_id": "c1",
                                      "user_id": _ME, "user_name": "מתן", "is_recurring": False}] if i == 1 else [],
                    "recurring": []})
    return out


_WEEK = {"offset": 0, "days": _days(), "total": 120.0, "recurring_total": 0, "recurring_label": None,
         "last_week": 340.0, "has_older": True, "max": 120.0, "diff": None}


def _view(**over):
    v = dict(
        summary={"income": 12000.0, "expense": 2386.5, "savings": 1000.0, "remaining": 8613.5, "balance": 9613.5},
        transactions=[dict(t) for t in _TXS], week=dict(_WEEK), member_colors={_ME: 0, _OR: 1},
        month_label="נובמבר 2026", month=11, is_new_family=False, welcome_invite=None, alerts=[],
        recap=None, year_recap_year=None, hebrew_months=app_module._HEBREW_MONTHS,
        pinned_project=None, upcoming=None,
        home_members=[{"id": _ME, "name": "מתן", "color": 0}, {"id": _OR, "name": "אור", "color": 1}])
    v.update(over)
    return v


@pytest.fixture
def client(monkeypatch):
    from datetime import date, datetime
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(2026, 11, 11, 12, 0))
    monkeypatch.setattr(app_module.clock, "today", lambda: date(2026, 11, 11))
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_family_members",
                        lambda fid: [{"id": _ME, "name": "מתן"}, {"id": _OR, "name": "אור"}])
    state = {"view": _view()}
    monkeypatch.setattr(app_module, "_home_view", lambda user: state["view"])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    c.state = state
    return c


def _api(client, url="/api/screens/home"):
    r = client.get(url)
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _as_proven(client, case, *parts):
    """The API's payload, checked part by part against what it sent when the
    page built on the server was still there and read the same."""
    api = _api(client)
    want = golden("home", case, api, parts)
    for part in parts:
        assert api[part] == want[part], part
    return api


# ─── The hero ───────────────────────────────────────────────────────────────

_SUMMARIES = {
    "surplus": {"income": 12000.0, "expense": 2386.5, "savings": 1000.0, "remaining": 8613.5},
    "deficit": {"income": 1000.0, "expense": 1300.0, "savings": 0.0, "remaining": -300.0},
    "deficit-of-agorot-is-not-red": {"income": 1000.0, "expense": 1000.4, "savings": 0.0, "remaining": -0.4},
    "no-income-yet": {"income": 0.0, "expense": 120.0, "savings": 50.0, "remaining": -170.0},
    "over-90-percent": {"income": 1000.0, "expense": 950.0, "savings": 100.0, "remaining": -50.0},
    "saved-more-than-left": {"income": 1000.0, "expense": 700.0, "savings": 500.0, "remaining": -200.0},
}


@pytest.mark.parametrize("name", list(_SUMMARIES), ids=list(_SUMMARIES))
def test_the_balance_reads_as_on_the_old_page(client, name):
    """The label, the amount and its colour, the line under it, the split bar
    and its legend."""
    client.state["view"] = _view(summary=dict(_SUMMARIES[name], balance=0))
    _as_proven(client, "balance-" + name, "balance")


def test_the_month_and_the_three_cards(client):
    _as_proven(client, "default", "month_label", "cards")
    assert "byId('homeMonth').textContent = view.month_label;" in _JS


def test_a_new_family_gets_the_invitation_and_nothing_else(client):
    client.state["view"] = _view(is_new_family=True, transactions=[], week=None)
    api = _api(client)
    assert api["new_family"] and api["balance"] is None and api["cards"] is None and api["recent"] is None
    assert "hero-start" in _VIEW and "cards.hidden = !view.cards;" in _JS


# ─── The recent transactions ────────────────────────────────────────────────

def test_every_recent_row_reads_and_opens_as_on_the_old_page(client):
    """Each row: the `data-*` the edit window opens with, what a screen reader
    says, what it reads, its icon's colour, whose it is, its receipt."""
    new = _as_proven(client, "default", "recent")["recent"]
    assert len(new) == len(_TXS)


def test_the_marks_on_a_recent_row(client):
    rows = {r["data"]["id"]: r for r in _api(client)["recent"]}
    assert rows["t1"]["meta"] == "היום · רמי <b>לוי</b>" and rows["t1"]["amount"] == "-₪86.50"
    assert rows["t2"]["meta"] == "אתמול · אינטל" and rows["t2"]["amount"] == "+₪12,000"
    assert rows["t3"]["meta"].endswith(" · תשלום 3 מתוך 12")
    assert rows["t3"]["owner"] == {"color": "shared", "name": "משותפת"}
    assert rows["t4"]["owner"] is None, "savings aren't attributed by default"


def test_no_transaction_this_month_is_said_plainly(client):
    client.state["view"] = _view(transactions=[])
    assert _api(client)["recent"] == [] and "אין עסקאות עדיין החודש" in _VIEW


# ─── The announcements, the alerts, the pinned project ──────────────────────

_RECAP = {"year": 2026, "month": 10, "income": 15000.4, "expense": 9000.5, "savings": 2000.0,
          "diff": -350.25, "top": {"icon": "🛒", "name": "סופר <i>שלי</i>", "total": 2300.0}}


@pytest.mark.parametrize("recap", [_RECAP, dict(_RECAP, diff=120.0, top=None), dict(_RECAP, month=1, diff=5.0),
                                   dict(_RECAP, diff=None)], ids=["less", "more-no-top", "january", "no-diff"])
def test_the_month_recap_reads_as_on_the_old_page(client, recap, request):
    """Its key, its title, the three amounts, "הוצאתם … פחות/יותר", the top
    category, and the button to the month's full summary (Matan, 1.12)."""
    client.state["view"] = _view(recap=recap)
    r = _as_proven(client, "recap-" + request.node.callspec.id, "recap")["recap"]
    assert r["month"] == f'{recap["year"]}-{recap["month"]}'


def test_the_year_card_and_the_alerts_keep_their_keys(client):
    alerts = [{"severity": "danger", "target": "cat-c1", "text": "סופר: ₪350 מעל התקציב"},
              {"severity": "warning", "target": None, "text": "כמעט במסגרת"}]
    client.state["view"] = _view(year_recap_year=2026, alerts=alerts)
    api = _as_proven(client, "year-and-alerts", "year", "alerts")
    assert [(a["severity"], a["text"]) for a in api["alerts"]] == [(a["severity"], a["text"]) for a in alerts]


def _pinned(**over):
    p = {"id": "p1", "name": "חופשה <i>ביוון</i>", "icon": "✈️", "budget_target": 12000.0, "spent": 4200.5,
         "saved": 0.0, "track_expense": True, "track_income": True, "track_savings": False}
    p.update(over)
    return p


_PINNED = {
    "under": _pinned(),
    "over": _pinned(spent=13000.0),
    "savings-goal": _pinned(track_expense=False, track_income=False, track_savings=True, saved=5000.0, icon=None),
    "savings-no-goal": _pinned(track_expense=False, track_income=False, track_savings=True, saved=900.0,
                               budget_target=None),
    "spent-no-target": _pinned(budget_target=None),
    "nothing-yet": _pinned(budget_target=None, spent=0.0),
}


@pytest.mark.parametrize("name", list(_PINNED), ids=list(_PINNED))
def test_the_pinned_project_reads_as_on_the_old_page(client, name):
    """Its icon and name, the sentence ("יצאו …", "נחסכו …", "… מעל התקציב"),
    the link, the + and its label, and the bar."""
    client.state["view"] = _view(pinned_project=_PINNED[name])
    p = _as_proven(client, "pinned-" + name, "pinned")["pinned"]
    assert p["id"] == "p1"


def test_the_week_card_is_the_same_html(client):
    _as_proven(client, "default", "week_html")
    assert 'class="chart-card week-card"' in _api(client)["week_html"]
    client.state["view"] = _view(week=dict(_WEEK, total=0, last_week=0, has_older=False))
    assert _api(client)["week_html"] is None


def test_what_is_due_this_week(client):
    upcoming = {"parts": [
        {"title": "הכנסות", "kind": "income", "total": 12000.4, "items": [
            {"id": "r1", "day": "מחר", "icon": "💼", "name": "משכורת <b>אור</b>", "amount": 12000.4, "soon": True}]},
        {"title": "הוצאות", "kind": "expense", "total": 89.9, "items": [
            {"id": "r2", "day": "שישי", "icon": "📺", "name": "נטפליקס", "amount": 49.9, "soon": False},
            {"id": "r3", "day": "שבת", "icon": "📱", "name": "סלולר", "amount": 40.0, "soon": False}]}]}
    client.state["view"] = _view(upcoming=upcoming)
    parts = _as_proven(client, "upcoming", "upcoming")["upcoming"]
    assert [p["title"] for p in parts] == ["הכנסות", "הוצאות"]
    assert [i["soon"] for p in parts for i in p["items"]] == [True, False, False]


# ─── Once a page: what's new, a member who joined, the welcome invite ───────

def test_the_home_info_is_what_the_old_page_carried(client):
    _as_proven(client, "default", "info")
    assert "const info = byId('sfHomeInfo');" in _JS


def test_the_welcome_invite_travels_with_the_page(client, monkeypatch):
    client.state["view"] = _view(welcome_invite={"code": "K7M2QX", "family_name": "שניאור"})
    assert _api(client)["welcome"] == {"code": "K7M2QX", "family_name": "שניאור"}
    assert "sheet.dataset.code = view.welcome.code;" in _JS
    assert "sheet.dataset.family = view.welcome.family_name;" in _JS
    # The page is one file; it asks with its address's `?welcome=1` (`js/address.js`)
    assert client.get("/?welcome=1").get_data(as_text=True) == client.get("/").get_data(as_text=True)
    assert view_url("/?welcome=1") == "/api/screens/home?welcome=1"
    assert view_url("/") == "/api/screens/home"


# ─── Who gets which page, and who may ask ───────────────────────────────────

def test_the_fixed_page_fetches_nothing(client, monkeypatch):

    def boom(*a, **k):
        raise AssertionError("the fixed page gathered the home page")
    monkeypatch.setattr(app_module, "_home_view", boom)
    page = client.get("/").get_data(as_text=True)
    assert 'id="homeView"' in page
    region = re.search(r'<header class="page-hero">.*?</main>', page, re.S).group(0)
    assert "₪" not in region and "נובמבר" not in region and "סופר" not in region


def test_a_guest_and_a_user_without_a_family_keep_their_pages(client):
    limiter.reset()
    guest = app.test_client().get("/?intro=1").get_data(as_text=True)
    assert 'id="homeView"' not in guest
    with client.session_transaction() as sess:
        sess["family_id"] = None
    page = client.get("/").get_data(as_text=True)
    assert 'id="homeView"' not in page and "hero-start" in page
    r = client.get("/api/screens/home")
    assert r.status_code == 409 and r.get_json()["redirect"] == "/"


def test_onboarding_not_finished_is_a_redirect(client):
    """The page is the same fixed page; the API says where to go, and the
    script goes there."""
    client.state["view"] = {"redirect": "/onboarding"}
    r = client.get("/api/screens/home")
    assert r.status_code == 409 and r.get_json()["redirect"] == "/onboarding"
    assert "if (r.status === 409) {" in _JS and "window.location.replace(d.redirect || '/');" in _JS


def test_the_api_refuses_whoever_is_not_signed_in():
    limiter.reset()
    assert app.test_client().get("/api/screens/home").status_code == 401


def test_a_failed_query_is_a_failure_and_not_an_empty_home(client, monkeypatch):
    registered = next(c for c in app.error_handler_spec[None][None] if c.__name__ == "DataUnavailable")

    def down(user):
        raise registered("down")
    monkeypatch.setattr(app_module, "_home_view", down)
    r = client.get("/api/screens/home")
    assert r.status_code == 503 and "recent" not in r.get_json()


# ─── The fixed page and its scripts ─────────────────────────────────────────

_VIEW = (_ROOT / "frontend/templates/index_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/home.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_family():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon|empty_illus)\(|\s*view_url\s*$", expr), \
            f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock", "include"), f"logic inside the fixed page: {tag}{rest}"


def test_what_the_other_scripts_hold_on_to_is_in_the_fixed_page():
    for hook in ('id="searchOpen"', 'id="memberJoined"', 'id="sfHomeInfo"', 'class="summary-cards"',
                 'class="hero-start-btn is-primary" data-add-type="expense"', 'class="alert-wrap recap-wrap"',
                 'class="alert-wrap year-card-wrap"', 'class="alerts-section"', 'class="alert-dismiss',
                 'class="pinned-project"', 'upcoming-card"', 'class="transaction-item"',
                 'id="welcomeInvite"', 'id="welcomeCode"', "data-soft-reload", '_search_screen.html',
                 '_year_recap.html', "whats-new.js", "welcome-invite.js"):
        assert hook in _VIEW, f"{hook} is missing from the page that loads its own data"
    for attr in ("dataset.alertKey", "dataset.yearRecap", "dataset.addToProject", "dataset.countup",
                 "dataset.prefix", "receipt.dataset.href"):
        assert attr in _JS, attr


def test_the_one_html_is_the_week_card_from_the_server():
    code = re.sub(r"/\*.*?\*/", "", _JS, flags=re.S)
    assert code.count("innerHTML") == 1 and "tpl.innerHTML = html.trim();" in code
    assert "insertAdjacentHTML" not in code


def test_the_page_refreshes_in_place_and_fills_a_swapped_in_copy_once():
    assert "window.sfViews[VIEW] = function" in _JS
    assert "window.addEventListener('sf:refreshed', function () { load(false); });" in _JS
    guard = _JS[_JS.index("function load(opening)"):_JS.index("// After a save")]
    assert "holder.dataset.filled" in guard
    assert "new CustomEvent('sf:view-entered', { detail: { root: holder } })" in _JS


def test_what_used_to_run_as_the_page_loaded_runs_when_the_data_arrives():
    """"What's new", "a member joined" and the welcome invite read the page as
    their scripts load; here the page is empty then. They are functions now,
    called by `home.js` once the data is in, and once a document."""
    whats_new = (_ROOT / "frontend/static/js/whats-new.js").read_text(encoding="utf-8")
    assert "window.sfWhatsNew = run;" in whats_new and "!page.dataset.pending" in whats_new
    welcome = (_ROOT / "frontend/static/js/welcome-invite.js").read_text(encoding="utf-8")
    assert "window.sfWelcomeInvite = function (sheet)" in welcome
    assert "window.sfWhatsNewDone" in _JS and "window.sfWelcomeInvite(sheet)" in _JS
    core = (_ROOT / "frontend/static/js/core.js").read_text(encoding="utf-8")
    dismissed = core.index("window.addEventListener('sf:view-entered', applyDismissed);")
    announce = core.index("window.addEventListener('sf:view-entered', oneAnnouncement);")
    assert dismissed < announce, "the dismissed ones are hidden before one announcement is chosen"


def test_hidden_holds_for_the_two_heroes():
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert ".hero-balance[hidden] { display: none !important; }" in css
