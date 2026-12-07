"""The settings page that loads its own data: a screen of the frontend/backend
split (see `test_screen_project_api.py` for the pattern).

Settings decides a great deal by who is looking: the manager gets "קוד חדש",
removing a member and resetting the whole family; someone alone in the family
is offered joining and not leaving; a category gets its pencil only when it is
custom, and its ✕ only for the manager. And the recurring list is sorted into
parts with headings that appear only when both parts exist. It was checked that
`/api/screens/settings` reaches the same decisions as `settings.html`, by feeding
both the same view and reading what a person would read. Since the server-built
page was deleted (12.2026), what the API sent then is kept in
`tests/golden/settings.json` (`tests/_golden.py`) and checked here instead.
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
_ME, _OR, _NOA = "u0", "u1", "u2"


def _member(mid, name, full, email):
    return {"id": mid, "name": name, "full_name": full, "email": email, "avatar_initial": name[0]}


_MEMBERS = [_member(_ME, "מתן", "מתן <b>שניאור</b>", "matan.s@mail.test"),
            _member(_OR, "אור", "אור לוי", "or@example.com"),
            _member(_NOA, "נועה", "נועה כהן", "noa@example.com")]


def _cat(cid, typ, name, icon, custom=False):
    return {"id": cid, "type": typ, "name": name, "icon": icon, "is_custom": custom}


_CATS = [_cat("c1", "expense", "אוכל", "🍽️"), _cat("c2", "expense", "חוגים <i>", "🎨", True),
         _cat("c3", "expense", "רכב", "🚗", True), _cat("c4", "income", "משכורת", "💼"),
         _cat("c5", "savings", "קרן", "🐷", True)]


def _rec(rid, typ, amount, **over):
    base = {"id": rid, "type": typ, "amount": float(amount), "description": f"קבוע {rid}", "date": "2026-01-10",
            "category_id": "c1", "project_category_id": None, "category_name": "אוכל", "category_icon": "🍽️",
            "user_id": _ME, "user_name": "מתן", "is_recurring": True, "recurring_frequency": "monthly_same",
            "recurring_end_date": None, "recurring_parent_id": None, "project_id": None,
            "installments": None, "installment_no": None, "installment_total": None}
    base.update(over)
    return base


_RECURRING = [
    _rec("r1", "income", 14200, category_name="משכורת", category_icon="💼", description="", user_id=_OR,
         user_name="אור"),
    _rec("r2", "expense", 120.5, recurring_frequency="weekly", user_id=None, user_name="משותפת"),
    _rec("r3", "expense", 600, recurring_frequency="yearly", description="ביטוח <רכב>"),
    _rec("r4", "savings", 500, category_name="קרן", category_icon="🐷", recurring_frequency="bimonthly"),
    _rec("r5", "expense", 450, installments=12, installment_total=5400, recurring_end_date="2026-12-10"),
    _rec("r6", "expense", 99.9, installments=3, installment_total=299.7),
]


def _view(**over):
    v = dict(
        invite_expired=False, invite_expires_in=5, family_tx_count=321,
        categories=[dict(c) for c in _CATS], cat_averages={"c1": 1840.5, "c5": 300},
        members=[dict(m) for m in _MEMBERS],
        family={"id": _FAM, "name": "משפחת <שניאור>", "manager_id": _ME, "invite_code": "AB12CD34"},
        recurring=[dict(r) for r in _RECURRING],
        price_changes={"r1": {"old": 13800, "since": "2026-10-01"}},
        next_charges={"r1": "הבא: 1.12", "r2": "הבא: 2.12", "r3": "הבא: 10.1", "r5": "הבא: 10.12"},
        installment_state={"r5": {"paid": 11, "left": 450.0}, "r6": {"paid": 3, "left": 0}},
        hebrew_months=app_module._HEBREW_MONTHS,
        account={"full_name": "מתן <b>שניאור</b>", "first_name": "מתן", "last_name": "<b>שניאור</b>",
                 "email": "matan.s@mail.test", "pending_email": None, "phone": "054-9876543", "workplace": ""},
        member_colors={_ME: 0, _OR: 1, _NOA: 3}, color_hex=app_module._OWNER_HEX,
    )
    v.update(over)
    return v


@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    state = {"view": _view(), "members": _MEMBERS, "push": "a-key",
             "settings": dict(db.DEFAULT_FAMILY_SETTINGS, limits={"c1": {"amount": 2500.4}},
                              owner_attribution={"expense": True, "income": True, "savings": False})}
    monkeypatch.setattr(app_module, "_settings_view", lambda user: state["view"])
    monkeypatch.setattr(app_module, "family_settings", lambda: state["settings"])
    monkeypatch.setattr(app_module.db, "get_family_members", lambda fid: [dict(m) for m in state["members"]])
    monkeypatch.setattr(app_module.push, "public_key", lambda: state["push"])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
        sess["avatar_initial"] = "מ"
    c.state = state
    c.case_id = "manager"
    return c


def _api(client):
    r = client.get("/api/screens/settings")
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _as_proven(client, *parts):
    """The API's payload, checked part by part against what it sent when the
    page built on the server was still there and read the same (`tests/_golden.py`)."""
    api = _api(client)
    want = golden("settings", client.case_id, api, parts)
    for part in parts:
        assert api[part] == want[part], part
    return api


def _between(page, start, end):
    i = page.index(start)
    return page[i:page.index(end, i)]


# Who is looking, and what the family has
_CASES = {
    "manager": {},
    "member": dict(family={"id": _FAM, "name": "משפחה", "manager_id": _OR, "invite_code": "XY"}),
    "alone": dict(members=[dict(_MEMBERS[0])], member_colors={_ME: 2}, invite_expired=True),
    "no-code-no-recurring": dict(family={"id": _FAM, "manager_id": _ME}, recurring=[], member_colors={}),
    "only-installments": dict(recurring=[dict(r) for r in _RECURRING[4:]], invite_expires_in=None),
    "pending-email": dict(account={"full_name": "מתן", "first_name": "מתן", "last_name": "", "phone": "",
                                   "email": "matan.s@mail.test", "pending_email": "new@example.com",
                                   "workplace": "אינטל"}),
}


@pytest.fixture(params=list(_CASES), ids=list(_CASES))
def case(request, client):
    client.state["view"] = _view(**_CASES[request.param])
    client.case_id = request.param
    if request.param == "alone":
        client.state["members"] = _MEMBERS[:1]
    return client


# ─── The hero and the family ────────────────────────────────────────────────

def test_the_hero_reads_as_on_the_old_page(case):
    """The family's name, the initial, the name and the email at the top."""
    _as_proven(case, "hero")


def test_the_members_read_as_on_the_old_page(case):
    f = _as_proven(case, "family")["family"]
    assert sum(m["me"] for m in f["members"]) == 1


def test_the_invite_code_and_who_may_replace_it(case):
    f = _as_proven(case, "family")["family"]
    if f["invite"] is None:
        return
    assert f["invite"]["rotate"] == f["manager"]


def test_leaving_resetting_and_removing_follow_who_is_looking(case):
    f = _as_proven(case, "family")["family"]
    assert not (f["alone"] and f["removable"])


# ─── Categories ─────────────────────────────────────────────────────────────

def test_every_category_row_is_the_old_one(case):
    api = _as_proven(case, "categories")
    for typ in ("expense", "income", "savings"):
        for c in api["categories"][typ]:
            # Only an expense has a budget
            assert (c["budget"] is None) or typ == "expense"


def test_a_budget_and_an_average_in_words(client):
    food = _api(client)["categories"]["expense"][0]
    assert food["avg"] == "בממוצע ₪1,840.50 בחודש"
    assert food["budget"]["text"] == "תקציב ₪2,500"
    assert food["budget"]["label"] == "תקציב חודשי לאוכל: 2,500 שקלים, שינוי"


def test_a_category_added_later_gets_the_row_this_person_may_use():
    """The rows a new category is cloned from: the same markup as the server's.
    Deleting lives in the category's sheet since 7.12, and anyone but the
    manager isn't offered it there."""
    view = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
    for typ in ("expense", "income", "savings"):
        tpl = _between(view, f'<template id="newCategoryRow-{typ}">', "</template>")
        assert "delete-cat-btn" not in tpl and "edit-cat-btn" in tpl and 'data-custom="true"' in tpl
        assert ("cat-budget-link" in tpl) == (typ == "expense")
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "if (!manager) byId('catSheet').dataset.noDelete = '1';" in js
    assert "catSheetDel.hidden = !row || catSheet.dataset.noDelete === '1';" in js


# ─── Recurring transactions ─────────────────────────────────────────────────

def test_the_recurring_list_reads_as_on_the_old_page(case):
    rec = _as_proven(case, "recurring")["recurring"]
    if rec is None:
        assert "אין עסקאות קבועות או תשלומים עדיין" in _VIEW


def test_the_monthly_sums_and_the_installment_lines(client):
    rec = _api(client)["recurring"]
    assert rec["summary"] == [
        {"label": "נכנס כל חודש", "type": "income", "value": "₪14,200"},
        {"label": "יוצא כל חודש", "type": "expense", "value": "₪1,122"},
        {"label": "נחסך כל חודש", "type": "savings", "value": "₪250"}]
    # Beside each heading, what that list alone comes to (7.12): the installments
    # are their own list, so "הוצאות" here is less than the box the app still shows
    heads = [((s["part"] or {}).get("title"), s["title"], s["sum"]) for s in rec["sections"]]
    assert heads == [("עסקאות קבועות", "הכנסות", "₪14,200 בחודש"), (None, "הוצאות", "₪572 בחודש"),
                     (None, "חיסכון", "₪250 בחודש"), ("עסקאות בתשלומים", None, "₪550 בחודש")]
    rows = {r["data"]["id"]: r for s in rec["sections"] for r in s["rows"]}
    assert rows["r5"]["installment"] == {"tag": "שולמו 11 מתוך 12", "until": " · עד דצמבר 2026"}
    assert rows["r5"]["left"] == "נשארו ₪450" and rows["r6"]["left"] is None
    assert rows["r1"]["change"] == "₪13,800 ← ₪14,200 מאוקטובר"
    assert rows["r2"]["next"] == "הבא: 2.12 · כל שבוע"
    assert rows["r2"]["owner"] == {"color": "shared", "name": "משותפת"}


# ─── Switches, notifications, my account, my colour ─────────────────────────

def test_the_attribution_switches_and_the_notifications_group(case):
    api = _as_proven(case, "attribution", "push")
    assert api["push"] is True
    case.state["push"] = None
    assert _api(case)["push"] is False


def test_my_account_starts_with_the_old_values(case):
    _as_proven(case, "account")


def test_the_colour_sheet_is_the_old_one(case):
    color = _as_proven(case, "color")["color"]
    if color is not None:
        assert sum(o["current"] for o in color["options"]) == 1


# ─── Who may ask ────────────────────────────────────────────

def test_the_fixed_page_fetches_nothing_of_the_family(client, monkeypatch):
    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the settings")
    monkeypatch.setattr(app_module, "_settings_view", boom)
    page = client.get("/settings").get_data(as_text=True)
    assert 'data-view-url=""' in page and view_url("/settings") == "/api/screens/settings"
    region = re.search(r'<header class="page-hero">.*?</main>', page, re.S).group(0)
    for private in ("שניאור", "matan.s@mail.test", "AB12CD34", "14,200", "חוגים", "054-9876543"):
        assert private not in region, private


def test_the_api_refuses_whoever_is_not_signed_in():
    limiter.reset()
    assert app.test_client().get("/api/screens/settings").status_code == 401


def test_a_failed_query_is_a_failure_and_not_an_empty_page(client, monkeypatch):
    registered = next(c for c in app.error_handler_spec[None][None] if c.__name__ == "DataUnavailable")

    def down(user):
        raise registered("down")
    monkeypatch.setattr(app_module, "_settings_view", down)
    r = client.get("/api/screens/settings")
    assert r.status_code == 503 and "categories" not in r.get_json()


# ─── The fixed page and its script ──────────────────────────────────────────

_VIEW = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_family():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon|empty_illus)\(|\s*view_url\s*$", expr), f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock"), f"logic inside the fixed page: {tag}{rest}"


def test_every_id_the_script_binds_to_is_in_the_page():
    head = _JS[:_JS.index("/* ═══ The page that loads its own data")]
    for i in sorted(set(re.findall(r"getElementById\('([A-Za-z-]+)'\)", head))):
        if i in ("accountPhoneDisplay", "settingsView"):     # gone from the page, checked for; and the view itself
            continue
        assert f'id="{i}"' in _VIEW, f"#{i} is missing from the page that loads its own data"


def test_the_script_starts_only_once_the_page_is_filled():
    """It binds to the elements as it starts, and the save buttons measure change
    from the values they find: started on an empty page, nothing would work."""
    assert _JS.startswith("/* The settings page.")
    assert "\nfunction sfStartSettings() {\n" in _JS
    # Started in one place only: by the loader, after it filled the page
    assert _JS.count("sfStartSettings();") == 1
    loader = _JS[_JS.index("const holder = document.getElementById('settingsView');"):]
    assert loader.index("fill(view);") < loader.index("sfStartSettings();")
    assert "el.defaultValue = value" in loader and "box.checked = box.defaultChecked" in loader


def test_entering_from_another_tab_announces_a_refresh_and_opening_an_entrance():
    loader = _JS[_JS.index("const holder = document.getElementById('settingsView');"):]
    assert "const opening = document.readyState === 'loading';" in loader
    assert "new CustomEvent('sf:view-entered', { detail: { root: holder } })" in loader
    assert "new CustomEvent('sf:refreshed')" in loader


def test_the_page_does_not_redraw_itself_over_forms_being_edited():
    assert "sfViews" not in _JS and "data-soft-reload" not in _VIEW


def test_the_script_writes_text_and_never_html_from_the_api():
    loader = _JS[_JS.index("/* ═══ The page that loads its own data"):]
    code = re.sub(r"/\*.*?\*/", "", loader, flags=re.S)
    assert "innerHTML" not in code and "insertAdjacentHTML" not in code


def test_the_footer_stays_at_the_bottom_through_the_views_boxes():
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert "body.settings-page #settingsView, body.settings-page #settingsBody { flex: 1 0 auto;" in css
