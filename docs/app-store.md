# SmartFin+ in the App Store

What the store asks for, ready to paste, and the answers to Apple's privacy
questions. The app's own settings are in `mobile/app.json` and
`mobile/eas.json`; the plan is `docs/app-plan.md`.

## The app

| Field | Value |
|---|---|
| Bundle ID (iOS) and package (Android) | `com.matanshneor.smartfinplus` (since 9.12.2026; App Store Connect app 6845045408). The first TestFlight builds used `com.matanshneor.smartfin`, now the unpublished record "SmartFin+ old" (6843740405); a bundle id Apple has seen cannot be reused or deleted |
| Version | `1.0.0`; the build number is kept by Expo's build service (`appVersionSource: remote`, `autoIncrement`) |
| Server | `https://smartfinplus.com` (`EXPO_PUBLIC_API_URL` in `eas.json`) |
| Encryption | HTTPS only: `usesNonExemptEncryption: false`, so no export questions at upload |
| Privacy manifest | in `app.json` (`ios.privacyManifests`): no tracking, and the reasons for the system APIs React Native and Expo use (UserDefaults, file timestamps, boot time, disk space) |
| Language | Hebrew (`CFBundleDevelopmentRegion: he`), so the system's own windows (camera, photos) speak Hebrew on a Hebrew phone |
| iPad | not supported (`supportsTablet: false`) |
| Account deletion | in the app: settings, "החשבון שלי", "מחיקת חשבון" (Apple requires it of every app with signup) |

## The listing (Hebrew, paste as is)

Chosen with Matan on 9.12.2026, line by line.

- **Name** (30 characters at most): `SmartFin+`
- **Subtitle** (30 at most): `ניהול תקציב משפחתי`
- **Category**: Finance. Secondary: Productivity
- **Age rating**: 4+ (no objectionable content). The terms say 18, or with a parent's consent
- **Support URL**: `https://smartfinplus.com/`
- **Privacy policy URL**: `https://smartfinplus.com/privacy`
- **Terms (custom EULA)**: `https://smartfinplus.com/terms`. Its store section holds the clauses Apple requires of a custom agreement
- **Keywords** (100 at most, comma-separated, no spaces after commas; no word of the name or subtitle, which Apple already counts):
  `הוצאות,הכנסות,חיסכון,כסף,כספים,קבלות,משכורת,משפחה,בית,זוג,אשראי,חשבונות,מעקב,חודשי,משותף,budget`
- **Promotional text** (170 at most; can change at any time without a review, and is not searched):
  `רואים בכל רגע לאן הולך הכסף. SmartFin+ מחברת את כל המשפחה לתקציב אחד משותף, בלי הפתעות בסוף החודש – ועוזרת לכם לחסוך יותר.`
- **Description**:

```
כל המשפחה על תקציב אחד – וכל אחד רואה בדיוק לאן הולך הכסף.

ב-SmartFin+ כל בני הבית רושמים הוצאות והכנסות, והכל מתעדכן אצל כולם בזמן אמת. ככה רואים בכל רגע כמה נכנס, כמה יצא, וכמה נשאר – ויודעים איפה אפשר לחסוך.

• הזמנת בני המשפחה בקוד, ורואים מי הוציא מה
• צילום קבלה – הסכום, בית העסק והתאריך מתמלאים לבד
• ייבוא פירוט החיובים מחברת האשראי
• הוצאות קבועות ותשלומים שנרשמים מעצמם בכל חודש
• תקציב לכל קטגוריה, ורואים מיד כשחורגים
• השוואה בין חודשים
• פרויקטים לדברים גדולים כמו טיול, שיפוץ או חתונה – עם תקציב משלהם, בלי לערבב עם ההוצאות השוטפות
• סיכום שבועי ועדכונים לטלפון

בלי פרסומות, בלי חיבור לחשבון הבנק ובלי מכירת מידע. כל נתון מגיע רק ממה שהזנתם, ורק המשפחה שלכם רואה אותו.
```

Every line names something the app does today (checked against the code on
9.12: a crossed budget is marked on the month screen, not sent as a
notification, hence "רואים מיד כשחורגים"); check them again before
submitting if a feature changed. In the store's preview, check that the plus
sits on the right of the name: inside right-to-left text a plus can jump to
the left (the site and the app write an invisible left-to-right mark, U+200E,
after it for that reason; add one here if the preview shows `+SmartFin`).

## Screenshots

Apple needs screenshots of a 6.9" iPhone (1320 × 2868, or 1290 × 2796). The
simulator's iPhone 18 Pro gives 1206 × 2622, which is the 6.3" size, also
accepted as one set. Take them from the local server's demo family
(`tests/visual/app_serve.py`, not real data): home, month, add transaction,
receipt, compare, settings.

## App privacy (the questionnaire in App Store Connect)

Tracking: **No**. Nothing is used for advertising or shared with data brokers.

| Data type | Collected | Linked to the user | Used for |
|---|---|---|---|
| Contact info: name | yes | yes | App functionality |
| Contact info: email address | yes | yes | App functionality |
| Contact info: phone number | yes | yes | App functionality |
| Financial info: other financial info (amounts, categories, descriptions the user types) | yes | yes | App functionality |
| User content: photos (receipts, only when one is photographed or chosen) | yes | yes | App functionality |
| User content: other user content (the card company's file, read and not kept) | yes | yes | App functionality |
| Identifiers: user ID | yes | yes | App functionality |
| Identifiers: device ID (the address notifications are sent to, only when they are turned on) | yes | yes | App functionality |
| Usage data: product interaction (when the app is opened, nothing about what was done) | yes | yes | Analytics |
| Diagnostics: crash data (Sentry, since 9.12: the error, the app version, the phone model and system; no user, no IP, no screens) | yes | no | App functionality |
| Location, contacts, health, browsing, search, purchases | no | | |

The answers follow `frontend/templates/privacy.html`; when one changes, the
other changes with it.

## App Review

- **Sign-in for the reviewer**: Apple needs a working account. Make a
  temporary account with a small demo family, give its email and password in
  "App Review Information", and delete it once the app is approved
  (`smartfin-test-accounts` rules: marked through `app_metadata`).
- **Notes for the reviewer** (English):
  `SmartFin+ is a shared family budget. Sign in with the demo account above. To see a receipt scan, tap + and the camera icon; any photo of a receipt works. The app does not move money or connect to banks.`

## What only the owner can do

Each needs the owner at the keyboard: signing in and accepting agreements are
never done for them.

1. Done (6.12.2026): the Mac is signed in to Expo, and the project is linked
   (`@matanshneor/smartfin`; the project id is in `app.json`). The tool's
   package is `eas-cli`: `npx eas-cli <command>`, not `npx eas`.
2. In App Store Connect: create the app with the bundle ID above, accept the
   agreements, fill the listing and the privacy questionnaire from this page.
3. Done once (6.12.2026, build 1 of 1.0.0, installed from TestFlight). Build
   and send: `npx eas-cli build -p ios --profile production`, then
   `npx eas-cli submit -p ios`. The first build asked to sign in to Apple and
   created the certificates; the first build with notifications asks again,
   to create the push key (done, build 2), and the first with the site's
   domain for links (`associatedDomains`) asks once more, to add that to
   the app's permissions at Apple. Build from a clean clone outside the cloud-synced
   folder: the sync empties files in `mobile/node_modules` and the tools
   fail on them ("Unexpected end of JSON input"). In App Store Connect the
   app is named "SmartFin+" for now, since "SmartFin" was taken.
4. Try the TestFlight build on a real iPhone: the camera, the photo picker,
   sharing the invite, and the keyboard over forms near the bottom were never
   seen on a real device.
5. Have a lawyer read the terms and the privacy policy.
