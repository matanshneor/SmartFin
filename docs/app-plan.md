# The phone app: plan, state and working rules

Read this first when picking the app up in a new session. It is the handoff
from the session that built the server side, the skeleton and the first
screens (5.12.2026). Update the "State" table as stages land.

The owner (Matan) is not a programmer. He asked for the whole app to be built
stage by stage without stopping for his review, and will look at the end.

## Working rules the owner set

- Answer him in Hebrew, simply, with examples. When guiding him on his Mac:
  one small step at a time.
- **Merging**: merge a pull request yourself once all three checks (`tests`,
  `security`, `mobile`) are green. After a merge that touches `backend/` or
  `frontend/`, check that the live site answers
  (`https://smartfinplus.com/`, `/login`, `/api/app/config`) and look
  in Sentry (`matan-shneor` / `python-flask`) for new issues.
- **Needs his explicit approval, every time**: any change to the Supabase
  database (migrations, grants), any change to Railway settings or variables.
- **Privacy**: never read the app's tables (transactions, profiles, families…)
  for content. Counts only; the only identifying detail allowed is a family's
  name. Never send his email address to an outside service.
- Secrets never go in the chat.
- The app must behave as the site does: the server sends every amount and
  sentence ready, and the app shows them. Do not re-derive on the phone what
  the server computes. Where the site gets HTML or needs a cookie, add an
  `/api/` route that returns data, with a limiter and a test.
- Small pull requests, one stage (or part of one) each. `docs/app-api.md` and
  `mobile/README.md` are kept true as routes and screens are added.

## State

| Stage | What | State |
|---|---|---|
| 0 | Security fixes from the review (sign-out revokes the session at Supabase, nothing crosses between users on a shared phone, sign-out race in the app, Sentry scrub) | merged (PR 126) |
| 1 | Bottom bar, month screen (PR 125); screen cache, skeletons, offline note, haptics (PR 127); dialogs, toast and sheet (PR 128) | merged |
| 2 | Add, edit and delete a transaction (the window, the + in the bar, rows that open it); scanning a receipt into a new expense, and showing the receipt of a saved one | merged (PR 129, and the receipts' pull request) |
| 3 | The rest of the screens, rebuilt: home extras (week card, recap cards, upcoming), month extras (search, filters, budgets, recap, export), comparison, projects (list, detail, edit, new), settings (profile, family and invites, categories, colours, password, **account deletion**), import | done: the home screen, the month screen (its parts, the bar of shortcuts, the screen of all the transactions, the budgets sheet, the search across all the months, the export to a spreadsheet), the comparison screen, the two summaries (a month's and a year's), the projects list with one project's screen, a new project and editing a project, the whole of the settings (the account, the family, categories, recurring transactions, transaction attribution, display, and notifications since 6.12.2026) and the import from a card company's file. Stage 3 is complete |
| 4 | Signup, forgot and reset password, onboarding, joining with an invite code | done: the sign-in screen opens an account (the site's fields, hints and per-field messages) and sends the reset link; the onboarding screens, in the sign-in screen's light frame since 6.12.2026 (a new family's name and its categories, with a sheet for a category of its own, then the invitation; joining a family by its code; waiting for whoever opened the family; a new family starts with all three "whose is it" switches on, set by the server). The sign-up form no longer shows an invite code: one from an invitation link is carried along unseen. Setting the new password stays on the site's page the email links to. Since 7.12.2026 a phone nobody has signed in on opens on a welcome screen (the site's landing page: the month screen in a phone, one sentence, "פתיחת חשבון" and "יש לי כבר חשבון"); a phone that has signed in once, or an invitation link, skips it |
| 5 | Terms and privacy updated for a store app | done, waiting for a lawyer's reading: both documents cover the app, share one date (7.12.2026, after a read for accuracy: cookies, Resend, what stays on the phone; contact is support@smartfinplus.com), and are linked from the sign-in screen, signup and settings |
| 6 | Store preparation: `app.json`, `eas.json`, store texts, privacy labels | done: `docs/app-store.md` (listing, privacy answers, review notes, the owner's steps); the app's icons are SmartFin+'s, with a dark splash. Build 1 (1.0.0) was built, sent and installed from TestFlight on the owner's iPhone on 6.12.2026; signing in worked |
| 7 | Final review (`/security-review`, `/code-review`, accessibility), live end-to-end check with a temporary account, report | done: no secrets or logs in the app, the session in the Keychain (this device only), HTTPS only; every field has a label, errors are announced; the live site checked read-only (legal pages, sign-in answers). The end-to-end run with a real account moves to the TestFlight build, since a temporary account on the live database waits for the owner's approval |

## What each remaining stage needs

**Stage 2, as built.** The window itself is `mobile/src/tx/`, and a receipt
goes through it as on the site: "סריקת קבלה" beside the title of a new
expense asks "camera or photos", makes the photo a JPEG of at most 1200 on
its long side (`lib/receipt.ts`; the server takes no HEIC), and sends it to
`POST /api/receipts/scan`. What comes back fills the form (`scanFill` in
`lib/tx.ts`) and is marked "מהקבלה" until it is changed. A photo that was
uploaded and not saved is deleted (`POST /api/receipts/discard`): on every
close, on a second scan, and when the answer arrives after its form is gone.
A receipt that is attached shows from the small mark on its row and from
"צפייה בקבלה" in the edit window, through `GET /api/transactions/<id>/receipt`
(the site's `/receipts/<id>` redirects a browser and needs a cookie).

Three things learned here that the next stages will meet again:

- Expo's `fetch` sends a file only when it is handed a `File` from
  `expo-file-system`. React Native's own `{ uri, name, type }` part makes the
  request fail before it leaves, which looks like "no connection".
- A `ScrollView` that zooms, under `direction: 'rtl'`, scrolls its picture
  out of sight on the first pinch. The receipt viewer's is left to right.
- A question (`overlays.choose`) is a window of its own, and iOS shows one
  window at a time: wait for it to leave before opening the camera or the
  photos (`AFTER_QUESTION_MS` in `TxProvider.tsx`).

Checked in the simulator against the local server, light and dark: a scan
from the photos, a second scan, a scan that fails, closing the window under a
scan, closing without saving, saving with the receipt, the camera being
refused, and the receipt on its screen (with two fingers to zoom). The
simulator has no camera, and in Expo Go the permission question is Expo Go's
own: taking the photo itself, and the app's Hebrew wording of the question
(`app.json`), are for the first test version on a phone.

The rest of the window was checked the same way: add (expense, income, savings,
recurring, installments, into a project), edit, delete, undo of each,
"שכפול העסקה", the draft that comes back, both precheck questions, the
series questions and the calendar. Two things the local server cannot do,
because its fake database has no such function, and so were only seen to
send the right request: skipping a charge that has not happened yet
(`PUT /api/recurring/<id>/skip`) and deleting one charge of a series
(`DELETE /api/transactions/<id>?mode=one`). Check both in the live
end-to-end run of stage 7.

**Stage 3, in parts.** One pull request each, in this order:

1. **Home** (done). The week card as data: `_week_payload` in
   `backend/app.py` mirrors every decision of `_week_card.html`, arrives as
   `week` in `/api/screens/home`, and earlier weeks come from
   `GET /api/screens/week?offset=N` (`tests/test_week_as_data.py` holds the
   two to the same words, case by case). On the phone: the card with its bars,
   arrows and a sideways swipe (`home/WeekCard.tsx`), "the month closed", "a
   family member joined", the budget alerts with their ✕, the pinned project,
   "צפוי השבוע", the first screen of a new family, and the three totals as
   buttons. What the site keeps in `localStorage` the phone keeps in the
   Keychain as short marks (`lib/prefs.ts`, `shortKey`): which notes were
   closed, who was in the family at the last visit.
2. **Month** (done, in three pull requests).
   The screen opens on the part an address names (`landing` in
   `lib/monthview.ts`: `#income-breakdown`, `#allTx`; `#cat-<id>` opens the
   category inside the expenses; `#members-<type>` falls back to the type's
   own breakdown), with the site's gold ring around it for a moment. The
   three totals at the top lead to their breakdowns. Once the balance has
   scrolled away a bar stays at the top with a shortcut to each part, the one
   now on screen marked. A sideways drag pages a month, and the arrows move
   the screen the same way. A touch on a slice of a chart opens its row in
   the middle of the screen (`lib/donut.ts` finds the slice). A type with
   nothing in it shows one row with "+ הוספה". "לכל עסקאות החודש" opens the
   whole list on a screen of its own (`app/transactions.tsx`, the site's
   `.tx-screen`): a search, the types, a type's categories with their sums,
   and the order, all over the list the month already sent (`all.screen`;
   the rules are `lib/alltx.ts`).
   "קביעת תקציבים", beside the title of the expenses in the current month,
   opens one sheet with a field for every expense category
   (`app/budgets.tsx`; the rules are `lib/budgets.ts`). One save sends only
   the fields that changed (`PUT /api/family/settings {limits}`); an emptied
   field takes the budget away. The address `/month?budgets=1&cat=<id>` opens
   it on that category's field (the settings' categories will use it, part 5).
   The sheet is a route of its own, see-through (`transparentModal` in
   `app/_layout.tsx`): the bar at the bottom is drawn outside every tab's
   screen, so a sheet inside a tab's screen would open under it. Any later
   sheet that a tab's screen opens goes the same way.
   The search across all the months (`app/search.tsx`; `lib/search.ts`) opens
   from the magnifying glass at the top of the home screen and of the month
   screen: a text, and the filters "של מי", "מתי" and "סכום", closed until
   asked for. The server finds (`GET /api/search`), a result is a row like
   any other, and after an edit made from the results the search is asked
   again (`screens.saves()` in `lib/cache.ts` counts the saves).
   "ייצוא לאקסל", beside the title of "כל העסקאות", asks
   `GET /api/month-csv` for the very file the site downloads from
   `/month.csv` (one function makes both, `_month_csv_file`), writes it to
   the phone and opens the share window on it (`lib/share.ts`; the name and
   the text to write are decided in `lib/export.ts`). The file is a family's
   money: it sits in a folder of its own in the app's cache and is removed
   when the share window closes, before the next file, and at every sign-in
   and sign-out. `expo-sharing` put itself in `app.json`'s plugins when it
   was installed; the plugin only matters for receiving what other apps
   share, so it was taken out.
   *Left for the part each belongs to:* a project's row leading to its
   screen, from the breakdowns, the chart and "פרויקטים החודש" (part 4);
   "ייבוא מהאשראי" in the list's card (part 6).
3. **Comparison and the two summaries** (done, in two pull requests).
   The comparison screen (`(tabs)/months.tsx`) is the site's `months_view.html`
   and `months.js`: the three charts (income, expenses and savings; one
   category over the months; each family member), the three ranges, and a
   table of every month, year by year. The server sends twelve months and the
   table's amounts ready; which months a chart shows, and a category's
   average, dearest month and "this month" within them, are worked out on the
   phone as the site works them out in the browser (`lib/compare.ts`, with
   tests). The charts are drawn by `ui/Bars.tsx` with `react-native-svg`: no
   chart library. A touch on a month of the top chart, or on a row of the
   table, opens that month; a touch on a month of a category opens its
   transactions in that month (`app/category-month.tsx`, a see-through screen
   like the budgets sheet, which reads what the comparison screen already
   holds). "השוואה לחודשים קודמים ←" under a category's transactions on the
   month screen leads here with the category chosen (`/months?cat=<id>`).
   *Where the phone differs from the site, on purpose:* with a whole year
   shown, the amount over each bar of a category is written upwards, since
   twelve amounts side by side run into each other on a phone; and an amount
   over a bar stands on the card's colour, so the line of the average does
   not cross it.
   The summaries (the site's `_year_recap.html` and `year-recap.js`) are one
   screen, `app/recap.tsx`: `?month=2026-11` asks `/api/month-recap` and
   `?year=2026` asks `/api/year-recap`. The server sends numbers; the
   sentences around them are put together on the phone as the site puts them
   together in the browser (`lib/recap.ts`, with tests): the dark top with
   its three numbers, and a card a subject (the balance, the biggest
   categories, the biggest expenses, who brought in and who spent, against
   the month or the year before, the year's records, the projects). It opens
   from four places: "סיכום החודש" in the dark top of a month that is over
   and has something in it (`recapOffered`), "לסיכום החודש המלא" on the
   home's "the month closed" card, the year's card on the home screen (early
   January, with its ✕), and the year's card under the tables of the
   comparison. In a month's summary a category opens to its expenses, and
   "לפירוט … בעמוד החודש" under a split closes the summary and lands on that
   split on the month screen.
   It is a sheet nearly as tall as the screen (`recap/StorySheet.tsx`), a
   see-through route like the budgets sheet. Its strip at the top stays in
   place, pulls the sheet down and holds the ✕; the dark top scrolls away
   with the cards. The motion of a sheet (opening, closing, the pull, the
   back button) is one hook, `useSheetMotion` in `ui/overlays.tsx`, which
   the ordinary sheet uses too.
   *Where the phone differs from the site, on purpose:* the title is plain
   bright gold (React Native draws no gradient inside letters); the
   percentages stand in a column of their own, so the amounts beside them
   line up; a long name is cut and the day after it stays whole; and when
   the summary fails to load there is "לנסות שוב" under the sentence.
   *Left for its own stage:* a notification that opens the month's summary
   (the site's `/?month_recap=2026-11`). `/recap?month=2026-11` is already
   that address in the app; it waits for notifications to exist.
4. **Projects**: the list, one project's screen, a new project and editing one (done).
   The list (`(tabs)/projects.tsx`, the site's `projects-list.js`) is a tile
   for every active project, its + adding straight into it, and the finished
   ones under them; on the list with one active project the + of the bar adds
   into it (`single_id`). A project (`app/project/[id].tsx`, the site's
   `project-detail.js`): its numbers in the dark top, pinning to the home
   screen (`PUT /api/projects/<id>/pin`), a chart for each kind it has with
   its categories opening to their transactions, all its transactions (five,
   then "show all"), "project finished?" with "לא עכשיו" kept on the phone
   for a month (`prefs.ts`), and finishing and reopening
   (`PUT /api/projects/<id>/archive`). Its own + adds into it. The rows are
   read into the month's rows (`projectRow` in `lib/projects.ts`), so a row
   opens the same transaction window. A project that is gone (404) says so
   and goes back. `ui/go.ts` sends a project's address to its screen.
   The transaction window asks for its lists again before adding into a
   project it does not hold as open (one reopened a moment ago).
   A new project (`app/project-new.tsx`, the site's `project_new.html` and
   `projects.js`): "＋ פרויקט חדש" on the list, or, with no active project,
   the invitation ("הפרויקט הראשון שלכם", "פרויקט חדש" once one finished) and
   the four ideas, which open the form filled (`?icon=✈️&name=טיול`). The
   kind, the icon and the name (the icon follows the name, "שיפוץ" → 🔨,
   until one is picked by hand; `lib/icons.ts`, the grid in
   `ui/IconPicker.tsx`), a description, a budget or a goal, family or
   personal; `POST /api/projects`, then straight into the new project.
   Editing a project (`app/project-edit/[id].tsx`, the site's
   `project_edit_view.html` and `project-edit.js`; the pencil on a project's
   top): its details, the kind (locked once it has transactions, with the
   server's sentence), family or personal (each with the site's question,
   undone before saving), its own categories (add, rename, a new icon,
   delete with "move them to" offered as buttons, all held until saving)
   and deleting the project (the warning opens in place). Saving sends the
   steps one after another, as the site does (`saveSteps` in
   `lib/projectEdit.ts`): details, ownership, new categories, renames,
   deletions; a step that fails keeps the rest on the screen. Leaving with
   changes asks first. The tracked kinds an older project has are kept as
   they are unless its kind changes (`editBody`).
5. **Settings**: profile, family and invites, categories, colours, password,
   account deletion (`DELETE /api/account {password}`: Apple requires
   that an account can be deleted inside the app).
   Done, the account part (`app/(tabs)/settings.tsx`, the site's
   `settings_view.html` and `settings.js`; texts and checks in
   `lib/settings.ts`): the top (avatar in my colour, name, email), "החשבון
   שלי" folded at first, with name and workplace (a changed workplace asks
   about the salary history, all or from this month), my colour (its own
   sheet over the tabs, `app/member-color.tsx`), email (a link to the new
   address; the pending one is said), phone, password, and under "אפשרויות
   מתקדמות" deleting the account (the warning, the password, a last
   question, then signed out). Sign out and "כתבו לנו" at the bottom.
   Done, the family part ("המשפחה שלי", above the account): the family's
   name, the members with their badges, the invite code (shared with the
   phone's share window, a new code on request), joining another family by
   code or leaving for a new one (each asks about my transactions, and the
   server's question about projects), and under "אפשרויות מתקדמות"
   resetting the transactions (with the password) and, for the manager,
   removing a member (three questions).
   Done, the transactions' attribution ("שיוך עסקאות"): three switches,
   each saved at once (`PUT /api/family/settings {owner_attribution}`), put
   back with a sentence if it fails; the add window asks "של מי?" from the
   next opening.
   Done, display ("תצוגה", `lib/display.ts` and `lib/useDisplay.ts`): the
   look (בהיר, כהה, לפי הטלפון) and the text size (רגיל, גדול, גדול מאוד,
   the site's 100%, 112.5% and 125%), kept on the phone and not forgotten on
   sign-out, as the site's `localStorage`. Light until something else is
   chosen, as on the site (until now the app followed the phone). The splash
   screen waits for the choice, so dark does not flash white. Columns of a
   fixed width (dates) now grow with the text instead of wrapping.
   Done, categories ("קטגוריות", `lib/categories.ts` and
   `settings/Categories.tsx`): the three tabs, each category with its
   monthly average and, for an expense, the link to its budget; under
   "ניהול" a new one (icon and name), renaming one of the family's own,
   moving one a place up or down (arrows; dragging is not built), deleting
   (the server's usage first: a choice of where its transactions move, or a
   plain question when it has none; only the manager), and bringing back the
   default categories that are missing (named in the question). The icon
   grid opens as a screen of its own over the tabs (`app/icon-pick.tsx`,
   `lib/iconPick.ts`), so it also covers the bar at the bottom.
   Done, notifications ("התראות", `lib/notifications.ts`, `lib/push.ts`,
   `ui/NotificationTaps.tsx`): one switch asks the phone's permission, takes
   the device's Expo push token and registers it (`POST
   /api/push/app-device`, the table `app_push_devices`); the server sends
   the same notifications the site gets, through Expo's push service.
   Tapping one opens the screen its address names. Signing out forgets the
   device. A token that does not arrive in 15 seconds (a simulator, no
   reception) is said under the switch. Seen on the owner's iPhone on
   6.12.2026 (build 2): the switch registered the device, and a test
   notification arrived.
   Done, the invite link (`app/join/[code].tsx`, `lib/invite.ts`):
   `/join/<code>` opens the app with the code filled in, for someone with
   no account, with one, or with no family yet (`docs/app-api.md`, "Links
   that open the app"). Not yet seen on a real phone: that needs a build
   with the domain in it.
   Done, recurring transactions and installments ("עסקאות קבועות
   ותשלומים", `lib/recurring.ts` and `settings/Recurring.tsx`): what comes
   in, goes out and is saved every month, then the recurring ones and the
   installment purchases by type, each with whose it is, when it comes next,
   the payments made and what is left; a tap opens the series for editing
   (from this month on, or stopping it), as on the site.
   Not brought, as on the site: the full export ("ייצוא הנתונים שלי").
   The site took it out of the settings (Matan, 1.10;
   `tests/test_data_export.py`); a request for the data comes by email and
   is answered from `/account.json`. Part 5 is complete.
6. **Import** (done, `app/import.tsx`, `lib/importing.ts`,
   `lib/importLayouts.ts`). The site's `import.html`: a file of the card
   company (a spreadsheet, a CSV or the monthly PDF) is picked with the
   phone's own picker and sent to `/api/import/preview`; the review shows
   the new rows and the ones to check, each with its category (a category
   chosen for one row goes to the same business where none was chosen), the
   offer to make a standing order recurring, and folds for what is already
   there and for refunds; whose the card is when the family has more than
   one; `/api/import/commit` saves, and the done card leads to the month
   most of it is in. A file of an unknown shape asks which column is what;
   the layouts a file was read by (its column names and their roles, never
   a transaction) are kept in a file of the app, as the site keeps them in
   `localStorage`, and sent with the next file. The picked file is deleted
   once it was read. It is opened from the first screen of a new family (its
   second button, "ייבוא החודש מחברת האשראי", and the hint under it), from
   the month's list of transactions ("ייבוא מהאשראי") and from the settings.
   *Not seen in the simulator:* the step that asks which column is what,
   since the local server's AI read every test file by itself; its logic is
   in the unit tests.

Not brought to the app, on purpose: the site's "what's new" sheet. It tells
of changes to the site's version, and the app's versions have the store's own
notes.

Answers carry the site's addresses (`href`, and `redirect` on 409 and 404).
`mobile/src/lib/links.ts` reads each into a place in the app, and `useGo()`
(`ui/go.ts`) goes there. An address it does not know leads nowhere: nothing
from the server can send the app to another site.

**Stage 4.** The server's part is done: `/api/screens/onboarding` sends
the starter categories (`default_categories`, the site writes the same list
into its page), and `/api/screens/home` answers 409 with `redirect`
(`/onboarding`) for a family that has not finished it. The onboarding
wizard is done (`app/onboarding.tsx`; the home screen replaces itself with it
on that 409). Seen in the simulator: the choice, a wrong code, a new family to
the end, the invitation's share sheet, then the new family's home. Not seen:
joining a real code and the waiting screen, which need a second account in
the harness. Signup and "forgot your password" are views of the sign-in
screen (`app/login.tsx`, the texts and checks in `lib/signup.ts`). Seen in
the simulator: the empty form's messages and the focus on the first wrong
field, a message leaving as the field is fixed, the email's missing ending,
the password's countdown, iOS offering a strong password and to save it,
a new account going on to the onboarding, and the reset link's "sent". The
harness answers both without Supabase (`tests/visual/app_serve.py`); the
account that opens with no session and the failed send were tried against
it over HTTP, not seen. Setting the new
password stays on the site's page, which the email links to: links that open
the app wait for Apple's keys (`docs/app-api.md`, "Not built yet").

**Stage 5.** `frontend/templates/terms.html`, `privacy.html`
(`tests/test_public_pages.py`). Missing for a store app: the app itself, the
camera and photos, notifications, what is kept on the phone (the session, in
the Keychain), the full list of rights (portability, objection, restriction,
complaint to the authority), amendment 13 of the Israeli Privacy Protection
Law, the transfer to the US (OpenAI), children and age, governing law,
Apple's required clauses, one "last updated" date. Link both documents from
the app (sign-in, signup, settings). Say in the final report that a lawyer
should read the wording before publication.

Done: the privacy policy now has the phone app (camera and photos only when
chosen, files, what stays on the phone and when it is erased), notifications
and the push services they pass through, a section on transfers out of
Israel, every right with how to use it (the full copy is by request: the
site's `/account.json` has no button yet) and where to complain, the duty to
inform of amendment 13, children, and changes. The terms cover the app and
the import's automatic categories, add the store clauses Apple requires of
a custom agreement and Israeli law. `tests/test_public_pages.py` holds the
one date and the subjects; the wording itself is for a lawyer.

**Stage 6.** `mobile/app.json` lacks: `ios.bundleIdentifier`,
`ios.config.usesNonExemptEncryption: false`, a privacy manifest, camera and
photo usage strings in Hebrew.

Done: `com.matanshneor.smartfin` for both stores (`…smartfinplus` since 9.12.2026), no export encryption, the
privacy manifest, Hebrew as the development region (the camera and photo
strings were already Hebrew), `expo-splash-screen` with the mark on the
dark background, and SmartFin+'s icons in place of Expo's placeholders
(drawn from `frontend/static/icons/icon-192.svg`). `mobile/eas.json` builds
against the live server. `npx expo-doctor`: 20/20. The icon and the splash
show only in a real build, not in Expo Go: look at them in the first
TestFlight build.

## Waiting for the owner

- **Apple Developer account**: active. The owner got Apple's "Welcome to the
  Apple Developer Program" on 2026-12-06. It opens the way to a TestFlight
  build, Apple notifications and links that open the app (`/join/<code>`,
  `/reset-password`), all of them stage 6 and after. Each needs him at the
  keyboard for the parts that are his alone: signing in to Apple and to Expo's
  build service, and accepting Apple's agreements. Guide him one small step at
  a time; his password and codes are never typed for him.
  Expo: done on 2026-12-06. The Mac was already signed in, and the project is
  linked (`@matanshneor/smartfin`, its id in `mobile/app.json`).
- **Builds**: 1 and 2 (1.0.0) were on his iPhone through TestFlight; build 2
  carries the name SmartFin+ and Apple notifications, which he saw arrive.
- **Build 3** (1.0.0): built and sent to TestFlight on 2026-12-07, from a
  clean clone, after his Apple sign-in in the terminal (the profile was
  renewed for the site's domain). It carries everything merged since build
  2: the Ivory look (light mode; dark keeps the earlier look), the screens
  brought to match the site, the new sign-in, sign-up, onboarding and welcome
  screens, the invitation link that opens the app, and the contact address.
  Not yet looked at on his iPhone.
- **Build 4** (1.0.0): built and sent to TestFlight on 2026-12-08 from main
  (`e5052d3`). It adds the lock with Face ID (off by default, a switch in the
  account card), the name SmartFin+ on the phone's own screens, the gold app
  icon, uniform row arrows, one settings box open at a moment, the swipe on a
  transaction row, sheets that follow the finger, the tab that scrolls back
  to the top and the shared haptics. The lock was checked in a simulator
  build only; the passcode fallback, the haptics and the feel of the sheets
  wait for his iPhone.
- **Sending a build**: `ascAppId` is in `mobile/eas.json` and the App Store
  Connect key is kept on Expo's servers, so `eas build --auto-submit
  --non-interactive` needs no Apple sign-in.
- A lawyer's reading of the terms and the privacy policy; then the store
  submission (screenshots, a demo account for the reviewer).

## Known and accepted

- A copied session value keeps working until its access token runs out (an
  hour at most) after its owner signed out. Closing that needs a database
  check on every request.
- The sign-in limit is per address (10 a minute). Not keyed by identifier on
  purpose: that would let one address try many accounts faster.

## Checking the app

- `cd mobile && npm run typecheck && npm test`
- Server: `SECRET_KEY=x python -m pytest tests/ -m unit -q`
- A local server with demo data and a password: `tests/visual/app_serve.py`.
  Browser screenshots: `mobile/tools/shots.cjs`.
- **On a Mac, use the simulator**: `cd mobile && npx expo start --ios` (the
  simulator in Xcode 27 is "Device Hub": Xcode → Open Developer Tool → Device
  Hub; boot a device first). A browser misses real differences: Hebrew text
  came out left-aligned on an iPhone while the browser looked right (fixed in
  `ui/T.tsx`; never name a side there). The owner's own copy of the app runs
  from `~/SmartFin` on his Mac against the live server, with his real data:
  for anything that writes, use the local server above or a temporary
  account that is deleted afterwards.
- `npx expo install <package>` may need `EXPO_OFFLINE=1` behind a proxy.
- The local server keeps what is written to it until it is restarted.
  Start it with the phone's date: `python -B tests/visual/app_serve.py 2026-12-05`.
  It keeps receipts in memory and answers every scan with one fixed reading;
  `/__h/scan/fail`, `/__h/scan/slow` and `/__h/scan/ok` change how.
  For the home screen's other states: a date on the 1st of a month shows "the
  month closed"; a date early in January (`2027-01-05`) shows the year's
  card, and its summary then has a year before it to stand against;
  `/__h/join` adds a family member while the app is open;
  `SF_SCENARIO=new` before the command serves a family with nothing entered.
  A restart keeps the app signed in, so what the phone remembers stays too.
- The simulator's quick synthetic swipe does not move a card that follows the
  finger (`PanResponder`): draw the finger's path in steps instead, as a real
  finger moves. A tap sent while a sheet is still closing is lost; tap again.
- In the simulator a hardware key press hides the software keyboard, and a
  sheet's room for the keyboard is then not seen. This keeps it up:
  `xcrun simctl spawn <device> defaults write com.apple.keyboard.preferences AutomaticMinimizationEnabled -bool false`.
- An address opens the app on a place, in Expo Go too:
  `xcrun simctl openurl <device> "exp://127.0.0.1:8081/--/month?year=2025&month=7&at=1"`
  is the month screen on July 2025 (`section=allTx` and the like land on a
  part; a new `at` each time, or the screen takes it for the same arrival).
  The quick way to a month far back, such as one with nothing in it.
  `…/--/recap?month=2026-11` and `…/--/recap?year=2026` open a summary.
- Something that passes in a second (the gold ring, a month sliding in) is
  caught by taking screenshots one after another in the background
  (`xcrun simctl io <device> screenshot`, in a loop) and then tapping.
- Changing a screen's code while it is open starts that screen again from
  the address it was opened with: the month tab goes back to the month and
  the part it was last sent to. That is the development reload, not the app.
- Expo Go's round blue button floats over the screen; it can be dragged out
  of the way of what is under it.

## For the final report

Found while building, to be told to the owner at the end:

- The site, "שכפול העסקה": the copy's category goes back to the one used
  last and its project to none. The app keeps both.
- The site, undo after deleting a shared transaction: it comes back as the
  signed-in person's (`restoreTransaction` sends no owner, and the server
  then picks the signed-in user). Fixed in the app (`restoreBody`); the site
  still does it.
- The server's question on a series whose frequency is edited
  (`409 needs_confirm`) shows its date as `2025-11-06`, and offers to create
  transactions backwards although the edit was "from now on". The same on
  the site.
- The site, a second scan that fails in the same form: the first receipt is
  taken off the form although its amount and shop are still in it, and its
  photo is left in storage (`resetScanUI` clears the path before the answer
  is known). The app keeps the first receipt attached.
- The search: a result with a receipt shows the receipt's mark in the app;
  the site's results do not show it.
- `GET /api/search` has no limiter, on the site and so in the app, and it
  reads all of a family's transactions on every call. To be weighed in the
  security review of stage 7.
- This repository sits in a folder a cloud service syncs, and the service
  left copies named `main 2` inside `.git`, which stopped `git fetch` until
  they were moved out. The folder is better kept out of the sync.
  On 6.12.2026 the same service had moved about 20,000 files of
  `mobile/node_modules` out of the Mac ("dataless" files): the first read of
  such a file comes back empty, so `npx expo config` printed nothing and
  `eas-cli` failed with "Unexpected end of JSON input". Run builds from a copy
  outside the synced folder (`git archive HEAD mobile | tar -x -C <dir>`, then
  `npm ci`), or `rm -rf mobile/node_modules && npm ci` first.

## Code map

- `backend/app.py`, "The phone app": the session in headers, the app's auth
  routes, the version gate. `docs/app-api.md` is the contract.
- `mobile/src/lib/`: `api.ts` (the one place that talks to the server;
  `failureText` is how a failure is told),
  `auth.tsx`, `session.ts` (Keychain), `cache.ts` + `useScreen.ts` (screens
  load through the cache), `month.ts` (which month, and its address),
  `monthview.ts` (what the month screen is sent, which parts it has, where an
  address lands, which shortcut is marked, when a drag pages), `alltx.ts`
  (the search, the chips and the order of the screen of all the
  transactions), `budgets.ts` (the budgets sheet: what a field holds and
  what a save sends), `search.ts` (the search across all the months: what is
  asked, and how an answer is said and listed), `export.ts` + `share.ts`
  (the month as a spreadsheet file: what is written, and handing it to the
  phone's share window), `compare.ts` (the comparison screen: the months of
  a range, a category within them, the sentences, a chart's scale),
  `recap.ts` (the two summaries: what the top and each card say, which
  summary an address asks for, when the month screen offers one),
  `projects.ts` (the projects: a project's row as the window reads it, how
  many rows show, whether "project finished?" shows, the new-project form
  and what it sends), `icons.ts` (the grid of icons and the icon a name
  suggests),
  `donut.ts` (which slice of a
  chart was touched), `haptics.ts`, `prefs.ts` (what this
  phone remembers: the category used last, the notes that were closed, who
  was in the family), `home.ts` (what the home screen decides, as plain code
  with tests), `links.ts` (a site address → a place in the app), `tx.ts` (every rule and sentence
  of the transaction window, as plain code with tests), `receipt.ts` (a photo
  of a receipt: taken or chosen, made small, sent as a file).
- `mobile/src/tx/`: the transaction window. `TxProvider.tsx` holds it and
  talks to the server (`useTx()` opens it from any screen), `TxSheet.tsx`
  draws it, `fields.tsx` are its pieces.
- `mobile/src/home/`: the home screen's cards. `WeekCard.tsx` (the week, its
  bars, paging), `cards.tsx` (the month that closed, who joined, an alert, the
  pinned project, "צפוי השבוע").
- `mobile/src/recap/`: a summary. `StorySheet.tsx` (the tall sheet and its
  dark top), `cards.tsx` (a card of each kind), `entry.tsx` (what opens one:
  the button, and the year's card).
- `mobile/src/month/parts.tsx`: the month screen's pieces: a part with its
  title, a row that opens to its transactions, the ring that marks where the
  screen landed, the bar that stays at the top.
- `mobile/src/ui/`: `go.ts` (`useGo()`: opens whatever an address or a place
  names), `T.tsx` (Hebrew text), `kit.tsx` (card, button, chip, the search
  button, skeleton, offline note, the switch, the bar's measurements),
  `Rows.tsx`, `Donut.tsx`, `Bars.tsx` (a chart of bars, a group for each
  month),
  `overlays.tsx` (confirm, choose, pick, toast, sheet, and `useSheetMotion`,
  how a sheet moves), `Calendar.tsx`,
  `ReceiptViewer.tsx`.
- `docs/app-transaction-window.md`: the exact contract of the site's
  transaction window (routes, rules, every string).
- `mobile/src/app/`: `_layout.tsx` (guards), `login.tsx`,
  `(tabs)/_layout.tsx` (the bar and the +), `(tabs)/index.tsx`, `month.tsx`,
  `months.tsx` (the comparison), `projects.tsx` (the projects), the settings
  (`settings.tsx`), and the screens opened over the tabs: `transactions.tsx`
  (all of a month's transactions), `search.tsx` (the search across all the
  months), `budgets.tsx` (the budgets sheet), `category-month.tsx` (a
  category's transactions in one month, from the comparison), `recap.tsx`
  (a month's or a year's summary), `project/[id].tsx` (one project) and
  `project-new.tsx` (a new project), `project-edit/[id].tsx` (editing
  one) and `member-color.tsx` (my colour, from the settings).
