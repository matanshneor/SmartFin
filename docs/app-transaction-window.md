# The transaction window: the contract for the app

What the site's add / edit / delete window does, read out of
`frontend/static/js/transactions.js`, `frontend/templates/base.html` and the
routes in `backend/app.py` on 5.12.2026, for rebuilding it in the app
(`docs/app-plan.md`, stage 2). Line numbers are from that day; the strings are
copied as they are. When the site changes, the code is the truth, not this
page.

## 1. GET /api/frame (backend/app.py:4936-4968)
```
{"attribution": {expense:bool,income:bool,savings:bool} or {},
 "single_member": bool,          // len(family_members)==1
 "lists": {"categories": [...], "members": [{"id","name"}], "projects": [...]},
 "installed": bool, "notice": str|null, "push_key": str|null}
```
- **categories**: `db.get_categories` (supabase_config.py:3407) runs `select *` on `categories`, where `family_id is null OR = family`, ordered by `sort_order` (nulls last) then `name`. These are raw table rows: `id, name, icon, type ('expense'|'income'|'savings'), family_id (null = global default), is_custom, created_at, sort_order, initial_balance`.
- **projects**: `get_projects(family, user, archived=None)` returns active and finished projects (supabase_config.py:3506, shaped by `projects_from_rows` at :3529). Another member's personal project is left out. Each item has: `id, name, description, icon, is_personal (bool(owner_id)), owner_id, budget_target (float|null), amount (net = income+savings−expense), spent, saved, income, track_expense, track_income, track_savings, archived`. Order is `created_at` desc. There is no `kind` field.
- If any query fails (`DataUnavailable`), the global handler returns 503 `{"error":"לא הצלחנו לטעון את הנתונים כרגע. נסו לרענן בעוד רגע."}` (app.py:7015+).

## 2. POST /api/transactions (app.py:5041), rate limit 60/min
Checks run in this order. All return 422 unless noted.
1. No family → 400 `"לא מצאנו את המשפחה שלך — רעננו את הדף, ואם זה חוזר התחברו מחדש"`
2. amount, type or date missing or falsy → `"חסרים פרטים: סכום, מחלקה ותאריך הם שדות חובה"`
3. Bad type → `"המחלקה חייבת להיות הוצאה, הכנסה או חיסכון"`
4. `_parse_amount` (4760): `"הסכום חייב להיות מספר"` / `"הסכום חייב להיות מספר חיובי"` / over 99,999,999 → `"הסכום גדול מדי"` / rounds to 0 → `"הסכום קטן מדי"`
5. `_parse_date` (4789, ISO date, 10 years back to 5 years ahead): `"התאריך חסר או אינו תקין"` / `"התאריך אינו תקין"` / `"התאריך רחוק מדי בעבר"` / `"התאריך רחוק מדי בעתיד"`
6. `recurring_end_date`: `"תאריך הסיום: {err}"`, or `"תאריך הסיום של העסקה הקבועה מוקדם מתאריך ההתחלה"`
7. `installments` (int 2–60): not an expense → `"תשלומים — רק בהוצאות"`; bad number → `"מספר התשלומים — בין 2 ל-60"`; plan is None → `"הסכום קטן מדי לחלוקה לתשלומים"`. If valid, the server forces `is_recurring=True, frequency=monthly_same, end=plan.end_date`.
8. Frequency, only when `is_recurring`. Must be one of `monthly_same, monthly_1, monthly_15, weekly, biweekly, bimonthly, yearly`, otherwise `"נא לבחור כל כמה זמן העסקה הקבועה נרשמת"`
9. Back-dated occurrences above 3 and no `?confirm` → **409** `{"needs_confirm":true,"will_create":N,"error":"העסקה הקבועה הזאת תיצור N עסקאות אחורה, מ-YYYY-MM-DD. אם זה מה שרציתם — אשרו."}`
10. `_apply_project_assignment` (4866):
    - With no project:
      - owner (`_resolve_owner`, 4838) → `"בן המשפחה שנבחר אינו במשפחה שלך"`
      - category → `"נא לבחור קטגוריה"` / `"הקטגוריה אינה שייכת למחלקה של העסקה"` / `"הקטגוריה לא נמצאה"`
    - With a project:
      - `"הפרויקט לא נמצא"` (also for another member's personal project)
      - `"הפרויקט הזה לא עוקב אחרי המחלקה הזאת"`
      - `"נא לבחור קטגוריה"`
      - `"הקטגוריה אינה שייכת לפרויקט הזה"`
    - In a personal project the owner is always forced to `owner_id`.
    - Owner rule: if attribution is off for the type, the owner is null. `"shared"` means null. A missing owner means the signed-in user.
11. Bad receipt path (expenses only) → `"הקבלה המצורפת אינה תקינה — נסו לצלם שוב"`
12. Database failure → 500 `"הוספת העסקה נכשלה — נסו שוב"`

Success → **201** `{"status":"ok","transaction":<inserted row>, "budget_note"?: str}`. `budget_note` is a plain string (5185-5209), only for a household expense whose category has a budget:
- `"עברתם את התקציב של {name} ב-₪{over}"` the first time it crosses the budget
- `"התקציב של {name} כבר נגמר — ₪{over} מעליו"` when it was already over

With installments, the inserted row's `amount` is the first payment, plus `installments`, `installment_no=1`, `installment_total`.

## PUT /api/transactions/<id> (app.py:5227)
- Runs `tx_visible_required` first: another member's personal project → 404 `"העסקה לא נמצאה"`.
- Steps 1–6 are the same as POST. There are no installments checks.
- Then, in order:
  - Row is gone → 404 `"העסקה לא נמצאה — ייתכן שנמחקה בינתיים"`
  - `if_match` (dict) does not match → **409** `{"error":"העסקה השתנתה בינתיים, אז לא ביטלנו — כדי לא לדרוס את השינוי","conflict":true}`
  - Project and category checks, as in POST step 10
  - Frequency check
  - Recurring with no confirm and the check fails → 503 `"לא הצלחנו לבדוק את העסקה הקבועה — נסו שוב"`
  - Retro count (periods already taken are not counted) → the same 409 `needs_confirm` as POST
  - `is_recurring=true` on an occurrence → 422 `"זו עסקה קבועה. כדי לשנות אותה מהחודש הנוכחי והלאה, ערכו אותה דרך ההגדרות ← עסקאות קבועות ותשלומים."` (503 if that check fails)
  - Receipt check
- Query params:
  - `from_now=1` (5341): only if `is_recurring` and the date is unchanged. Runs `_edit_series_from_now`, which returns `{"status":"ok","transaction":…,"series_from":"YYYY-MM-DD"}`. Possible errors: 422 `"תאריך הסיום מוקדם מהמופע הבא של העסקה הקבועה"`, 422 `"תאריך הסיום מוקדם מהחודש הנוכחי"`, 500 `"עדכון העסקה הקבועה נכשל — נסו שוב"`.
  - `scope=one|following` (5349): ignored when `from_now` is set. Runs `_edit_series_charge`:
    - `following` on an occurrence → `{status, transaction, series_from: tx_date}`. If the split fails: 200 `{status:"ok", transaction, "series_error":"העסקה עודכנה, אבל החודשים הבאים לא השתנו — נסו שוב"}`.
    - `one` on the template row → `{status, transaction}`.
    - Errors: `"עדכון העסקה נכשל — נסו שוב"` (500), or 404.
  - `confirm=1`: skips the retro question.
- Ordinary success → **200** `{"status":"ok","transaction":row}`. Failure → 500 `"עדכון העסקה נכשל — נסו שוב"`. No row touched → 404.
- When the client sends each param (transactions.js:2279):
  - `from_now=1` when the window is in series mode (opened from settings or "עריכת העסקה הקבועה")
  - `scope=` from `seriesScope()` or the user's answer
  - `confirm=1` on the resend after `needs_confirm`

## 3. DELETE /api/transactions/<id> (app.py:5554)
- Series check fails → 503 `"לא הצלחנו לבדוק אם זו עסקה קבועה — נסו שוב"`.
- Part of a series and `mode` is not one or later → **409** `{"needs_choice":true,"later":N}`. `later` counts occurrences from this date on, including this one and the template row. No labels come from the server.
- `?mode=one` → `{"status":"ok","deleted":1}`
- `?mode=later` → `{"status":"ok","deleted":N}` (deletes from this date on and stops the series)
- Plain transaction → `{"status":"ok"}`, and the receipt file is deleted.
- Errors: 404 `"העסקה כבר נמחקה"`, 500 `"המחיקה נכשלה — נסו שוב"`.

## 4. Precheck (app.py:3760, supabase_config.py:1882)
- Response is `{"duplicate": null | {amount, date, description, by: name|null, time:"HH:MM"|null}, "unusual": null | {min, max}}`.
- `unusual` is never returned for income. It needs at least 5 past amounts in the category over 183 days, and amount ≥ 5×max.
- It is only called for a new transaction, before the first send.
- Duplicate dialog (transactions.js:2019):
  - title `'נראה שהעסקה הזאת כבר קיימת'`
  - message `name + ' · ₪' + sfMoney(d.amount) + ' · ' + dayWord(d.date) + (desc ? ' · '+desc : '') + (by ? '\nהוזנה ע״י '+by+(time?' ב-'+time:'') : '')`
  - `dayWord`: `היום` / `אתמול` / `DD.MM` (zero-padded)
  - `name` is the selected category's name, or `'הקטגוריה'`
  - confirm `'להוסיף בכל זאת'`, cancel `'ביטול'`, neutral
- Unusual dialog (2034):
  - title `'₪'+sfMoney(amount)+' על '+name+'?'`
  - message `'בדרך כלל אתם '+(savings?'מפרישים':'מוציאים')+' שם בין ₪'+min+' ל-₪'+max`
  - confirm `'כן, זה נכון'`, cancel `'לתקן'` (refocuses and selects the amount)
- The two run in a chain: duplicate first, then unusual. A failed precheck counts as "no warnings". The button reads `'בודק…'` while it runs.

## 5. Client behaviour (transactions.js; markup in frontend/templates/base.html:138+)
**Titles and buttons**
- Add title: always `'הוספת עסקה'` (1107), for every type.
- Edit title: `'עריכת עסקה'`. In series mode: `'עריכת העסקה הקבועה'`, or `'עריכת העסקה בתשלומים'` for installments (1257).
- Submit label when adding (`TYPE_LABELS`, :50): `הוספת הוצאה` / `הוספת הכנסה` / `הוספת חיסכון`.
- Submit label when editing: `'שמירת השינויים'`. It is greyed and does nothing while the form matches the snapshot taken at open.
- Other submit labels: `'אישור'` while typing on a touch screen with the keyboard up (it only closes the keyboard), `'בודק…'`, `'שומר…'`.

**Owner question**
- Labels (:64): `של מי ההוצאה?` / `של מי ההכנסה?` / `של מי החיסכון?`.
- Options: `משותפת` (value `shared`) first, then every member's name. A former member gets `'בן משפחה לשעבר'` when editing.
- Default is the transaction's owner, otherwise `shared`. When editing, a null owner becomes `'shared'`.
- Shown only if `attribution[type]` is on and `!single_member`. When hidden, the value is still sent.
- Payload `owner` = `txOwner.value` if attribution is on for the type, otherwise null.

**Date and amount**
- Date chips: `היום` (0) and `אתמול` (−1), each with a `D.M` line under it, plus an "other" button with text `אחר` (or `D.M` once picked).
- When editing there are no chips, only the full Hebrew date (`he-IL`, with weekday), or `'תאריך אחר'`.
- Default date: today, or the same day inside the month on screen.
- Amount is a text field. It keeps digits and one dot, at most 2 decimals, strips leading zeros, and adds `,` thousands separators.
- It is read back with commas removed and then `parseFloat`. The client checks >0 and finite (`'נא להזין סכום תקין'`). The maximum is enforced only by the server.
- Edit fill uses `plainAmount`: a whole number shows as "87", otherwise toFixed(2).

**Description suggestions**
- `/api/descriptions` returns `{"descriptions":[…]}`: the family's last 183 days, most frequent first, up to 300.
- Fetched once per page load, when the window opens.
- Up to 3 matches once 2+ characters are typed: a word starts with, or the whole text starts with, what was typed (case-insensitive), excluding an exact match.
- A tap fills only the description.

**Categories and projects**
- Without a project: categories filtered by `type === currentType`.
- With a project: `GET /api/projects/<pid>/categories?type=<type>` returns a list of `project_categories` rows `{id, project_id, family_id, name, icon, type, created_at}`, ordered by name. The client sends `project_category_id` and `category_id:null`.
- Category label: `'קטגוריה'`, or `'קטגוריה בפרויקט "<name>"'`.
- Empty grid texts: `'אין עדיין קטגוריות במחלקה הזאת — אפשר להוסיף בהגדרות'` / `'לפרויקט אין עדיין קטגוריות במחלקה הזאת — אפשר להוסיף בעריכת הפרויקט'`.
- When editing, an original category that is not in the list is kept as `{icon:'•', name:'הקטגוריה הנוכחית'}`.
- Default category: localStorage `sf_last_cat_<type>`, written on every successful add-submit that has a `category_id`. For income with no history, the first category whose name contains `משכורת`. Otherwise nothing is selected, and submit says `'נא לבחור קטגוריה'`.
- Project select (:623): a project is offered if `p[track_<type>] && !p.archived`, or (when editing) it is the transaction's current project. The field is hidden if the list is empty. Options are `ללא` plus the names. Label `'שייך לפרויקט (אופציונלי)'`.
- Opening on a project page picks the first type the project tracks (expense, then income, then savings).

**Installments, recurring, edit mode**
- Installments hint (:1644):
  - `(first≠base ? '₪'+first+' ואז ' : '') + '₪'+base+' בחודש · עד '+MonthName+' '+year`, where end = start month + n−1
  - `'בין 2 ל-60 תשלומים'` / `'הסכום קטן מדי לחלוקה'`
  - Client error `'מספר התשלומים — בין 2 ל-60'`
- Recurring frequency:
  - Add default: the first option, `monthly_same`.
  - Edit with no stored frequency: `monthly_1`.
  - Option labels (base.html): `כל חודש (באותו התאריך)`, `כל 1 לחודש`, `כל 15 לחודש`, `כל שבוע`, `כל שבועיים`, `כל חודשיים (באותו התאריך)`, `כל שנה (באותו התאריך)`.
- Hidden or changed in edit mode:
  - Scan button and date chips are hidden.
  - Installments row is hidden, unless editing an installment: then it is locked, shows `'תשלום N מתוך T'` + `' · נשארו ₪X'` or `' · התשלום האחרון'`, and the recurring row is hidden.
  - On an occurrence the recurring checkbox is locked, with the note `'זו עסקה קבועה. תדירות ומועד אחרון משנים בהגדרות ← עסקאות קבועות ותשלומים.'`.
  - Edit actions appear: `שכפול העסקה` and `מחיקת העסקה`. The delete button reads `'הסרת העסקה הקבועה'` in series mode.

**Series box** (on a charge, not in series mode)
- Text: `'חלק מעסקה קבועה'`, or `'תשלום N מתוך T'`.
- `עריכת כל התשלומים` (installments only) → GET `/api/recurring/<template>`, which returns `{active, transaction:{camelCase fields}}`, then reopens in series mode.
  - Errors: `'לא הצלחנו לטעון את העסקה הקבועה — נסו שוב'`, and when not active `'העסקה הקבועה הזו כבר הסתיימה. הפעילות נמצאות בהגדרות ← עסקאות קבועות'`.
- `פעם אחרונה החודש` (this month's charge only, not installments):
  - confirm title `'החודש זו הפעם האחרונה?'`
  - message `(label?label+': ':'')+'העסקה של '+month+' תישאר, ומ'+next+' העסקה הקבועה תיעצר.'`
  - confirm `'כן, לעצור אחרי '+month`, cancel `ביטול`
  - Then PUT `/api/recurring/<t>/last-month`, which returns `{status, end_date}`, and the toast `'העסקה הקבועה תיעצר אחרי '+month`.
- Series mode also shows a note: `'השינויים יחולו מ'+Month+' והלאה. מה שכבר נרשם בחודשים קודמים לא ישתנה.'` plus the button `'החודש זו הפעם האחרונה'`, which only fills the end date with the last day of the month.

**Scope question** (:2129)
- When it is asked:
  - A charge's amount, type, category, description, owner or project changed.
  - Frequency and end date are unchanged.
  - The date is unchanged if it is the template row.
  - The charge is in this month or later.
- A past month sends no scope; on the template row it sends `scope=one`.
- Dialog:
  - title `'לשנות גם את החודשים הבאים?'`
  - message `'זו עסקה קבועה. אפשר לשנות רק את '+M+', או גם את החודשים שאחריו. מה שכבר נרשם לפני כן לא ישתנה.'`
  - confirm `'רק את '+M` → `one`
  - extra (neutral) `'גם את החודשים הבאים'` → `following`
  - cancel `'ביטול'`

**409 needs_confirm dialog**: title `'ליצור '+will_create+' עסקאות אחורה?'`, message = `error`, confirm `'כן, ליצור'`.

**Delete**
- Plain transaction:
  - confirm title `'למחוק את העסקה?'`
  - message `'הפעולה תסיר את העסקה מכל הדוחות והגרפים.'`
  - confirm `'מחיקת העסקה'`
- Series rows: no first question. The 409 `needs_choice` answer triggers `askAboutSeries` (:2612):
  - Recurring:
    - title `'זו עסקה קבועה'`
    - message `'אפשר למחוק רק את זו, או למחוק אותה'+(after==1?' ואת זו שנרשמה אחריה':after>1?' ואת '+after+' שנרשמו אחריה':'')+' ולעצור את העסקה הקבועה. מה שנרשם לפני כן יישאר.'` (after = later−1)
    - confirm `'רק את זו'`
    - extra `later>1?'מחיקת '+later+' ועצירת העסקה הקבועה':'מחיקה ועצירת העסקה הקבועה'`
  - Installments:
    - title `'זו עסקה בתשלומים'`
    - message `'זה תשלום N מתוך T. '` plus one of: `מחיקת כל התשלומים מוחקת את העסקה כולה.` (N=1) / `תשלום 1 יישאר בכל מקרה.` (N=2) / `'תשלומים 1 עד '+(N-1)+' יישארו בכל מקרה.'`
    - confirm `'רק את התשלום הזה'`
    - extra `'מחיקת '+left+' תשלומים ('+N+' עד '+T+')'`
    - Last payment: title `'למחוק את התשלום האחרון?'`, confirm `'מחיקת התשלום'`
- Toasts after a series delete:
  - `'העסקה נמחקה. שאר החודשים של העסקה הקבועה נשארו'`
  - `sfCount(n,'עסקה אחת נמחקה','עסקאות נמחקו')+', והעסקה הקבועה נעצרה'`
  - `'התשלום נמחק. שאר התשלומים נשארו'`
  - `…'תשלום אחד נמחק','תשלומים נמחקו')+', והעסקה בתשלומים נעצרה'`
- After a series delete there is no undo.
- Plain delete toast: `'העסקה נמחקה'`, or `'העסקה נמחקה. הקבלה המצורפת נמחקה איתה ולא תחזור'`, with action `'ביטול'`. The toast lasts 6000 ms; otherwise toasts last 2600 ms, or 4500 ms if longer than 40 characters.
  - Undo re-POSTs to `/api/transactions` with the row's fields and `receipt_path:null`, then shows `'העסקה שוחזרה'` / `'העסקה שוחזרה — בלי הקבלה'`, or the error `'שחזור נכשל — נסו שוב'`.
- 404 → `'העסקה כבר נמחקה'`.
- Series mode delete → stop-series dialog:
  - title `'להסיר את העסקה הקבועה?'`
  - message `'מופעים חדשים יפסיקו להיווצר. כל מה שכבר נרשם — כולל העסקה הראשונה — יישאר בהיסטוריה.'`
  - confirm `'הסרה'`
  - Then DELETE `/api/recurring/<id>`, toast `'העסקה הקבועה הוסרה'` / `'ההסרה נכשלה — נסו שוב'`.

**Toasts after save**
- `'העסקה נוספה'` / `'העסקה עודכנה'` / `'העסקה הקבועה עודכנה'` (series mode)
- With `budget_note`: `'העסקה נוספה. '+budget_note`
- With `series_from`: `'העסקה הקבועה עודכנה — מ-DD.MM והלאה. החודשים הקודמים לא השתנו'`
- With `series_error`: that text, as an error
- Undo action `'ביטול'`:
  - After an edit: PUT with the previous values plus `if_match` {amount, type, date, description, category_id, project_category_id, user_id from the response}, then toast `'השינוי בוטל'`.
  - After a new single (non-recurring) add: DELETE, then toast `'העסקה בוטלה'`.

**Duplicate**: turns the window into add mode with date = today, recurring off, title `'הוספת עסקה'`, toast `'שכפול — עדכנו ושמרו'`. The button is hidden for recurring rows, occurrences and series mode.

**Draft**: closing a new, half-filled form (amount or description present) keeps it for 30 minutes. The next + reopens it with `'המשך ממה שמילאת'` and `'ניקוי'`. A scanned receipt is discarded on close.

**Network error text**: `'שגיאת רשת — נסו שוב'`, or `'אין חיבור לאינטרנט — נסו שוב כשהחיבור יחזור'` when offline.

## 6. Receipt scan
**What is sent**: multipart field `image`, compressed to at most 1200px, WebP 0.8 (fallback JPEG 0.8), filename `receipt.webp|jpg`.

**Server checks, in order**
1. Quota check fails → 503 `"לא הצלחנו לבדוק את מכסת הסריקות — נסו שוב, או הזינו ידנית."`
2. Global cap → 503 `"סריקת הקבלות אינה זמינה כרגע. ניתן להזין את הפרטים ידנית."`
3. Family limit (100) → 429 `"הגעתם למכסת הסריקות החודשית (100). ניתן להמשיך ולהזין ידנית."`
4. No image → 422 `"לא התקבלה תמונה"`
5. Wrong type → 422 `"סוג הקובץ לא נתמך — נא לצלם או לבחור תמונה (JPG/PNG/WebP)"`
6. Over 6 MB → 413 `"התמונה גדולה מדי — נסו שוב עם תמונה קטנה יותר"`
7. Scan failure → 422 with, for example, `"לא הצלחנו לקרוא את הקבלה — נסו שוב או הזינו ידנית"` or `"שגיאה בסריקת הקבלה — נסו שוב"`

**Success**: `{status, amount, merchant, date|null, category_id|null, receipt_path|null}`.

**How the client fills the form**
- Amount always; description if `merchant`; date if present.
- Category if the id is in the grid.
- `receipt_path` goes into a hidden field; the button shows `'✓ סריקה הושלמה'`.
- A `'מהקבלה'` tag marks the filled fields, and the toast `'הנתונים פוענחו מהקבלה — בדקו את מה שמסומן'`.
- While scanning: `'סורק…'`, placeholders `'מפענח נתונים…'`.
- Any error status: the server's `error` text goes into the form error line. The fallback is `'לא הצלחנו לקרוא את הקבלה — נסו שוב או הזינו ידנית'`. On a network failure: `sfNetError()+'. אפשר גם להזין ידנית.'`. 429 and 503 have no special handling.

**When discard is called** (POST `/api/receipts/discard {path}`):
- When the window closes without saving.
- When a second scan replaces the first.
- When the scan answer arrives after the form changed.
- When a save fails behind a newer form.

Discard errors: 404 `"הקובץ לא נמצא"`, 409 `"הקבלה מצורפת לעסקה"`.

**GET /receipts/<tx_id>** (app.py:5866)
- Requires `login_required` and `tx_visible_required`. A non-API request with no session redirects to login.
- Reads `receipt_path` and calls `db.get_receipt_signed_url(session access_token, path)` (supabase_config.py:1261). That POSTs `{SUPABASE_URL}/storage/v1/object/sign/receipts/{path}` with `{"expiresIn":300}` (5 minutes) using the user's bearer token, and returns `{url}/storage/v1{signedURL}`.
- The route answers 302 with `Cache-Control: no-store`.
- Errors are HTML pages: 404 `"לא נמצאה קבלה מצורפת לעסקה הזו"`, 500 `"טעינת הקבלה נכשלה — נסו שוב בעוד רגע"`.

## 7. /api/transactions/<id>/meta (app.py:5520)
- Returns `{"text": str, "installment_left"?: number}`.
- `text` (`_entered_text`, 5492):
  - Generated rows: `"נוצרה אוטומטית מעסקה קבועה"` or `"נוצרה אוטומטית מעסקה בתשלומים"`.
  - Otherwise `"הוזנה על ידך"` or `"הוזנה ע״י <name|בן משפחה לשעבר>"`, plus `" · היום HH:MM"` / `" · אתמול HH:MM"` / `" · D.M.YYYY HH:MM"` (Israel time).
  - With no `created_by`: `"הוזנה ב-…"`.
- Errors: 400, 503 `"לא הצלחנו לטעון — נסו שוב"`, 404 `"העסקה לא נמצאה"`.
- The client shows `text` in the header line `#txEnteredMeta` and uses `installment_left` in the installments hint. Failures are silent.

## 8. Row data
**Month page** (`edit_attrs`, app.py:2730): `id, amount, type, category-id, project-category-id, description, date, user-id, is-recurring, recurring-frequency, recurring-end-date, recurring-parent-id, project-id, installments, installment-no`.
- Rows also carry `cat-key` and `search`.
- All values are `str()`'d. Two oddities:
  - `description` uses `j(tx.get("description"))`, so a null description becomes the string `"None"`.
  - `is-recurring` is `str(x).lower()`, so it can be `"none"`.
- Projected rows have `template-id`, `date`, `label` instead.

**Home page** `recent[].data` (app.py:2324): `id, amount (raw number), type, category_id, project_category_id, description ("" if null), date, user_id, is_recurring ("true"/"false"/"none"), recurring_frequency, recurring_end_date, recurring_parent_id, project_id, installments, installment_no` (empty string when missing).

**Client mapping**: both feed `buildTxFromRow` (transactions.js:3068), which gives `{id, amount, type, categoryId, projectCategoryId, description, date, userId, isRecurring: === 'true', recurringFrequency, recurringEndDate, recurringParentId, projectId, installments, installmentNo}`. The receipt link comes from the row's `.receipt-badge[data-href]` (`receipt` URL in both payloads).
