/**
 * Importing a month from the card company (the site's `/import`): four steps
 * on one screen, as on the site. Choosing the file the card company's site
 * or app gave (a spreadsheet, or the monthly statement as a PDF); for a file
 * of a shape never seen, saying which column is what; reviewing what was
 * found (a category for each, what is already there, refunds, standing
 * orders as recurring transactions, whose card it is) and importing; done.
 *
 * The server reads the file and keeps nothing until "ייבוא"; the phone's copy
 * of the file is removed when the screen is left or another file is chosen.
 * Every sentence and calculation is `lib/importing.ts`.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import {
  columnName, commitBody, commitLabel, doneTitle, existsTitle, firstChoices, groups, IMPORT_TEXT as I,
  MAP_FIELDS, mappingError, matchNote, missingCategory, missingText, plainName, refundsTitle, rowAmount,
  selected, shortDate, summaryText, topMonth, withAll, withCategory,
  type Choice, type ImportRow, type ImportScreen, type Layout, type Mapping, type MapKey, type NeedsMapping, type Preview,
} from '../lib/importing';
import { forgetPicked, keepLayouts, loadLayouts } from '../lib/importLayouts';
import { useScreen } from '../lib/useScreen';
import { Icon, Segments } from '../tx/fields';
import { useTheme, type Theme } from '../theme';
import { Chevron, ErrorState } from '../ui/kit';
import { useOverlays } from '../ui/overlays';
import { useGo } from '../ui/go';
import { T } from '../ui/T';
import { Top } from '../ui/Top';

type Picked = { uri: string; name: string };
type Step = 'upload' | 'mapping' | 'review' | 'done';

export default function ImportScreenView() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const go = useGo();
  const overlays = useOverlays();
  const { api } = useAuth();
  const { state, retry } = useScreen<ImportScreen>('/api/screens/import');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [candidate, setCandidate] = useState<NeedsMapping | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [owner, setOwner] = useState<string | null>(null);
  const [flagged, setFlagged] = useState(false);
  const [done, setDone] = useState<{ title: string; month: { year: number; month: number } | null } | null>(null);

  const data = state.kind === 'ready' ? state.data : null;
  const rows = preview?.transactions ?? [];

  // The phone's copy of the file goes with the screen
  const held = useRef<string | null>(null);
  const picking = useRef(false);
  useEffect(() => () => { if (held.current) forgetPicked(held.current); }, []);

  // Whose card: me first, as on the site
  useEffect(() => {
    if (data?.show_owner && owner === null) setOwner(data.me);
  }, [data, owner]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const top = () => scroll.current?.scrollTo({ y: 0, animated: true });

  const read = async (picked: Picked, chosen: Mapping | null, signature?: unknown) => {
    setError('');
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', new File(picked.uri));
      form.append('layouts', JSON.stringify(await loadLayouts()));
      if (chosen) form.append('mapping', JSON.stringify({ signature, mapping: chosen } satisfies Layout));
      const answer = await api.upload<Preview | NeedsMapping>('/api/import/preview', form);
      if (answer?.status === 'needs_mapping') {
        setCandidate(answer);
        setMapping({});
        setStep('mapping');
        top();
        return;
      }
      if (answer?.status !== 'ok') {
        setError(I.readFailed);
        return;
      }
      await keepLayouts(answer.layouts);
      setPreview(answer);
      setChoices(firstChoices(answer.transactions));
      setFlagged(false);
      setStep('review');
      top();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, I.readFailed));
    } finally {
      setBusy(false);
    }
  };

  const choose = async () => {
    // The system picker can take a moment to open: a second tap must not open another
    if (busy || picking.current) return;
    tick();
    picking.current = true;
    let got: DocumentPicker.DocumentPickerResult;
    try {
      got = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
    } catch {
      setError(I.readFailed);
      return;
    } finally {
      picking.current = false;
    }
    if (got.canceled || !got.assets?.length) return;
    const asset = got.assets[0];
    if (held.current) forgetPicked(held.current);
    held.current = asset.uri;
    const picked = { uri: asset.uri, name: plainName(asset.name) };
    setFile(picked);
    setStep('upload');
    void read(picked, null);
  };

  const restart = () => {
    if (held.current) forgetPicked(held.current);
    held.current = null;
    setFile(null);
    setPreview(null);
    setCandidate(null);
    setError('');
    setDone(null);
    setStep('upload');
    top();
    void choose();
  };

  const pickColumn = async (key: MapKey, label: string) => {
    if (!candidate) return;
    const answer = await overlays.pick({
      title: label,
      options: [{ key: '', label: I.none }, ...candidate.headers.map((_, i) => ({ key: String(i), label: columnName(candidate.headers, i) }))],
      selected: mapping[key] === undefined ? '' : String(mapping[key]),
    });
    if (answer === null) return;
    setError('');
    setMapping((held) => {
      const next = { ...held };
      if (answer === '') delete next[key];
      else next[key] = Number(answer);
      return next;
    });
  };

  const goOn = () => {
    const stop = mappingError(mapping);
    if (stop) {
      setError(stop);
      return;
    }
    if (file && candidate) void read(file, mapping, candidate.signature);
  };

  const pickCategory = async (row: ImportRow) => {
    if (!data) return;
    const answer = await overlays.pick({
      title: `${I.category} · ${row.description}`,
      options: [{ key: '', label: I.pickCategory }, ...data.categories.map((c) => ({ key: c.id, label: `${c.icon} ${c.name}`.trim() }))],
      selected: choices[row.id]?.category ?? '',
    });
    if (answer === null) return;
    setChoices((held) => withCategory(rows, held, row.id, answer || null));
  };

  const toggle = (row: ImportRow, patch: Partial<Choice>) => {
    tick();
    setChoices((held) => ({ ...held, [row.id]: { ...held[row.id], ...patch } }));
  };

  const commit = async () => {
    if (busy) return;
    setError('');
    const missing = missingCategory(rows, choices);
    if (missing.length) {
      setFlagged(true);
      setError(missingText(missing.length));
      return;
    }
    tick();
    setBusy(true);
    try {
      const chosen = selected(rows, choices);
      const answer = await api.post<{ created: number; recurring: number }>(
        '/api/import/commit', commitBody(rows, choices, data?.show_owner ? owner : null));
      screens.invalidate();
      if (held.current) forgetPicked(held.current);
      held.current = null;
      setDone({ title: doneTitle(answer?.created ?? chosen.length, answer?.recurring ?? 0), month: topMonth(chosen) });
      setStep('done');
      top();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, I.commitFailed));
    } finally {
      setBusy(false);
    }
  };

  const lists = useMemo(() => groups(rows), [rows]);
  const thisYear = new Date().getFullYear();
  const canCommit = selected(rows, choices).length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <Top theme={theme} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: insets.top + 14, paddingHorizontal: 16 }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel="חזרה" onPress={leave} hitSlop={6}
          style={({ pressed }) => ({
            width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
            borderWidth: 1, borderColor: theme.topOutline, opacity: pressed ? 0.6 : 1,
          })}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="9 18 15 12 9 6" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1, paddingTop: 4 }}>
          <T weight="medium" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 20 }}>{I.title}</T>
          <T style={{ color: theme.heroTextMuted, fontSize: 14, marginTop: 2 }}>{I.sub}</T>
        </View>
      </Top>

      {state.kind === 'error' ? (
        <View style={{ padding: 16 }}><ErrorState theme={theme} message={state.message} onRetry={retry} /></View>
      ) : (
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: step === 'review' ? 120 : 32, gap: 14 }}>
          {step === 'upload' ? (
            <Card theme={theme}>
              <T weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>{I.how}</T>
              <View style={{ gap: 8 }}>
                {I.steps.map((text, i) => (
                  <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldDim }}>
                      <T weight="bold" style={{ color: theme.goldText, fontSize: 13 }}>{i + 1}</T>
                    </View>
                    <T style={{ flex: 1, fontSize: 14, lineHeight: 21 }}>{text}</T>
                  </View>
                ))}
              </View>
              <Button theme={theme} label={busy ? I.reading : I.choose} primary disabled={busy || !data} onPress={choose} />
              {file ? <T style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center' }}>{file.name}</T> : null}
              <ErrorText theme={theme} text={error} />
              <View style={{ gap: 6 }}>
                {I.privacy.map((line) => <T key={line} style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>{line}</T>)}
              </View>
            </Card>
          ) : null}

          {step === 'mapping' && candidate ? (
            <Card theme={theme}>
              <T weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>{I.mapTitle}</T>
              <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>{I.mapHint}</T>
              <ScrollView horizontal style={{ borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
                <View>
                  {[candidate.headers.map((_, i) => columnName(candidate.headers, i)), ...candidate.samples].map((cells, r) => (
                    <View key={r} style={{ flexDirection: 'row', backgroundColor: r === 0 ? theme.track : undefined }}>
                      {cells.map((cell, c) => (
                        <T key={c} weight={r === 0 ? 'semibold' : 'regular'} numberOfLines={1}
                          style={{ width: 120, paddingVertical: 6, paddingHorizontal: 8, fontSize: 12 }}>
                          {String(cell ?? '')}
                        </T>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              {MAP_FIELDS.map((f) => (
                <Pressable
                  key={f.key} accessibilityRole="button" onPress={() => pickColumn(f.key, f.label)}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12,
                    borderWidth: 1, borderColor: theme.inputBorder, backgroundColor: theme.input, opacity: pressed ? 0.6 : 1,
                  })}>
                  <T weight="semibold" style={{ flex: 1, fontSize: 14 }}>
                    {f.label}{f.required ? '' : <T style={{ color: theme.textMuted, fontSize: 12 }}> {I.ifAny}</T>}
                  </T>
                  <T style={{ color: theme.textSoft, fontSize: 14 }}>
                    {mapping[f.key] === undefined ? I.none : columnName(candidate.headers, mapping[f.key]!)}
                  </T>
                  <Chevron color={theme.textMuted} still />
                </Pressable>
              ))}
              <ErrorText theme={theme} text={error} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button theme={theme} label={busy ? I.reading : I.go} primary disabled={busy} onPress={goOn} />
                <Button theme={theme} label={I.another} onPress={restart} />
              </View>
            </Card>
          ) : null}

          {step === 'review' && preview && data ? (
            <Card theme={theme}>
              {/* The head of the review (Matan, 7.12): "קובץ אחר" a quiet link beside
                  the title; whose card on one row; marking all / none on the
                  list's own line, because that is what it acts on */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T weight="bold" accessibilityRole="header" style={{ flex: 1, fontSize: 17 }}>{I.found}</T>
                <Link theme={theme} label={I.another} quiet icon onPress={restart} />
              </View>
              {data.show_owner && owner !== null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <T style={{ fontSize: 15 }}>{I.whose}</T>
                  <View style={{ flex: 1 }}>
                    <Segments
                      theme={theme} label={I.whose} value={owner} onChange={(k) => { tick(); setOwner(k); }}
                      options={[...data.members.map((m) => ({ key: m.id, label: m.name })), { key: 'shared', label: I.shared }]}
                    />
                  </View>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: theme.divider }}>
                <T weight="semibold" accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 15 }}>{summaryText(preview.counts)}</T>
                <View style={{ flexDirection: 'row', gap: 16 }}>
                  <Link theme={theme} label={I.all} onPress={() => { tick(); setChoices((h) => withAll(rows, h, true)); }} />
                  <Link theme={theme} label={I.clear} onPress={() => { tick(); setChoices((h) => withAll(rows, h, false)); }} />
                </View>
              </View>
              <View style={{ marginTop: -14 }}>
                {lists.main.length ? lists.main.map((row) => (
                  <Row key={row.id} theme={theme} row={row} choice={choices[row.id]} importable flagged={flagged}
                    categories={data.categories} thisYear={thisYear}
                    onCheck={(on) => toggle(row, { checked: on })} onRecurring={(on) => toggle(row, { recurring: on })}
                    onCategory={() => pickCategory(row)} />
                )) : <T style={{ color: theme.textMuted, fontSize: 14, textAlign: 'center', paddingVertical: 12 }}>{I.nothingNew}</T>}
              </View>
              {lists.exists.length ? (
                <Fold theme={theme} title={existsTitle(lists.exists.length)}>
                  {lists.exists.map((row) => (
                    <Row key={row.id} theme={theme} row={row} choice={choices[row.id]} importable flagged={flagged}
                      categories={data.categories} thisYear={thisYear}
                      onCheck={(on) => toggle(row, { checked: on })} onRecurring={(on) => toggle(row, { recurring: on })}
                      onCategory={() => pickCategory(row)} />
                  ))}
                </Fold>
              ) : null}
              {lists.refunds.length ? (
                <Fold theme={theme} title={refundsTitle(lists.refunds.length)}>
                  <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>{I.refundsHint}</T>
                  {lists.refunds.map((row) => (
                    <Row key={row.id} theme={theme} row={row} choice={choices[row.id]} importable={false} flagged={false}
                      categories={data.categories} thisYear={thisYear} onCheck={() => {}} onRecurring={() => {}} onCategory={() => {}} />
                  ))}
                </Fold>
              ) : null}
            </Card>
          ) : null}

          {step === 'done' && done ? (
            <Card theme={theme}>
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goodBg }}>
                  <T weight="bold" style={{ color: theme.income, fontSize: 28 }}>✓</T>
                </View>
                <T weight="bold" accessibilityRole="header" style={{ fontSize: 18, textAlign: 'center' }}>{done.title}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button theme={theme} label={I.toMonth} primary
                  onPress={() => go(done.month ? { to: 'month', year: done.month.year, month: done.month.month } : { to: 'month' })} />
                <Button theme={theme} label={I.more} onPress={restart} />
              </View>
            </Card>
          ) : null}
        </ScrollView>
      )}

      {step === 'review' && preview ? (
        <View style={{ position: 'absolute', start: 0, end: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, gap: 8, backgroundColor: theme.bg, borderTopWidth: 1, borderTopColor: theme.divider }}>
          <ErrorText theme={theme} text={error} />
          <Button theme={theme} label={busy ? I.importing : commitLabel(rows, choices)} primary disabled={busy || !canCommit} onPress={commit} />
        </View>
      ) : null}
    </View>
  );
}

function Card({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <View style={{ backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 14 }}>{children}</View>;
}

function ErrorText({ theme, text }: { theme: Theme; text: string }) {
  return text ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13, lineHeight: 19 }}>{text}</T> : null;
}

function Button({ theme, label, primary, small, disabled, onPress }: {
  theme: Theme; label: string; primary?: boolean; small?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        // The two main ones are wide and dark like the add window's (gold in dark mode)
        flex: small ? undefined : 1, minHeight: small ? 36 : primary ? 52 : 48, paddingHorizontal: 14, borderRadius: primary ? 14 : 12,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? (disabled ? theme.switchOff : theme.submit) : theme.track,
        opacity: pressed ? 0.7 : 1,
      })}>
      <T weight="bold" style={{ color: primary ? theme.submitText : theme.text, fontSize: small ? 13 : primary ? 16 : 15 }}>{label}</T>
    </Pressable>
  );
}

/** Words that act: gold, or quiet grey for "קובץ אחר" (the grey button "נראה לא טוב"; Matan, 7.12). */
function Link({ theme, label, quiet, icon, onPress }: { theme: Theme; label: string; quiet?: boolean; icon?: boolean; onPress: () => void }) {
  const color = quiet ? theme.textMuted : theme.goldText;
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, opacity: pressed ? 0.6 : 1 })}>
      {icon ? <Icon name="repeat" color={color} size={14} /> : null}
      <T weight={quiet ? 'medium' : 'semibold'} style={{ color, fontSize: 14 }}>{label}</T>
    </Pressable>
  );
}

/** The site's `<details>`: a title that opens what is under it. */
function Fold({ theme, title, children }: { theme: Theme; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ height: 1, backgroundColor: theme.divider }} />
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { tick(); setOpen((o) => !o); }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
        <T weight="semibold" style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>{title}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
      {open ? <View>{children}</View> : null}
    </View>
  );
}

function Check({ theme, on, label, onPress }: { theme: Theme; on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} hitSlop={10}
      style={{
        width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: on ? theme.gold : theme.inputBorder, backgroundColor: on ? theme.gold : 'transparent',
      }}>
      {on ? (
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
          <Polyline points="20 6 9 17 4 12" />
        </Svg>
      ) : null}
    </Pressable>
  );
}

function Row({ theme, row, choice, importable, flagged, categories, thisYear, onCheck, onRecurring, onCategory }: {
  theme: Theme; row: ImportRow; choice: Choice | undefined; importable: boolean; flagged: boolean;
  categories: ImportScreen['categories']; thisYear: number;
  onCheck: (on: boolean) => void; onRecurring: (on: boolean) => void; onCategory: () => void;
}) {
  const checked = Boolean(choice?.checked);
  const cat = categories.find((c) => c.id === choice?.category);
  const missing = importable && flagged && checked && !cat;
  const note = matchNote(row, thisYear);
  return (
    // A line under each, no grey tile (the site's `.import-row`)
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12,
      borderBottomWidth: 1, borderBottomColor: theme.divider, opacity: importable && !checked ? 0.55 : 1,
    }}>
      {importable ? <Check theme={theme} on={checked} label={`לייבא את ${row.merchant}`} onPress={() => onCheck(!checked)} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T weight="semibold" style={{ flex: 1, fontSize: 15 }}>{row.description}</T>
          <T weight="bold" ltr style={{ fontSize: 15, color: row.refund ? theme.income : theme.text }}>{rowAmount(row)}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T style={{ color: theme.textMuted, fontSize: 13 }}>{shortDate(row.date, thisYear)}{importable ? ' ·' : ''}</T>
          {/* The category: a quiet word with a small arrow, no frame on every row (Matan, 7.12) */}
          {importable ? (
            <Pressable
              accessibilityRole="button" accessibilityLabel={`קטגוריה ל${row.merchant}: ${cat ? cat.name : I.pickCategory}`}
              onPress={onCategory} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
              style={({ pressed }) => ({ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, opacity: pressed ? 0.6 : 1 })}>
              <T weight={missing ? 'semibold' : 'regular'} numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, color: missing ? theme.expense : theme.textMuted }}>
                {cat ? `${cat.icon} ${cat.name}`.trim() : I.pickCategory}
              </T>
              <Chevron color={missing ? theme.expense : theme.textMuted} size={12} still />
            </Pressable>
          ) : null}
        </View>
        {note ? <T style={{ fontSize: 12, color: row.status === 'maybe' ? theme.warnInk : theme.textMuted }}>{note}</T> : null}
        {importable && row.recurring_offer ? (
          <Pressable
            accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(choice?.recurring) }}
            onPress={() => onRecurring(!choice?.recurring)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Check theme={theme} on={Boolean(choice?.recurring)} label={I.recurringOffer} onPress={() => onRecurring(!choice?.recurring)} />
            <T style={{ flex: 1, fontSize: 13 }}>{I.recurringOffer}</T>
          </Pressable>
        ) : importable && row.already_recurring ? (
          <T style={{ color: theme.textMuted, fontSize: 12 }}>{I.alreadyRecurring}</T>
        ) : null}
      </View>
    </View>
  );
}
