"""Settings, redesigned (Matan, 7.12): no dark header on this page, the account
is the first card, and the groups are thin rows in one card."""
import re
from pathlib import Path

import pytest
from tests._screens import screen_source

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CSS = (_ROOT / "frontend/static/css/style.css").read_text(encoding="utf-8")
_HTML = screen_source("settings")


def _rule(selector):
    start = _CSS.index(selector + " {")
    return _CSS[start:_CSS.index("}", start)]


def _last(selector):
    """The last block for the selector: the redesign's, after the older one."""
    start = _CSS.rindex(selector + " {")
    return _CSS[start:_CSS.index("}", start)]


def test_the_page_has_no_dark_header():
    """The title sits on the page's own colour, in the text colour, so it works
    in light and in dark. The body must drop the dark layer the other pages
    paint behind the clock, or a dark band stays above the title."""
    hero = _rule("body.settings-page .page-hero")
    assert "background: none;" in hero and "border-bottom: 0;" in hero
    assert "color: var(--color-text);" in _rule("body.settings-page .hero-title")
    body = _rule("body.settings-page:has(> .page-hero)")
    assert "background-color: var(--color-bg);" in body and "background-image: none;" in body
    assert "margin-top: 0;" in _last("body.settings-page .main-content"), "the list no longer overlaps a header"
    # after the rule it overrides, which has the same weight class
    assert _CSS.index("body.settings-page:has(> .page-hero) {") > _CSS.index("body:has(> .page-hero) {")


def test_the_account_is_the_first_card_and_opens_in_place():
    head = _HTML[_HTML.index("{% block hero %}"):_HTML.index("{% endblock %}", _HTML.index("{% block hero %}"))]
    for gone in ("heroAvatar", "heroProfileName", "heroEmail", "hero-profile"):
        assert gone not in head, gone
    card = _HTML[_HTML.index('<section class="settings-group settings-profile" id="my-details">'):]
    card = card[:card.index("</section>")]
    assert _HTML.index('id="my-details"') < _HTML.index('<div class="settings-groups">')
    header = card[:card.index("</button>")]
    # the same accordion header as every group, so the same script opens it
    assert 'class="settings-group-header settings-profile-header" aria-expanded="false"' in header
    for part in ('id="heroAvatar"', 'id="heroProfileName"', 'id="heroEmail"', 'class="group-chevron"'):
        assert part in header, part
    assert '<span class="group-title">החשבון שלי</span>' not in _HTML
    assert 'class="settings-group-body"' in card


def test_the_groups_are_thin_rows_in_one_card():
    card = _last(".settings-groups")
    for line in ("gap: 0;", "background: var(--color-card);", "border-radius: var(--radius);", "overflow: hidden;"):
        assert line in card, line
    inner = _rule(".settings-groups > .settings-group")
    assert "background: none;" in inner and "box-shadow: none;" in inner and "border: 0;" in inner
    assert "border-top: 1px solid var(--divider-subtle);" in _rule(".settings-groups > .settings-group + .settings-group")
    assert "padding: 11px 16px;" in _rule(".settings-group-header")
    icon = _rule(".group-icon")
    assert "width: 32px;" in icon and "height: 32px;" in icon
    # thin rows, but the names as heavy as names elsewhere on the site (Matan,
    # 7.12: at 500 the page looked like another font)
    assert "font-weight: 600;" in _rule(".group-title")


def test_the_card_holds_only_the_groups():
    """The import row and "sign out" are cards of their own under the list: inside
    it they would be clipped into its frame."""
    groups = _HTML[_HTML.index('<div class="settings-groups">'):_HTML.index('<div class="settings-footer">')]
    assert groups.count("<div") == groups.count("</div>"), "the list closes before the footer"
    assert "logout-form" not in groups and "settings-contact" not in groups


def test_sign_out_is_a_quiet_white_row():
    rule = _rule(".logout-btn")
    assert "background: var(--color-card);" in rule and "color: var(--color-expense);" in rule
    assert "rgba(185, 28, 28" not in rule
    # the delete button in the add window keeps its red tint
    assert ".delete-tx-btn {\n    background: rgba(185, 28, 28, 0.07);" in _CSS


def test_deleting_the_account_is_a_quiet_row():
    card = _HTML[_HTML.index('id="my-details"'):]
    card = card[:card.index("</section>")]
    row = card[card.index('id="toggleDeleteAccountBtn"') - 60:]
    row = row[:row.index("</button>")]
    assert 'class="acct-row"' in row and 'aria-controls="deleteAccountForm"' in row
    assert "btn-danger" not in row
    assert '<span class="acct-label">מחיקת חשבון</span>' in row
    # the red button is only inside the panel that the row opens
    assert 'class="btn-sm btn-danger" id="confirmDeleteAccountBtn"' in card


def test_the_password_row_speaks_to_no_one_in_particular():
    assert '<span class="acct-value">שינוי סיסמת ההתחברות</span>' in _HTML
    assert "ההתחברות שלך" not in _HTML


# ── The editors that open under a row (Matan, 7.12) ──

def test_an_open_rows_arrow_turns_down():
    """The editor is the row's next sibling and gets `.visible`; the arrow follows
    it from the CSS, so no script has to keep the two in step."""
    rule = _CSS[_CSS.index(".acct-row:has(+ .account-edit.visible) .acct-chevron svg,"):]
    rule = rule[:rule.index("}")]
    assert ".acct-row:has(+ .password-form.visible) .acct-chevron svg," in rule
    assert ".acct-row:has(+ .acct-note + .password-form.visible) .acct-chevron svg" in rule
    assert "transform: rotate(-90deg);" in rule
    for button, panel in (("editProfileBtn", "profileEdit"), ("toggleEmailBtn", "emailForm"),
                          ("togglePhoneBtn", "phoneForm"), ("togglePasswordBtn", "passwordForm"),
                          ("toggleDeleteAccountBtn", "deleteAccountForm")):
        after = _HTML[_HTML.index(f'id="{button}"'):]
        after = re.sub(r"\{#.*?#\}", "", after[after.index("</button>") + len("</button>"):], flags=re.S).lstrip()
        if after.startswith('<p class="group-row-hint acct-note"'):      # the email row's note
            after = after[after.index("</p>") + len("</p>"):].lstrip()
        assert after.startswith("<div") and f'id="{panel}"' in after[:after.index(">")], button


def test_an_empty_error_line_takes_no_room():
    assert ".settings-group .form-error:empty, .settings-group .form-success:empty { display: none; }" in _CSS
    # nothing between the tags, or `:empty` never matches
    for line in ("profileError", "passwordError", "passwordSuccess", "deleteAccountError"):
        assert re.search(rf'<p class="form-(error|success)" id="{line}"( role="alert")?></p>', _HTML), line


def test_the_password_rules_sit_under_the_field():
    assert '<label class="form-label" for="newPassword">סיסמה חדשה</label>' in _HTML
    field = _HTML[_HTML.index('id="newPassword"'):]
    assert 'aria-describedby="newPasswordHint"' in field[:field.index(">")]
    assert '<p class="field-hint" id="newPasswordHint">לפחות 8 תווים, עם אותיות וספרות</p>' in _HTML


def test_the_delete_warning_is_short_and_speaks_to_everyone():
    warning = _HTML[_HTML.index('id="deleteAccountForm"'):]
    warning = warning[warning.index('<p class="delete-account-warning">'):warning.index("</p>")]
    assert "העסקאות שלכם" in warning and "שלך" not in warning
    assert "—" not in warning and "–" not in warning
