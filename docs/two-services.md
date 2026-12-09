# Two services: a frontend in front of the backend

SmartFin+ runs today as one Railway service (`smartfin`): Flask under gunicorn
writes the pages, serves the static files and answers the API. This document
describes splitting it into two services, the code that makes it possible
(part A, in the repository), and the steps to do it on Railway (part B, not
done yet).

## The shape

```
                 one public address (smartfinplus.com)       
                                │
                        ┌───────▼────────┐
  browser ─────────────▶│    frontend    │  Caddy: the pages and /static,
                        │  (new service) │  as files built once
                        └───────┬────────┘
                                │  Railway private network
                                │  http://<backend>.railway.internal:<port>
                        ┌───────▼────────┐
                        │    backend     │  Flask/gunicorn, as today:
                        │   (smartfin)   │  /api/*, forms, the gate
                        └────────────────┘
```

- **One public address**, on the frontend. The browser never talks to the
  backend directly, so there is no CORS, and the session cookie stays the
  backend's cookie on the same address, exactly as today.
- **The frontend** is Caddy with the site built by `frontend/build.py`: one
  HTML file per page, `/static`, the security headers and the route map.
  Everything it doesn't serve itself it passes to the backend unchanged:
  `/api/*`, the forms' POSTs (sign-in, sign-up, password reset), `/join/<code>`,
  `/receipts/<id>`, `/onboarding`, `/internal/*`, `/health`, error pages.
- **The backend** is the same service, the same code, the same start command.
  It keeps serving every page as well, so it still works on its own (that is
  the rollback at every step).

### Every page is a file

Since steps 1-3 every page is the same HTML for every visitor. Step 4 removed
the last things a page took from its *address*: they are worked out in the
browser by `frontend/static/js/address.js`, by the same rules as the server:

| what | was (server, per request) | now |
| --- | --- | --- |
| the screen's data address (`data-view-url`) | `url_for(...)` with the path's id, `?year&month`, `?welcome=1` | `sfAddress.viewUrlFor(location)` |
| the preload of that data in `<head>` | `<link rel=preload>` written per address | inserted by `address.js` from `<head>` (`data-view-page`) |
| the month page's name, title, arrows, "back to the current month", recap button, empty-month words | `_month_calendar(year, month)` | `sfAddress.monthPage(search, today)` — `tests/test_two_services.py` compares it with `_month_calendar` over 3 dates × 23 addresses |
| the landing page's demo month | `demo_month` | `data-sf-now-month` |
| `og:url` | `request.url` | `PUBLIC_SITE_URL` (default `https://smartfinplus.com`) |
| `?reset=1` notice on sign-in, `?invite=` code on sign-up | `request.args` in the template | `login.js` |
| the push key | in every page | in `/api/frame` |
| the session's copy of "next recurring charge" | refreshed by every page render | read from the family's settings by `_sync_recurring`, once a day |

"Today" is Israel's day (`Intl` with `Asia/Jerusalem`), as `backend/clock.py`.
`STATIC_PAGES` in `app.py` lists the pages and how each is rendered;
`render_static_page(name)` is the one way to render one, used by Flask's own
routes (`_page`) and by the build, so the file and the server's answer are
byte for byte the same (tested for two families).

### The gate: where an address goes depends on the session

`/month` signed out goes to `/login`; `/login` signed in goes to `/`; `/` is the
landing page, the sign-in page or the home depending on the session and on
`sf_returning`; `/import` without a family goes to `/onboarding`. That logic
stays in one place, the Flask route. For those addresses Caddy first asks the
backend (`forward_auth`): the same method, address and cookies, plus
`X-SF-Gate: 1`. The route runs its usual checks and then, instead of the page:

- a redirect → returned to the browser as it is (with any `Set-Cookie`);
- `200` with no body and `X-SF-Page: <name>` → Caddy serves `pages/<name>.html`;
- `X-SF-Page: backend` → a page still written per visitor (only the home of a
  signed-in user with no family yet) → Caddy proxies the real request.

A gate request touches no database and no Supabase token (`inject_auth` skips
it), so it costs one short round trip on the private network. The browser can
never send `X-SF-Page`/`X-SF-Gate` itself (Caddy removes both from incoming
requests).

### The visitor's address behind two proxies

The backend reads the visitor's IP from `X-Forwarded-For` with
`ProxyFix(x_for=2)`: "<client>, <Railway edge>". Caddy passes
`X-Forwarded-For`, `-Proto` and `-Host` on **unchanged** (instead of appending
the edge's address), and `Host` as it came. So through the frontend the backend
sees exactly what it sees today from the edge: rate limits stay per visitor,
redirects and password-reset links keep the public host. Checked with a real
Caddy and an echo of `ProxyFix`: the client IP came out right, an extra
address forged by the client did not win, scheme and host were kept.

The backend's public domain must be removed after cutover (part B, step 6),
otherwise someone could reach it directly with a forged `X-Forwarded-For`.
Even then it is no worse than today.

### One address

The site is SmartFin+ at `https://smartfinplus.com`. The frontend service also
holds `www.smartfinplus.com` and the first address, `smartfin.up.railway.app`,
and the Caddyfile sends both to the one address, keeping the path and the
query. It reads the address the visitor asked for from `X-Forwarded-Host`, and
from `Host` when that header is missing.

| asked for | answer | when |
| --- | --- | --- |
| `www.smartfinplus.com`, any path and method | 308 to `https://smartfinplus.com` | always |
| `smartfin.up.railway.app`, a page (`GET`/`HEAD`) | 307 to `https://smartfinplus.com` | only with `ENABLE_LEGACY_REDIRECT=true` |
| `smartfin.up.railway.app`: `/api/*`, `/internal/*`, `/static/*`, `/receipts/*`, `/sw.js`, anything that is not `GET`/`HEAD` | served as before | always |
| `/frontend_health`, `/health` on any address | served as before | always |

The first address keeps serving everything that is not a page on purpose: the
phone app's builds that still call it (a redirect drops their `Authorization`
header), the daily-notifications job in Supabase that posts to
`/internal/push/daily`, and tabs that were already open. 307 and not 301, so
no browser remembers it and the switch can be turned off again.

Turning the switch on moves people to a different origin: they sign in once
more there, and a home-screen install and its notifications belong to the
address they were made on.

Links the server writes for later (password reset, email change, `og:url`, the
invite link) come from `PUBLIC_SITE_URL` and never from the request's host, so
they already point at the one address whichever address the request came to.
`tests/test_new_name_and_address.py` runs the real Caddyfile in CI against each
row of the table.

### Headers

`headers.caddy` is generated from the backend's own `security_headers()`
(X-Frame-Options, nosniff, Referrer-Policy, the CSP, HSTS), so they can't drift.
They are set with `?` (only where missing), so the backend's responses keep
their own. Cache headers copy the backend: a page has no validators and
`Vary: Cookie`; `landing`/`login` are `no-store`; `/static/*?v=` is immutable for
a year, without `?v=` `no-cache`; `/sw.js` `no-cache`; icons a week. gzip as
`_gzip`: from 1 KB, the same content types, 200 only. Files the frontend serves
itself are compressed once at build (`precompress` in `build.py`: gzip 9 and
brotli 11) and served as they are (`precompressed br gzip`); the stylesheet is
48 KB in brotli against 64 KB compressed per request before. Every `/api/`
answer is `no-store`.

## Files

| file | what |
| --- | --- |
| `frontend/build.py` | renders the site into `frontend/dist/` (gitignored) or a given folder: `pages/*.html`, `static/`, `headers.caddy`, `routes.json` |
| `frontend/static/js/address.js` | what a page reads from its address |
| `deploy/frontend/Caddyfile` | the frontend service |
| `deploy/frontend/Dockerfile` | build stage (Python, `build.py`) → `caddy:2.8.4-alpine` with the site |
| `tests/test_two_services.py` | route map = Flask routes = Caddyfile; pages = Flask's bytes; no family data; gate answers; headers parity; JS ↔ Python calendar parity; DOM fill in a real browser |

Nothing is at the repository root: the existing service keeps building from
`requirements.txt`/`Procfile` exactly as before (a test makes sure no
`Dockerfile`, `railway.json`, `railway.toml` or `Caddyfile` appears there).

## Environment

Frontend service:

| variable | when | value |
| --- | --- | --- |
| `RAILWAY_DOCKERFILE_PATH` | build | `deploy/frontend/Dockerfile` |
| `SUPABASE_URL` | build (CSP) | the backend's value |
| `CSP_REPORT_ONLY` | build | the backend's value, if set |
| `PUBLIC_SITE_URL` | build (`og:url`, the invite link) | optional; default `https://smartfinplus.com` |
| `BACKEND_URL` | run | `http://${{smartfin.RAILWAY_PRIVATE_DOMAIN}}:${{smartfin.PORT}}` (a reference variable; or written out, e.g. `http://smartfin.railway.internal:8080`) |
| `PORT` | run | set by Railway |
| `ENABLE_LEGACY_REDIRECT` | run | optional; `true` turns on the redirect from the first address (see "One address") |

Backend: nothing changes. It needs no new variable (`PUBLIC_SITE_URL` is
optional there too, with the same default; the backend writes the
password-reset and email-change links from it). Do **not** set `FLASK_ENV` on the frontend: like the
backend, its absence means HSTS is on.

Railway passes a service variable to a Docker build argument of the same
name, which is how `SUPABASE_URL` reaches the build. A change to it needs a
frontend redeploy.

## Part B: the runbook

Each step can be undone on its own; until step 5 the public address still
points straight at the backend, so users see no change.

**0. Merge part A.** The backend deploys as usual and keeps serving every page
(the gate and the files are unused until a frontend exists). Watch: the
signed-in screens, the month page's name and arrows, sign-in with
`?reset=1`, sign-up with `?invite=`, push notifications (the key now comes
with `/api/frame`).
*Rollback:* revert the merge.

**1. Check private networking reaches the backend.** gunicorn binds
`0.0.0.0:$PORT` (IPv4). Railway's private network is IPv6 in environments
created before Railway added IPv4 to it; if the backend isn't reachable at
`<name>.railway.internal`, the backend must listen on IPv6 too:
`--bind [::]:$PORT` in the Procfile (Linux dual-stack: still answers IPv4,
so the public address is unaffected). This is the one backend change that
might be needed; make it as its own deploy and check `/health` publicly after.
*Rollback:* revert the Procfile line.

**2. Create the frontend service.** Same repository and branch, Dockerfile
path `deploy/frontend/Dockerfile`, the variables above, healthcheck path
`/frontend_health` (Railway allows no hyphen there; answers without the backend, so a backend restart doesn't
fail a frontend deploy), the same region as the backend (`europe-west4`).
Watch paths, optional: `frontend/**`, `deploy/frontend/**`,
`backend/app.py`, `requirements.txt` (pages are rendered by the backend's
templates and helpers). Turn on "Wait for CI" as on the backend.
*Rollback:* delete the service.

**3. Try it on the frontend's own Railway address** (generate a domain for it):
landing, sign-in, the tabs, a month in the past and in the future, a project,
settings, add/edit/delete a transaction, search, import, onboarding with a
new user, sign out → `/month` redirects to sign-in. Cookies are per host, so
sign in there separately. Note: password-reset emails and `og:url` still point
at the public address; that is correct.
*Rollback:* nothing to undo; remove the domain.

**4. Compare.** `curl -sI` the same paths on both addresses: status,
`Location`, `Cache-Control`, `Content-Security-Policy` should match (see
"what differs" below). Sentry: no new errors from the frontend's address.

**5. Move the public domain.** Railway → backend → Settings → Networking:
remove `smartfin.up.railway.app`; frontend → add it. Railway re-issues the
certificate; expect up to a few minutes of errors on the address while it
moves. A custom domain would move the same way (DNS CNAME to the frontend). The
session cookie belongs to the host, so nobody is signed out.
*Rollback:* move the domain back to the backend (same minutes of switch-over).
Keep the backend serving pages (it does) until the frontend has run cleanly
for a while.

**6. Remove the backend's public exposure.** Once nothing calls the backend
publicly (also check: GitHub Actions or a cron calling `/internal/*` by the
public URL must now go through the frontend address, which proxies it), the
backend needs no public domain. If its healthcheck is the public `/health`,
it keeps working (Railway checks it internally).
*Rollback:* generate a domain for the backend again.

**7. Later, optional cleanup.** The Flask page routes become dead code for
users (see the README) but are the rollback; delete them only after a long
quiet period, and with them `_backend_page`'s fallback.

### Deploy order and version skew

The frontend's pages and the backend's API come from the same commit, but the
two services deploy separately. A page from commit N may talk to an API from
commit N−1 for a minute. Today that can already happen between an open tab and
a new deploy; it gets more frequent. Rules that keep it safe:
API changes stay additive for one deploy (new fields optional, old ones kept);
a change that needs both sides at once ships the backend first. The gate's
page names (`X-SF-Page`) must exist in both: a new page ships its backend
first; until the frontend has the file, the gate answer has no file to match
and the request falls through to the backend (Caddy's `handle` fallback), which
still renders it.

### What differs from today (by design, checked)

- A page served from a file doesn't refresh the session cookie
  (`SESSION_REFRESH_EACH_REQUEST`); the page's API calls do, a moment later.
- `Vary: Cookie` is no longer on `/static` files, `robots.txt` and the
  icons (nothing there depends on the cookie). ETags of static files have
  Caddy's format.
- One more round trip per page load on the private network (the gate).
- The no-family home and onboarding are still written by the backend.

### Cost

The frontend is Caddy serving files: in the rehearsal the image used 14 MB of
memory idle and each Caddy 40-55 MB after a full screenshot run, with next to
no CPU. At
Railway's usage pricing (about $10 per GB of memory per month and $20 per vCPU
per month; check the current price list) that is roughly $0.5-1 a month. Private network
traffic between the services is free; public egress is the same bytes as
today. The backend's load drops slightly (no static files, no page renders).
The real cost is operational: two services to deploy and watch, and the
version-skew rule above.

## Rehearsal (part A, local, 4.12)

The visual harness (`tests/visual/serve.py`) as the backend, a real Caddy
2.8.4 with `deploy/frontend/Caddyfile` in front of it, against `origin/main`
served directly, same data and the same browser clock:

- **Screenshots:** 115 shots per side; 112 pixel-identical. The 3 toast shots
  differ in the home's spent/saved bar: on main it is stuck at 0% width in
  that sequence (reproducible, a race in `runBars` in `motion.js` when it runs
  twice before its `requestAnimationFrame`, a pre-existing bug), on the branch
  it shows its width. One more shot differed once and was identical on re-run.
- **Flows**, clicked through on both and logged (86 observations, identical):
  signed-out redirects for every gated address, `/`, `/login`, `/signup?invite=`
  (code filled and cleaned), `/login?reset=1` (notice shown), privacy, terms,
  reset-password, 404 (a page and a static file); signing in; `/login` signed in
  goes home; the five tabs twice; month paging back, back, "back to the current
  month", forward into the future, odd addresses (`month=13`, `year=1900`);
  a past month's recap button and its dialog; `/?month_recap=`; add, edit and
  delete a transaction; a project, its settings, a new project prefilled from
  `?icon=&name=`, a missing project going back to the list; a settings switch
  saved and back; search; import; sign out then `/month`; onboarding for a user
  with no family.
- **Headers** on 36 addresses × signed in/out × GET/HEAD, four data sets: status,
  `Location`, `Cache-Control`, `Content-Type`, CSP, security headers identical.
  Differences: the session cookie isn't refreshed on a file, and `Vary: Cookie`
  is gone from static files, `robots.txt` and the icons.
- **Speed**, a tab switch from the finger's lift to the data on screen, each
  request held 300 ms at the backend: returning user (warm) 2.20-2.24 s vs main
  2.24-2.26 s over 9 switches; first visit (cold) 2.2-2.3 s vs 3.5 s (the
  static files no longer wait on the backend). With 300 ms of network latency
  emulated in the browser instead: 0.64 s vs 0.70 s.
- **Docker:** the image builds (75 MB) and serves; 14 MB of memory idle.
- The client IP through two proxies: checked with an echo of `ProxyFix`.
