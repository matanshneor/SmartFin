import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import { addMonths, currentMonth, inRange, monthLabel, sameMonth, type YearMonth } from '../../lib/month';
import { useScreen } from '../../lib/useScreen';
import { CHART_COLORS, useTheme, type Theme } from '../../theme';
import { Donut } from '../../ui/Donut';
import { card, Chevron, ErrorState, Loading, useDockSpace } from '../../ui/kit';
import { T } from '../../ui/T';

/* What `/api/screens/month` sends (`_month_payload` in `backend/app.py`); only
   the parts this screen shows. Every amount and sentence arrives ready. */

type Kind = 'income' | 'expense' | 'savings';

type Row = {
  projected: boolean;
  attrs: [string, string][];
  day: string;
  text: string;
  installment: string | null;
  recurring: string | null;
  project_tag: string | null;
  owner: { color: string; name: string } | null;
  amount: string;
  kind: Kind;
};

type Legend = { color: number | string; icon: string; name: string; pct?: string; amount: string };
type ProjectLine = { icon: string; name: string; amount: string };

type Month = {
  hero: {
    net: { kind: '' | 'deficit' | 'surplus'; text: string };
    chips: { label: string; kind: Kind; value: string }[];
  };
  empty: boolean;
  ahead: { title: string; parts: { kind: Kind; title: string; total: string; rows: Row[] }[] } | null;
  expense?: {
    chart: { total: string; split: { fixed: string; variable: string } | null } | null;
    items: (Legend & {
      kind: 'category' | 'project';
      budget?: { over: boolean; text: string; width: number } | null;
      rows?: Row[];
    })[];
    zero: { label: string; items: { icon: string; name: string }[] } | null;
  };
  income?: {
    chart: { total: string } | null;
    sources: (Legend & { rows: Row[] })[];
    projects: ProjectLine[];
  } | null;
  savings?: {
    total: { value: string; of_income: string | null } | null;
    items: (Legend & { rows: Row[] })[];
    projects: ProjectLine[];
  } | null;
  members?: {
    type: Kind;
    title: string;
    rows: { name: string; color: string; width: number; amount: string; rows: Row[] }[];
  }[];
  all?: { preview: Row[]; screen: { count: number; rows: Row[] } | null } | null;
  projects?: {
    icon: string;
    name: string;
    amounts: { kind: Kind; word: string; value: string }[];
    rows: Row[];
  }[];
};

export default function MonthScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const now = currentMonth();
  const [shown, setShown] = useState<YearMonth>(now);
  const isCurrent = sameMonth(shown, now);
  const { state, refreshing, refresh, retry } = useScreen<Month>(
    `/api/screens/month?year=${shown.year}&month=${shown.month}`,
  );
  const view = state.kind === 'ready' ? state.data : null;
  const page = (by: number) => {
    const next = addMonths(shown, by);
    if (inRange(next)) setShown(next);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: dock }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.goldBright} />}>
        {/* The dark band: which month, its balance, and the three totals */}
        <View style={{ backgroundColor: theme.heroBg, paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T weight="bold" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 24 }}>
                {monthLabel(shown)}
              </T>
              {isCurrent ? (
                <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>החודש הנוכחי</T>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setShown(now)} hitSlop={10}>
                  <T weight="semibold" style={{ color: theme.goldBright, fontSize: 13 }}>חזרה לחודש הנוכחי</T>
                </Pressable>
              )}
            </View>
            {/* In Hebrew the past is to the right */}
            <Arrow theme={theme} label="חודש קודם" points="9 18 15 12 9 6" onPress={() => page(-1)} />
            <Arrow theme={theme} label="חודש הבא" points="15 18 9 12 15 6" onPress={() => page(1)} />
          </View>

          {view ? (
            <>
              <View style={{ alignItems: 'center', marginTop: 18 }}>
                <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>מאזן החודש</T>
                <T
                  weight="bold" ltr center
                  style={{
                    fontSize: 38, letterSpacing: -0.8, fontVariant: ['tabular-nums'],
                    color: view.hero.net.kind === 'surplus' ? theme.incomeLight
                      : view.hero.net.kind === 'deficit' ? theme.expenseLight : theme.heroText,
                  }}>
                  {view.hero.net.text}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                {view.hero.chips.map((chip) => (
                  <View
                    key={chip.kind}
                    accessible accessibilityLabel={`${chip.label}: ${chip.value}`}
                    style={{ flex: 1, backgroundColor: theme.heroTrack, borderRadius: 14, paddingVertical: 10, alignItems: 'center' }}>
                    <T center style={{ color: theme.heroTextMuted, fontSize: 12 }}>{chip.label}</T>
                    <T
                      center weight="bold" ltr
                      style={{
                        fontSize: 16, marginTop: 2, fontVariant: ['tabular-nums'],
                        color: chip.kind === 'income' ? theme.incomeLight
                          : chip.kind === 'expense' ? theme.expenseLight : theme.savingsLight,
                      }}>
                      {chip.value}
                    </T>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>

        {state.kind === 'loading' ? <Loading theme={theme} /> : null}
        {state.kind === 'error' ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
        {view ? <Body theme={theme} view={view} isCurrent={isCurrent} /> : null}
      </ScrollView>
    </View>
  );
}

function Body({ theme, view, isCurrent }: { theme: Theme; view: Month; isCurrent: boolean }) {
  const [allOpen, setAllOpen] = useState(false);
  const kindColor = (kind: Kind) => (kind === 'income' ? theme.income : kind === 'expense' ? theme.expense : theme.goldText);
  const chart = (index: number | string) => (typeof index === 'number' ? CHART_COLORS[index % 12] : index);

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
      {view.empty ? (
        <View style={[card(theme), { paddingVertical: 28, gap: 6 }]}>
          <T center weight="bold" style={{ fontSize: 18 }}>
            {isCurrent ? 'עוד אין עסקאות החודש' : 'אין עסקאות בחודש הזה'}
          </T>
          <T center style={{ color: theme.textMuted }}>
            {isCurrent
              ? 'אחרי העסקה הראשונה יופיע כאן הפירוט: מאיפה הגיע הכסף, לאן הלך, ומי הוציא מה.'
              : 'אפשר לדפדף לחודש אחר עם החצים למעלה.'}
          </T>
        </View>
      ) : null}

      {view.ahead ? (
        <Section theme={theme} title={view.ahead.title}>
          {view.ahead.parts.map((part) => (
            <View key={part.kind} style={{ marginTop: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{part.title}</T>
                <T weight="bold" ltr style={{ color: kindColor(part.kind), fontSize: 14, fontVariant: ['tabular-nums'] }}>
                  {part.total}
                </T>
              </View>
              <Rows theme={theme} rows={part.rows} />
            </View>
          ))}
        </Section>
      ) : null}

      {view.expense && view.expense.items.length ? (
        <Section theme={theme} title="הוצאות לפי קטגוריה">
          {view.expense.chart ? (
            <View style={{ alignItems: 'center', marginVertical: 8, gap: 12 }}>
              <Donut
                label="גרף הוצאות לפי קטגוריה" track={theme.track}
                slices={view.expense.items.map((item) => ({ value: Number(item.pct) || 0, color: chart(item.color) }))}>
                <T center weight="bold" ltr style={{ color: theme.expense, fontSize: 21, fontVariant: ['tabular-nums'] }}>
                  {view.expense.chart.total}
                </T>
                <T center style={{ color: theme.textMuted, fontSize: 13 }}>הוצאות</T>
              </Donut>
              {view.expense.chart.split ? (
                <View style={{ flexDirection: 'row', gap: 22 }}>
                  <Pair theme={theme} label="קבועות" value={view.expense.chart.split.fixed} />
                  <Pair theme={theme} label="משתנות" value={view.expense.chart.split.variable} />
                </View>
              ) : null}
            </View>
          ) : null}
          {view.expense.items.map((item, i) => (
            <LegendRow
              key={`${item.kind}-${item.name}-${i}`} theme={theme} first={i === 0}
              dot={chart(item.color)} icon={item.icon} name={item.name}
              pct={item.kind === 'project' ? 'פרויקט' : `${item.pct}%`} amount={item.amount}
              rows={item.rows}
              under={item.budget ? (
                <View style={{ marginTop: 5, gap: 4 }}>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.track }}>
                    <View
                      style={{
                        height: 5, borderRadius: 3, width: `${Math.min(100, item.budget.width)}%`,
                        backgroundColor: item.budget.over ? theme.expense : theme.gold,
                      }}
                    />
                  </View>
                  <T style={{ fontSize: 12, color: item.budget.over ? theme.expense : theme.textMuted }}>
                    {item.budget.text}
                  </T>
                </View>
              ) : null}
            />
          ))}
          {view.expense.zero ? <Zero theme={theme} zero={view.expense.zero} /> : null}
        </Section>
      ) : null}

      {view.income ? (
        <Section theme={theme} title="הכנסות">
          {view.income.chart ? (
            <View style={{ alignItems: 'center', marginVertical: 8 }}>
              <Donut
                label="הכנסות לפי מקור" track={theme.track}
                slices={view.income.sources.map((src) => ({ value: Number(src.pct) || 0, color: chart(src.color) }))}>
                <T center weight="bold" ltr style={{ color: theme.income, fontSize: 21, fontVariant: ['tabular-nums'] }}>
                  {view.income.chart.total}
                </T>
                <T center style={{ color: theme.textMuted, fontSize: 13 }}>נכנס החודש</T>
              </Donut>
            </View>
          ) : null}
          {view.income.sources.map((src, i) => (
            <LegendRow
              key={`${src.name}-${i}`} theme={theme} first={i === 0} dot={chart(src.color)} icon={src.icon}
              name={src.name} pct={`${src.pct}%`} amount={src.amount} rows={src.rows}
            />
          ))}
          {view.income.projects.map((p, i) => (
            <LegendRow
              key={`p-${p.name}-${i}`} theme={theme} first={!view.income!.sources.length && i === 0}
              dot={theme.income} icon={p.icon} name={p.name} pct="פרויקט" amount={p.amount}
            />
          ))}
        </Section>
      ) : null}

      {view.savings ? (
        <Section theme={theme} title="חיסכון">
          {view.savings.total ? (
            <View style={{ alignItems: 'center', marginVertical: 8 }}>
              <T style={{ color: theme.textMuted, fontSize: 13 }}>סה״כ חיסכון החודש</T>
              <T weight="bold" ltr center style={{ color: theme.goldText, fontSize: 28, fontVariant: ['tabular-nums'] }}>
                {view.savings.total.value}
              </T>
              {view.savings.total.of_income ? (
                <T style={{ color: theme.textMuted, fontSize: 13 }}>{view.savings.total.of_income}</T>
              ) : null}
            </View>
          ) : null}
          {view.savings.items.map((item, i) => (
            <LegendRow
              key={`${item.name}-${i}`} theme={theme} first={i === 0} dot={chart(item.color)} icon={item.icon}
              name={item.name} pct={`${item.pct}%`} amount={item.amount} rows={item.rows}
            />
          ))}
          {view.savings.projects.map((p, i) => (
            <LegendRow
              key={`p-${p.name}-${i}`} theme={theme} first={!view.savings!.items.length && i === 0}
              dot={theme.goldText} icon={p.icon} name={p.name} pct="פרויקט" amount={p.amount}
            />
          ))}
        </Section>
      ) : null}

      {(view.members ?? []).map((group) => (
        <Section key={group.type} theme={theme} title={group.title}>
          {group.rows.map((member, i) => (
            <MemberRow key={`${member.name}-${i}`} theme={theme} member={member} first={i === 0} />
          ))}
        </Section>
      ))}

      {view.all ? (
        <Section theme={theme} title="כל העסקאות">
          <Rows theme={theme} rows={allOpen && view.all.screen ? view.all.screen.rows : view.all.preview} />
          {view.all.screen ? (
            <Pressable
              accessibilityRole="button" accessibilityState={{ expanded: allOpen }}
              onPress={() => setAllOpen(!allOpen)}
              style={{ paddingVertical: 14, alignItems: 'center', borderTopWidth: 1, borderTopColor: theme.border }}>
              <T weight="semibold" style={{ color: theme.goldText }}>
                {allOpen ? 'להציג פחות' : `לכל ${view.all.screen.count} העסקאות`}
              </T>
            </Pressable>
          ) : null}
        </Section>
      ) : null}

      {view.projects && view.projects.length ? (
        <Section theme={theme} title="פרויקטים החודש" note="מחוץ למאזן החודש">
          {view.projects.map((project, i) => (
            <Project key={`${project.name}-${i}`} theme={theme} project={project} first={i === 0} kindColor={kindColor} />
          ))}
        </Section>
      ) : null}
    </View>
  );
}

function Arrow({ theme, label, points, onPress }: { theme: Theme; label: string; points: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.heroTrack, opacity: pressed ? 0.6 : 1,
      })}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Polyline points={points} />
      </Svg>
    </Pressable>
  );
}

function Section({ theme, title, note, children }: { theme: Theme; title: string; note?: string; children: ReactNode }) {
  return (
    <View style={[card(theme), { paddingVertical: 8 }]}>
      <View style={{ paddingVertical: 8 }}>
        <T weight="bold" accessibilityRole="header" style={{ fontSize: 18 }}>{title}</T>
        {note ? <T style={{ color: theme.textMuted, fontSize: 13 }}>{note}</T> : null}
      </View>
      {children}
    </View>
  );
}

function Pair({ theme, label, value }: { theme: Theme; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
      <T style={{ color: theme.textMuted, fontSize: 13 }}>{label}</T>
      <T weight="bold" ltr style={{ fontSize: 14, fontVariant: ['tabular-nums'] }}>{value}</T>
    </View>
  );
}

/** One line of a breakdown: its colour, name, share and amount; opens to its transactions. */
function LegendRow({
  theme, first, dot, icon, name, pct, amount, rows, under,
}: {
  theme: Theme; first: boolean; dot: string; icon: string; name: string; pct: string; amount: string;
  rows?: Row[]; under?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const opens = Boolean(rows && rows.length);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens}
        accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        accessibilityLabel={`${name}, ${pct}, ${amount}`}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, minHeight: 48 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" numberOfLines={1}>{icon} {name}</T>
          {under}
        </View>
        <T style={{ color: theme.textMuted, fontSize: 13 }}>{pct}</T>
        <T weight="bold" ltr style={{ fontVariant: ['tabular-nums'] }}>{amount}</T>
        <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
      </Pressable>
      {open && rows ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={rows} />
        </View>
      ) : null}
    </View>
  );
}

function Zero({ theme, zero }: { theme: Theme; zero: NonNullable<NonNullable<Month['expense']>['zero']> }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: theme.border }}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 }}>
        <T style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>{zero.label}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
      {open ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
          {zero.items.map((item, i) => (
            <View key={`${item.name}-${i}`} style={{ backgroundColor: theme.bg, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10 }}>
              <T style={{ color: theme.textSoft, fontSize: 13 }}>{item.icon} {item.name}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function MemberRow({
  theme, member, first,
}: { theme: Theme; member: NonNullable<Month['members']>[number]['rows'][number]; first: boolean }) {
  const [open, setOpen] = useState(false);
  const opens = member.rows.length > 0;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens} accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        accessibilityLabel={`${member.name}, ${member.amount}`}
        onPress={() => setOpen(!open)} style={{ paddingVertical: 12, gap: 7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T weight="semibold" style={{ flex: 1 }}>{member.name}</T>
          <T weight="bold" ltr style={{ fontVariant: ['tabular-nums'] }}>{member.amount}</T>
          <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.track }}>
          <View style={{ height: 8, borderRadius: 4, width: `${member.width}%`, backgroundColor: member.color }} />
        </View>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={member.rows} />
        </View>
      ) : null}
    </View>
  );
}

function Project({
  theme, project, first, kindColor,
}: { theme: Theme; project: NonNullable<Month['projects']>[number]; first: boolean; kindColor: (kind: Kind) => string }) {
  const [open, setOpen] = useState(false);
  const opens = project.rows.length > 0;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens} accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="semibold" numberOfLines={1}>{project.icon} {project.name}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
            {project.amounts.map((amount) => (
              <T key={amount.kind} style={{ color: theme.textMuted, fontSize: 13 }}>
                {amount.word}{' '}
                <T weight="bold" style={{ color: kindColor(amount.kind), fontSize: 13 }}>{amount.value}</T>
              </T>
            ))}
          </View>
        </View>
        <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={project.rows} />
        </View>
      ) : null}
    </View>
  );
}

/** Transactions, as the site lists them: the day, what it was, its marks, the amount. */
function Rows({ theme, rows }: { theme: Theme; rows: Row[] }) {
  return (
    <View>
      {rows.map((row, i) => {
        const marks = [row.installment, row.recurring, row.project_tag].filter(Boolean) as string[];
        const owner = row.owner
          ? { ...(row.owner.color === 'shared' ? theme.ownerShared : theme.owner[Number(row.owner.color) % 8] ?? theme.ownerShared), name: row.owner.name }
          : null;
        const id = row.attrs.find(([key]) => key === 'id' || key === 'template-id')?.[1] ?? '';
        return (
          <View
            key={`${id}-${row.day}-${i}`}
            accessible
            accessibilityLabel={[row.day, row.text, ...marks, owner?.name, row.amount, row.projected ? 'צפוי' : null].filter(Boolean).join(', ')}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 44,
              borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, opacity: row.projected ? 0.72 : 1,
            }}>
            <T ltr style={{ color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'], width: 40 }}>{row.day}</T>
            <View style={{ flex: 1, gap: 3 }}>
              <T weight="medium" numberOfLines={1} style={{ fontSize: 15 }}>{row.text}</T>
              {marks.length || owner ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  {owner ? (
                    <View style={{ backgroundColor: owner.bg, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 }}>
                      <T weight="semibold" style={{ color: owner.fg, fontSize: 11 }}>{owner.name}</T>
                    </View>
                  ) : null}
                  {marks.map((mark) => (
                    <T key={mark} style={{ color: theme.textMuted, fontSize: 12 }}>{mark}</T>
                  ))}
                </View>
              ) : null}
            </View>
            <T
              weight="bold" ltr
              style={{
                fontSize: 15, fontVariant: ['tabular-nums'],
                color: row.kind === 'income' ? theme.income : row.kind === 'expense' ? theme.expense : theme.goldText,
              }}>
              {row.amount}
            </T>
          </View>
        );
      })}
    </View>
  );
}
