"""Order in settings (Matan, 11.10): "is this mine, or the family's?"

Until then the name and workplace were edited from a pencil in the family member
list, the colour from a button on the same row, and email, phone and password in a
third group, "אבטחה וחשבון". Now: "החשבון שלי": everything that belongs only to me;
"המשפחה שלי": what is shared, with a read-only family member list. The order: the
family first, then by how often each group is visited, and "החשבון שלי" last, above
"התנתקות".
"""
from pathlib import Path

import pytest
from tests._screens import screen_source

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parents[1]
_HTML = screen_source("settings")


def _group(anchor):
    body = _HTML[_HTML.index(anchor):]
    return body[:body.index("</section>")]


def test_everything_of_mine_is_in_my_details():
    mine = _group('id="my-details"')
    for el in ("editProfileBtn", "memberColorOpen", "toggleEmailBtn", "togglePhoneBtn",
               "togglePasswordBtn", "toggleDeleteAccountBtn"):
        assert f'id="{el}"' in mine, el


def test_the_family_group_holds_what_is_shared():
    family = _group('id="family-settings"')
    for el in ("editFamilyNameBtn", "copyCodeBtn", "toggleFamilyMoveBtn",
               "toggleResetAccountBtn", "removeMemberBtn"):
        assert f'id="{el}"' in family, el
    # the list is read-only: no editing of my details from within it
    members = family[family.index('class="members-settings-list"'):]
    members = members[:members.index("</ul>")]
    assert "<button" not in members


def test_the_groups_come_in_matans_order():
    import re
    titles = re.findall(r'<span class="group-title">([^<]+)</span>', _HTML)
    assert titles == ["המשפחה שלי", "קטגוריות", "עסקאות קבועות ותשלומים", "שיוך עסקאות",
                      "התראות", "ייבוא עסקאות מחברת האשראי"]
    # "תצוגה" went on 7.12 (it follows the phone), and so did the "החשבון שלי"
    # row: the account is the card at the top of the page, above the list
    assert _HTML.index('id="my-details"') < _HTML.index('<div class="settings-groups">')
    assert '<span class="group-title">אבטחה וחשבון</span>' not in _HTML


def test_rare_actions_are_folded_away():
    """Deleting an account, resetting transactions and removing a family member: under
    "אפשרויות מתקדמות"."""
    for anchor, el in (('id="my-details"', "toggleDeleteAccountBtn"),
                       ('id="family-settings"', "toggleResetAccountBtn"),
                       ('id="family-settings"', "removeMemberBtn")):
        group = _group(anchor)
        folded = group[group.index('<details class="advanced-options">'):]
        assert f'id="{el}"' in folded, el


def test_leaving_the_family_is_folded_with_the_rare_actions():
    """Matan, 7.12: a red "leave" button does not sit among the everyday rows."""
    family = _group('id="family-settings"')
    folded = family[family.index('<details class="advanced-options">'):]
    folded = folded[:folded.index("</details>")]
    for el in ("toggleFamilyMoveBtn", "familyMoveForm", "join-family"):
        assert f'id="{el}"' in folded, el
    # ...and an invitation link, which fills the code in, unfolds them
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "moveForm.closest('details')" in js and "folded.open = true" in js


def test_the_family_name_is_a_row_that_opens_its_editor():
    family = _group('id="family-settings"')
    row = family[family.index('id="editFamilyNameBtn"') - 60:]
    assert 'class="acct-row" id="editFamilyNameBtn"' in row
    assert ">עדכון<" not in family
    # the editor sits in the same list item, right under its row
    item = family[family.index('<ul class="acct-list">'):family.index("</ul>")]
    assert 'id="familyNameEdit"' in item


def test_the_invite_code_has_one_main_action():
    family = _group('id="family-settings"')
    box = family[family.index('class="invite-box"'):]
    box = box[:box.index("</div>")]
    assert 'id="inviteCode"' in box and 'class="btn-sm btn-primary" id="copyCodeBtn"' in box
    assert "rotateCodeBtn" not in box
    assert 'class="invite-rotate-link" id="rotateCodeBtn" data-part="rotate">יצירת קוד חדש<' in family


def test_the_family_wording_is_short():
    family = _group('id="family-settings"')
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "מחיקת כל העסקאות. הקטגוריות וההגדרות נשמרות." in family
    assert "בן המשפחה לא יראה עוד את התקציב המשותף." in family
    assert "const base = 'קוד הזמנה למשפחה.';" in js
    assert "'יציאה מהתקציב המשותף. החשבון שלכם נשאר.'" in js
    assert "למקרה חירום" not in family and "מוסרים את הקוד" not in js


def test_the_rare_family_actions_are_quiet_rows():
    """Matan, 7.12: with a red button on every row the open list was "messy and
    unclear". Each action is a row that opens its own panel."""
    family = _group('id="family-settings"')
    folded = family[family.index('<details class="advanced-options">'):]
    folded = folded[:folded.index("</details>")]
    for btn, panel in (("toggleFamilyMoveBtn", "familyMoveForm"),
                       ("toggleResetAccountBtn", "resetAccountForm"),
                       ("toggleRemoveMemberBtn", "removeMemberForm")):
        assert f'class="acct-row" id="{btn}"' in folded, btn
        # the panel is closed until its row is tapped
        assert f'<div class="password-form" id="{panel}"' in folded, panel
    assert 'class="group-row"' not in folded
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    assert "toggleForm('toggleRemoveMemberBtn', 'removeMemberForm'" in js
    # the row's text is its label and hint: the script no longer writes "עזיבה" over them
    assert "move.textContent" not in js


def test_leaving_shows_the_leave_button_alone():
    """Matan, 7.12: the code field and "או" above the leave button said the same
    thing twice; joining is on the screen the leaver lands on."""
    js = (_ROOT / "frontend/static/js/settings.js").read_text(encoding="utf-8")
    css = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
    assert "if (!f.alone && !invited) byId('familyMoveForm').classList.add('leave-only');" in js
    assert "invited = new URLSearchParams(location.search).get('join');" in js
    assert (".leave-only .join-family-row,\n.leave-only #joinFamilyError,\n"
            ".leave-only .family-move-or { display: none; }") in css


def test_attribution_has_one_explanation_for_its_three_switches():
    """Matan, 7.12: the same two lines stood under each switch with one word
    changed. One line above them, in his wording; the switches keep "שיוך"."""
    view = (_ROOT / "frontend/templates/settings_view.html").read_text(encoding="utf-8")
    start = view.index('<span class="group-title">שיוך עסקאות</span>')
    group = view[start:view.index("</section>", start)]
    assert group.count('<p class="group-intro">הפעילו שיוך, ותוכלו לבחור למי שייכת כל עסקה.</p>') == 1
    assert "group-row-hint" not in group and "גרף חלוקה" not in group
    for label in ("שיוך הוצאות", "שיוך הכנסות", "שיוך חיסכון"):
        assert f'<p class="group-row-label">{label}</p>' in group
    assert group.index("group-intro") < group.index("group-row-label")
