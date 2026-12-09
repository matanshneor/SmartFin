# SmartFin+: the phone app

The app for the App Store (and later Google Play), built with Expo (React
Native, TypeScript). It talks to the same server as the site; the contract is
in [`docs/app-api.md`](../docs/app-api.md).

So far: sign-in, the home screen, the month screen with the screen of all its
transactions, the budgets sheet and the export to a spreadsheet, the search
across all the months, the comparison between months, the summary of a month
and of a year, the projects, one project's screen, a new project and editing one, and the transaction
window (add, edit, delete, scanning a
receipt and showing one).
The plan and what is left are in [`docs/app-plan.md`](../docs/app-plan.md);
what the store asks for, and the owner's steps to TestFlight, in
[`docs/app-store.md`](../docs/app-store.md).

## Running it on a Mac

Once: install Xcode from the App Store, open it, and let it install the iOS
platform. Install Node 22 from nodejs.org.

```bash
cd mobile
npm install
npx expo start --ios
```

The iPhone simulator opens with the app in it. The app talks to the live
server, so sign in with a real account.

To point it at another server: `EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo start --ios`.

The simulator has no camera: a receipt is scanned there from its sample
photos ("בחירה מהתמונות").

## Checks

```bash
npm run typecheck
npm test
```

`npm test` covers `src/lib/`: how the session is kept, renewed and ended and
what each kind of failure becomes (`api.ts`), the screens' cache, every rule
of the transaction window (`tx.ts`), what the home screen decides (`home.ts`),
where each of the site's addresses leads in the app (`links.ts`), what the
month screen decides (`monthview.ts`: its parts, where an address lands, the
marked shortcut, a drag that pages), the search and filters of the screen of
all the transactions (`alltx.ts`), what a field of the budgets sheet holds
and what a save sends (`budgets.ts`), what the search asks and how it says
and lists an answer (`search.ts`), what is written to the phone when a month
is exported (`export.ts`), what the comparison screen works out from the
twelve months it is sent (`compare.ts`), every sentence and card of the two
summaries (`recap.ts`), how a project's rows are read and shown, when
"project finished?" is asked and what a new project sends (`projects.ts`),
which icon a name suggests (`icons.ts`), and which slice of a chart a finger is on
(`donut.ts`).

## Where things are

- `src/app/`: the screens; every file is a screen (Expo Router)
- `src/lib/api.ts`: the one place that talks to the server
- `src/lib/session.ts`: the session in the phone's Keychain
- `src/lib/auth.tsx`: who is signed in, and the `api` every screen uses
- `src/lib/tx.ts`: what the transaction window decides and says, as plain
  code: nothing in it draws or talks to the server
- `src/lib/receipt.ts`: a photo of a receipt, from the camera or the photos,
  made small and sent as a file
- `src/lib/home.ts`: what the home screen decides: which note shows, what
  was closed on this phone, who joined the family
- `src/lib/monthview.ts`: what the month screen is sent and what it decides;
  `src/month/parts.tsx` are the pieces it is drawn from
- `src/lib/alltx.ts`: the screen of all of a month's transactions
  (`src/app/transactions.tsx`): what a search, the chips and the order leave
  of the list
- `src/lib/budgets.ts`: the budgets sheet (`src/app/budgets.tsx`): a field
  for every expense category, and one save that sends only what changed
- `src/lib/search.ts`: the search across all the months
  (`src/app/search.tsx`): when there is something to ask, the address that
  asks it, and how an answer is said and listed
- `src/lib/export.ts`: the month as a spreadsheet file: where it is asked
  from and what is written; `src/lib/share.ts` writes it and opens the
  phone's share window, and removes it afterwards
- `src/lib/compare.ts`: the comparison between months
  (`src/app/(tabs)/months.tsx`): the months of the chosen range, a category's
  average and dearest month within them, the sentences, and the scale of a
  chart; `src/ui/Bars.tsx` draws the charts, and
  `src/app/category-month.tsx` is the sheet of a category's transactions in
  one month
- `src/lib/recap.ts`: the summary of a month and of a year
  (`src/app/recap.tsx`): what the top and each card say, from the numbers
  the server sends; `src/recap/` draws them (the tall sheet, the cards, and
  the button and the card that open a summary)
- `src/lib/projects.ts`: the projects (`src/app/(tabs)/projects.tsx`), one
  project (`src/app/project/[id].tsx`) and a new one
  (`src/app/project-new.tsx`); editing one (`src/app/project-edit/[id].tsx`)
  is `src/lib/projectEdit.ts`
- `src/lib/display.ts`: the look and the text size chosen on this phone
  (light, dark, as the phone; three sizes); `src/lib/useDisplay.ts` keeps
  and applies them, and `src/ui/T.tsx` multiplies every text size by it
- `src/lib/settings.ts`: the settings (`src/app/(tabs)/settings.tsx`): what
  the server sends, every sentence, and the checks of each form (the
  password's rules as the site's); `src/app/member-color.tsx` is the sheet
  of my colour
- `src/lib/categories.ts`: the settings' categories (what the server sends,
  every sentence, the order's arithmetic); `src/settings/Categories.tsx`
  draws the group, and `src/lib/iconPick.ts` with `src/app/icon-pick.tsx`
  opens the icon grid over the tabs and brings its answer back
- `src/lib/recurring.ts`: the settings' recurring transactions and
  installments (what the server sends, the lines under a row);
  `src/settings/Recurring.tsx` draws the group, a tap opening the series
- `src/lib/importing.ts`: the import from a card company's file
  (`src/app/import.tsx`): the texts, the columns' checks, the review's
  lists, choices and button, and what is sent; `src/lib/importLayouts.ts`
  keeps the layouts of files read before (their column names only) and
  deletes the picked file once it was read
- `src/lib/onboarding.ts`: the first screen of a new account
  (`src/app/onboarding.tsx`): every sentence of the site's wizard, the
  categories' chips and counts, the invite code's check and what is sent when
  it is finished; the home screen goes there when the server says the family
  is not set up yet
- `src/lib/signup.ts`: the sign-in screen's other two views
  (`src/app/login.tsx`): opening an account (every sentence, the per-field
  checks as the site's, what is sent) and "forgot your password"
- `src/lib/icons.ts`: the grid of icons and the icon a name suggests;
  `src/ui/IconPicker.tsx` draws the field and the grid
- `src/lib/links.ts`: a site address (`/month#cat-…`, `/projects/<id>`) as a
  place in the app; `src/ui/go.ts` (`useGo()`) goes there
- `src/lib/prefs.ts`: the little this phone remembers between openings, in
  the Keychain, forgotten at sign-in and sign-out
- `src/tx/`: the transaction window (`useTx()` opens it from any screen)
- `src/home/`: the home screen's cards (the week, the month that closed, an
  alert, the pinned project, what is expected this week)
- `src/theme.ts`: the site's colours, light and dark
- `src/ui/`: what every screen is built from. `T.tsx` is Hebrew text (Rubik,
  right-to-left); `overlays.tsx` is the dialogs, the toast and the sheet
  (`useSheetMotion` is how any sheet opens, closes and is pulled down)
