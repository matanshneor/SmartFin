# SmartFin+ — Family Budget Management

A mobile-first PWA for managing a shared household budget. The interface is
Hebrew and right-to-left, and installs to the home screen. Visual language is
**"Gold Fintech"**: a dark hero, floating white cards, a gold accent, and
restrained charts and motion.

🔗 **Live at:** https://smartfinplus.com (the first address, `smartfin.up.railway.app`, still answers)

## Stack

- **Backend:** Python 3.11 + Flask (Jinja2 templates, served by gunicorn)
- **Database & auth:** Supabase (PostgreSQL + GoTrue), RLS enforced on every table
- **Frontend:** HTML + hand-written CSS + vanilla JS + Chart.js (no build step)
- **Receipt scanning:** OpenAI (`gpt-4o-mini`, vision)
- **Credit-card import:** `openpyxl` / `xlrd` / `pdfplumber` for the statement file, OpenAI only for unknown layouts and new merchants
- **Rate limiting:** Flask-Limiter — shared storage via `RATELIMIT_STORAGE_URI`
  (Redis in production), falling back to in-memory counters if it is unreachable
- **PWA:** service worker — stale-while-revalidate for static assets, network-only for API calls
- **Deployment:** Railway (live, region `europe-west4`)

## Project layout

```
SmartFin/
├── backend/
│   ├── app.py                  # all 119 routes: pages, API, auth, hardening
│   ├── clock.py                # Asia/Jerusalem — every "today" in the app comes from here
│   ├── money.py                # the one rule for showing an amount (agorot only when present)
│   ├── wording.py              # Hebrew counts, percentages that sum to 100, day labels, month names
│   ├── logs.py                 # logging setup
│   ├── supabase_config.py      # data layer: queries, auth, analytics, recurring engine
│   └── supabase/migrations/    # source of truth for the database schema (90 migrations)
├── frontend/
│   ├── templates/              # base, login, onboarding, reset_password, landing,
│   │                           # privacy, terms, error, import, project_new, index
│   │                           # (a user with no family yet), and the partials
│   │                           # _week_card, _year_recap, _search_screen;
│   │                           # every signed-in screen is a fixed page that loads
│   │                           # its own data: index_view, month_view, months_view,
│   │                           # projects_view, project_detail_view,
│   │                           # project_edit_view, settings_view (see "Splitting
│   │                           # frontend and backend")
│   └── static/
│       ├── css/style.css       # the entire stylesheet
│       ├── js/                 # one script per page/feature; vendor/ holds Chart.js
│       ├── fonts/              # Rubik, self-hosted
│       ├── sw.js, manifest.json, icons/
├── tests/                      # 2907 tests: 2843 unit (no network) + 64 against the real DB
│   ├── golden/                 # what each screen's API sent while its server-built page existed
│   └── browser/                # manual Playwright checks (screenshots, not run in CI)
├── docs/SPEC.md                # product specification
├── Procfile / runtime.txt      # Railway configuration (gunicorn, Python 3.11.9)
└── requirements.txt / requirements-dev.txt / requirements.lock
```

## Features

### Main screens

- **Home** — the month's remaining balance (income − expenses − savings), quick
  transaction entry, and recent transactions ordered by insertion. Tapping a
  transaction expands an inline editor in place (amount, category, owner,
  description, date, plus save and delete); project and recurring settings open
  the full modal via "more options". The month's alerts appear here — and only
  here — when there are any; tapping one opens its category on the month page.
- **Month** — doughnut charts (where the money went: expenses vs. savings ·
  expenses, income and savings by category · split by family member) and every
  transaction of the month. A horizontally scroll-snapped
  strip at the top jumps between every month that has data. Categories expand
  inline to reveal the transactions behind them.
- **Comparison** — the monthly balance over time, with a drill-down into any month.
- **Settings** — profile, categories, projects and account, in an accordion layout.

### Landing page or sign-in page

Signed out, the root address (`/`) serves one of two pages. The rule, in order:

1. `/?intro=1` — always the landing page. This is where "חזרה" on the sign-in
   and sign-up pages leads.
2. The device signed in here before (the `sf_returning` cookie), or the site
   was opened from the installed app's icon (`/?app=1`, the manifest's
   `start_url`) — redirect to `/login`. Someone who already uses the app is not
   shown a marketing page.
3. Otherwise — the landing page.

Signed in, `/` is the home screen whatever the address says. An explicit
sign-out deletes `sf_returning` (and the remembered email), so that device is a
new visitor again; a session that merely expired keeps both.

From the landing page "פתיחת חשבון" goes to `/signup` and "יש לי כבר חשבון" to
`/login`. The sign-in page itself has two looks: the full form, and on a device
that signed in before, the remembered email or phone as a line under the name
and only the password to type ("החלפת חשבון" brings the full form back). The
page is the same file for everyone; `login.js` asks `/api/auth/remembered` and
switches. The rule lives in `dashboard()` in `backend/app.py` and is pinned by
`tests/test_welcome_pages.py`.

### Transactions

- Expense / income / savings · edit, delete (with undo) and duplicate from
  anywhere · swipe gestures on mobile · "today / yesterday" quick chips
- Attribution to a family member with a stable per-member color tag (expenses and
  income; savings are always shared)
- **Recurring transactions** — an engine that materializes occurrences
  automatically, both retroactively and forward. Frequencies: monthly on the same
  date, on the 1st and 15th, weekly, and biweekly.
- **Receipt scanning** — photograph a receipt and the amount, merchant, date and
  category are extracted automatically (OpenAI vision). Two ceilings: 100 scans per
  family per month, and `RECEIPT_GLOBAL_MONTHLY_LIMIT` (default 2000) across all
  families, which is what protects the OpenAI bill from an open sign-up form.
  Manual entry is always available.
- **Credit-card import** (`/import`) — once a month, upload the transactions file
  downloaded from the card company (Max, Cal, Isracard and others: `.xlsx`, old
  `.xls`, `.csv`, the HTML-as-`.xls` some of them produce, or the monthly
  statement PDF, whose table is rebuilt from word positions). Columns are found
  by their Hebrew headers; an unknown layout goes to OpenAI (headers and three
  sample rows only), and failing that the user picks the columns once. Each
  transaction gets a category from the family's own history for that merchant,
  then keyword rules, then the card company's own sector column, then OpenAI. Anything already entered (same amount and
  merchant within 3 days) is flagged and left out; refunds are not imported;
  installment payments land in the month they are charged. Standing orders ("הוראת קבע") are offered — pre-ticked — as monthly recurring transactions, once per merchant and never when the family already has a series for it. Nothing is written
  until the user approves, and the file itself is never stored
  (`backend/card_import.py`).
- **Phone notifications** (Web Push, opt-in per device in Settings → Notifications):
  month closed (on the 1st), a family member joined, the month's salary was
  recorded, the last payment of an installment series, and a week with no new
  transactions. Encryption and VAPID signing are in `backend/push.py` (RFC 8291
  / 8292, on `cryptography`). The daily ones are sent by `pg_cron` calling
  `/internal/push/daily` with a shared secret held in Supabase Vault and in
  `PUSH_CRON_SECRET`; nothing is sent without `VAPID_PRIVATE_KEY`
- Saving a transaction fires a short haptic tap (`navigator.vibrate`, with a hidden
  `switch` input as the iOS fallback). There is no sound, so there is nothing to
  switch off.

### Projects (a trip, a renovation, an event…)

- Shared with the whole family or private to their owner, convertible in both directions
- Each carries an icon, description, budget target and its own dedicated categories
- A clean overview page (summary, doughnut chart, all transactions) with a
  separate edit screen for every setting
- **Project transactions are excluded from the monthly balance** — a one-off or
  capital expense does not distort the regular month. They are shown separately
  in the "projects this month" section of the month page, and are kept out of the
  home feed and the monthly category drill-downs.

### Analytics

- Default categories can be brought back from Settings → Categories → manage
  (`/api/categories/defaults`): only the missing ones are added, nothing changes
  or moves
- Per-category monthly budgets, with a progress bar and an overrun warning. An
  overrun is also an alert on the home page — the only kind of category alert
- CSV export of any month (`/month.csv`), and a full account export
  (`/account.json`) covering profile, categories, projects and every
  transaction — the data-portability right, which one month at a time
  did not actually serve

### Families and accounts

- Invite code plus an onboarding flow for picking a new family's categories. Codes
  expire after 7 days — a valid one is full read and write over the family's whole
  financial history — and the manager can mint a new one from settings. An expired
  code is renewed automatically the next time a member opens settings
- Sign in by email **or** phone · password reset · password change · profile editing
- A family manager role. Destructive actions — deleting a category, rotating the
  invite code, wiping the family's transactions — are the manager's alone; budgets,
  settings and adding categories stay shared. The rule is enforced in the database,
  not only in the routes.
- Member management: the manager can remove a member, and leaving a family hands
  the role on rather than orphaning it
- Transaction reset and permanent account deletion, backed by an internal
  owner-only archive (nothing is truly lost)
- "Remember me": a 90-day session with automatic token refresh. The window slides
  with use, so it only ever expires an abandoned session. Changing the password
  revokes every other device

### Hardening

- `SECRET_KEY` is mandatory — the app refuses to start without it
- Session cookies are `HttpOnly` + `SameSite=Lax`, and `Secure` outside development
- Request bodies capped at 8 MB; uploads restricted to JPG / PNG / WebP
- Rate limits per IP on every write route, not only the auth ones: 10/min on
  login, 5/min on signup, 3/min on password reset, 10/min on receipt scanning,
  60/min on transactions, 20–30/min on categories, projects, profile and family
  settings, and 3/hour on the two irreversible ones — resetting transactions and
  deleting an account. They are only as good as `RATELIMIT_STORAGE_URI`: without
  shared storage the counters are per-worker, so `/health` reports which it is
- Amounts, dates and categories are validated on every write path, and a write
  that matched no row reports that instead of "saved"
- `/health` (always 200, for the platform) and `/health/db` (503 when the database
  is unreachable, for an uptime monitor)

## Running locally

```bash
pip install -r requirements.txt
cp .env.example .env          # then fill in the keys
flask --app backend.app run --port 8080
```

> Note: the local server connects to the same Supabase project as production.
> Templates and Python are reloaded only on server restart (no auto-reload by default).

### Environment variables

| Variable | Description |
|----------|-------------|
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_KEY` | anon public key |
| `SUPABASE_SERVICE_KEY` | service_role key (server only, never in the app). Used only for the `web_session_*` functions, which are revoked from anon/authenticated since 8.12.2026 |
| `SUPABASE_SECRET_KEY` | new-style secret key (`sb_secret_...`, backend only). Sign-in, sign-up, refresh and password reset send it with `Sb-Forwarded-For: <client ip>` so Supabase Auth rate-limits each user separately; on a 401 the call falls back to the anon key |
| `SECRET_KEY` | random string used to sign the session — **required; the app will not start without it** |
| `OPENAI_API_KEY` | OpenAI key — needed only for receipt scanning (without it the button is disabled) |
| `FLASK_ENV` | `development` locally only — **never set in production** (controls cookie hardening and HSTS) |
| `RATELIMIT_STORAGE_URI` | shared rate-limit storage (e.g. a Redis URL). Without it the counters are per-process, which means they barely limit anything across 4 workers — the app logs a warning when this happens in production |
| `RECEIPT_GLOBAL_MONTHLY_LIMIT` | scans per month across **all** families (default 2000) |
| `SENTRY_DSN` | error reporting. Request bodies, cookies and auth headers are stripped before sending |
| `RESEND_API_KEY`, `OWNER_NOTIFY_EMAIL` | an email to the site owner when a family finishes onboarding or someone joins one (family name, member count, and the name, email and phone of whoever registered or joined). Without both, nothing is sent |
| `EMAIL_FROM` | the sender of every mail sent through Resend, and the address replies go to. Default `SmartFin+ <info@smartfinplus.com>` |
| `PUBLIC_SITE_URL` | the site's public address, default `https://smartfinplus.com`. Every link the server writes for somebody to open later comes from it and never from the request's host: the password-reset and email-change links, `og:url`/`og:image`, the family invite link. Set it on both services (the frontend reads it at build) |
| `ENABLE_LEGACY_REDIRECT` | frontend service only. `true` sends page opens on `smartfin.up.railway.app` to `https://smartfinplus.com` (307). Off by default. `www.smartfinplus.com` always redirects (308). See `docs/two-services.md` |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | phone notifications. The key is generated once (`backend.push.generate_vapid_keys`); the public half is derived from it. Without it the Settings toggle is hidden and nothing is sent |
| `PUSH_CRON_SECRET` | must match the `push_cron_secret` Vault secret; guards `/internal/push/daily` and the `push_daily` RPC |
| `LOGIN_LOOKUP_SECRET` | must match the `login_lookup_secret` Vault secret. Signing in with a phone number needs it: the `email_for_phone` RPC returns nothing without it, so the anon key alone can't be used to collect users' emails. Without it, phone sign-in fails (email sign-in still works) |
| `LOG_LEVEL` | `INFO` by default |
| `CSP_REPORT_ONLY` | set while tightening the Content-Security-Policy, so violations are reported instead of blocking |

## Tests

```bash
pip install -r requirements-dev.txt
python3 -m pytest tests/ -m unit -q      # 2843 tests, no network, ~25s
python3 -m pytest tests/ -q              # + 64 against the real Supabase project
```

CI runs the unit suite on every push, and Railway is configured to wait for it
before building — so a red test stops the deploy rather than reporting on one
that already shipped. Coverage is measured with a floor (55%; measured coverage is ~57%); it is
a floor, not a target, and exists so that coverage cannot disappear quietly the
way it once did over the transaction routes.

The 64 integration tests have no `unit` marker and are excluded from CI on purpose:
running them needs production keys, and they would also write to the real
database. Each run creates two throwaway accounts (each with its own family) and
deletes them at the end together with everything they left behind, archive rows
included — see `tests/_test_accounts.py`. Nothing test-made stays in the database;
an interrupted run is swept up by the next one. Creating them needs the linked
Supabase CLI (`supabase link`). Caution: more than 10 logins per minute from one
IP get a 429.

## Database

The schema lives entirely in `backend/supabase/migrations/`. For a fresh
Supabase project:

```bash
cd backend && supabase link --project-ref <REF> && supabase db push
```

- Every table has RLS enabled. Note that some tables were created with partial
  CRUD coverage — when adding a new write path, check the table's policies first.
- Owner-only internal tables (RLS enabled with **no** policies, so clients
  receive `[]`): `owner_archive`, an archive of everything deleted, and
  `login_events`, a sign-in log. Both are purged by `pg_cron` — 30 days and 90
  days — because an archive with no retention window is not an archive, it is a
  copy of the data the privacy policy promises to delete.

## Deploying to Railway

The app runs live on Railway (service `smartfin`).

**Critical for performance — region:** the Railway service must run in the same
geographic region as Supabase (here: Railway `europe-west4` against Supabase
`eu-central-1`). Otherwise every query crosses continents (~250 ms instead of
~30 ms) and pages become very slow. Change it under Railway → Service →
Settings → Regions.

**Shipping a new version:** `git push` to `main`. Railway deploys automatically,
and **Settings → Source → "Wait for CI"** is on, so the build waits for GitHub
Actions to go green first. `railway up` still works for a manual push but skips
that gate, so prefer the git path.

**Production environment variables:** `SUPABASE_URL`, `SUPABASE_KEY`,
`SECRET_KEY` (a strong random value, different from the local one),
`RATELIMIT_STORAGE_URI` (without it the limits are per-worker and nearly
meaningless), plus the optional `OPENAI_API_KEY` and `SENTRY_DSN`. Do **not** set `FLASK_ENV` — omitting it enables
secure cookies and HSTS. `PORT` is injected automatically (gunicorn binds to it;
defaults to 8080).

**Supabase Auth:** whenever the domain changes, update `SITE_URL` and
`URI_ALLOW_LIST` to the new domain, or password-reset links will break.

## Splitting frontend and backend

Every signed-in screen is a fixed page that talks to the backend only through
the API, so the frontend can be served separately from the backend. Each screen
has three parts:

- a view function (`_months_view`) that gathers the data;
- `GET /api/screens/<name>`, which sends it ready to show (`_months_payload`),
  with amounts already formatted by `money.py`;
- a fixed template (`months_view.html`) with no family data in it, filled in by
  the page's script.

The frame around every screen (`base.html`: the add window, the bottom menu,
the install bar) is fixed too, since 4.12: what it knew about the user and the
family comes from `GET /api/frame` (whether the add window asks "whose?", its
categories, members and projects, whether the app was installed, a one-time
notice), preloaded in `<head>` alongside the screen's data and kept in memory
across tab switches (`sfFrame` in `core.js`). Every signed-in page is the same
HTML for every user: `tests/test_frame_is_the_same_for_everyone.py` renders
each one for two families and compares them byte for byte.

The screens were converted one at a time, each tried behind a switch by one
family first, opened to every family on 30.11, and their server-built
templates deleted on 4.12. What each API sent while the old page was still
there to compare with is kept in `tests/golden/` (`tests/_golden.py`): a change
of wording or rounding fails a test exactly as it did then.

The rest followed (step 3): the sign-in and sign-up pages, password reset,
the landing page, privacy and terms, onboarding, the import page and the home
of a user with no family are the same HTML for every visitor too. What they
carried per visitor comes from an API: the email saved on this device
(`GET /api/auth/remembered`, filled into an empty field by `login.js`), the
family's name, invite code and who it is waiting for
(`GET /api/screens/onboarding`), and the import's categories and "whose card?"
(`GET /api/screens/import`). What a page may still carry, by design: the
answer to a form just sent
(a wrong password with what was typed, a sign-up error): sign-in and sign-up
stay real `<form>` POSTs, so they work without JS and with password managers,
with their rate limits, generic messages and redirects exactly as before.
Error pages (`error.html`) are the answer to one failure and stay on the
server.

What every screen relies on:

- **Refreshing in place.** `softReload` used to fetch the page's HTML again and
  swap it in. A fixed page's HTML never changes, so its script registers a
  redraw under its holder's id (`window.sfViews`), and `softReload` calls that.
- **Entrance animations.** The cards of a fixed page enter when its data arrives
  (`sf:view-entered`), not when the document is ready (`motion.js`).
- **Speed between tabs.** A fixed page needs two answers, its page and its data.
  Asked one after the other they were a second of blank screen on a phone, so
  (`sfViewData` in `core.js`): a tab's data is asked for as the finger touches
  it, by the service worker like the page (`sw.js`), and the page's `<head>`
  preloads it on a full load; a tab seen in the last minute is drawn from its
  last answer and corrected if the new one differs (never after a save, and a
  failed check says so); a first visit shows a skeleton. Measured at 300ms per
  request: a returning user switches tabs as fast as with the server-built pages.
- **A family that changed.** When the session's family is gone (the user was
  removed, or left on another device), the API answers 409 with
  `family_changed`, and the page goes home and says so.

The screens: `months`, `projects` (the list), `project` (one project's page,
`/api/screens/project/<id>`; a project that isn't there answers 404 and the
page goes back to the list), `project_edit` (the project's settings,
`/api/screens/project/<id>/edit`: the form is filled before the editing script
starts, so "save" wakes only for a real change; it does not refresh in place,
since it holds unsaved edits), `project_new` (no data of its own and no API: the
same page, sent empty, fills the starter idea's `?icon=…&name=…` from the
address), `home` (`/api/screens/home`, for a user with a family; the "this week"
card arrives as HTML from `_week_card.html`, as it already did when paging to an
earlier week, so the card has one template), `settings`
(`/api/screens/settings`: what only some families have, the manager's buttons,
the invite code, the colour picker, sits in the page with `data-part` and is
removed when it doesn't apply; `settings.js` is started once the page is
filled, and does not refresh in place either), and `month` (the month page,
`/api/screens/month?year=&month=`: the month's name and the arrows come from
the calendar alone, so the page renders them itself; paging to another month
swaps in that month's page, and its data is asked for as the swipe starts,
`sfMonthPrefetch`).

**Step 4: every page is a file** (`docs/two-services.md`). What a page still
took from its address (the screen's data address, the month page's name and
arrows, `?invite=`, `?reset=`, the landing page's month) is worked out in the
browser by `js/address.js`, so each page is rendered once
(`STATIC_PAGES`, `render_static_page`) and can be served as a file by a
separate frontend service: `frontend/build.py` builds the site and
`deploy/frontend/` is that service (Caddy). The backend decides where an
address goes (signed out → sign-in, and so on) for both: its page routes answer
a request marked `X-SF-Gate` with the page's name instead of the page.

**Dead after cutover.** Once the public address is on the frontend service,
these backend routes no longer send a page to a browser; they only answer the
gate: `/` (except the home of a user with no family), `/login` and `/signup`
(GET; their POSTs stay live), `/month`, `/months`, `/projects`,
`/projects/new`, `/projects/<id>`, `/projects/<id>/edit`, `/settings`,
`/import`. Never called at all: `/reset-password` (GET), `/privacy`, `/terms`,
and `/static/*`, `/sw.js`, the icons and `robots.txt` (Caddy serves them).
Keep them: they are the rollback (moving the address back to the backend), and
the tests compare the files with them.

## Before you change anything

Three things in this repo are load-bearing in ways that are not obvious from the
code, and each one has already caused a real incident:

- **Do not add `--threads` to the Procfile, and do not switch to gevent or any
  async worker.** The Supabase client is a process-level singleton whose auth
  header is mutated per request. Sync workers make that safe because each one
  handles a single request at a time. With threads, one user's request runs under
  another user's token — one family reading another's money. The Procfile carries
  the full explanation.
- **Every "today" comes from `backend/clock.py`**, which is `Asia/Jerusalem`. The
  server runs on UTC, so `date.today()` rolls over three hours early and puts
  evening transactions in tomorrow. Tests that patch `datetime.date.today` instead
  of `clock.today()` silently test nothing.
- **`DataUnavailable` is raised, never swallowed.** A query that fails must not
  return zero: a false zero looks exactly like a real one, and the whole app is
  numbers. Returning `[]` or `0` on failure is how a family ends up seeing an
  empty month and believing it.

## Documentation

- `docs/SPEC.md` — the product specification, in Hebrew
- Comments in this codebase explain **why**, not what. Where one is long, it is
  usually because the obvious change there has already been tried and broke
  something.
