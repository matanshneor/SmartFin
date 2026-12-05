"""The "השבוע" card as data, for the phone app (`_week_payload`).

The site gets the card as HTML from `_week_card.html`; the app gets the same
week as data and draws it itself. The two must read the same: every sentence,
which day is open, which is locked, how tall each bar is. Each case here builds
one week, renders the template and builds the payload from the same week, and
compares what a person would read in each.
"""
import datetime
import html as html_lib
import re
from pathlib import Path

import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter
from tests._fake_db import FakeSupabase

pytestmark = pytest.mark.unit

_FAM = "11111111-1111-1111-1111-111111111111"
_ME = "22222222-2222-2222-2222-222222222222"
_OR = "33333333-3333-3333-3333-333333333333"
_WED = datetime.date(2026, 10, 7)          # Wednesday; the week: 4.10–10.10
_TPL = (Path(__file__).resolve().parent.parent / "frontend/templates/_week_card.html").read_text(encoding="utf-8")
_COLORS = {_OR: 1}


def _tx(amount, date, desc="", cat="food", recurring=False, user=None, name="", installments=None, no=None):
    return {"id": f"{amount}-{date}-{desc}", "family_id": _FAM, "amount": amount, "type": "expense",
            "date": date, "description": desc, "category_id": cat, "project_id": None,
            "is_recurring": recurring, "recurring_parent_id": None,
            "recurring_frequency": "monthly_4" if recurring else None, "recurring_end_date": None,
            "installments": installments, "installment_no": no,
            "user_id": user, "profiles": {"name": name} if user else None,
            "categories": {"name": "סופר" if cat == "food" else "דלק", "icon": "🛒" if cat == "food" else "⛽"}}


_FULL = [
    _tx(180, "2026-10-04", "מסעדה", user=_OR, name="אור כהן"), _tx(412.4, "2026-10-05"),
    _tx(250, "2026-10-05", cat="fuel"), _tx(32, "2026-10-07", "קפה"),
    _tx(5500, "2026-10-04", "שכר דירה", recurring=True),
    _tx(300, "2026-10-09", "ספה", recurring=True, installments=12, no=3),   # a day ahead, with an entry
    _tx(200, "2026-09-28", "שבוע שעבר"), _tx(90, "2026-09-21", "לפני שבועיים"),
]

# name → (rows, today, how many weeks back, are owner tags shown)
_CASES = {
    "this-week": (_FULL, _WED, 0, True),
    "this-week-without-owners": (_FULL, _WED, 0, False),
    "this-week-nothing-before": ([_tx(60, "2026-10-06", "לחם")], _WED, 0, False),
    "last-week-more-than-the-one-before": (_FULL, _WED, 1, True),
    "last-week-less-than-the-one-before": ([_tx(50, "2026-09-29"), _tx(400, "2026-09-22")], _WED, 1, False),
    "last-week-the-same": ([_tx(50, "2026-09-29"), _tx(50, "2026-09-22")], _WED, 1, False),
    "three-weeks-back-and-nothing-older": ([_tx(70, "2026-09-16", "ישן")], _WED, 3, False),
    "empty-this-week": ([_tx(300, "2026-09-29")], _WED, 0, False),
    "empty-this-week-nothing-before": ([_tx(300, "2026-09-01")], _WED, 0, False),
    "empty-past-week": ([_tx(300, "2026-09-01")], _WED, 1, False),
    # The week before it had spending: said on this week's card only
    "empty-past-week-after-a-busy-one": ([_tx(300, "2026-09-22")], _WED, 1, False),
    "only-recurring": ([_tx(5500, "2026-10-04", "שכר דירה", recurring=True)], _WED, 0, False),
}


def _both(monkeypatch, name):
    """`(the card's HTML, the payload)` of one case, from the same week."""
    rows, today, offset, owners = _CASES[name]
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(transactions=rows))
    week = db.week_spending(_FAM, today=today, offset=offset)
    with app.test_request_context():
        page = app.jinja_env.from_string(_TPL).render(week=week, member_colors=_COLORS,
                                                      show_owner={"expense": owners})
        data = app_module._week_payload(week, _COLORS, owners)
    return page, data


def _text(fragment: str) -> str:
    """What a person reads in a piece of HTML."""
    return " ".join(html_lib.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def _tag(page: str, cls: str):
    """The text of the first element with exactly this class, or `None`."""
    m = re.search(r'<(\w+)[^>]*class="%s"[^>]*>(.*?)</\1>' % re.escape(cls), page, re.S)
    return _text(m.group(2)) if m else None


@pytest.mark.parametrize("name", list(_CASES), ids=list(_CASES))
def test_the_head_and_the_totals_read_as_on_the_card(monkeypatch, name):
    page, data = _both(monkeypatch, name)
    assert data["offset"] == _CASES[name][2]
    assert _tag(page, "chart-title") == data["title"]
    assert _tag(page, "week-range") == data["range"]
    older, newer = re.findall(r'<button type="button" class="week-nav-btn"[^>]*>', page)
    assert ("disabled" not in older) == data["older"] and ("disabled" not in newer) == data["newer"]

    if data["empty"]:
        assert _tag(page, "week-empty-title") == data["empty"]["title"]
        assert _tag(page, "week-empty-sub") == data["empty"]["sub"]
        assert ('class="week-empty-add"' in page) == data["empty"]["add"]
        assert 'class="week-bars"' not in page
        return
    assert 'class="week-empty-state"' not in page
    assert _tag(page, "week-sum") == data["total"]
    compare = re.search(r'<span class="week-cmp (\w+)">(.*?)</span>', page)
    assert ({"kind": compare.group(1), "text": _text(compare.group(2))} if compare else None) == data["compare"]
    assert _tag(page, "week-fixed") == data["fixed"]


@pytest.mark.parametrize("name", [n for n in _CASES if not n.startswith("empty")],
                         ids=[n for n in _CASES if not n.startswith("empty")])
def test_the_seven_bars_read_as_on_the_card(monkeypatch, name):
    page, data = _both(monkeypatch, name)
    buttons = re.findall(r'<button type="button" class="week-day([^"]*)"(.*?)</button>', page, re.S)
    assert len(buttons) == len(data["days"]) == 7
    for (classes, rest), day in zip(buttons, data["days"]):
        words = classes.split()
        assert ("today" in words, "is-selected" in words, "future" in words, "zero" in words) == \
               (day["today"], day["selected"], day["ahead"], day["zero"])
        assert (re.search(r"\sdisabled\s", rest) is not None) == day["ahead"]
        assert html_lib.unescape(re.search(r'aria-label="([^"]*)"', rest).group(1)) == day["aria"]
        assert _tag(rest, "week-amt") == day["amount"]
        assert int(re.search(r"height: (\d+)px", rest).group(1)) == day["height"]
        assert _tag(rest, "week-lbl") == day["label"]


@pytest.mark.parametrize("name", [n for n in _CASES if not n.startswith("empty")],
                         ids=[n for n in _CASES if not n.startswith("empty")])
def test_each_days_list_reads_as_on_the_card(monkeypatch, name):
    page, data = _both(monkeypatch, name)
    details = dict(re.findall(r'<div class="week-detail" data-day="(\d)"(.*?)</div>', page, re.S))
    for i, day in enumerate(data["days"]):
        shown, detail = details.get(str(i)), day["detail"]
        assert (shown is None) == (detail is None), i
        if detail is None:
            assert day["ahead"]
            continue
        # Open is the selected day, closed every other
        assert (" hidden>" not in shown.split("<p", 1)[0]) == day["selected"]
        head = re.search(r'<p class="week-detail-head">(.*?)</p>', shown, re.S).group(1)
        spans = [_text(s) for s in re.findall(r"<span>(.*?)</span>", head, re.S)]
        assert spans == [detail["head"]] + ([detail["total"]] if detail["total"] else [])
        assert _tag(shown, "week-empty") == detail["empty"]
        items = re.findall(r"<li([^>]*)>(.*?)</li>", shown, re.S)
        assert len(items) == len(detail["rows"])
        assert bool(items) == (detail["empty"] is None)
        for (attrs, body), row in zip(items, detail["rows"]):
            assert _text(body.split('<span class="week-detail-side">')[0]) == \
                   " ".join(filter(None, [row["icon"], row["name"], row["tag"]]))
            assert ("is-fixed" in attrs) == (row["tag"] is not None)
            assert _tag(body, "week-fixed-tag") == row["tag"]
            assert _tag(body, "week-detail-amount") == row["amount"]
            pill = re.search(r'<span class="owner-pill owner-pill-sm owner-(\w+)">(.*?)</span>', body)
            assert ({"color": pill.group(1), "name": pill.group(2)} if pill else None) == \
                   (row["owner"] and {"color": str(row["owner"]["color"]), "name": row["owner"]["name"]})
            # What the edit window is opened with: the row's `data-*`
            got = {k.replace("-", "_"): html_lib.unescape(v) for k, v in re.findall(r'data-([a-z-]+)="([^"]*)"', attrs)}
            assert got == {k: str(v) for k, v in row["data"].items()}
            assert html_lib.unescape(re.search(r'aria-label="([^"]*)"', attrs).group(1)) == row["aria"]


def test_a_row_without_an_id_is_plain_text():
    """Rows gathered with the home page may come without an id (an older
    cached answer): no edit window to open, as on the card."""
    day = {"day": 4, "month": 10, "label": "א׳", "today": False, "future": False, "selected": True, "total": 20.0,
           "transactions": [{"icon": "🛒", "name": "סופר", "description": "", "amount": 20.0}], "recurring": []}
    week = {"days": [day] * 7, "total": 140.0, "recurring_total": 0, "last_week": None, "diff": None,
            "max": 20.0, "offset": 0, "has_older": False}
    row = app_module._week_payload(week, {}, False)["days"][0]["detail"]["rows"][0]
    assert row["data"] is None and row["name"] == "סופר" and row["amount"] == "-₪20"


# ─── The routes ──────────────────────────────────────────────────────────────

@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(db, "get_client", lambda: FakeSupabase(transactions=_FULL))
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(app_module.db, "get_family_members", lambda fid: [{"id": _ME, "name": "מתן"},
                                                                         {"id": _OR, "name": "אור"}])
    real = db.week_spending
    seen = []
    monkeypatch.setattr(app_module.db, "week_spending",
                        lambda fid, offset=0: seen.append(offset) or real(fid, today=_WED, offset=offset))
    c = app.test_client()
    with c.session_transaction() as sess:
        sess["user_id"] = _ME
        sess["family_id"] = _FAM
    c.seen = seen
    return c


def test_an_earlier_week_is_served_as_data(client):
    res = client.get("/api/screens/week?offset=1")
    assert res.status_code == 200 and client.seen == [1]
    week = res.get_json()
    assert (week["offset"], week["title"], week["range"]) == (1, "שבוע שעבר", "27.9 – 3.10")
    assert week["total"] == "₪200" and week["newer"] is True
    assert res.headers["Cache-Control"] == "no-store"


def test_the_week_route_refuses_nonsense_and_strangers(client):
    for bad in ("-1", "abc", "5000"):
        res = client.get(f"/api/screens/week?offset={bad}")
        assert res.status_code == 422 and res.get_json()["error"], bad
    assert client.seen == []
    with client.session_transaction() as sess:
        sess.clear()
    assert client.get("/api/screens/week?offset=1", headers={"X-SF-Client": "ios/1.0.0"}).status_code == 401
    assert client.seen == []


def test_a_week_that_cannot_be_read_says_so(client, monkeypatch):
    def down(fid, offset=0):
        raise db.DataUnavailable("week_spending")
    monkeypatch.setattr(app_module.db, "week_spending", down)
    res = client.get("/api/screens/week?offset=2")
    assert res.status_code == 503 and res.get_json() == {"error": "לא הצלחנו לטעון את השבוע — נסו שוב"}


def test_the_site_still_gets_the_card_as_html(client):
    res = client.get("/api/week?offset=1")
    assert res.status_code == 200 and ">שבוע שעבר</h2>" in res.get_data(as_text=True)
    assert client.get("/api/week?offset=abc").status_code == 422
