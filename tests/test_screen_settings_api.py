"""The settings page that loads its own data: a screen of the frontend/backend
split (see `test_screen_project_api.py` for the pattern).

Settings decides a great deal by who is looking: the manager gets "קוד חדש",
removing a member and resetting the whole family; someone alone in the family
is offered joining and not leaving; a category gets its pencil only when it is
custom, and its ✕ only for the manager. And the recurring list is sorted into
parts with headings that appear only when both parts exist. Here it is checked
that `/api/screens/settings` reaches the same decisions as `settings.html`, by
feeding both the same view and reading what a person would read.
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
    monkeypatch.delenv("SF_API_SCREENS", raising=False)
    monkeypatch.delenv("SF_API_SCREENS_PREVIEW", raising=False)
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
    return c


def _api(client):
    r = client.get("/api/screens/settings")
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _old(client):
    r = client.get("/settings")
    assert r.status_code == 200
    return r.get_data(as_text=True)


def _read(fragment: str) -> str:
    """What a person reads in a piece of HTML: no tags, no spacing."""
    return re.sub(r"\s+", "", html_lib.unescape(re.sub(r"<[^>]+>", "", fragment)))


def _plain(*texts) -> str:
    return re.sub(r"\s+", "", "".join(str(t) for t in texts if t))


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
    if request.param == "alone":
        client.state["members"] = _MEMBERS[:1]
    return client


# ─── The hero and the family ────────────────────────────────────────────────

def test_the_hero_reads_as_on_the_old_page(case):
    hero, old = _api(case)["hero"], _old(case)
    top = _between(old, '<header class="page-hero">', "</header>")
    assert _read(re.search(r'<p class="settings-family-name">(.*?)</p>', top).group(1)) == _plain(hero["family"])
    assert _read(re.search(r'<div class="member-avatar-lg">(.*?)</div>', top).group(1)) == _plain(hero["initial"])
    assert _read(re.search(r'id="heroProfileName">(.*?)</p>', top).group(1)) == _plain(hero["name"])
    assert _read(re.search(r'<p class="hero-profile-sub"[^>]*>(.*?)</p>', top).group(1)) == _plain(hero["email"])


def test_the_members_read_as_on_the_old_page(case):
    f, old = _api(case)["family"], _old(case)
    rows = re.findall(r'<li class="member-settings-row ?(is-me)?\s*">(.*?)</li>', old, re.S)
    assert len(rows) == len(f["members"])
    for (me, markup), m in zip(rows, f["members"]):
        assert bool(me) == m["me"]
        assert _read(markup) == _plain(m["initial"], m["name"], "אני" if m["me"] else "",
                                       "מנהל המשפחה" if m["manager"] else "", m["email"])
        assert ("data-my-name" in markup) == m["me"]


def test_the_invite_code_and_who_may_replace_it(case):
    f, old = _api(case)["family"], _old(case)
    if f["invite"] is None:
        assert 'id="inviteCode"' not in old
        return
    block = _between(old, "<p class=\"group-row-label\">הזמנת בן משפחה</p>", "</div>\n            </div>")
    hint = re.search(r'<p class="group-row-hint">(.*?)</p>', block, re.S).group(1)
    e = f["invite"]["expiry"] or {}
    assert _read(hint) == _plain("מוסרים את הקוד, והוא מצטרף למשפחה — בהרשמה או דרך המסך הזה.",
                                 e.get("text"), e.get("strong"))
    assert ("<strong>" in hint) == bool(e.get("strong"))
    assert f'id="inviteCode">{f["invite"]["code"]}<' in block
    assert ('id="rotateCodeBtn"' in block) == f["invite"]["rotate"]


def test_leaving_resetting_and_removing_follow_who_is_looking(case):
    f, old = _api(case)["family"], _old(case)
    move = re.search(r'<button class="btn-sm (\S+)" id="toggleFamilyMoveBtn"[^>]*>(.*?)</button>', old, re.S)
    assert move.group(1) == ("btn-ghost" if f["alone"] else "btn-danger-ghost")
    assert move.group(2) == ("הצטרפות" if f["alone"] else "עזיבה")
    assert ('id="leaveFamilyBtn"' in old) == (not f["alone"])
    assert f'data-tx-count="{f["tx_count"]}"' in old
    scopes = re.findall(r'class="toggle-btn ?(active)?" id="(resetScope\w+)"', old)
    assert scopes == ([("active", "resetScopeFamily"), ("", "resetScopeMine")] if f["manager"]
                      else [("active", "resetScopeMine")])
    select = re.search(r'<select class="form-input" id="removeMemberSelect">(.*?)</select>', old, re.S)
    assert (select is not None) == bool(f["removable"])
    options = re.findall(r'<option value="([^"]*)">(.*?)</option>', select.group(1) if select else "")
    assert [(i, html_lib.unescape(n)) for i, n in options] == \
        [(m["id"], m["name"]) for m in f["removable"] or []]


# ─── Categories ─────────────────────────────────────────────────────────────

def test_every_category_row_is_the_old_one(case):
    cats, old, manager = _api(case)["categories"], _old(case), _api(case)["family"]["manager"]
    for typ in ("expense", "income", "savings"):
        panel = _between(old, f'data-tab-panel="{typ}"', "</ul>")
        rows = re.findall(r'<li class="category-row" data-id="([^"]*)" data-custom="(\w+)"\s*'
                          r'data-name="([^"]*)" data-icon="([^"]*)">(.*?)</li>', panel, re.S)
        assert len(rows) == len(cats[typ])
        for (cid, custom, name, icon, body), c in zip(rows, cats[typ]):
            assert (cid, custom, html_lib.unescape(name), icon) == (c["id"], "true" if c["custom"] else "false",
                                                                    c["name"], c["icon"])
            text = re.search(r'<span class="cat-row-text">(.*?)</span>\s*</span>|<span class="cat-row-text">(.*?)</span>\s*\n',
                             body, re.S)
            assert _plain(c["icon"], c["name"], c["avg"]) in _read(body)
            assert ("cat-row-avg" in body) == bool(c["avg"])
            assert ("edit-cat-btn" in body) == c["custom"]
            assert ("delete-cat-btn" in body) == (c["custom"] and manager)
            link = re.search(r'<a class="cat-budget-link( has-budget)?" href="([^"]*)"\s*aria-label="([^"]*)">(.*?)<svg',
                             body, re.S)
            if c["budget"] is None:
                assert link is None
            else:
                b = c["budget"]
                assert (bool(link.group(1)), html_lib.unescape(link.group(2)), html_lib.unescape(link.group(3)),
                        _read(link.group(4))) == (b["set"], b["href"], b["label"], _plain(b["text"]))


def test_a_budget_and_an_average_in_words(client):
    food = _api(client)["categories"]["expense"][0]
    assert food["avg"] == "בממוצע ₪1,840.50 בחודש"
    assert food["budget"]["text"] == "תקציב ₪2,500"
    assert food["budget"]["label"] == "תקציב חודשי לאוכל: 2,500 שקלים, שינוי"


def test_a_category_added_later_gets_the_row_this_person_may_use():
    """The rows a new category is cloned from: without ✕ for anyone but the
    manager (the script takes it out), and the same markup as the server's."""
    view = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
    for typ in ("expense", "income", "savings"):
        tpl = _between(view, f'<template id="newCategoryRow-{typ}">', "</template>")
        assert "delete-cat-btn" in tpl and "edit-cat-btn" in tpl and 'data-custom="true"' in tpl
        assert ("cat-budget-link" in tpl) == (typ == "expense")
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "if (!manager) tpl.content.querySelectorAll('.delete-cat-btn')" in js


# ─── Recurring transactions ─────────────────────────────────────────────────

_REC = re.compile(r'<li class="recurring-row"(.*?)>(.*?)</li>', re.S)


def _rec_read(r):
    i = r["installment"] or {}
    return _plain(r["icon"], r["name"], r["owner"]["name"] if r["owner"] else "", r["next"],
                  i.get("tag"), i.get("until"), r["left"], r["change"], r["amount"])


def test_the_recurring_list_reads_as_on_the_old_page(case):
    rec, old = _api(case)["recurring"], _old(case)
    if rec is None:
        assert 'id="recurringList"' not in old and "אין עסקאות קבועות או תשלומים עדיין" in old
        return
    summary = _between(old, '<div class="recurring-summary">', '<div id="recurringList">')
    sums = re.findall(r'<span class="recurring-sum-label">(.*?)</span>\s*<span class="recurring-sum-value (\w+)">(.*?)</span>',
                      summary)
    assert sums == [(s["label"], s["type"], s["value"]) for s in rec["summary"]]

    listing = _between(old, '<div id="recurringList">', "<!-- ═══ Group: transaction attribution")
    pieces = re.findall(r'<h3 class="recurring-part-title( has-line)?">(.*?)</h3>|'
                        r'<p class="recurring-group-title">(.*?)</p>|(<li class="recurring-row".*?</li>)', listing, re.S)
    expected = []
    for s in rec["sections"]:
        if s["part"]:
            expected.append(("part", s["part"]["line"], s["part"]["title"]))
        if s["title"]:
            expected.append(("title", s["title"]))
        expected += [("row", r) for r in s["rows"]]
    assert len(pieces) == len(expected)
    for (line, part, title, row), want in zip(pieces, expected):
        if want[0] == "part":
            assert (bool(line), part) == want[1:]
        elif want[0] == "title":
            assert title == want[1]
        else:
            attrs, body = _REC.match(row).groups()
            r = want[1]
            data = dict(re.findall(r'data-([a-z-]+)="([^"]*)"', attrs))
            for key, value in r["data"].items():
                got = html_lib.unescape(data[key.replace("_", "-")])
                assert (float(got) == value) if key == "amount" else (got == str(value)), key
            assert _read(body) == _rec_read(r)
            pill = re.search(r'class="owner-pill owner-pill-sm owner-([^"]+)"', body)
            assert (pill.group(1) if pill else None) == (str(r["owner"]["color"]) if r["owner"] else None)
            assert f'class="recurring-amount {r["data"]["type"]}"' in body


def test_the_monthly_sums_and_the_installment_lines(client):
    rec = _api(client)["recurring"]
    assert rec["summary"] == [
        {"label": "נכנס כל חודש", "type": "income", "value": "₪14,200"},
        {"label": "יוצא כל חודש", "type": "expense", "value": "₪1,122"},
        {"label": "נחסך כל חודש", "type": "savings", "value": "₪250"}]
    rows = {r["data"]["id"]: r for s in rec["sections"] for r in s["rows"]}
    assert rows["r5"]["installment"] == {"tag": "שולמו 11 מתוך 12", "until": " · עד דצמבר 2026"}
    assert rows["r5"]["left"] == "נשארו ₪450" and rows["r6"]["left"] is None
    assert rows["r1"]["change"] == "₪13,800 ← ₪14,200 מאוקטובר"
    assert rows["r2"]["next"] == "הבא: 2.12 · כל שבוע"
    assert rows["r2"]["owner"] == {"color": "shared", "name": "משותפת"}


def test_the_frequencies_are_the_templates_own():
    tpl = (_ROOT / "frontend/templates/settings.html").read_text(encoding="utf-8")
    per = tpl[tpl.index("{% set per_month = {"):]
    per = per[:per.index("} %}")]
    assert {k: eval(v) for k, v in re.findall(r"'(\w+)':\s*([\d /]+)", per)} == app_module._PER_MONTH
    words = tpl[tpl.index("{% set freq_word = {"):]
    words = words[:words.index("}")]
    assert dict(re.findall(r"'(\w+)':\s*'([^']+)'", words)) == app_module._FREQ_WORDS


# ─── Switches, notifications, my account, my colour ─────────────────────────

def test_the_attribution_switches_and_the_notifications_group(case):
    api, old = _api(case), _old(case)
    for typ, on in api["attribution"].items():
        tag = re.search(rf'<input type="checkbox"[^>]*data-pref-type="{typ}"\s*(checked)?', old)
        assert bool(tag.group(1)) == on
    assert ('id="notification-settings"' in old) == api["push"]
    case.state["push"] = None
    assert _api(case)["push"] is False and 'id="notification-settings"' not in _old(case)


def _value(page, element_id):
    return html_lib.unescape(re.search(rf'id="{element_id}" value="([^"]*)"', page).group(1))


def test_my_account_starts_with_the_old_values(case):
    a, old = _api(case)["account"], _old(case)
    assert (_value(old, "editFirstName"), _value(old, "editLastName"), _value(old, "editWorkplace"),
            _value(old, "newPhone")) == (a["first_name"], a["last_name"], a["workplace"], a["phone"])
    assert _read(_between(old, 'id="accountNameDisplay">', "</span>")[len('id="accountNameDisplay">'):]) == \
        _plain(a["full_name"])
    workplace = re.search(r'id="accountWorkplaceDisplay"\s*(style="display:none;")?>(.*?)</span>', old)
    assert bool(workplace.group(1)) == (not a["workplace"]) and _read(workplace.group(2)) == _plain(a["workplace"])
    assert _read(re.search(r'id="accountPhoneValue">(.*?)</span>', old).group(1)) == _plain(a["phone"] or "לא הוזן")
    note = re.search(r'id="emailPendingNote"\s*(hidden)?>.*?id="emailPendingValue">(.*?)</span>', old, re.S)
    assert (not note.group(1), note.group(2) or None) == (bool(a["pending_email"]), a["pending_email"])


def test_the_colour_sheet_is_the_old_one(case):
    color, old = _api(case)["color"], _old(case)
    if color is None:
        assert 'id="memberColorOpen"' not in old and 'id="memberColorSheet"' not in old
        return
    assert f'class="member-color-swatch" style="background: {color["swatch"]};"' in old
    buttons = re.findall(r'<button type="button" class="color-option( is-current)?"\s*data-member="([^"]*)" '
                         r'data-color="(\d+)"\s*aria-pressed="(\w+)"\s*(disabled)?>(.*?)</button>', old, re.S)
    assert len(buttons) == len(color["options"])
    for (current, member, idx, pressed, disabled, body), o in zip(buttons, color["options"]):
        assert (bool(current), member, int(idx), pressed == "true", bool(disabled)) == \
            (o["current"], color["member"], o["idx"], o["current"], o["taken"])
        assert _read(body) == _plain("✓" if o["current"] else "", o["name"], o["note"])


# ─── The switch, and who may ask ────────────────────────────────────────────

def test_the_switch_decides_which_page_is_served(client, monkeypatch):
    assert 'id="settingsView"' not in _old(client)
    monkeypatch.setenv("SF_API_SCREENS", "settings")
    assert 'data-view-url="/api/screens/settings"' in _old(client)


def test_the_fixed_page_fetches_nothing_of_the_family(client, monkeypatch):
    monkeypatch.setenv("SF_API_SCREENS", "settings")

    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the settings")
    monkeypatch.setattr(app_module, "_settings_view", boom)
    page = _old(client)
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
_OLD = (_ROOT / "frontend/templates/settings.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_family():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon|empty_illus)\(|\s*view_url\s*$", expr), f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock"), f"logic inside the fixed page: {tag}{rest}"


def test_every_id_the_script_binds_to_is_in_both_pages():
    head = _JS[:_JS.index("/* ═══ The page that loads its own data")]
    for i in sorted(set(re.findall(r"getElementById\('([A-Za-z-]+)'\)", head))):
        if i in ("accountPhoneDisplay", "settingsView"):     # gone from both, checked for; and the view itself
            continue
        assert f'id="{i}"' in _VIEW, f"#{i} is missing from the page that loads its own data"
        assert f'id="{i}"' in _OLD or i.startswith("newCategoryRow"), f"control: #{i}"


def test_the_script_starts_only_once_the_page_is_filled():
    """It binds to the elements as it starts, and the save buttons measure change
    from the values they find: started on an empty page, nothing would work."""
    assert _JS.startswith("/* The settings page.")
    assert "\nfunction sfStartSettings() {\n" in _JS
    assert "if (!document.getElementById('settingsView')) sfStartSettings();" in _JS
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
