"""The project's edit screen that loads its own data: the fourth screen of the
frontend/backend split (see `test_screen_project_api.py` for the project's page).

A form more than a page: what matters is that every field starts with the value
the server-built form had (kept in `tests/golden/project_edit.json` since that
form was deleted, see `tests/_golden.py`), that the sentences around it say the same (what
the amount is called, who sees the project, what deleting it takes with it),
and that the editing script starts only once the form is filled, so "save" is
not woken by the filling itself.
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
_ME, _OR = "u0", "u1"


def _tx(n, created_by=_ME):
    return {"id": f"t{n}", "type": "expense", "amount": 10.0, "date": "2026-11-01", "created_by": created_by}


def _project(**over):
    p = {"id": _PID, "name": "חופשה <i>ביוון</i>", "description": "שבוע \"באתונה\"", "icon": "✈️",
         "is_personal": False, "owner_id": None, "created_by": _ME,
         "track_expense": True, "track_income": True, "track_savings": False, "archived": False,
         "budget_target": 12000.0, "spent": 1200.5, "income": 300.0, "savings": 0.0,
         "transactions": [_tx(1), _tx(2, _OR), _tx(3, _OR)]}
    p.update(over)
    return p


_KINDS = {
    "shared-mine": {},
    "shared-not-mine": dict(created_by=_OR),
    "personal": dict(is_personal=True, owner_id=_ME, icon=None, description=None),
    "savings-empty": dict(track_expense=False, track_income=False, track_savings=True, budget_target=5000.5,
                          spent=0.0, income=0.0, savings=0.0, transactions=[]),
    "one-transaction-no-target": dict(budget_target=None, transactions=[_tx(1)], income=0.0),
    "everything": dict(track_savings=True, savings=50.0, budget_target=None),
}


@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    state = {"project": _project()}
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_project_detail",
                        lambda pid, fid, uid: (dict(state["project"]) if state["project"] and pid == _PID else None))
    monkeypatch.setattr(app_module.db, "get_family_members",
                        lambda fid: [{"id": _ME, "name": "מתן"}, {"id": _OR, "name": "אור"}])
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    c.state = state
    c.case_id = "shared-mine"
    return c


@pytest.fixture(params=list(_KINDS), ids=list(_KINDS))
def kind(request, client):
    client.state["project"] = _project(**_KINDS[request.param])
    client.case_id = request.param
    return client


def _api(client):
    r = client.get(f"/api/screens/project/{_PID}/edit")
    assert r.status_code == 200, r.get_data(as_text=True)
    return r.get_json()


def _as_proven(client, *parts):
    """The API's payload, checked part by part against what it sent when the
    form built on the server was still there and read the same."""
    api = _api(client)
    want = golden("project_edit", client.case_id, api, parts)
    for part in parts:
        assert api[part] == want[part], part
    return api


# ─── The form ───────────────────────────────────────────────────────────────

def test_every_field_starts_with_the_old_forms_value(kind):
    f = _as_proven(kind, "fields")["fields"]
    for field, name in (("icon", "Icon"), ("name", "Name"), ("description", "Description")):
        assert f"setValue(byId('editProject{name}'), f.{field});" in _JS
    assert "budget.value = f.budget;" in _JS
    assert f["budget"] == ("" if _KINDS[kind.case_id].get("budget_target", 1) is None else f["budget"])
    for name in ("Expense", "Income", "Savings"):
        assert f"setChecked(byId('editProjectTrack{name}'), f.track_{name.lower()});" in _JS


def test_the_kind_its_lock_and_what_the_amount_is_called(kind):
    _as_proven(kind, "kind", "kind_locked")
    assert "אי אפשר להחליף בין הוצאות לחיסכון" in _VIEW
    assert "byId('editProjectKindLocked').hidden = !view.kind_locked;" in _JS
    assert "(view.kind === 'savings' ? 'יעד חיסכון' : 'תקציב') + ' (אופציונלי)'" in _JS
    # The hint the script writes is the data-* of its kind
    assert "hint.textContent = hint.dataset[view.kind];" in _JS
    assert 'id="budgetTargetHint" data-expense="' in _VIEW and '" data-savings="' in _VIEW


def test_who_sees_the_project_reads_as_on_the_old_page(kind):
    own = _as_proven(kind, "ownership")["ownership"]
    assert own["button"] in ("share", "unshare", None)


def test_the_others_note_names_who_recorded_what(client):
    assert _api(client)["ownership"]["others_note"] == "2 עסקאות נרשמו כאן על ידי אור"


def test_the_category_tabs_are_the_tracked_types(kind):
    tabs = _as_proven(kind, "tabs")["tabs"]
    f = _api(kind)["fields"]
    assert [t["type"] for t in tabs] == [t for t in ("expense", "income", "savings") if f[f"track_{t}"]]
    assert "tabs.style.gridTemplateColumns = 'repeat(' + view.tabs.length + ', 1fr)';" in _JS


def test_deleting_says_what_goes_with_it(kind):
    _as_proven(kind, "delete", "name")


def test_the_delete_sentences(client):
    assert _api(client)["delete"] == {
        "hint": "לפרויקט יש 3 עסקאות",
        "warning": "הפרויקט יימחק יחד עם 3 העסקאות שבו (הוצאות ₪1,200.50, הכנסות ₪300). "
                   "ההוצאות של הבית לא ישתנו — כסף של פרויקט ממילא לא נספר בהן."}


def test_the_links_back_and_the_title(client):
    api = _as_proven(client, "title", "detail_href")
    assert api["detail_href"] == f"/projects/{_PID}"
    assert "byId('projectBackLink').href = view.detail_href;" in _JS
    assert "byId('projectCancelLink').href = view.detail_href;" in _JS


# ─── A project that isn't there, and who may ask ────────────────

def test_a_missing_project_sends_back_to_the_list(client):
    client.state["project"] = None
    r = client.get(f"/api/screens/project/{_PID}/edit")
    assert r.status_code == 404 and r.get_json()["redirect"] == "/projects"
    assert r.get_json()["error"] == "הפרויקט הזה כבר לא קיים"
    # Carried by the page (`sfToastAfterReload`), not left in the session: a
    # request running alongside could write the cookie back without it
    with client.session_transaction() as sess:
        assert "sf_notice" not in sess
    # The page itself is the same fixed page: its script reads the 404 and goes
    page = client.get(f"/projects/{_PID}/edit")
    assert page.status_code == 200 and 'data-view-url=""' in page.get_data(as_text=True)
    assert view_url(f"/projects/{_PID}/edit") == f"/api/screens/project/{_PID}/edit"     # `js/address.js`


def test_the_fixed_page_fetches_no_project(client, monkeypatch):

    def boom(*a, **k):
        raise AssertionError("the fixed page fetched the project")
    monkeypatch.setattr(app_module, "_project_edit_view", boom)
    page = client.get(f"/projects/{_PID}/edit").get_data(as_text=True)
    assert 'data-view-url=""' in page and _PID not in page
    region = re.search(r'<header class="page-hero">.*?</main>', page, re.S).group(0)
    assert "יוון" not in region and "1,200" not in region and "על ידי" not in region


def test_the_api_refuses_whoever_is_not_signed_in():
    limiter.reset()
    assert app.test_client().get(f"/api/screens/project/{_PID}/edit").status_code == 401


# ─── The fixed page and its script ──────────────────────────────────────────

_VIEW = (_ROOT / "frontend/templates/project_edit_view.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/project-edit.js").read_text(encoding="utf-8")


def test_nothing_in_the_fixed_page_belongs_to_a_project():
    text = re.sub(r"\{#.*?#\}", "", _VIEW, flags=re.S)
    for expr in re.findall(r"\{\{(.*?)\}\}", text, re.S):
        assert re.match(r"\s*(url_for|ui_icon)\(|\s*view_url\s*$", expr), f"data inside the fixed page: {expr.strip()}"
    for tag, rest in re.findall(r"\{%\s*(\w+)(.*?)%\}", text, re.S):
        assert tag in ("extends", "block", "endblock"), f"logic inside the fixed page: {tag}{rest}"


def test_every_id_the_editing_script_holds_on_to_is_in_the_page():
    ids = set(re.findall(r"getElementById\('([A-Za-z]+)'\)", _JS))
    for i in ids:
        if i.startswith("projectEdit") or i in ("projectBackLink", "projectCancelLink", "tplLock", "tplCatTab",
                                               "ownershipLabel", "ownershipHint", "deleteProjectHint",
                                               "deleteProjectWarning", "editProjectKindLocked"):
            continue
        assert f'id="{i}"' in _VIEW, f"#{i} is missing from the page that loads its own data"
    for hook in ('class="kind-card"', 'data-expense=', 'data-savings=', 'class="project-save-bar"',
                 'form="editProjectForm"', "data-thousands", "no-fab no-nav", 'class="project-danger"'):
        assert hook in _VIEW, hook


def test_the_editing_starts_only_once_the_form_is_filled():
    """It snapshots the fields as it starts ("nothing changed"): started on an
    empty form, filling it would count as a change and wake "save"."""
    loader = _JS[_JS.index("const holder = document.getElementById('projectEditView');"):]
    assert loader.index("fill(view);") < loader.index("sfStartProjectEdit(view.detail_href);")
    # Started in one place only: by the loader, after it filled the form
    assert _JS.count("sfStartProjectEdit(") == 2, "its definition, and the loader's call"
    assert "budget.defaultValue = budget.value" in loader and "el.defaultChecked = on" in loader


def test_a_missing_project_is_said_on_the_list():
    loader = _JS[_JS.index("const holder = document.getElementById('projectEditView');"):]
    assert loader.index("window.sfToastAfterReload(d.error)") < loader.index("window.location.replace(d.redirect")


def test_the_page_does_not_redraw_itself_over_unsaved_edits():
    assert "sfViews" not in _JS
    assert "data-soft-reload" not in _VIEW


def test_the_script_writes_text_and_never_html_from_the_api():
    loader = _JS[_JS.index("/* ═══ The page that loads its own data"):]
    code = re.sub(r"/\*.*?\*/", "", loader, flags=re.S)
    assert "innerHTML" not in code and "insertAdjacentHTML" not in code


# ─── The new-project screen: no data, only the address ──────────────────────

def test_the_new_project_screen_is_the_same_page_for_everyone(client):
    a = client.get("/projects/new?icon=✈️&name=טיול").get_data(as_text=True)
    b = client.get("/projects/new").get_data(as_text=True)
    strip = lambda page: re.sub(r'nonce="[^"]*"', "", page)
    assert strip(a) == strip(b), "the prefill comes from the address, not the HTML"
    assert "data-prefill-from-url" in a and "data-auto-icon" not in a


def test_the_new_project_script_cuts_the_prefill_as_the_server_did():
    js = (_ROOT / "frontend/static/js/projects.js").read_text(encoding="utf-8")
    block = js[js.index("if (form.hasAttribute('data-prefill-from-url'))"):]
    assert "cut(params.get('icon'), 16)" in block and "cut(params.get('name'), 50)" in block
    assert "Array.from(" in js and "iconEl.dataset.autoIcon = '1'" in block
    assert "innerHTML" not in block[:800]
