"""Two services: the pages are files (the frontend/backend split, step 4).

Every page is rendered once (`frontend/build.py`) and served by the frontend
service (`deploy/frontend/Caddyfile`); what a page used to get from the server
per address is read from the address by `js/address.js`, and where an address
goes for this session (signed out → the sign-in form, …) is asked of the
server's gate (`X-SF-Gate`, `_page` in app.py). What is checked here:

  · the files are byte for byte what the server itself serves for each route,
    for any family and any visitor, so moving the public address between the
    two services changes nothing a browser can see;
  · the route map, the Caddyfile and the server's routes agree;
  · the gate answers as the page routes do, and touches no token;
  · the security headers in the Caddyfile are the server's;
  · `address.js` reads a month, its arrows and a screen's data address from
    the address exactly as the server's own rules (`_month_args`,
    `_month_calendar`, `url_for`) did, on the same addresses and dates;
  · merging this changes nothing in how the existing service is built.
"""
import json
import re
import subprocess
from datetime import date, datetime
from pathlib import Path

import pytest
from flask import url_for

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter, STATIC_PAGES

from _address import addresses

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_CADDY = (_ROOT / "deploy/frontend/Caddyfile").read_text(encoding="utf-8")
_PROJECT = "11111111-2222-3333-4444-555555555555"

import sys
sys.path.insert(0, str(_ROOT / "frontend"))
import build as frontend_build      # noqa: E402


def _sample(path: str) -> str:
    return path.replace("<id>", _PROJECT)


@pytest.fixture(scope="module")
def dist(tmp_path_factory):
    out = tmp_path_factory.mktemp("dist")
    frontend_build.build(out)
    return out


@pytest.fixture
def signed_in(monkeypatch):
    """A test client per family, signed in, with nothing of the database
    reachable but the settings the page's frame reads."""
    limiter.reset()
    app.config["TESTING"] = True
    monkeypatch.setattr(app_module, "family_settings", lambda: dict(db.DEFAULT_FAMILY_SETTINGS))
    monkeypatch.setattr(db, "get_family_members", lambda fid: [{"id": "u", "name": "x"}])

    def make(family="fam-a", user="aaaaaaaa-0000-0000-0000-000000000001", name="צופיה"):
        c = app.test_client()
        with c.session_transaction() as sess:
            sess["user_id"] = user
            sess["family_id"] = family
            sess["user_name"] = name
        return c
    return make


# ─── Merging changes nothing in how the existing service is built ───────────

def test_nothing_at_the_root_changes_how_the_backend_is_built():
    """Railway builds the existing service from the repository root: a
    Dockerfile, `railway.json`/`railway.toml`, a Caddyfile or a Railpack/Nixpacks
    file there would change how it is built on the next push. The frontend's
    live in `deploy/frontend/`, and its service points at them."""
    for name in ("Dockerfile", "railway.json", "railway.toml", "Caddyfile", "nixpacks.toml",
                 "railpack.json", ".dockerignore"):
        assert not (_ROOT / name).exists(), name
    procfile = (_ROOT / "Procfile").read_text(encoding="utf-8")
    assert "web: gunicorn backend.app:app --bind 0.0.0.0:$PORT --workers 4 --preload --timeout 120 --max-requests 500 --max-requests-jitter 50" in procfile
    assert (_ROOT / "deploy/frontend/Dockerfile").exists()


# ─── The build ──────────────────────────────────────────────────────────────

def test_every_page_has_its_file_and_every_route_a_page(dist):
    assert sorted(p.stem for p in (dist / "pages").glob("*.html")) == sorted(STATIC_PAGES)
    routed = {p for r in frontend_build.ROUTES for p in r["pages"]}
    assert routed == set(STATIC_PAGES), "a page no address reaches, or an address with no page"
    assert json.loads((dist / "routes.json").read_text(encoding="utf-8"))["routes"] == frontend_build.ROUTES
    for f in ("css/style.css", "js/core.js", "js/address.js", "sw.js", "manifest.json", "icons/icon-180.png"):
        assert (dist / "static" / f).exists(), f


def _flask_rule(path):
    adapter = app.url_map.bind("localhost")
    endpoint, _ = adapter.match(_sample(path), method="GET")
    return endpoint


def test_the_route_map_is_the_servers_routes():
    """Every address in the map is a page route on the server, and every route
    the server answers with a file (`_page`) is in the map."""
    mapped = {_flask_rule(r["path"]) for r in frontend_build.ROUTES}
    import inspect
    pages = {name for name, fn in app.view_functions.items()
             if re.search(r"\b_page\(", inspect.getsource(fn))}
    assert mapped == pages | {"dashboard"} - {""}, (mapped ^ pages)


def test_the_pages_are_the_servers_pages_for_every_family(dist, signed_in):
    """Byte for byte: what the frontend serves from its file is what the server
    writes for the same route, for two families, signed in."""
    for route in frontend_build.ROUTES:
        if route["path"] in ("/", "/login", "/signup"):
            continue                    # signed in: a redirect, or the home (below)
        for who in (signed_in(), signed_in("fam-b", "bbbbbbbb-0000-0000-0000-000000000002", "נחמיה")):
            for query in ("", "?year=2026&month=9&welcome=1&invite=K4F2QX&reset=1"):
                r = who.get(_sample(route["path"]) + query)
                assert r.status_code == 200, (route, r.status_code)
                (page,) = route["pages"]
                assert r.get_data(as_text=True) == (dist / "pages" / f"{page}.html").read_text(encoding="utf-8"), \
                    f"{route['path']}{query}: the server's page and the file differ"
    home = signed_in().get("/?welcome=1")
    assert home.get_data(as_text=True) == (dist / "pages/home.html").read_text(encoding="utf-8")


@pytest.mark.parametrize("path,page", [("/?intro=1", "landing"), ("/login", "login"), ("/login?reset=1", "login"),
                                       ("/signup", "signup"), ("/signup?invite=K4F2QX", "signup"),
                                       ("/privacy", "privacy"), ("/terms", "terms"),
                                       ("/reset-password", "reset-password")])
def test_the_pages_before_signing_in_are_the_servers(dist, path, page):
    limiter.reset()
    c = app.test_client()
    c.set_cookie("sf_last_id", "someone@example.com")
    r = c.get(path)
    assert r.status_code == 200
    assert r.get_data(as_text=True) == (dist / "pages" / f"{page}.html").read_text(encoding="utf-8")


def test_the_built_pages_carry_nothing_of_anyone(dist):
    for f in (dist / "pages").glob("*.html"):
        html = f.read_text(encoding="utf-8")
        for word in ("fam-a", "aaaaaaaa", "צופיה", "someone@example.com", "K4F2QX", "user_id", "family_id"):
            assert word not in html, (f.name, word)
        assert "{{" not in html and "{%" not in html, f.name


# ─── The gate ───────────────────────────────────────────────────────────────

def _gate(client, path):
    r = client.get(path, headers={"X-SF-Gate": "1"})
    return r.status_code, r.headers.get("X-SF-Page"), r.headers.get("Location"), r.get_data(as_text=True)


def test_the_gate_answers_as_the_pages_do(signed_in, monkeypatch):
    limiter.reset()
    anon = app.test_client()
    assert _gate(anon, "/month")[:3] == (302, None, "/login")
    assert _gate(anon, f"/projects/{_PROJECT}/edit")[:3] == (302, None, "/login")
    assert _gate(anon, "/")[:2] == (200, "landing")
    assert _gate(anon, "/?app=1")[:3] == (302, None, "/login")
    assert _gate(anon, "/login")[:2] == (200, "login")
    known = app.test_client()
    known.set_cookie("sf_returning", "1")
    assert _gate(known, "/")[:3] == (302, None, "/login")
    assert _gate(known, "/?intro=1")[:2] == (200, "landing")

    me = signed_in()
    for route in (r for r in frontend_build.ROUTES if r["gate"]):
        status, page, location, body = _gate(me, _sample(route["path"]))
        if route["path"] in ("/login", "/signup"):
            assert (status, location) == (302, "/")
        else:
            assert (status, page) == (200, route["pages"][-1]), route
            assert body == "", "the gate answers with a name, not a page"
    nobody = signed_in(family=None)
    assert _gate(nobody, "/")[:2] == (200, "backend"), "the home with no family is still written per visitor"
    assert _gate(nobody, "/import")[:3] == (302, None, "/onboarding")


def test_the_gate_refreshes_no_token(signed_in, monkeypatch):
    """A 200 from the gate never reaches the browser, so a cookie written there
    would be lost: no refresh, no query."""
    monkeypatch.setattr(db, "refresh_session", lambda *a: pytest.fail("refreshed at the gate"))
    monkeypatch.setattr(app_module, "family_settings", lambda: pytest.fail("a query at the gate"))
    c = signed_in()
    with c.session_transaction() as sess:
        sess["access_token"] = "old"
        sess["refresh_token"] = "r"
        sess["token_expires_at"] = 0
    assert _gate(c, "/month")[:2] == (200, "month")


def test_a_client_cannot_name_the_page_itself():
    assert "request_header -X-SF-Page" in _CADDY and "request_header -X-SF-Gate" in _CADDY


# ─── The Caddyfile ──────────────────────────────────────────────────────────

def _caddy_block(name):
    m = re.search(r"@%s \{(.*?)\n\t\}" % name, _CADDY, re.S)
    return m.group(1)


def test_the_caddyfile_serves_the_route_map():
    gated = re.search(r"path_regexp (\S+)", _caddy_block("gated")).group(1)
    opened = re.search(r"path (.+)", _caddy_block("open")).group(1).split()
    for route in frontend_build.ROUTES:
        path = _sample(route["path"])
        if route["gate"]:
            assert re.match(gated, path), path
            assert path not in opened
        else:
            assert not re.match(gated, path) and path in opened, path
    for other in ("/onboarding", "/join/K4F2QX", "/api/frame", "/month/", "/projects/", "/projects/a/b/edit",
                  "/receipts/x", "/health", "/internal/push/daily", "/logout"):
        assert not re.match(gated, other) and other not in opened, f"{other} belongs to the backend"
    files = re.search(r"@file header_regexp page X-SF-Page \^\((.+?)\)\$", _CADDY).group(1).split("|")
    assert sorted(files) == sorted({p for r in frontend_build.ROUTES if r["gate"] for p in r["pages"]})
    nostore = re.search(r"@nostore header_regexp X-SF-Page \^\((.+?)\)\$", _CADDY).group(1).split("|")
    assert sorted(nostore) == sorted(frontend_build.NO_STORE)


def test_no_store_is_where_the_server_sends_it(dist):
    limiter.reset()
    c = app.test_client()
    for path, page in (("/", "landing"), ("/login", "login"), ("/signup", "signup"), ("/privacy", "privacy")):
        sent = c.get(path).headers.get("Cache-Control")
        assert (sent == "no-store") == (page in frontend_build.NO_STORE), (path, sent)


def test_the_security_headers_are_the_servers(dist):
    limiter.reset()
    snippet = (dist / "headers.caddy").read_text(encoding="utf-8")
    page = app.test_client().get("/privacy")
    with app.test_request_context("/"):
        headers = app_module.security_headers()
    assert "Content-Security-Policy" in "".join(headers) and "X-Frame-Options" in headers
    for name, value in headers.items():
        assert f"\t?{name} {json.dumps(value)}\n" in snippet, name
        assert page.headers.get(name) == value, name
    assert snippet.count("\t?") == len(headers)
    assert "import {$SITE_ROOT:/srv}/headers.caddy" in _CADDY


def test_the_visitors_address_reaches_the_backend_as_the_edge_sent_it():
    """The backend reads the visitor from `X-Forwarded-For` ("<client>, <edge>",
    ProxyFix x_for=2, tests/test_client_ip.py). Caddy would replace it with the
    address it was reached from; passed on unchanged, the backend sees what it
    sees when the edge reaches it directly (checked against a running Caddy:
    docs/two-services.md)."""
    snippet = _CADDY[_CADDY.index("(forwarded) {"):_CADDY.index("(to_backend)")]
    for h in ("X-Forwarded-For", "X-Forwarded-Proto", "X-Forwarded-Host"):
        assert f"header_up {h} {{http.request.header.{h}}}" in snippet
    assert _CADDY.count("import forwarded") == 2, "to the backend, and to its gate"
    assert "x_for=2" in (_ROOT / "backend/app.py").read_text(encoding="utf-8")


# ─── What a page reads from its address, against the server's own rules ────

_TODAYS = [date(2026, 12, 4), date(2026, 1, 1), date(2027, 6, 30)]
_QUERIES = ["", "year=2026&month=9", "year=2026&month=12", "year=2027&month=1", "year=2025&month=12",
            "month=3", "year=2024", "year=abc&month=99", "year=2026&month=0", "year=2026&month=13",
            "year=1969&month=5", "year=2101&month=5", "year=1970&month=1", "year=2100&month=12",
            "year=+2026&month=09", "year=%202026%20&month=7", "year=2_026&month=1_0", "year=2026&month=-1",
            "year=2026.0&month=5", "year=&month=", "month=2&year=2026", "year=2026&year=2020&month=4",
            "year=99999999999999999999&month=5"]


def _python_month(query, today, monkeypatch):
    monkeypatch.setattr(app_module.clock, "now", lambda: datetime(today.year, today.month, today.day, 12, 0))
    with app.test_request_context("/month?" + query):
        y, m = app_module._month_args()
        cal = app_module._month_calendar(y, m)
        prev = (y, m - 1) if m > 1 else (y - 1, 12)
        nxt = (y, m + 1) if m < 12 else (y + 1, 1)
        return {"year": y, "month": m, "label": cal["month_label"], "is_current": cal["is_current"],
                "is_future": cal["is_future"],
                "prev": url_for("month_view", year=prev[0], month=prev[1]),
                "next": url_for("month_view", year=nxt[0], month=nxt[1])}


def test_a_month_is_read_from_the_address_as_the_server_reads_it(monkeypatch):
    calls, expected = [], []
    for today in _TODAYS:
        t = {"year": today.year, "month": today.month, "day": today.day}
        for q in _QUERIES:
            expected.append(_python_month(q, today, monkeypatch))
            calls.append(("monthArgs", "?" + q, t))
    args = addresses(calls)
    cal_calls = []
    for (fn, q, t), a in zip(calls, args):
        cal_calls.append(("monthCalendar", a["year"], a["month"], t))
    cals = addresses(cal_calls)
    hrefs = addresses([c for cal in cals for c in (("monthHref", cal["prev"]), ("monthHref", cal["next"]))])
    for i, (want, a, cal) in enumerate(zip(expected, args, cals)):
        got = {"year": a["year"], "month": a["month"], "label": cal["month_label"],
               "is_current": cal["is_current"], "is_future": cal["is_future"],
               "prev": hrefs[2 * i], "next": hrefs[2 * i + 1]}
        assert got == want, (calls[i], got, want)


def test_the_israeli_day_is_today_not_the_phones():
    """23:30 UTC on 31 December is already 1 January in Israel (and 22:30 in
    summer is already the next day), whatever the phone's own time zone."""
    out = addresses([("now", None)])
    assert set(out[0]) == {"year", "month", "day"}
    harness = """
    global.window = { location: { href: 'https://smartfin.test/' } };
    eval(require('fs').readFileSync(process.argv[1], 'utf8'));
    console.log(JSON.stringify([window.sfAddress.now(new Date('2026-12-31T23:30:00Z')),
                                window.sfAddress.now(new Date('2026-07-31T21:30:00Z')),
                                window.sfAddress.now(new Date('2026-07-31T20:30:00Z'))]));
    """
    got = json.loads(subprocess.run(["node", "-e", harness, str(_ROOT / "frontend/static/js/address.js")],
                                    capture_output=True, text=True, check=True, env={"TZ": "America/New_York",
                                                                                    "PATH": "/usr/bin:/bin:/opt/node22/bin:/usr/local/bin"}).stdout)
    assert got == [{"year": 2027, "month": 1, "day": 1}, {"year": 2026, "month": 8, "day": 1},
                   {"year": 2026, "month": 7, "day": 31}]


_VIEW_URLS = ["/", "/?welcome=1", "/?welcome=2", "/?intro=1&welcome=1", "/month", "/month?year=2026&month=9",
              "/month?month=9", "/month?year=2026", "/month?month=3&year=2025", "/month?year=abc", "/months",
              "/projects", "/settings", f"/projects/{_PROJECT}", f"/projects/{_PROJECT}/edit",
              "/projects/new", "/import", "/login"]


def _python_view_url(path):
    """What the page routes wrote into `data-view-url` before (git: d6044eb)."""
    with app.test_request_context(path):
        from flask import request
        p = request.path
        if p == "/":
            return url_for("api_screen_home", **({"welcome": "1"} if request.args.get("welcome") == "1" else {}))
        if p == "/month":
            return url_for("api_screen_month", **{k: request.args[k] for k in ("year", "month") if k in request.args})
        if p in ("/months", "/projects", "/settings"):
            return url_for({"/months": "api_screen_months", "/projects": "api_screen_projects",
                            "/settings": "api_screen_settings"}[p])
        m = re.match(r"^/projects/([^/]+)(/edit)?$", p)
        if m and m.group(1) != "new":
            return url_for("api_screen_project_edit" if m.group(2) else "api_screen_project", project_id=m.group(1))
        return None


def test_a_screens_data_address_is_the_one_the_server_wrote():
    got = addresses([("viewUrlFor", "https://smartfin.test" + u) for u in _VIEW_URLS])
    assert got == [_python_view_url(u) for u in _VIEW_URLS]


# ─── Written into the page, in a browser ────────────────────────────────────

_BROWSER = r"""
const { chromium } = require('playwright');
(async () => {
    const cases = JSON.parse(require('fs').readFileSync(0, 'utf8'));
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.addScriptTag({ content: require('fs').readFileSync(process.argv[1], 'utf8') });
    const out = await p.evaluate((cases) => cases.map((c) => {
        const doc = new DOMParser().parseFromString(c.html, 'text/html');
        window.sfAddress.fill(doc, c.url, c.today);
        window.sfAddress.fill(doc, c.url, c.today);          // twice: the same
        const q = (s) => doc.querySelector(s);
        const tpl = doc.getElementById('tplTxScreen');
        const sub = q('.hero-subtitle');
        return {
            title: doc.title,
            default_month: q('main').getAttribute('data-default-month'),
            label: q('.hero-title') && q('.hero-title').textContent,
            subtitle: sub && sub.innerHTML.trim(),
            prev: q('a[aria-label="חודש קודם"]') && q('a[aria-label="חודש קודם"]').getAttribute('href'),
            next: q('a[aria-label="חודש הבא"]') && q('a[aria-label="חודש הבא"]').getAttribute('href'),
            recap: q('#monthRecapBtn') ? q('#monthRecapBtn').getAttribute('data-month-recap') : null,
            empty: q('#monthEmpty .empty-text') && q('#monthEmpty .empty-text').textContent,
            empty_sub: q('#monthEmpty') && Array.prototype.map.call(doc.querySelectorAll('#monthEmpty .empty-sub'),
                function (e) { return e.textContent.replace(/\s+/g, ' ').trim(); }),
            tx_month: tpl ? tpl.content.querySelector('.tx-screen-month').textContent : null,
            view_url: q('main [data-view-url]') && q('main [data-view-url]').getAttribute('data-view-url'),
        };
    }), cases);
    console.log(JSON.stringify(out));
    await b.close();
})().catch((e) => { console.error(String(e)); process.exit(3); });
"""


def _browser(cases):
    try:
        out = subprocess.run(["node", "-e", _BROWSER, str(_ROOT / "frontend/static/js/address.js")],
                             input=json.dumps(cases), capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.TimeoutExpired):
        pytest.skip("no Node here")
    if out.returncode != 0:
        pytest.skip("no browser here (Playwright with Chromium): " + out.stderr[-200:])
    return json.loads(out.stdout)


def test_the_month_page_is_written_as_the_server_wrote_it(dist, monkeypatch):
    """The page from its file, filled for an address and a day, against what
    `month_view.html` wrote from `_month_calendar` before (git: d6044eb)."""
    html = (dist / "pages/month.html").read_text(encoding="utf-8")
    cases, expected = [], []
    for today in _TODAYS:
        t = {"year": today.year, "month": today.month, "day": today.day}
        for q in ("", "year=2026&month=9", "year=2027&month=1", "year=2026&month=12", "year=abc&month=99",
                  "year=2025&month=1"):
            w = _python_month(q, today, monkeypatch)
            current, future = w["is_current"], w["is_future"]
            key = "%04d-%02d" % (w["year"], w["month"])
            if current:
                subtitle = "החודש הנוכחי"
            else:
                subtitle = ('<a href="/month" class="back-to-current"' + (' data-older="true"' if future else '') + '>'
                            + ("→ חזרה לחודש הנוכחי" if future else "חזרה לחודש הנוכחי ←") + "</a>")
            expected.append({
                "title": "SmartFin+\u200e – " + w["label"], "default_month": None if current else key,
                "label": w["label"], "subtitle": subtitle, "prev": w["prev"], "next": w["next"],
                "recap": None if (current or future) else key,
                "empty": "אין עדיין עסקאות החודש" if current else "לא נרשמו עסקאות ב" + w["label"],
                "empty_sub": (["הוסיפו עסקה ראשונה עם + למטה, וכאן יופיע הפירוט: מאיפה הגיע הכסף, לאן הלך, ומי הוציא מה."]
                              if current else ["אפשר לדפדף לחודש אחר עם החצים למעלה, או לחזור לחודש הנוכחי."]),
                "tx_month": w["label"], "view_url": _python_view_url("/month" + ("?" + q if q else "")),
            })
            cases.append({"html": html, "url": "https://smartfin.test/month" + ("?" + q if q else ""), "today": t})
    got = _browser(cases)
    for c, g, w in zip(cases, got, expected):
        assert g == w, (c["url"], c["today"])


def test_every_screen_gets_its_data_address_written_in(dist):
    cases = []
    for page, url in (("home", "/?welcome=1"), ("home", "/"), ("months", "/months"), ("projects", "/projects"),
                      ("project", f"/projects/{_PROJECT}"), ("project-edit", f"/projects/{_PROJECT}/edit"),
                      ("settings", "/settings")):
        html = (dist / "pages" / f"{page}.html").read_text(encoding="utf-8")
        assert 'data-view-url=""' in html, page
        cases.append({"html": html, "url": "https://smartfin.test" + url, "today": None})
    got = _browser(cases)
    assert [g["view_url"] for g in got] == [_python_view_url(c["url"][len("https://smartfin.test"):]) for c in cases]


def test_the_gate_header_means_nothing_outside_the_page_routes(signed_in, monkeypatch):
    """While the backend is still reachable directly, anyone can send the
    header: on an API call or a POST it must be an ordinary request."""
    with app.test_request_context("/api/frame", headers={"X-SF-Gate": "1"}):
        assert not app_module._gate_request()
    with app.test_request_context("/login", method="POST", headers={"X-SF-Gate": "1"}):
        assert not app_module._gate_request()
    with app.test_request_context("/month", headers={"X-SF-Gate": "1"}):
        assert app_module._gate_request()
    served = {app.url_map.bind("").match(_sample(r["path"]))[0] for r in frontend_build.ROUTES if r["gate"]}
    assert served == set(app_module._GATED_ENDPOINTS)


def test_a_built_page_never_names_the_machine_it_was_built_on(dist):
    """Found on the first real build (4.12): `og:image` was written with
    `_external=True`, so the file said `https://localhost/...`."""
    for page in (dist / "pages").glob("*.html"):
        html = page.read_text(encoding="utf-8")
        assert "localhost" not in html, page.name
    assert f'property="og:image" content="{app_module.PUBLIC_SITE_URL}/static/icons/og-image.png?v=' in \
        (dist / "pages" / "login.html").read_text(encoding="utf-8")
    assert app_module.PUBLIC_SITE_URL.startswith("https://")
    for template in (_ROOT / "frontend/templates").glob("*.html"):
        assert "_external" not in template.read_text(encoding="utf-8"), template.name


# ─── Speed: nothing is compressed per request, nothing of the API is kept ───

def test_every_text_file_is_compressed_once_at_build(dist):
    """The frontend compressed the stylesheet again for every phone that asked
    (Matan, 5.12: "as fast and efficient as it can be"). Now once, at the
    strongest level, at build."""
    import gzip
    css = dist / "static/css/style.css"
    packed = css.with_name("style.css.gz")
    assert gzip.decompress(packed.read_bytes()) == css.read_bytes()
    assert packed.stat().st_size < css.stat().st_size / 4
    for page in (dist / "pages").glob("*.html"):
        assert page.with_name(page.name + ".gz").exists(), page.name
    assert not (dist / "static/icons/icon-180.png.gz").exists(), "an image is already compressed"
    try:
        import brotli
    except ImportError:
        return
    assert brotli.decompress(css.with_name("style.css.br").read_bytes()) == css.read_bytes()


def test_the_frontend_serves_the_compressed_copies():
    servers = re.findall(r"file_server(?: \{\n\s*precompressed br gzip\n\s*\})?", _CADDY)
    assert len(servers) == 4 and all("precompressed br gzip" in s for s in servers)
    assert "requirements.txt brotli" in (_ROOT / "deploy/frontend/Dockerfile").read_text(encoding="utf-8")


def test_an_api_answer_is_never_kept_by_a_browser_or_a_proxy(signed_in):
    anon = app.test_client()
    assert anon.get("/api/frame").headers["Cache-Control"] == "no-store"          # 401 too
    assert anon.get("/api/auth/remembered").headers["Cache-Control"] == "no-store"
    assert "Cache-Control" not in anon.get("/privacy").headers, "a page keeps its own rules"
