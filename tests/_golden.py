"""What each screen's API sent while the page built on the server still existed.

Until 12.2026 every signed-in screen had two versions: the page the server built
(`month.html`, `settings.html`, …) and the fixed page filled from
`/api/screens/<name>`. The tests in `test_screen_*_api.py` read both and checked
that a person read the same thing in each: every amount, every sentence, every
link. When the old pages were deleted, what those tests had proven was frozen
here: `tests/golden/<screen>.json` holds, for each case the tests build, the
payload that matched the old page word for word. A test now checks the API
against it, so a change in wording or in rounding fails exactly as it failed
when the old page was still there to compare with.

A deliberate change of wording is recorded again with
`SF_GOLDEN_RECORD=1 pytest tests/test_screen_<name>_api.py`, and the diff of the
JSON file is what a reviewer reads.
"""
import json
import os
from pathlib import Path

_DIR = Path(__file__).resolve().parent / "golden"
_cache = {}


def golden(screen, case, payload, parts):
    """The parts of the payload this case sent when the old page was proven to
    match it. In recording mode, stores `payload`'s parts as that and returns
    them."""
    path = _DIR / f"{screen}.json"
    if os.environ.get("SF_GOLDEN_RECORD") == "1":
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        data.setdefault(case, {}).update({p: payload[p] for p in parts})
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        _cache.pop(screen, None)
        return data[case]
    if screen not in _cache:
        _cache[screen] = json.loads(path.read_text(encoding="utf-8"))
    assert case in _cache[screen], f"no recorded payload for {screen}/{case}"
    missing = [p for p in parts if p not in _cache[screen][case]]
    assert not missing, f"nothing recorded for {screen}/{case}: {missing}"
    return _cache[screen][case]
