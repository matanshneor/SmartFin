"""While typing on a phone, the big button confirms instead of saving (Matan, 1.12).

The number keyboard has no key that puts it away, and the only button in sight
saved the transaction before the rest was filled in. While a field of the add
window is being typed in on a touch screen the button says "אישור" and only
lowers the keyboard; the keyboard's own "סיום" key does the same.
"""
from pathlib import Path

import pytest

_ROOT = Path(__file__).resolve().parent.parent
_BASE = (_ROOT / "frontend/templates/base.html").read_text(encoding="utf-8")
_JS = (_ROOT / "frontend/static/js/transactions.js").read_text(encoding="utf-8")

pytestmark = pytest.mark.unit


def test_the_button_says_confirm_only_while_typing_on_a_touch_screen():
    rule = _JS[_JS.index("function confirmsTyping() {"):_JS.index("function updateSubmitLabel() {")]
    assert "!!typingField()" in rule and "(pointer: coarse)" in rule and "is-busy" in rule
    # And only while the keyboard is up, or on its way (audit, 1.12)
    assert "(keyboardUp() || Date.now() - typingSince < KEYBOARD_RISES_MS)" in rule
    assert "return !screenNow || screenFull - screenNow.height > KEYBOARD_MIN_PX;" in rule
    assert "if (!typingField()) screenFull = screenNow.height;" in rule
    label = _JS[_JS.index("function updateSubmitLabel() {"):_JS.index("const same = isUnchanged();")]
    assert "submitLabel.textContent = 'אישור';" in label
    # Never greyed out as "nothing changed" while it is the way to close the keyboard
    assert "submitBtn.classList.remove('is-unchanged');" in label
    assert "modalSheetEl.addEventListener(ev, function () { requestAnimationFrame(updateSubmitLabel); });" in _JS


def test_confirming_lowers_the_keyboard_and_doesnt_save():
    tap = _JS[_JS.index("hapticSubmit.addEventListener('change'"):_JS.index("txForm.addEventListener('keydown'")]
    confirm, save = tap.split("if (confirming) {")
    assert "requestSubmit()" not in confirm
    assert save.lstrip().startswith("if (field) field.blur(); return; }") and "requestSubmit();" in save
    # Asked when the finger lands too: the focus may be gone before the switch changes
    assert "submitBtn.addEventListener('pointerdown', function () { confirmDownAt = confirmsTyping() ? Date.now() : 0; });" in _JS


def test_the_keyboards_done_key_confirms_too():
    key = _JS[_JS.index("txForm.addEventListener('keydown'"):_JS.index("let confirmDownAt = 0;")]
    assert "e.key !== 'Enter'" in key and "!confirmsTyping()" in key
    assert "e.preventDefault();" in key and "e.target.blur();" in key
    assert 'inputmode="decimal" enterkeyhint="done"' in _BASE


def test_done_in_the_middle_of_a_hebrew_word_doesnt_save_either():
    """That Enter is part of the word being composed, so the keydown lets it
    through and the form's hidden button submits. Only that button is an Enter
    from inside a field."""
    submit = _JS[_JS.index("txForm.addEventListener('submit'"):]
    guard = submit[:submit.index("if (isSubmitting) return;")]
    assert "e.submitter && e.submitter.classList.contains('submit-fallback') && confirmsTyping()" in guard
    assert "field.blur();" in guard and "return;" in guard
    assert '<button type="submit" class="submit-fallback"' in _BASE
