"""Runs `frontend/static/js/address.js` (what a page reads from its address) in
Node, for the tests that compare it with the server's own rules.

    address("monthArgs", "?year=2026&month=9", {"year": 2026, "month": 12, "day": 4})
    addresses([("viewUrlFor", "/projects/x"), ...])     # many at once, one Node

Only the parts with no page in them: what is written into a page (`fill`) is
checked in a browser (`tests/test_two_services.py`)."""
import json
import subprocess
from pathlib import Path

_JS = Path(__file__).resolve().parent.parent / "frontend/static/js/address.js"

_HARNESS = """
global.window = { location: { href: 'https://smartfin.test/' } };
eval(require('fs').readFileSync(process.argv[1], 'utf8'));
const calls = JSON.parse(require('fs').readFileSync(0, 'utf8'));
console.log(JSON.stringify(calls.map(function (c) {
    const out = window.sfAddress[c[0]].apply(null, c.slice(1));
    return out === undefined ? null : out;
})));
"""


def addresses(calls):
    out = subprocess.run(["node", "-e", _HARNESS, str(_JS)], input=json.dumps([list(c) for c in calls]),
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def address(fn, *args):
    return addresses([(fn, *args)])[0]


def month_page(query="", today=None):
    """What the month page says for `/month?<query>` (`sfAddress.monthPage`):
    its title, name, arrows, "back to the current month", the words of an
    empty month. `today`: a `date`, by default the server's (`clock`)."""
    if today is None:
        from backend import clock
        today = clock.now().date()
    t = {"year": today.year, "month": today.month, "day": today.day}
    return address("monthPage", ("?" + query) if query else "", t)


def view_url(path):
    """The address of the data of the screen at `path` (`sfAddress.viewUrlFor`)."""
    return address("viewUrlFor", "https://smartfin.test" + path)
