"""SmartFin+ at smartfinplus.com (Matan, 6.12): the name, and the site's one address.

  · the name is written with its plus wherever a person reads it, and with the
    mark that keeps the plus on the name's right in a Hebrew line;
  · a mailed link leads to the site's public address, whatever address asked;
  · `www.` and (behind a switch) the first Railway address lead there: checked
    against a running Caddy, the version the frontend service ships;
  · no cookie names a domain, and the installed app's addresses are relative.

The mail's sender is in tests/test_owner_notify.py, the invitation's link in
tests/test_invite_link.py, the email-change link in tests/test_account_contact.py.
"""
import html
import http.client
import http.server
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import flask
import pytest

from backend import app as app_module
from backend import supabase_config as db
from backend.app import app, limiter
from frontend import build as frontend_build

pytestmark = pytest.mark.unit

_ROOT = Path(__file__).resolve().parent.parent
_LRM = "‎"
_SITE = "https://smartfinplus.com"
_FIRST = "smartfin.up.railway.app"


# ─── The name ───────────────────────────────────────────────────────────────

def _read_by_people():
    """Every file whose words reach a person: the templates, the scripts, the
    service worker, the manifest."""
    yield from sorted((_ROOT / "frontend/templates").glob("*.html"))
    yield from sorted((_ROOT / "frontend/static/js").glob("*.js"))
    yield _ROOT / "frontend/static/sw.js"
    yield _ROOT / "frontend/static/manifest.json"


def test_the_name_is_written_with_its_plus_and_its_mark():
    """"SmartFin+" at the end of a Latin run inside a right-to-left line is
    drawn as "+SmartFin": the plus has no direction of its own and takes the
    line's. A left-to-right mark after it keeps it where it was written. So the
    name is never written bare: `SmartFin+&lrm;` in a template's HTML,
    `SmartFin+\\u200e` inside a string (Jinja's, a script's, the manifest's)."""
    found = 0
    for path in _read_by_people():
        text = path.read_text(encoding="utf-8")
        if path.suffix == ".html":
            text = re.sub(r"\{#.*?#\}", "", text, flags=re.S)
        for m in re.finditer("SmartFin", text):
            found += 1
            after = text[m.end():m.end() + 7]
            if text[m.start() - 8:m.start()] == "subject=":       # a mail's subject, in an address
                assert after.startswith("%2B"), path.name
                continue
            assert after.startswith(("+&lrm;", "+\\u200e")), \
                f"{path.name}: {text[max(0, m.start() - 30):m.end() + 12]!r}"
    assert found > 60, "the files that name the site were not read"


def test_a_page_as_served_keeps_the_plus_on_the_names_right():
    """The same on the pages as a browser reads them: once the HTML is decoded,
    every "SmartFin+" is followed by U+200E. This is where a mark written the
    wrong way for its place shows: `&lrm;` inside a Jinja string comes out as
    the text "&amp;lrm;"."""
    with app.test_request_context("/"):
        pages = {name: app_module.render_static_page(name) for name in app_module.STATIC_PAGES}
    assert len(pages) > 10
    for name, page in pages.items():
        assert "&amp;lrm;" not in page and "\\u200e" not in page, name
        text = html.unescape(page)
        names = [m for m in re.finditer("SmartFin", text) if text[m.start() - 8:m.start()] != "subject="]
        assert names, f"{name} never says whose page it is"
        for m in names:
            assert text[m.end():m.end() + 2] == "+" + _LRM, (name, text[max(0, m.start() - 30):m.end() + 12])


def test_the_installed_app_carries_the_name_and_only_relative_addresses():
    """The name under the icon; and every address in the manifest is relative,
    so the same file installs the site from whatever address serves it."""
    manifest = json.loads((_ROOT / "frontend/static/manifest.json").read_text(encoding="utf-8"))
    assert manifest["short_name"] == "SmartFin+" + _LRM
    assert manifest["name"].startswith("SmartFin+" + _LRM + " – ")
    addresses = ([manifest["id"], manifest["start_url"], manifest["scope"]]
                 + [s["url"] for s in manifest["shortcuts"]] + [i["src"] for i in manifest["icons"]])
    assert len(addresses) >= 7
    for address in addresses:
        assert address.startswith("/") and not address.startswith("//"), address


# ─── One public address for every link that leaves the site ─────────────────

def test_the_reset_link_leads_to_the_sites_address_whatever_address_asked(monkeypatch):
    """The link in the mail was built from the address the request came to
    (`request.host_url`): asked at the first Railway address it led back there,
    and a `Host` header is whatever the sender wrote. Now `PUBLIC_SITE_URL`."""
    seen = []
    monkeypatch.setattr(db, "send_reset_email", lambda email, redirect_to: seen.append(redirect_to) or (True, None))
    monkeypatch.setattr(app_module, "PUBLIC_SITE_URL", "https://site.example")
    limiter.reset()
    client = app.test_client()
    for host in (_FIRST, "evil.example"):
        res = client.post("/api/auth/forgot", json={"email": "someone@example.com"},
                          headers={"Host": host, "X-Forwarded-Host": host})
        assert res.status_code == 200
    limiter.reset()
    assert seen == ["https://site.example/reset-password"] * 2


@pytest.mark.parametrize("value,expected", [("", _SITE), ("https://staging.example/", "https://staging.example")])
def test_the_public_address_is_the_environments_and_the_site_without_one(value, expected):
    """Read once, when the server starts: `PUBLIC_SITE_URL`, without a closing
    slash, and the site's own address when it is empty or missing. The pages'
    share tags and the invitation's link take the same value (`public_url`)."""
    env = dict(os.environ, SECRET_KEY="not-a-secret", PUBLIC_SITE_URL=value)
    out = subprocess.run(
        [sys.executable, "-c",
         "from backend.app import PUBLIC_SITE_URL, app; print(PUBLIC_SITE_URL, app.jinja_env.globals['public_url'])"],
        cwd=_ROOT, env=env, capture_output=True, text=True, timeout=120)
    assert out.stdout.split() == [expected, expected], out.stderr[-600:]


def test_the_pages_hand_the_public_address_to_the_invitation():
    """`clipboard.js` builds the invitation's link from `data-public-url` on its
    own tag (tests/test_invite_link.py): both pages that load it write it."""
    with app.test_request_context("/"):
        page = app_module.render_static_page("settings")
    tag = re.search(r'<script src="[^"]*js/clipboard\.js[^"]*" data-public-url="([^"]*)"', page)
    assert tag and tag.group(1) == app_module.PUBLIC_SITE_URL
    onboarding = (_ROOT / "frontend/templates/onboarding.html").read_text(encoding="utf-8")
    assert "js/clipboard.js') }}\" data-public-url=\"{{ public_url }}\"" in onboarding


def test_the_public_address_reaches_the_frontends_build():
    """The pages are files, rendered when the frontend's image is built: the
    variable has to be passed into that build, or the pages keep the default."""
    docker = (_ROOT / "deploy/frontend/Dockerfile").read_text(encoding="utf-8")
    assert "ARG PUBLIC_SITE_URL" in docker and 'PUBLIC_SITE_URL="$PUBLIC_SITE_URL"' in docker
    for path in ("deploy/frontend/Dockerfile", "backend/app.py", "frontend/build.py"):
        assert "SF_PUBLIC_URL" not in (_ROOT / path).read_text(encoding="utf-8"), f"{path}: the variable's old name"


def test_no_cookie_names_a_domain():
    """Each cookie belongs to the address that set it. One with a domain written
    into it would not be sent back at the site's new address at all."""
    assert not app.config.get("SESSION_COOKIE_DOMAIN")
    with app.test_request_context("/", base_url=_SITE):
        flask.session["user_id"] = "someone"
        response = app.make_response("ok")
        app_module._remember_device(response, "someone@example.com")
        app.session_interface.save_session(app, flask.session, response)
    cookies = response.headers.getlist("Set-Cookie")
    assert len(cookies) == 3, cookies
    for cookie in cookies:
        assert "domain=" not in cookie.lower(), cookie


# ─── `www.` and the first address lead to the site ──────────────────────────

_CADDYFILE = _ROOT / "deploy/frontend/Caddyfile"
_CADDY_BIN = os.environ.get("CADDY_BIN") or shutil.which("caddy")


def test_the_redirects_lead_to_the_public_address_and_the_first_one_is_off_unless_asked():
    """What can be read without running Caddy: where the four rules lead and
    with which code, that the site's default public address is the same place,
    and that the first address's rules are behind the switch."""
    caddy = _CADDYFILE.read_text(encoding="utf-8")
    rules = sorted(re.findall(r"^\tredir @(\w+) (\S+) (\d+)$", caddy, re.M))
    assert rules == [("legacy_forwarded", _SITE + "{uri}", "307"), ("legacy_host", _SITE + "{uri}", "307"),
                     ("www_forwarded", _SITE + "{uri}", "308"), ("www_host", _SITE + "{uri}", "308")]
    source = (_ROOT / "backend/app.py").read_text(encoding="utf-8")
    assert re.search(r'os\.environ\.get\("PUBLIC_SITE_URL"\) or "([^"]+)"', source).group(1) == _SITE
    for name in ("legacy_forwarded", "legacy_host"):
        block = re.search(r"@%s \{(.*?)\n\t\}" % name, caddy, re.S).group(1)
        assert '"{$ENABLE_LEGACY_REDIRECT:false}" in ["true", "True", "TRUE"]' in block, name


class _Backend(http.server.BaseHTTPRequestHandler):
    """Stands in for the backend: its gate says "this page is mine to write",
    and everything is answered with what was asked."""
    protocol_version = "HTTP/1.1"

    def _answer(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        body = f"backend {self.command} {self.path}".encode()
        self.send_response(200)
        self.send_header("X-SF-Page", "backend")
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = _answer

    def log_message(self, *args):
        pass


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def caddy(tmp_path_factory):
    """`caddy(switch)` → the port of a real Caddy running the frontend's own
    Caddyfile, with ENABLE_LEGACY_REDIRECT set to `switch` (None: not set)."""
    if not _CADDY_BIN:
        if os.environ.get("CI"):
            pytest.fail("no Caddy: CI checks the redirects against a running one (.github/workflows/ci.yml)")
        pytest.skip("caddy isn't installed; CI runs these against the version the frontend ships")
    site = tmp_path_factory.mktemp("site")
    (site / "pages").mkdir()
    for page in ("terms", "privacy", "reset-password"):
        (site / "pages" / f"{page}.html").write_text(f"<!DOCTYPE html><title>{page}</title>", encoding="utf-8")
    (site / "static" / "css").mkdir(parents=True)
    (site / "static" / "sw.js").write_text("// worker\n", encoding="utf-8")
    (site / "static" / "css" / "style.css").write_text("body{}\n", encoding="utf-8")
    (site / "headers.caddy").write_text(frontend_build.caddy_headers({"X-Frame-Options": "DENY"}), encoding="utf-8")
    backend = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Backend)
    threading.Thread(target=backend.serve_forever, daemon=True).start()
    running, logs = {}, {}

    def start(switch):
        if switch in running:
            return running[switch][1]
        port = _free_port()
        home = tmp_path_factory.mktemp("caddy-home")
        env = {"PATH": os.environ.get("PATH", ""), "HOME": str(home), "XDG_DATA_HOME": str(home),
               "XDG_CONFIG_HOME": str(home), "PORT": str(port), "SITE_ROOT": str(site),
               "BACKEND_URL": f"http://127.0.0.1:{backend.server_address[1]}"}
        if switch is not None:
            env["ENABLE_LEGACY_REDIRECT"] = switch
        logs[switch] = open(home / "caddy.log", "w+")
        proc = subprocess.Popen([_CADDY_BIN, "run", "--config", str(_CADDYFILE), "--adapter", "caddyfile"],
                                env=env, stdout=logs[switch], stderr=subprocess.STDOUT)
        running[switch] = (proc, port)
        for _ in range(100):
            if proc.poll() is not None:
                break
            try:
                if _ask(port, "/frontend_health", "localhost")[0] == 200:
                    return port
            except OSError:
                pass
            time.sleep(0.1)
        logs[switch].seek(0)
        pytest.fail(f"Caddy did not start with ENABLE_LEGACY_REDIRECT={switch!r}:\n{logs[switch].read()[-3000:]}")

    yield start
    for proc, _ in running.values():
        proc.terminate()
    for proc, _ in running.values():
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
    for log in logs.values():
        log.close()
    backend.shutdown()


def _ask(port, path, host, forwarded=None, method="GET"):
    """One request as Railway's edge hands it on: `host` in `Host`, and
    `forwarded` (when given) in `X-Forwarded-Host`. → (status, Location)"""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    headers = {"Host": host}
    if forwarded is not None:
        headers["X-Forwarded-Host"] = forwarded
    body = None
    if method in ("POST", "PUT"):
        body, headers["Content-Type"] = b"{}", "application/json"
    try:
        conn.request(method, path, body=body, headers=headers)
        res = conn.getresponse()
        res.read()
        return res.status, res.getheader("Location")
    finally:
        conn.close()


_PAGES = ["/", "/month?year=2026&month=9", "/join/K4F2QX", "/terms", "/reset-password", "/login?reset=1"]


@pytest.mark.parametrize("switch", [None, "true"])
def test_www_leads_to_the_site_whatever_is_asked(caddy, switch):
    """Always, with the path and the query as they were, and the method kept
    (308). The address asked for is read from `X-Forwarded-Host` (Railway's
    edge), and from `Host` where there is none."""
    port = caddy(switch)
    for path in _PAGES + ["/api/frame", "/static/css/style.css?v=1"]:
        assert _ask(port, path, "www.smartfinplus.com") == (308, _SITE + path)
        assert _ask(port, path, "frontend.railway.internal", forwarded="www.smartfinplus.com") == (308, _SITE + path)
    assert _ask(port, "/api/transactions", "www.smartfinplus.com", method="POST") == (308, _SITE + "/api/transactions")
    assert _ask(port, "/terms", "WWW.SmartFinPlus.com:443") == (308, _SITE + "/terms")
    assert _ask(port, "/terms", "x.internal", forwarded="WWW.SmartFinPlus.com:443") == (308, _SITE + "/terms")


@pytest.mark.parametrize("switch", [None, "false", "yes"])
def test_the_first_address_stays_as_it_is_until_the_switch(caddy, switch):
    """ENABLE_LEGACY_REDIRECT is off unless it says `true`."""
    port = caddy(switch)
    for path in _PAGES:
        assert _ask(port, path, _FIRST) == (200, None), path
        assert _ask(port, path, "frontend.railway.internal", forwarded=_FIRST) == (200, None), path


def test_with_the_switch_the_first_address_sends_its_pages_to_the_site(caddy):
    """307: temporary, so a browser doesn't remember it and the switch can be
    turned back off."""
    port = caddy("true")
    for path in _PAGES:
        assert _ask(port, path, _FIRST) == (307, _SITE + path)
        assert _ask(port, path, _FIRST, method="HEAD") == (307, _SITE + path)
        assert _ask(port, path, "frontend.railway.internal", forwarded=_FIRST) == (307, _SITE + path)
        assert _ask(port, path, "x.internal", forwarded="SmartFin.up.railway.app:443") == (307, _SITE + path)


def test_what_is_already_running_is_still_answered_at_the_first_address(caddy):
    """The phone app's API calls (a redirect to another host would drop their
    `Authorization`), the daily push cron's POST, and the data, files and
    receipts of a page someone already has open are not pages being opened:
    sent elsewhere they would simply fail."""
    port = caddy("true")
    for method, path in (("GET", "/api/app/config"), ("GET", "/api/screens/home"), ("POST", "/api/transactions"),
                         ("POST", "/internal/push/daily"), ("POST", "/login"), ("PUT", "/api/profile/email"),
                         ("GET", "/receipts/abc"), ("GET", "/sw.js"), ("GET", "/static/css/style.css?v=1"),
                         ("GET", "/static/missing.js")):
        assert _ask(port, path, _FIRST, method=method) == (200, None), (method, path)
        assert _ask(port, path, "x.internal", forwarded=_FIRST, method=method) == (200, None), (method, path)


@pytest.mark.parametrize("switch", [None, "true"])
def test_a_health_check_is_never_sent_anywhere(caddy, switch):
    port = caddy(switch)
    for host in ("www.smartfinplus.com", _FIRST, "healthcheck.railway.app"):
        for path in ("/frontend_health", "/frontend-health", "/health", "/health/db"):
            assert _ask(port, path, host) == (200, None), (host, path)
            assert _ask(port, path, "x.internal", forwarded=host) == (200, None), (host, path)


@pytest.mark.parametrize("switch", [None, "true"])
def test_the_site_itself_and_any_other_address_are_left_alone(caddy, switch):
    """No loop at the site's own address; and what the edge says was asked for
    counts, not `Host`."""
    port = caddy(switch)
    for host in ("smartfinplus.com", "localhost", "frontend-production.up.railway.app"):
        for path in _PAGES + ["/api/frame"]:
            assert _ask(port, path, host) == (200, None), (host, path)
    for host in ("www.smartfinplus.com", _FIRST):
        assert _ask(port, "/terms", host, forwarded="smartfinplus.com") == (200, None), host
