"""The project list showed an amount and an ✕, and both were in the wrong place.

**The amount** needs context the list doesn't have: ₪4,200 out of what? Over how
long? Against which target? Inside the project all of that is shown anyway.

**And the ✕** was the most irreversible action on the page, one tap away from the
project's name, with no information about what is about to be deleted. It asked
two questions in a row because there was nothing else to tell what would be lost.

Both moved into the project. There the user has already seen the amounts and the
transactions, and the delete area says explicitly how many transactions are at
stake.
"""
import re
from pathlib import Path

import pytest

from backend import supabase_config as db
from backend.app import app, limiter
from tests._fake_db import FakeSupabase
from tests._screens import screen_source
from tests._screens import screen_page, screen_js, screen_server
from tests.test_screen_project_api import client as project_client, _api as project_api, _project  # noqa: F401 (fixture)
from tests.test_screen_project_edit_api import client as edit_client, _api as edit_api, _project as _edit_project  # noqa: F401 (fixture)

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_LIST = screen_source("projects")
_EDIT = screen_source("project_edit")
# deletion moved to the bottom of the project page (Matan, 9.10)
_DETAIL = screen_source("project_detail")
_JS = _ROOT / "frontend/static/js"

_FAM, _ME = "f" * 8, "m" * 8


# ─── The list: names only ────────────────────────────────────────────────────

def test_finished_projects_show_their_final_cost():
    """A finished project: its name and its final cost, the expenses minus what
    came in, as at the top of its own page (Matan, 23.11; a day earlier the row
    showed the expenses alone). One with nothing in it: the name alone."""
    rows = [
        _proj(id="d1", name="ירח דבש", spent=55363.0, income=10000.0, track_income=True, archived=True),
        _proj(id="d2", name="רק הוצאות", spent=2740.0, archived=True),
        _proj(id="d3", name="מכירה", spent=1000.0, income=4000.0, track_income=True, archived=True),
        _proj(id="d4", name="קרן", track_expense=False, track_savings=True, saved=18000.0, archived=True),
        _proj(id="d5", name="ריק", archived=True),
    ]
    finished = _payload([], rows)["finished"]
    assert [r["sum"] for r in finished] == ["עלות ₪45,363", "עלות ₪2,740", "+₪3,000", "נחסכו ₪18,000", None]
    page = screen_page("projects")
    assert "hero-totals" not in page and "הוצאתם" not in page

    # The list's rows carry the income the cost is computed from
    src = (_ROOT / "backend/supabase_config.py").read_text(encoding="utf-8")
    block = src[src.index("def projects_from_rows"):]
    assert '"income": round(t["income"], 2),' in block[:block.index("\ndef ")]


def _payload(projects, finished=None):
    """The projects list as `/api/screens/projects` sends it (`_projects_payload`)."""
    from backend import app as app_module
    with app.test_request_context("/projects"):
        return app_module._projects_payload({"projects": projects, "finished_projects": finished or [],
                                             "last_activity": {}})


def _tiles(projects):
    return _payload(projects)["tiles"]


def _proj(**kw):
    base = {"id": "p1", "name": "טיול", "description": None, "icon": "✈️", "is_personal": False,
            "budget_target": None, "spent": 0.0, "saved": 0.0, "income": 0.0, "amount": 0.0,
            "track_expense": True, "track_income": False, "track_savings": False}
    return {**base, **kw}


def test_a_tile_with_a_target_says_what_went_out_of_how_much():
    """The sentence and the bar say the same thing (Matan, 22.11): what went
    out. Without "Z left" since 24.11, as on the home page: the percent and the
    bar already say it."""
    tile, = _tiles([_proj(budget_target=12000.0, spent=4200.0)])
    assert tile["numbers"] == {"lead": "יצאו", "amount": "₪4,200", "tail": "מתוך ₪12,000"}
    assert tile["bar"] == {"width": 35, "kind": ""} and tile["pct"] == 35
    # the amount bold, as `<b>` (projects-list.js)
    assert "numbers.append(p.numbers.lead + ' ', make('b', '', p.numbers.amount), ' ' + p.numbers.tail);" in screen_js("projects")


def test_a_tile_over_its_target_says_so():
    tile, = _tiles([_proj(budget_target=1000.0, spent=1250.0)])
    assert tile["bar"] == {"width": 100, "kind": "danger"}
    assert tile["over_tag"] == "חריגה של ₪250"
    assert tile["pct"] == 125 and tile["over"] is True
    assert "if (p.over) pct.classList.add('is-over');" in screen_js("projects")


def test_a_savings_project_counts_what_was_saved():
    """Matan (22.11): "קרן לרכב" said "נשארו ₪60,000 מתוך ₪60,000" with an empty bar,
    as if it were a budget nobody touched. In a savings project the amount is a
    goal: what was saved, of it, and a bar that fills."""
    tile, = _tiles([_proj(track_expense=False, track_savings=True, budget_target=60000.0, saved=15000.0)])
    assert tile["numbers"] == {"lead": "נחסכו", "amount": "₪15,000", "tail": "מתוך ₪60,000"}
    assert tile["bar"] == {"width": 25, "kind": "saving"}
    assert tile["savings"] is True and tile["over_tag"] is None


def test_the_plus_on_a_tile_adds_into_that_project():
    tile, = _tiles([_proj(id="p9")])
    assert tile["id"] == "p9" and tile["tint"] == 0
    assert "add.dataset.addToProject = p.id;" in screen_js("projects")
    js = (_JS / "transactions.js").read_text(encoding="utf-8")
    assert "addToProject = btn.dataset.addToProject;" in js
    # A button inside a link isn't valid: the tile is a div, the link covers it
    tpl = screen_page("projects")
    tpl = tpl[tpl.index('<template id="tplProjectTile">'):]
    assert tpl.index('<div class="project-tile">') < tpl.index('<a class="project-tile-name project-tile-link"')


def test_the_kind_chosen_in_the_form_decides_what_belongs():
    """Matan (22.11): a savings project takes only savings; an expense project,
    expenses and income. The server sets the three flags from the kind, whatever
    else the form sent."""
    from backend.app import _parse_project_body, project_kind
    saving, _ = _parse_project_body({"name": "קרן", "kind": "savings", "track_expense": True})
    assert (saving["track_expense"], saving["track_income"], saving["track_savings"]) == (False, False, True)
    spending, _ = _parse_project_body({"name": "טיול", "kind": "expense", "track_savings": True})
    assert (spending["track_expense"], spending["track_income"], spending["track_savings"]) == (True, True, False)
    assert project_kind(saving) == "savings" and project_kind(spending) == "expense"
    # An older project tracking both stays an expense project, as it was shown
    assert project_kind({"track_expense": True, "track_savings": True}) == "expense"
    # An older tab that sends no kind: the flags as they are
    old, _ = _parse_project_body({"name": "ישן", "track_expense": True, "track_savings": True})
    assert old["track_savings"] is True and old["track_income"] is False


def test_the_kind_does_not_change_once_there_are_transactions(edit_client):
    src = (_ROOT / "backend/app.py").read_text(encoding="utf-8")
    block = src[src.index("def update_project_route"):]
    block = block[:block.index("\n@app.route")]
    assert 'project_kind(current) != project_kind(fields) and current.get("transactions")' in block
    assert block.index("project_kind(current)") < block.index("db.update_project(")
    # The edit screen locks the two cards once there are transactions
    assert edit_api(edit_client)["kind_locked"] is True
    edit_client.state["project"] = _edit_project(transactions=[])
    assert edit_api(edit_client)["kind_locked"] is False
    assert "card.disabled = view.kind_locked;" in screen_js("project_edit")


def test_last_movement_is_said_in_words():
    from datetime import date
    from backend.app import days_ago_label
    today = date(2026, 11, 22)
    assert [days_ago_label(d, today) for d in ("2026-11-22", "2026-11-21", "2026-11-15", "2026-11-01", "2026-09-20", "2026-07-01", None)] \
        == ["היום", "אתמול", "לפני 7 ימים", "לפני 3 שבועות", "לפני חודשיים", "לפני 4 חודשים", ""]


def test_several_projects_are_counted_but_their_money_is_not_summed():
    """Matan (22.11): three projects at once say only how many there are; their
    money isn't added up into one sum that means nothing. One project: its own
    numbers."""
    many = _payload([_proj(id="a", budget_target=12000.0, spent=8200.0),
                     _proj(id="b", budget_target=45000.0, spent=12300.0),
                     _proj(id="c", spent=0.0)])["hero"]
    assert many["count"] == "3 פרויקטים פעילים" and many["summary"] is None

    one = _payload([_proj(name="טיול", budget_target=12000.0, spent=8200.0)])["hero"]
    assert one["count"] is None
    assert one["summary"]["name"] == "טיול"
    assert one["summary"]["main"] == "נשארו ₪3,800" and one["summary"]["sub"] == "מתוך תקציב של ₪12,000"

    saving = _payload([_proj(track_expense=False, track_savings=True,
                             budget_target=60000.0, saved=15000.0)])["hero"]["summary"]
    assert saving["main"] == "נחסכו ₪15,000" and saving["sub"] == "מתוך יעד של ₪60,000"

    assert "_projects_summary" not in (_ROOT / "backend/app.py").read_text(encoding="utf-8")


def test_a_tile_without_a_target_says_what_went_out():
    assert _tiles([_proj(spent=18350.0)])[0]["numbers"] == {"lead": "יצאו", "amount": "₪18,350", "tail": "עד עכשיו"}
    assert _tiles([_proj(track_expense=False, track_savings=True, saved=900.0)])[0]["numbers"] == \
        {"lead": "נחסכו", "amount": "₪900", "tail": "עד עכשיו"}


def test_an_empty_project_gets_no_line():
    tile, = _tiles([_proj()])
    assert tile["numbers"] is None and tile["bar"] is None
    assert "else numbers.remove();" in screen_js("projects")


def test_the_list_has_no_delete_button():
    """An ✕ next to the name, without knowing what will be deleted."""
    assert "delete-project-btn" not in _LIST


def test_nothing_still_listens_for_that_button():
    """An orphan listener is a bug waiting for whoever brings the HTML back."""
    owners = [f.name for f in _JS.glob("*.js")
              if "closest('.delete-project-btn')" in f.read_text(encoding="utf-8")]

    assert owners == [], f"there is still a listener in: {owners}"


def test_the_tile_opens_the_project():
    """The link covers the whole tile (`::after`), and leads to the project."""
    tile, = _tiles([_proj(id="p7")])
    assert tile["href"] == "/projects/p7"
    assert "name.href = p.href;" in screen_js("projects")


def test_the_name_and_description_survived():
    tile, = _tiles([_proj(name="שיפוץ", description="מטבח וסלון")])
    assert tile["name"] == "שיפוץ" and tile["description"] == "מטבח וסלון"
    js = screen_js("projects")
    assert "name.textContent = p.name;" in js and "put(slot(node, 'description'), p.description);" in js


# ─── Inside the project: the amount and deletion ─────────────────────────────

def test_the_project_page_still_shows_the_totals(project_client):
    """This is where the amount moved to."""
    assert 'class="hero-totals"' in screen_page("project_detail")
    chips = project_api(project_client)["hero"]["chips"]
    assert {"label": "סה״כ הוצאות", "value": "₪1,686", "kind": "expense", "countup": 1686} in chips


def test_deletion_lives_in_the_projects_settings():
    """Matan (23.11): only deleting moves to the project's settings, the edit page;
    finishing stays on the project page. (From 9.10 until then both sat at the
    bottom of the project page, with a red button everyone scrolled past.)"""
    assert "project-danger" not in _DETAIL and "confirmDeleteProjectBtn" not in _DETAIL
    assert 'id="confirmDeleteProjectBtn"' in _EDIT
    # Above the save bar, outside the edit form: its buttons don't submit it
    assert _EDIT.index("</form>") < _EDIT.index("project-danger") < _EDIT.index('class="project-save-bar"')
    # The script that runs it moved with it
    assert "confirmDeleteProjectBtn" in (_JS / "project-edit.js").read_text(encoding="utf-8")
    assert "confirmDeleteProjectBtn" not in (_JS / "project-detail.js").read_text(encoding="utf-8")


def test_a_deleted_project_leaves_without_the_unsaved_changes_question():
    js = (_JS / "project-edit.js").read_text(encoding="utf-8")
    assert "window.sfProjectEditLeaving = function () { leaving = true; };" in js
    block = js[js.index("const go = e.target.closest('#confirmDeleteProjectBtn');"):]
    assert block.index("window.sfProjectEditLeaving();") < block.index("window.location.href = '/projects';")


def test_finishing_stays_on_the_project_page(project_client):
    page = screen_page("project_detail")
    card = page[page.index('class="chart-card project-finish"'):]
    card = card[:card.index("</section>")]
    assert 'data-archived="true" data-slot="archive"' in card
    # Only for a project still open; a finished one has "reopen" in its bar
    assert "finish.hidden = view.archived;" in screen_js("project_detail")
    assert project_api(project_client)["archived"] is False


def test_a_finished_project_can_still_be_deleted():
    """In the settings, which a finished project has too."""
    block = _EDIT[_EDIT.index('class="chart-card project-finish"'):]
    block = block[:block.index("</section>")]
    assert "project.archived" not in block, "deletion doesn't depend on the project's state"


def test_it_says_how_many_transactions_will_be_affected(edit_client):
    block = screen_page("project_edit")
    assert 'id="deleteProjectHint"' in block[block.index("project-danger"):]
    assert edit_api(edit_client)["delete"]["hint"] == "לפרויקט יש 3 עסקאות"
    edit_client.state["project"] = _edit_project(transactions=[])
    assert edit_api(edit_client)["delete"]["hint"] == "אין לפרויקט עסקאות", "an empty project gets its own wording"


def test_there_is_no_choice_to_keep_the_transactions_any_more():
    """"Keep" promised "they'll go back to the normal category", and they landed in
    the household as "no category" and inflated the past months. Matan decided:
    deleting a project deletes its transactions."""
    block = _EDIT[_EDIT.index("project-danger"):]
    js = (_JS / "project-edit.js").read_text(encoding="utf-8")

    assert "data-tx-mode" not in block
    assert "הקטגוריה הרגילה" not in block + js
    assert "txMode" not in js


def test_the_warning_says_what_goes_and_what_does_not_change(edit_client):
    warning = edit_api(edit_client)["delete"]["warning"]
    assert "יחד עם" in warning and "הוצאות ₪1,200.50" in warning, "it wasn't said what is deleted and how much money"
    assert "ההוצאות של הבית לא ישתנו" in warning


# ─── And that the route really does both actions ─────────────────────────────

@pytest.fixture
def project(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    fake = FakeSupabase(
        projects=[{"id": "p1", "family_id": _FAM, "name": "שיפוץ", "owner_id": None,
                   "archived": False, "track_expense": True,
                   "track_income": False, "track_savings": False}],
        transactions=[{"id": f"t{i}", "family_id": _FAM, "project_id": "p1",
                       "amount": 100.0, "type": "expense", "date": "2026-09-01"}
                      for i in range(3)],
    )
    monkeypatch.setattr(db, "get_client", lambda: fake)
    monkeypatch.setattr(db, "get_project_for_transaction",
                        lambda pid, fid: {"id": pid, "owner_id": None,
                                          "track_expense": True, "track_income": False,
                                          "track_savings": False})
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"] = _ME
            sess["family_id"] = _FAM
        yield c, fake


@pytest.mark.parametrize("body", [{}, {"delete_transactions": False}])
def test_deleting_a_project_always_deletes_its_transactions(project, body):
    """Also an old tab still sending "keep": the server doesn't trust it."""
    c, fake = project

    res = c.delete("/api/projects/p1", json=body)

    assert res.status_code == 200
    assert res.get_json()["deleted"] == 3
    assert fake.rows("transactions") == [], "transactions were left without a project: they'll land in the household"
    assert fake.rows("projects") == []


def test_deleting_them_reports_the_real_number(project):
    """The number comes from the server and not the browser; otherwise it is an
    unchecked promise."""
    c, fake = project

    res = c.delete("/api/projects/p1", json={})

    assert res.get_json()["deleted"] == 3
    assert fake.rows("transactions") == []


def test_the_receipts_go_with_the_transactions(project, monkeypatch):
    """The nightly cleanup of orphan files failed on every run (Supabase blocks direct
    deletion from storage), so after deleting the project nobody would delete the
    images."""
    c, fake = project
    fake.tables["transactions"][0]["receipt_path"] = f"{_FAM}/a.jpg"
    fake.tables["transactions"][1]["receipt_path"] = f"{_FAM}/b.jpg"
    gone = []
    monkeypatch.setattr(db, "delete_receipts", lambda token, paths: gone.extend(paths))

    c.delete("/api/projects/p1", json={})

    assert sorted(gone) == [f"{_FAM}/a.jpg", f"{_FAM}/b.jpg"]


def test_a_project_that_is_already_gone_deletes_no_files(project, monkeypatch):
    c, fake = project
    fake.tables["transactions"][0]["receipt_path"] = f"{_FAM}/a.jpg"
    fake.tables["projects"] = []
    monkeypatch.setattr(db, "delete_receipts",
                        lambda *a: pytest.fail("files of a project that wasn't deleted were deleted"))

    c.delete("/api/projects/p1", json={})


# ─── Managing the project is one menu ───────────────────────────────────────
#
# The page was four separate chart-cards, each with margin-bottom: 16px, and the
# fourth (deletion) in a completely different style, so one settings screen
# looked like four screens glued together.

def test_the_management_page_is_one_container():
    """One card, not four."""
    assert 'class="project-settings"' in _EDIT
    assert 'class="chart-card"' not in _EDIT, \
        "there is still a separate card: the gap between them comes back"


def test_every_section_became_a_block_inside_it():
    """Each part stays a part, just without its own frame."""
    blocks = _EDIT.count("project-settings-block")
    # 5 since "finish project" (Matan, 30.9); 3 since finishing and deleting moved
    # to the project page (9.10): details, ownership, categories
    assert blocks == 3, f"found {blocks} blocks instead of 3"


def test_the_sections_are_separated_by_a_line_and_not_by_a_gap():
    """"One continuous menu with separations between them": the line is the
    separation."""
    body = _EDIT[_EDIT.index('class="project-settings"'):]
    dividers = body.count('class="group-divider"')

    assert dividers == 2, f"{dividers} dividers between 3 parts"


def test_the_container_carries_the_card_styling_now():
    """If the container doesn't carry a background and border, the four parts simply
    float on the background."""
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    rule = css[css.index(".project-settings {"):]
    rule = rule[:rule.index("}")]

    for prop in ("background", "border", "border-radius"):
        assert prop in rule, f"{prop} is missing: the parts won't look like one card"


def test_the_dividers_reach_the_edges():
    """A line with margins looks like a line inside a paragraph, not like a border
    between two parts."""
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")

    assert ".project-settings > .group-divider { margin: 0; }" in css


# ─── The settings screen was crowded, and one field in it didn't explain itself ─
#
# Three things Matan pointed at in a screenshot:
#
# 1. The floating + ("הוסף עסקה חדשה") sat in the bottom-left corner, exactly on
#    "מחק פרויקט". The only irreversible action on the page was half hidden
#    behind a button that has no meaning on a settings screen.
# 2. The add-category row touched the last row in the list, because
#    .category-row:last-child resets the bottom padding.
# 3. "יעד תקציב": an amount field without a single word of explanation.

_DETAIL = screen_source("project_detail")
_BASE = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")


def _visible(html):
    """Without comments. A Hebrew comment explaining a fix almost always contains the
    bug's words, and so a check "passes" on text no user sees. That already happened
    here, and this time it also failed this very test."""
    return re.sub(r"\{#.*?#\}|<!--.*?-->", "", html, flags=re.S)


def test_the_budget_field_is_called_the_same_thing_in_both_places():
    """One name for the field. Reversed word order between two pages reads like two
    things."""
    for name, html in (("עריכה", _EDIT), ("פרויקט", _DETAIL)):
        shown = _visible(html)
        # Since 22.11 the name follows the project's kind: "תקציב" in an expense
        # project, "יעד חיסכון" in a savings project
        assert "תקציב" in shown and "יעד חיסכון" in shown, f"the names don't appear in {name}"
        assert "יעד תקציב" not in shown, f"the old name is still shown in {name}"


def test_the_old_budget_name_is_gone_everywhere():
    """The test above covered two pages, and the old name survived in three others:
    the new-project form, settings, and the server's error message (found 30.9)."""
    places = list((_ROOT / "frontend/templates").glob("*.html")) + \
        list((_ROOT / "frontend/static/js").glob("*.js")) + [_ROOT / "backend/app.py"]
    for f in places:
        text = f.read_text(encoding="utf-8")
        text = re.sub(r"\{#.*?#\}|<!--.*?-->|/\*.*?\*/", "", text, flags=re.S)
        text = "\n".join(l for l in text.split("\n") if not l.strip().startswith(("#", "//")))
        assert "יעד תקציב" not in text, f.name


def test_the_budget_field_explains_what_it_does():
    """An amount field without explanation leaves the user guessing whether it is a
    ceiling, a forecast or money already set aside. The two explanations sit on
    the hint (`data-expense` / `data-savings`); the script writes the project's."""
    page = screen_page("project_edit")
    hint = page[page.index('id="budgetTargetHint"'):]
    hint = hint[:hint.index(">")]
    for kind in ("expense", "savings"):
        text = re.search(rf'data-{kind}="([^"]*)"', hint).group(1)
        assert len(text.split()) >= 12, f"the {kind} explanation is {len(text.split())} words: that isn't an explanation"
    assert "hint.textContent = hint.dataset[view.kind];" in screen_js("project_edit")
    assert 'aria-describedby="budgetTargetHint"' in page, \
        "the explanation exists but isn't linked to the field, so a screen reader won't hear it"


def test_the_floating_plus_is_gone_from_the_settings_screen():
    """It covered the delete button."""
    assert "{% block body_class %}no-fab no-nav{% endblock %}" in _EDIT
    assert "{% block body_class %}{% endblock %}" in _BASE, \
        "the body doesn't carry the block, so the class never arrives"
    assert "body.no-fab .fab" in _CSS


def test_the_plus_button_itself_still_exists():
    """transactions.js does fabBtn.addEventListener with no guard at all. Deleting
    the element from the template would throw and kill the rest of the file,
    including the transaction window. Hide, don't delete."""
    assert 'id="fabBtn"' in _BASE

    js = (_JS / "transactions.js").read_text(encoding="utf-8")
    assert "fabBtn.addEventListener" in js, \
        "if it is already guarded, the element can be deleted and this test is redundant"


def test_adding_a_category_is_visibly_a_separate_thing():
    """Without separation, "הוסף" looks like a button of the last category in the list."""
    rule = _CSS[_CSS.index("#projectCategoriesArea .add-cat-form"):]
    rule = rule[:rule.index("}")]

    import re
    gap = re.search(r"margin-top\s*:\s*(\d+)", rule)
    assert gap and int(gap.group(1)) >= 12, "no real gap between the list and the form"
    assert "border-top" in rule, "only a gap: no line separating the list and the form"


# ─── And the tabs touched the first row below them ───────────────────────────
#
# .type-toggle has no margin-bottom, and .category-row:first-child resets the top
# padding. Each is reasonable on its own; together they give zero gap, and the
# active button ("הוצאות") sticks to the first row as if they were one component.
# Exactly the same in category management in settings.

def _decl(css, selector, prop):
    m = re.search(r"^" + re.escape(selector) + r"[^{]*\{([^}]*)\}", css, re.M)
    assert m, f"no rule starts with {selector}"
    d = re.search(rf"\b{prop}\s*:\s*([^;]+)", m.group(1))
    return d.group(1).strip() if d else None


def test_the_tabs_do_not_touch_the_row_below_them():
    gap = _decl(_CSS, ".project-cat-tabs,", "margin-bottom")

    assert gap and int(gap.replace("px", "")) >= 8, f"the gap is {gap}"


def test_the_settings_screen_got_the_same_fix():
    """The same fault, the same code, a different screen. Fixing only one leaves the
    other broken without anyone checking it again."""
    rule = re.search(r"^\.project-cat-tabs,\n\.cat-type-tabs\s*\{", _CSS, re.M)

    assert rule, "only the project tabs were fixed"


def test_the_first_row_gets_its_padding_back():
    for area in ("#projectCategoriesArea", "#categoriesArea"):
        pad = _decl(_CSS, f"{area} .category-row:first-child", "padding-top")
        assert pad and int(pad.replace("px", "")) > 0, f"{area}: {pad}"


def test_the_new_rule_actually_wins():
    """.category-row:first-child { padding-top: 0 } is still in the stylesheet. A
    rule made of classes only wouldn't beat it by order, because it is defined long
    after it but with the same specificity: an #id is needed."""
    assert ".category-row:first-child { padding-top: 0; }" in _CSS, \
        "the reset was removed: the new rule is redundant, and this test should go with it"

    # every selector in the stylesheet that restores top padding to the first row
    # must carry an #id.
    winners = [
        sel for sel, body in re.findall(r"([^{}]*\.category-row:first-child[^{}]*)\{([^}]*)\}", _CSS)
        if re.search(r"padding-top\s*:\s*[1-9]", body)
    ]
    assert winners, "no rule restores padding to the first row"
    for sel in winners:
        assert "#" in sel, f"a selector without an #id won't beat the reset: {sel.strip()}"


# ─── Coloured boxes (Matan, 5.10) ────────────────────────────────────────────

def test_four_colours_always_in_the_same_order():
    """Blue, peach, pink, green, and again (Matan, 5.10). By position in the list, so
    two identical ones never touch, even in two columns."""
    projects = [_proj(id=f"p{i}", name=f"פרויקט {i}", icon="🎯") for i in range(6)]
    assert [t["tint"] for t in _tiles(projects)] == [0, 1, 2, 3, 0, 1]
    assert "box.classList.add('tint-' + p.tint);" in screen_js("projects")
    # On the icon only, since 22.11: the tile itself is white
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert "background: var(--tile-tint, var(--color-input));" in css
    assert "--tint-4" not in css, "only four colours"


# ─── Creating a project on its own screen (Matan, 5.10) ──────────────────────

def test_new_project_and_ideas_lead_to_their_own_screen():
    """Not a form that opens inside the list: a new screen."""
    assert 'id="newProjectForm"' not in _LIST and "projects.js" not in _LIST
    assert _LIST.count("url_for('project_new')") == 2
    assert "url_for('project_new', icon=icon, name=name)" in _LIST


@pytest.fixture
def new_screen(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "set_auth_token", lambda t: None)
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase())
    with app.test_client() as c:
        with c.session_transaction() as sess:
            sess["user_id"] = _ME
            sess["family_id"] = _FAM
        yield c


def test_the_new_project_screen_has_the_form_and_a_way_back(new_screen):
    html = new_screen.get("/projects/new").get_data(as_text=True)

    assert 'id="newProjectForm"' in html and "js/projects.js" in html
    assert '<h1 class="hero-title">פרויקט חדש</h1>' in html
    assert 'href="/projects"' in html and 'aria-label="חזרה לפרויקטים"' in html
    assert 'class="no-fab' in html or "no-fab" in html


def test_an_idea_arrives_filled_in(new_screen):
    """The page is the same for everyone; `projects.js` fills the idea from the
    address, the way the server did (`test_the_new_project_script_cuts_the_prefill_as_the_server_did`)."""
    html = new_screen.get("/projects/new?icon=✈️&name=טיול").get_data(as_text=True)
    assert "data-prefill-from-url" in html and 'value="טיול"' not in html
    js = (_JS / "projects.js").read_text(encoding="utf-8")
    assert "const icon = cut(params.get('icon'), 16), name = cut(params.get('name'), 50);" in js
    assert "if (icon) iconEl.dataset.autoIcon = '1';" in js


def test_whatever_comes_in_the_address_is_text_and_short(new_screen):
    html = new_screen.get('/projects/new?name="><script>x</script>' + "א" * 80).get_data(as_text=True)

    assert "<script>x</script>" not in html
    assert "א" * 51 not in html


def test_after_creating_it_goes_into_the_new_project():
    js = (_JS / "projects.js").read_text(encoding="utf-8")
    assert "window.location.href = data.id ? '/projects/' + encodeURIComponent(data.id) : '/projects';" in js


# ─── Finishing the project on the project page, saving in a bottom bar (Matan, 9.10) ─


def test_finishing_a_project_moved_to_the_bottom_of_the_project_page():
    assert "data-archive-project" not in screen_page("project_edit"), "finishing the project is still on the edit page"
    page = screen_page("project_detail")
    tail = page[page.index('id="projectTxTitle"'):]
    assert 'data-archived="true"' in tail, "no finish button at the bottom of the project page"


def test_the_finish_button_is_not_offered_for_a_finished_project(project_client):
    """A finished project already has "reopen" in the top bar."""
    assert "finish.hidden = view.archived;" in screen_js("project_detail")
    project_client.state["project"] = _project(archived=True)
    assert project_api(project_client)["archived"] is True


def test_save_sits_in_a_bar_outside_the_details_form():
    form = _EDIT[_EDIT.index('id="editProjectForm"'):_EDIT.index("</form>")]
    assert 'type="submit"' not in form, "saving is still inside the details section"
    bar = _EDIT[_EDIT.index('class="project-save-bar"'):]
    assert 'form="editProjectForm"' in bar, "the button in the bar isn't connected to the form"
    assert _EDIT.index('class="project-save-bar"') > _EDIT.index('</section>'), \
        "the bar should be last on the page"
    js = (_ROOT / "frontend/static/js/project-edit.js").read_text(encoding="utf-8")
    assert "button[form=\"editProjectForm\"]" in js, "the code looks for the button inside the form and won't find it"


# ─── Every edit is saved only on "שמירת השינויים" (Matan, 9.10) ─────────

_EDIT_JS = (_JS / "project-edit.js").read_text(encoding="utf-8")


def _handler(marker):
    """The body of the handler starting at marker, to its end."""
    body = _EDIT_JS[_EDIT_JS.index(marker):]
    return body[:body.index("\n});")]


def test_category_actions_do_not_reach_the_server_on_their_own():
    """Adding, renaming and deleting only mark; one fetch, on save."""
    adding = _EDIT_JS[_EDIT_JS.index("addForm.addEventListener('submit'"):]
    adding = adding[:adding.index("\n});")]
    assert "fetch(" not in adding and "call(" not in adding, "adding a category still sends immediately"
    for marker in (".delete-cat-btn')", ".cat-edit-ok')", ".undo-cat-btn')"):
        h = _handler(marker)
        assert "fetch(" not in h and "call(" not in h, f"{marker} sends to the server immediately"


def test_ownership_waits_for_save_too():
    for btn in ("shareBtn.addEventListener", "unshareBtn.addEventListener"):
        h = _EDIT_JS[_EDIT_JS.index(btn):]
        h = h[:h.index("\n}")]
        assert "fetch(" not in h and "call(" not in h, f"{btn} changes ownership without saving"
    assert "'/' + ownership" in _EDIT_JS, "saving doesn't send the ownership change"


def test_new_categories_are_saved_before_deletions():
    """Transactions of a deleted category can move to a category added in the same
    edit, so it has to exist on the server before the deletion."""
    steps = _EDIT_JS[_EDIT_JS.index("function saveSteps()"):]
    assert steps.index("'POST'") < steps.index("'DELETE'")


def test_leaving_with_unsaved_changes_asks_first():
    assert "beforeunload" in _EDIT_JS
    assert "לצאת בלי לשמור?" in _EDIT_JS


def test_the_categories_section_starts_closed_with_a_count():
    assert 'id="projectCatToggle"' in _EDIT and 'aria-expanded="false"' in _EDIT
    assert '<div id="projectCatBody" hidden>' in _EDIT
    assert 'id="projectCatCount"' in _EDIT


# ─── The new-project screen: one task, its own bar (Matan, 23.11) ────────────

def test_creating_a_project_has_its_own_bar_and_no_bottom_menu():
    """The button waited at the end of a scroll, and on a phone the page opened
    with an empty strip where the bottom menu should have been: the name had
    `autofocus`, the menu hides while a field has focus, and no keyboard came."""
    new = (_ROOT / "frontend/templates/project_new.html").read_text(encoding="utf-8")
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    js = (_JS / "projects.js").read_text(encoding="utf-8")

    assert "{% block body_class %}no-fab no-nav{% endblock %}" in new
    assert '<button type="submit" form="newProjectForm" class="btn-primary project-save-btn">' in new
    assert new.index("</form>") < new.index('class="project-save-bar"')
    assert "autofocus" not in new
    assert "body.no-nav .bottom-nav { display: none; }" in css
    # The fade above the menu would cover the bar that took its place
    assert "body.no-nav:has(> .bottom-nav)::after { content: none; }" in css
    assert "document.querySelector('button[form=\"newProjectForm\"]')" in js
    assert "window.matchMedia('(pointer: coarse)').matches" in js


def test_editing_a_project_has_no_bottom_menu_either():
    assert "{% block body_class %}no-fab no-nav{% endblock %}" in _EDIT
    assert 'class="project-save-bar"' in _EDIT
