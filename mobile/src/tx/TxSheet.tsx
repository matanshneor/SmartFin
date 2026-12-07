/**
 * How the transaction window is drawn: the form inside the sheet, and the
 * button under it. What it holds and what happens when something is pressed
 * are `TxProvider`'s; nothing here talks to the server.
 */
import { type ComponentRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';

import { tick } from '../lib/haptics';
import {
  amountValue, canFillLastTime, canStopAfterThisMonth, dayIso, DESCRIPTION_EXAMPLES, descriptionMatches, formatAmountInput, FREQUENCIES,
  installmentHint, installmentLine, installmentOf, KIND_WORDS, KINDS, longDate, monthEndIso, MONTHS, numericDate,
  OWNER_LABELS, projectChoices, projectsFor, sameSnapshot, SCAN_TEXT, shortDay, snapshot, SUBMIT_LABELS, templateIdOf,
  type Category, type Form, type Frame, type FromReceipt, type Kind, type Tx,
} from '../lib/tx';
import { font, useTheme, type Theme } from '../theme';
import { hebrewField, useKeyboardHeight } from '../ui/kit';
import { Sheet } from '../ui/overlays';
import { T } from '../ui/T';
import {
  AmountField, CategoryGrid, DetailRow, Details, Icon, kindColor, LinkButton, OpenButton, ProjectPick, ReceiptRing,
  ScanFrame, Segments, SwitchRow,
} from './fields';

/** What the window was opened on. A new one on every opening. */
export type Opened = {
  /** Raised on every opening: an answer that belongs to an earlier form is not this one's. */
  seq: number;
  /** The transaction being edited, or `null` for a new one. */
  original: Tx | null;
  /** The series itself is what is being edited. */
  series: boolean;
  hasReceipt: boolean;
  /** The form as an edit opened: while it matches, there is nothing to save. */
  before: (string | number | boolean)[] | null;
  /** A draft that came back. */
  restored: boolean;
};

export type Busy = '' | 'checking' | 'saving';
/** A receipt being read (`photo` is the picture on the phone), or one that was. */
export type Scanning = { step: '' | 'scanning' | 'done'; photo: string };
/** The field being typed in, or '' when none is. */
export type Field = '' | 'amount' | 'description' | 'count';

type Input = RefObject<ComponentRef<typeof TextInput> | null>;

export type TxSheetProps = {
  visible: boolean;
  opened: Opened;
  form: Form;
  frame: Frame;
  /** "הוזנה ע״י אור · אתמול 18:32", and what is left of a payment plan. */
  meta: { text: string; left?: number } | null;
  error: string;
  busy: Busy;
  /** A step outside the form is under way (a series being stopped): the form waits. */
  working: boolean;
  typing: Field;
  /** The chosen project's categories; `undefined` until they arrive. */
  projectCats: Category[] | undefined;
  projectCatsPath: string;
  /** The path whose categories did not load, or ''. */
  catsFailed: string;
  /** Earlier descriptions, offered while one is typed. */
  descriptions: string[];
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>;
  amountInput: Input;
  countInput: Input;
  /** Where each part sits in the scroll, written as it is laid out. */
  places: RefObject<Record<string, number>>;
  change(patch: Partial<Form>): void;
  /** Brings a part into sight once the keyboard is up. */
  reveal(...keys: string[]): void;
  setTyping: Dispatch<SetStateAction<Field>>;
  setCalendar(which: 'date' | 'end'): void;
  switchType(type: Kind): void;
  chooseProject(id: string): void;
  pickFrequency(): void;
  loadProjectCats(path: string): void;
  /** "ניקוי" on a draft that came back: an empty form instead. */
  clearDraft(): void;
  openSeries(templateId: string): void;
  stopAfterThisMonth(): void;
  duplicate(): void;
  remove(): void;
  submit(): void;
  dismiss(): void;
  scan: Scanning;
  /** The fields a scan filled in and nobody has changed since. */
  marked: FromReceipt;
  scanReceipt(): void;
  viewReceipt(): void;
};

export function TxSheet({
  visible, opened, form, frame, meta, error, busy, working, typing, projectCats, projectCatsPath, catsFailed,
  descriptions, scroll, amountInput, countInput, places, change, reveal, setTyping, setCalendar, switchType,
  chooseProject, pickFrequency, loadProjectCats, clearDraft, openSeries, stopAfterThisMonth, duplicate, remove,
  submit, dismiss, scan, marked, scanReceipt, viewReceipt,
}: TxSheetProps) {
  const theme = useTheme();
  const keyboard = useKeyboardHeight();
  const original = opened.original;
  const editing = Boolean(original);
  const inst = original ? installmentOf(original) : null;
  const isCharge = Boolean(original && templateIdOf(original)) && !opened.series;
  const color = kindColor(theme, form.type);
  const { cats, selected, loading: catsLoading } = categoriesOf(frame, form, original, projectCats);
  const offered = projectsFor(frame.lists.projects, form.type, original && original.type === form.type ? original.projectId : '');
  const project = frame.lists.projects.find((p) => p.id === form.projectId);
  const asksOwner = Boolean(frame.attribution[form.type]) && !frame.single_member;
  const owners = [{ key: 'shared', label: 'משותפת' }, ...frame.lists.members.map((m) => ({ key: m.id, label: m.name }))];
  // Someone who moved to another family is no longer in the list; without
  // this their transaction became "shared" on every edit
  if (original && form.owner !== 'shared' && !owners.some((o) => o.key === form.owner)) {
    owners.push({ key: form.owner, label: 'בן משפחה לשעבר' });
  }
  const unchanged = Boolean(original && opened.before && sameSnapshot(opened.before, snapshot(form)));
  // While a field is being typed in, the big button only puts the keyboard
  // away: the number keyboard has no key that closes it
  const confirming = keyboard > 0 && typing !== '' && !busy;
  const today = dayIso();
  const yesterday = dayIso(-1);
  const suggestions = typing === 'description'
    ? descriptionMatches(descriptions, form.description)
    : [];
  const locked = Boolean(original?.recurringParentId);
  const monthEnd = monthEndIso();
  const title = !editing ? 'הוספת עסקה'
    : !opened.series ? 'עריכת עסקה'
      : inst ? 'עריכת העסקה בתשלומים' : 'עריכת העסקה הקבועה';
  const canDuplicate = Boolean(original) && !original!.isRecurring && !original!.recurringParentId && !opened.series;
  const scanning = scan.step === 'scanning';

  return (
    <Sheet
      visible={visible} onClose={dismiss} title={title} scroll={scroll}
      note={editing && meta?.text ? meta.text : undefined}
      // A receipt is scanned into a new expense only
      aside={!editing && form.type === 'expense' ? (
        <Pressable
          accessibilityRole="button" accessibilityState={{ disabled: scanning, busy: scanning }}
          disabled={scanning || Boolean(busy) || working} onPress={scanReceipt}
          style={({ pressed }) => ({
            flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 14, borderRadius: 22,
            borderWidth: 1, borderStyle: 'dashed', borderColor: theme.goldBorder, backgroundColor: theme.goldDim,
            opacity: scanning ? 0.6 : pressed ? 0.7 : 1,
          })}>
          <Icon name="camera" color={theme.goldText} size={17} />
          <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>
            {scanning ? SCAN_TEXT.scanning : scan.step === 'done' ? SCAN_TEXT.done : SCAN_TEXT.button}
          </T>
        </Pressable>
      ) : undefined}
      footer={
        <View style={{ gap: 8 }}>
          {error ? (
            <T accessibilityRole="alert" accessibilityLiveRegion="assertive" weight="medium" center style={{ color: theme.expense, fontSize: 14 }}>
              {error}
            </T>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: (unchanged && !confirming) || Boolean(busy), busy: Boolean(busy) }}
            onPress={() => {
              if (confirming) Keyboard.dismiss();
              else submit();
            }}
            style={({ pressed }) => ({
              minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10,
              backgroundColor: unchanged && !confirming ? theme.switchOff : theme.submit,
              opacity: busy ? 0.6 : unchanged && !confirming ? 0.55 : pressed ? 0.85 : 1,
              transform: [{ scale: pressed && !busy ? 0.98 : 1 }],
            })}>
            {busy ? <ActivityIndicator color={theme.submitText} /> : null}
            <T weight="bold" style={{ color: theme.submitText, fontSize: 16, letterSpacing: 0.3 }}>
              {busy === 'checking' ? 'בודק…' : busy === 'saving' ? 'שומר…' : confirming ? 'אישור' : editing ? 'שמירת השינויים' : SUBMIT_LABELS[form.type]}
            </T>
          </Pressable>
        </View>
      }>
      <View pointerEvents={busy || working ? 'none' : 'auto'} style={{ gap: 14, opacity: working ? 0.6 : 1 }}>
        {scanning ? <ScanFrame theme={theme} photo={scan.photo} label={SCAN_TEXT.frame} /> : null}

        {opened.restored ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 12, paddingEnd: 4, borderRadius: 11, backgroundColor: theme.field }}>
            <T style={{ flex: 1, color: theme.textSoft, fontSize: 14 }}>המשך ממה שמילאת</T>
            <LinkButton theme={theme} label="ניקוי" color={theme.goldText} onPress={clearDraft} />
          </View>
        ) : null}

        {isCharge && original ? (
          <View style={{ padding: 12, borderRadius: 11, backgroundColor: theme.goldDim, borderWidth: 1, borderColor: theme.goldBorder, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="repeat" color={theme.goldText} />
              <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>
                {inst ? installmentLine(inst) : 'חלק מעסקה קבועה'}
              </T>
            </View>
            {inst || canStopAfterThisMonth(original, { series: opened.series }) ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {inst ? (
                  <BoxButton theme={theme} disabled={working} label="עריכת כל התשלומים" onPress={() => openSeries(templateIdOf(original))} />
                ) : (
                  <BoxButton theme={theme} disabled={working} label="פעם אחרונה החודש" onPress={stopAfterThisMonth} />
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {opened.series && !inst ? (
          <T style={{ color: theme.textMuted, fontSize: 14 }}>
            {`השינויים יחולו מ${MONTHS[new Date().getMonth()]} והלאה. מה שכבר נרשם בחודשים קודמים לא ישתנה.`}
          </T>
        ) : null}

        {editing && opened.hasReceipt ? (
          <Pressable
            accessibilityRole="button" onPress={viewReceipt} hitSlop={6}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1,
            })}>
            <Icon name="receipt" color={theme.goldText} size={17} />
            <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{SCAN_TEXT.view}</T>
          </Pressable>
        ) : null}

        <Segments
          theme={theme} label="מחלקת העסקה" value={form.type} activeColor={color} onChange={switchType}
          options={KINDS.map((kind) => ({ key: kind, label: KIND_WORDS[kind] }))}
        />

        <View onLayout={(e) => { places.current.amount = e.nativeEvent.layout.y; }}>
          <AmountField
            ref={amountInput} theme={theme} kind={form.type} value={form.amount}
            focused={typing === 'amount'} tag={marked.amount ? SCAN_TEXT.tag : undefined}
            onChangeText={(text) => change({ amount: formatAmountInput(text) })}
            onFocus={() => { setTyping('amount'); reveal('amount'); }}
            onBlur={() => setTyping((held) => (held === 'amount' ? '' : held))}
          />
        </View>

        {/* Above the categories (Matan, 7.12): choosing a project replaces the
            grid under it. Not shown when no project tracks the type. */}
        {offered.length ? (
          <ProjectPick
            theme={theme} options={projectChoices(offered)} value={form.projectId}
            onChange={(id) => { tick(); chooseProject(id); }}
          />
        ) : null}

        <View onLayout={(e) => { places.current.category = e.nativeEvent.layout.y; }} style={{ gap: 6 }}>
          <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>
            {project ? `קטגוריה בפרויקט "${project.name}"` : 'קטגוריה'}
          </T>
          {catsLoading ? (
            catsFailed === projectCatsPath ? (
              <LinkButton theme={theme} color={theme.goldText} label="לא הצלחנו לטעון את הקטגוריות — נסו שוב" onPress={() => loadProjectCats(projectCatsPath)} />
            ) : (
              <View style={{ minHeight: 76, justifyContent: 'center' }}><ActivityIndicator color={theme.gold} accessibilityLabel="טוען" /></View>
            )
          ) : cats.length ? (
            <CategoryGrid
              theme={theme} cats={cats} value={selected}
              onChange={(id) => {
                tick();
                change(form.projectId ? { projectCategoryId: id, categoryId: '' } : { categoryId: id, projectCategoryId: '' });
              }}
            />
          ) : (
            <T style={{ color: theme.textMuted, fontSize: 14, paddingVertical: 10 }}>
              {form.projectId
                ? 'לפרויקט אין עדיין קטגוריות במחלקה הזאת — אפשר להוסיף בעריכת הפרויקט'
                : 'אין עדיין קטגוריות במחלקה הזאת — אפשר להוסיף בהגדרות'}
            </T>
          )}
        </View>

        <View onLayout={(e) => { places.current.details = e.nativeEvent.layout.y; }}>
          <Details theme={theme}>
            <DetailRow
              theme={theme} label="תיאור קצר" first
              onLayout={(e) => { places.current.description = e.nativeEvent.layout.y; }}
              below={suggestions.length ? (
                <View accessibilityLabel="תיאורים קודמים" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 6 }}>
                  {suggestions.map((text) => (
                    <Pressable
                      key={text} accessibilityRole="button" onPress={() => change({ description: text })}
                      style={{ borderWidth: 1, borderColor: theme.goldBorder, backgroundColor: theme.goldDim, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, maxWidth: '100%' }}>
                      <T weight="semibold" numberOfLines={1} style={{ color: theme.goldText, fontSize: 13 }}>{text}</T>
                    </Pressable>
                  ))}
                </View>
              ) : null}>
              <ReceiptRing theme={theme} on={marked.description}>
                <TextInput
                  accessibilityLabel={marked.description ? `תיאור קצר, ${SCAN_TEXT.tag}` : 'תיאור קצר'}
                  value={form.description} onChangeText={(text) => change({ description: text })}
                  placeholder={scanning ? SCAN_TEXT.reading : DESCRIPTION_EXAMPLES[form.type]} placeholderTextColor={theme.textMuted}
                  maxLength={80} returnKeyType="done" autoCorrect={false}
                  onFocus={() => { setTyping('description'); reveal('details', 'description'); }}
                  onBlur={() => setTyping((held) => (held === 'description' ? '' : held))}
                  style={[hebrewField, { fontFamily: font.regular, fontSize: 16, color: theme.text, paddingVertical: 8 }]}
                />
              </ReceiptRing>
            </DetailRow>

            {asksOwner ? (
              <DetailRow theme={theme} label={OWNER_LABELS[form.type]}>
                <Segments theme={theme} label="בחירת בן משפחה" options={owners} value={form.owner} onChange={(owner) => { tick(); change({ owner }); }} />
              </DetailRow>
            ) : null}

            <DetailRow theme={theme} label="תאריך">
              {editing ? (
                <Pressable
                  accessibilityRole="button" accessibilityLabel={`בחירת תאריך: ${longDate(form.date)}`}
                  onPress={() => setCalendar('date')}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
                  <T weight="medium" style={{ flex: 1, fontSize: 15 }}>{longDate(form.date)}</T>
                  <T weight="semibold" style={{ color: theme.goldText, fontSize: 13 }}>שינוי</T>
                </Pressable>
              ) : (
                <ReceiptRing theme={theme} on={marked.date}>
                  <Segments
                    theme={theme} label={marked.date ? `תאריך, ${SCAN_TEXT.tag}` : 'תאריך'} tall
                    value={form.date === today ? 'today' : form.date === yesterday ? 'yesterday' : 'other'}
                    options={[
                      { key: 'today', label: 'היום', sub: shortDay(today) },
                      { key: 'yesterday', label: 'אתמול', sub: shortDay(yesterday) },
                      {
                        key: 'other', wide: true, icon: <Icon name="calendar" color={theme.textSoft} size={15} />,
                        label: form.date === today || form.date === yesterday ? 'אחר' : shortDay(form.date),
                      },
                    ]}
                    onChange={(key) => {
                      tick();
                      if (key === 'other') setCalendar('date');
                      else change({ date: key === 'today' ? today : yesterday });
                    }}
                  />
                </ReceiptRing>
              )}
            </DetailRow>

            {/* A payment's series is changed as a whole: its "recurring" switch isn't shown */}
            {!(editing && inst) ? (
              <DetailRow
                theme={theme} onLayout={(e) => { places.current.recurring = e.nativeEvent.layout.y; }}
                below={form.recurring ? (
                  <View style={{ gap: 10, paddingTop: 6, paddingBottom: 8 }}>
                    <View style={{ gap: 5 }}>
                      <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>תדירות</T>
                      <OpenButton
                        theme={theme} label="תדירות" icon="down" onPress={pickFrequency}
                        text={FREQUENCIES.find((f) => f.value === form.frequency)?.label ?? ''}
                      />
                    </View>
                    <View style={{ gap: 5 }}>
                      <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>מועד אחרון (אופציונלי)</T>
                      <OpenButton
                        theme={theme} label="בחירת מועד אחרון" icon="calendar" onPress={() => setCalendar('end')}
                        text={form.endDate ? numericDate(form.endDate) : 'בחירת תאריך'} empty={!form.endDate}
                      />
                      {opened.series && !inst && canFillLastTime(form) ? (
                        <LinkButton
                          theme={theme} color={theme.goldText} label="החודש זו הפעם האחרונה"
                          disabled={form.endDate === monthEnd} onPress={() => change({ endDate: monthEnd })}
                        />
                      ) : null}
                    </View>
                  </View>
                ) : locked ? (
                  <T style={{ color: theme.textMuted, fontSize: 13, paddingBottom: 8 }}>
                    זו עסקה קבועה. תדירות ומועד אחרון משנים בהגדרות ← עסקאות קבועות ותשלומים.
                  </T>
                ) : null}>
                <SwitchRow
                  theme={theme} label="עסקה קבועה" hint="חוזרת כל חודש" value={form.recurring} disabled={locked}
                  onChange={(recurring) => {
                    // Installments already are a recurring transaction with an end: not both
                    change({ recurring, installments: recurring ? false : form.installments });
                    if (recurring) reveal('details', 'recurring');
                  }}
                />
              </DetailRow>
            ) : null}

            {editing && inst ? (
              <DetailRow theme={theme}>
                <SwitchRow theme={theme} label="תשלומים" hint={installmentLine(inst, meta?.left)} value disabled onChange={() => {}} />
              </DetailRow>
            ) : !editing && form.type === 'expense' ? (
              <DetailRow
                theme={theme} onLayout={(e) => { places.current.installments = e.nativeEvent.layout.y; }}
                below={form.installments ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 }}>
                    <TextInput
                      ref={countInput}
                      accessibilityLabel="מספר התשלומים"
                      value={form.installmentCount}
                      onChangeText={(text) => change({ installmentCount: text.replace(/\D/g, '').slice(0, 2) })}
                      placeholder="כמה?" placeholderTextColor={theme.textMuted}
                      keyboardType="number-pad" inputMode="numeric" maxLength={2}
                      onFocus={() => { setTyping('count'); reveal('details', 'installments'); }}
                      onBlur={() => setTyping((held) => (held === 'count' ? '' : held))}
                      style={{
                        width: 84, minHeight: 46, borderRadius: 11, backgroundColor: theme.field, paddingHorizontal: 12,
                        fontFamily: font.medium, fontSize: 16, color: theme.text, textAlign: 'center',
                      }}
                    />
                    <T accessibilityLiveRegion="polite" style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>
                      {installmentHint(amountValue(form.amount), form.installmentCount, form.date)}
                    </T>
                  </View>
                ) : null}>
                <SwitchRow
                  theme={theme} label="תשלומים" hint="פריסה לחודשים" value={form.installments}
                  onChange={(installments) => {
                    change({ installments, recurring: installments ? false : form.recurring });
                    // The count starts empty, with the caret in it: the number is typed right away
                    if (installments) setTimeout(() => countInput.current?.focus(), 60);
                  }}
                />
              </DetailRow>
            ) : null}
          </Details>
        </View>

        {editing ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
            {canDuplicate ? <LinkButton theme={theme} label="שכפול העסקה" onPress={duplicate} /> : null}
            <LinkButton theme={theme} color={theme.expense} label={opened.series ? 'הסרת העסקה הקבועה' : 'מחיקת העסקה'} onPress={remove} />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

/** One of the actions in the box on a charge of a series. */
function BoxButton({ theme, label, onPress, disabled }: { theme: Theme; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => ({
        flex: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: theme.goldBorder, backgroundColor: theme.card, opacity: disabled ? 0.6 : pressed ? 0.7 : 1,
      })}>
      <T weight="semibold" center style={{ color: theme.goldText, fontSize: 14 }}>{label}</T>
    </Pressable>
  );
}

/**
 * The categories the grid shows, and which is chosen. A category already on
 * the transaction is kept even when it is no longer in the list (a type the
 * project stopped tracking): a button of its own, instead of choosing another
 * for it.
 */
export function categoriesOf(frame: Frame, form: Form, original: Tx | null, projectCats: Category[] | undefined) {
  const inProject = Boolean(form.projectId);
  const loading = inProject && projectCats === undefined;
  let cats = inProject ? projectCats ?? [] : frame.lists.categories.filter((c) => c.type === form.type);
  const selected = inProject ? form.projectCategoryId : form.categoryId;
  const own = original ? (original.projectId ? original.projectCategoryId : original.categoryId) : '';
  if (selected && !loading && selected === own && !cats.some((c) => c.id === selected)) {
    cats = [{ id: selected, type: form.type, icon: '•', name: 'הקטגוריה הנוכחית' }, ...cats];
  }
  return { cats, selected, loading };
}
