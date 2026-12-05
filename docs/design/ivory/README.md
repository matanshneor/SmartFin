# Ivory — a redesign that was agreed on and set aside

A look for the whole app that the owner chose from mock-ups in December 2026 and asked to keep
for a later stage. **Nothing here is wired into the app.** It is a mock-up: a stylesheet and a
small script laid over the real pages in a browser, and the pictures that came out.

## What was decided

- **Colours** — ivory page `#F7F3EA`, cards `#FFFDF8`, ink `#221C10`, muted `#8C8271`, gold
  `#B8902F` (gradient `#D9B95C → #A67F24`), income `#2E8B62`, expense `#C6513F`. All in `ivory.css`.
- **Top of every page** — a surface that runs from gold to a soft sage
  (`linear-gradient(125deg, #EAD9A8, #F1E7C8 48%, #D5E4CF)`) and ends in a curve. No dark band.
- **Round buttons on that surface** (back, month arrows, search, edit) — a thin outline, no white fill.
- **Home** — the month's balance inside a gold ring that shows the share of income left; no
  "מתוך ₪…" line. Under it income / expenses / savings as three plain columns between hairlines.
  A negative balance: the amount and the whole ring turn red (`home-negative.png`).
- **Bottom bar** — a rounded bar with the five tabs (active tab marked by gold colour only) and the
  `+` as a gold rounded square beside it. The `+` shows on Settings as well.
- **Settings** — no family name in the title. The profile card sits under the coloured top, and
  pressing it opens what is "החשבון שלי" today; that row leaves the list (`settings-account.png`).
  The sections are one card of rows with chevrons; import is an outlined button; sign-out is red text.
- **Projects** — a small ring with the share used on each card instead of a bar; a large ring on a
  project's own page.
- **The month page stays one page**, as it is today.

## Not done in the mock-up

Charts keep today's colours, there is no dark mode, and the add-transaction sheet and search got
the colours only. The seams in the long pictures come from pasting screenshots together.

## Files

- `ivory.css` — colours; `shape.css` — shapes; `shape.js` — the few things CSS alone could not do
  in a mock-up (the rings, the tab icons, moving the profile card). In real code these belong in
  the templates and page scripts, not in a script that rewrites the page.
- `shots.cjs`, `settings.cjs`, `neg.cjs`, `build.py` — how the pictures were made: start the visual
  harness (`tests/visual/serve.py rich <port>`) and run `node shots.cjs http://127.0.0.1:<port>`.
