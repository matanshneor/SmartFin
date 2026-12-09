# The phone app and the server

The app from the store uses the same server and the same `/api/` routes as the
site. This document is what the app needs to know and the site does not. The
code is in `backend/app.py`, under "The phone app"; the tests are
`tests/test_phone_app.py`.

## Every request

```
X-SF-Client: ios/1.4.0
Authorization: Bearer <session>        (once signed in)
```

- `X-SF-Client` is `ios/<version>` or `android/<version>`, with two or three
  numbers. It is what makes a request the app's. Without it, or in any other
  form, the request is treated as a browser's.
- The session is the same signed value a browser keeps in its cookie. The app
  keeps it in the phone's Keychain and sends it as `Authorization: Bearer`.
  An app request never reads a cookie.

## Every response

- `X-SF-Session: <value>`: keep this in place of the session you hold. It
  comes on most responses, because the server renews the session as it is
  used (Supabase's own token lives about an hour, and is refreshed on the
  server).
- `X-SF-Session:` with an empty value: you are signed out. Delete what you
  hold and show the sign-in screen.
- No `X-SF-Session`: keep what you have.
- `401` with `{"error": …}`: the session is over. Show the sign-in screen.
- `426` with `{"error": …, "update_required": true, "store_url": …}`: this
  version is too old. Show the message and the link, and nothing else.
- Every error is `{"error": "<a sentence in Hebrew to show as it is>"}`.

A session unused for 90 days ends by itself.

Signing out (here, on the site, or by deleting the account) also revokes the
session's refresh token at Supabase (`db.sign_out_session`). A copy of the
session value kept somewhere else stops being renewable at that moment, and
stops working when its access token runs out, an hour later at most.

Signing in while another person's session is held ends that session the same
way, and nothing of it (their notification subscription, a pending email
change) is carried into the new one (`_replace_session`).

## Routes made for the app

| Route | Body | Answer |
|---|---|---|
| `POST /api/auth/login` | `identifier` (email or phone), `password` | `200 {"status": "ok", "user": {"name", "avatar_initial"}}`, or `401`, or `422` for an empty field |
| `POST /api/auth/signup` | `first_name`, `last_name`, `email`, `phone`, `password`, `invite_code` (optional) | `200 {"status": "ok", "signed_in": true, "user": …}`; `signed_in: false` with a `message` when the account was opened but no session was (show the sign-in screen); `422` with the reason |
| `POST /api/auth/logout` | none | `200 {"status": "ok"}` and an empty `X-SF-Session` |
| `GET /api/app/config` | none | `{"ios": {"min_version", "latest_version", "store_url"}, "android": {…}}`; needs no session, and is never blocked by the version check |
| `GET /api/transactions/<id>/receipt` | none | `200 {"url"}`: where the attached receipt can be shown from, for five minutes; `404` when there is none. The site's `/receipts/<id>` redirects a browser to the same address |
| `GET /api/month-csv?year=&month=` | none | `200 {"filename", "content"}`: the month's transactions as a spreadsheet file, for the app to write and share. `content` is, byte for byte, the file the site downloads from `/month.csv` (a BOM first, lines ending in `\r\n`); `filename` is `smartfin-YYYY-MM.csv`. A year or a month that makes no sense is the current one. Ten a minute, as the site's |
| `POST /api/push/app-device` | `token`: the device's Expo push token (`ExponentPushToken[…]`) | `200 {"status": "ok"}`: this phone gets the family's notifications, as the signed-in member. `422` for anything that is not such a token, `500` with a sentence when it could not be saved. Twenty an hour. Turning off is the site's `POST /api/push/unsubscribe` with the token as `endpoint`; signing out forgets the device too |
| `GET /api/screens/week?offset=N` | none | the home screen's week card, `N` weeks back (0 to 1040), as data: the title, the range, the total, the comparison, and the seven days with their rows. The same card arrives as `week` in `/api/screens/home`; the site's `/api/week` sends it as HTML. `422` for an offset out of range, `503` with a sentence when the week cannot be read |

The three `auth` routes answer `400` to anything that is not the app. The
receipt's address is given to the site too: it is the same receipt, behind
the same checks. So is the month's file as data.

Sign-in and signup run the same code as the site's forms (`_sign_in`,
`_sign_up`): the same checks, the same messages, the same limits (10 and 5 a
minute).

## Routes shared with the site

Everything else under `/api/` works for the app as it does for the site's own
pages. The ones a first version needs:

- `GET /api/frame`: categories, family members and projects for the add window
- `GET /api/screens/home`, `/month`, `/months`, `/projects`,
  `/project/<id>`, `/project/<id>/edit`, `/settings`, `/import`, `/onboarding`:
  one call per screen; the texts arrive ready, in Hebrew.
  `/onboarding` also sends `default_categories`, the starter set the wizard
  offers (`[{name, icon, type}]`)
- `POST /api/auth/forgot` (`email`): sends the reset link, the app's sign-in
  screen uses it; `{"status": "ok"}` whether or not the address is
  registered, `422` for an empty or broken address, `503` when the email
  could not be sent. `POST /api/auth/reset` stays the site's
- `POST /api/import/preview` (a form: `file`, `layouts` as JSON, and
  `mapping` `{signature, mapping}` once the user chose the columns): the
  rows of a card company's file and what each matched, or
  `{"status": "needs_mapping", signature, headers, samples}` for a file of
  an unknown shape; `POST /api/import/commit` (`transactions`, and `owner`
  when the screen asks whose the card is) saves the chosen rows
- the category, project and family routes the site's JavaScript calls
  (`frontend/static/js/`)

The home screen's answer carries addresses of the site (`alerts[].href`,
`pinned.href`, `upcoming[].items[].href`), such as `/month#cat-<id>`,
`/projects/<id>` and `/settings?series=<id>`. The app reads each one into a
place of its own (`mobile/src/lib/links.ts`) and opens nothing it does not
know: an address that is not one of the site's own leads nowhere.

The comparison screen's answer (`GET /api/screens/months`) is what the site's
own page is built from: `trend` (up to twelve months, each with its income,
expenses and savings as numbers), `cat_trend` (`months`, and for each
category its `values` and its transactions, `items`, in each of those
months), `members` (a series for each family member, with its colour),
`verdict` (the sentence under the title, in pieces), `years` (the table: a
row for every month with its amounts ready as text, and `href`, the month's
address) and `recap` (the card that opens the year's summary: `year`, and
`title` and `sub` ready as text). The home screen's answer names its two
summaries the same way: `recap.month` ("2026-11", the month that closed) and
`year.year`. The amounts of
the charts are numbers because the page chooses a range (three months, six,
twelve) without asking again: which months are shown, and a category's
average, dearest month and "this month" within them, are worked out by the
page, on the site (`months.js`) and in the app (`mobile/src/lib/compare.ts`)
the same way. The projects' answers (`GET /api/screens/projects`,
`GET /api/screens/project/<id>`) send every sentence ready; a project's rows
carry `data`, the fields the transaction window opens with (the month's rows
carry the same as `attrs`). A project that is gone, or another member's
personal one, answers `404` with `error` and `redirect`.
On the month screen, an expense category carries `more_href`
(`/months?cat=<id>#cat-trend`): the comparison, with that category chosen.

The transaction window (`mobile/src/tx/`) uses these, exactly as the site's
window does; `docs/app-transaction-window.md` has every rule:

| Route | For |
|---|---|
| `GET /api/frame` | the lists; `notice` is a message to show once |
| `GET /api/descriptions` | earlier descriptions, offered while typing |
| `GET /api/projects/<id>/categories?type=` | a project's own categories |
| `POST /api/transactions/precheck` | "a duplicate?", "an unusual amount?", before a new one is saved |
| `POST /api/transactions` | a new one; also what "undo" of a delete sends |
| `PUT /api/transactions/<id>` | an edit. `?scope=one` or `following` on a charge of a series; `?from_now=1` when the series itself is edited; `?confirm=1` after `409 needs_confirm`; "undo" sends the earlier values with `if_match` |
| `DELETE /api/transactions/<id>` | a delete. `409 needs_choice` on a charge of a series, then `?mode=one` or `later` |
| `GET /api/transactions/<id>/meta` | who entered it and when; what is left of a payment plan |
| `GET /api/recurring/<id>`, `DELETE /api/recurring/<id>` | the series itself: read it to edit it, or remove it |
| `PUT /api/recurring/<id>/skip` | skip, or bring back, a charge that has not happened yet |
| `PUT /api/recurring/<id>/last-month` | "this month is the last time" |
| `POST /api/receipts/scan` | a photo of a receipt, as a form (`multipart/form-data`, the file under `image`; JPEG, PNG or WebP, up to 6 MB). Answers `amount`, `merchant`, `date`, `category_id` and `receipt_path`; the path is sent back as `receipt_path` when the expense is saved. `413`, `422`, `429` and `503` carry a sentence to show; ten scans a minute |
| `POST /api/receipts/discard` | `{"path"}`: a scanned photo that will not be saved. `409` when a transaction points at it |
| `GET /api/transactions/<id>/receipt` | the receipt of a saved transaction (above) |

With no `owner` in the body the server gives a transaction to whoever is
signed in; a shared one is sent as `owner: "shared"`.

The month screen's tools use these, as the site's do. Whether the month
screen offers its summary is decided as on the site: a month that is over,
with something in it (`countup`, the number behind each of the three totals
in `hero.chips`, is above zero in one of them).

| Route | For |
|---|---|
| `GET /api/search?q=` | the search across all the months (`mobile/src/app/search.tsx`). `q` (up to 80 characters) is looked for in the description, the category, the workplace and the project; a number also finds that exact amount. Filters, each optional: `who` (a member's id, or `shared`), `from` and `to` (dates, `YYYY-MM-DD`), `min` and `max` (amounts). A filter that cannot be read is dropped, not refused. With a filter, `q` may be empty. Answers `results` (the newest hundred, each with the fields a row needs to open for editing), `count` and `totals` (`expense`, `income`, `savings`) over everything found, and `truncated` |
| `GET /api/month-recap?year=&month=` | a month's summary (`mobile/src/app/recap.tsx`). With no month, the one that just closed. Numbers only (`income`, `expense`, `savings`, `remaining`, `savings_rate`, `count`, `partial` while the month is not over, `top` with each category's expenses, `biggest`, `members`, `compare`, `projects`): the sentences are put together by the page, on the site (`year-recap.js`) and in the app (`mobile/src/lib/recap.ts`) the same way. `422` with a sentence for a month that has not come. Thirty a minute |
| `GET /api/year-recap?year=` | a year's summary, the same way (`averages`, `active_months`, `peaks`, and `compare` against the year before). With no year, the one whose summary is due, else this year. `422` for a year that has not come |
| `PUT /api/family/settings` | the budgets sheet (`mobile/src/app/budgets.tsx`) sends `{"limits": {"<category id>": {"amount", "alert"}}}` with only the categories that changed; `null` in a category's place, or an amount of 0, takes its budget away. `422` with a sentence for a category that is not the family's or an amount that cannot be one. The categories and their budgets arrive as `expense.budgets` in `/api/screens/month`, in the current month only |

A project's screen uses these, as the site's page does:

| Route | For |
|---|---|
| `PUT /api/projects/<id>/pin` | `{"pinned": true\|false}`: one project per family member on the home screen (`mobile/src/app/project/[id].tsx`) |
| `PUT /api/projects/<id>/archive` | `{"archived": true\|false}`: "project finished" and "reopen". `404` with a sentence when it is gone |
| `POST /api/projects` | a new project (`mobile/src/app/project-new.tsx`): `name`, `icon`, `description`, `budget_target` (or `null`), `is_personal`, `kind` and the three `track_*` the kind decides. `201` with the project (its `id`); `422` with a sentence |
| `PUT /api/projects/<id>` | editing a project (`mobile/src/app/project-edit/[id].tsx`): `name`, `icon`, `description`, `budget_target` and the three `track_*`. The screen's answer is `GET /api/screens/project/<id>/edit` (its fields, whether the kind is locked and why, ownership and the sentences of deleting) |
| `PUT /api/projects/<id>/share`, `/unshare` | family or personal; only who created it may make it personal again |
| `POST /api/projects/<id>/categories`, `PUT` and `DELETE /api/projects/<id>/categories/<cat>` | a project's own categories: add, rename or a new icon, delete (`?move_to=<cat>` moves its transactions first) |
| `GET /api/projects/<id>/categories/<cat>/usage` | before deleting one: how many transactions, where they may move, or why it cannot go |
| `DELETE /api/projects/<id>` | deleting the project with what it holds; `404` with a sentence when it is gone |

The settings screen (`mobile/src/app/(tabs)/settings.tsx`) reads `GET /api/screens/settings` and uses these:

| Route | For |
|---|---|
| `PUT /api/profile` | `first_name`, `last_name`, `workplace`; `workplace_scope` (`all` or `future`) when the workplace changed, for the salary transactions already entered. `422` with a sentence |
| `PUT /api/profile/email` | `{"email", "current_password"}`: a link is sent to the new address; until it is clicked the old one stays, and the settings say it is pending (`account.pending_email`) |
| `PUT /api/profile/phone` | `{"phone"}`: a phone to sign in with instead of the email |
| `PUT /api/profile/password` | `{"current_password", "password", "password_confirm"}`: the rules are the site's (8 characters, a letter and a digit) |
| `PUT /api/family/member-color` | `{"member_id", "color"}`: my colour (`mobile/src/app/member-color.tsx`); one another member has is refused |
| `DELETE /api/account` | with a body, `{"password"}`: deletes the account; a wrong password is refused with a sentence. The app then signs out |
| `PUT /api/family` | `{"name"}`: the family's name. Answers `200` with `status` (`ok`, or `error` and a sentence) |
| `POST /api/family/invite-code` | a new invite code; the old one stops working |
| `POST /api/family/join` | `{"code", "confirm"}`: first with `confirm: false`; when I have transactions of my own, `409` with `needs_confirm` and `transaction_count`, and the app asks before sending again with `confirm: true`. An unknown code is refused with a sentence |
| `POST /api/family/leave` | `{"keep_transactions"}`: leaving for a family of my own. When I have projects, `409` with `needs_choice` and `project_count`; the app asks and sends again with `projects` (`delete` or `share`) |
| `DELETE /api/family/members/<id>` | with a body, `{"keep_transactions"}`: the family's manager removes a member |
| `PUT /api/family/settings` | `{"owner_attribution": {"<expense, income or savings>": true or false}}`: the attribution switches ("שיוך עסקאות"), only the one that moved; the server merges it into the rest |
| `POST /api/categories` | `{"name", "icon", "type"}`: a new category ("קטגוריות", under "ניהול") |
| `PUT /api/categories/<id>` | `{"name", "icon"}`: renaming one of the family's own |
| `PUT /api/categories/reorder` | `{"type", "order"}`: every id of the type, in the new order, after an arrow |
| `GET /api/categories/<id>/usage` | before deleting one: `count`, `alternatives` (where its transactions may move) or `blocked` with a sentence |
| `DELETE /api/categories/<id>` | `?move_to=<id>` moves its transactions first; without it, one that has any is refused with `needs_target`. The manager only |
| `GET /api/categories/defaults`, `POST /api/categories/defaults` | the default categories that are missing (`missing`), and adding them back |
| `POST /api/account/reset` | `{"password", "scope"}`: deletes the transactions, the family's (`family`, the manager only) or mine (`mine`) |

## Retiring a version

Three variables on the backend service, per platform (`IOS`, `ANDROID`):

- `APP_MIN_VERSION_IOS`: versions below it get `426` on every route. Unset:
  nothing is blocked.
- `APP_LATEST_VERSION_IOS`: for a gentle "a new version is available".
- `APP_STORE_URL_IOS`: where the update is.

## Links that open the app

Built (6.12.2026). An iPhone with the app installed opens
`https://smartfinplus.com/join/<code>` in the app instead of the browser:

- `GET /.well-known/apple-app-site-association` (no session, plain JSON, no
  redirect) names the app (`7BGAUGJ263.com.matanshneor.smartfinplus`, plus the earlier `…smartfin` while old TestFlight copies remain) and the one
  path, `/join/*`. Every other address stays the site's.
- The app names the site back (`associatedDomains` in `mobile/app.json`).
- In the app the link is `app/join/[code].tsx`: with no account, opening one
  with the code filled in; signed in, the settings' "join another family"
  (or a new account's first screen) with the code filled in. As on the site,
  the link itself joins nothing.

`/reset-password` is not such a link: the new password is set on the site's
page, as the plan says. Android has no build yet, so there is no
`assetlinks.json`. Apple reads the file once per install, through its own
servers, so the link can only be seen on a real phone with a build that has
the domain.

## Notifications

Notifications are built (6.12.2026). A phone's token is kept in
`app_push_devices`; the database hands it to the server beside the browsers'
subscriptions, the token in `endpoint`, and `backend/push.py` sends those
through Expo's push service (`exp.host`), which passes them to Apple. Unlike
Web Push, the title and the body are readable by both on the way; the privacy
policy says so. A notification carries `data.url`, the site's address it
opens (`mobile/src/lib/push.ts` turns it into a screen). They can only be
seen on a real phone with a store or TestFlight build: a simulator gets no
token.
