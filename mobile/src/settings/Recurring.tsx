/**
 * The settings' recurring transactions and installments (the site's group in
 * `settings_view.html`, `fillRecurring` in `settings.js`): the parts ("עסקאות
 * קבועות", "עסקאות בתשלומים"), each with its types and their rows, and beside
 * each list's heading what it comes to in a month (Matan, 7.12: the three
 * grey boxes above the list went). A tap on a row opens the series for
 * editing, where a change applies from this month on, or it can be stopped
 * (the transaction window, `openSeries`). With none, the site's empty sentence.
 */
import { Pressable, View } from 'react-native';

import { tick } from '../lib/haptics';
import { RECURRING_TEXT as R, recurringLabel, recurringLines, sectionHeadings, type RecurringRow, type RecurringView } from '../lib/recurring';
import { type Theme } from '../theme';
import { useTx } from '../tx/TxProvider';
import { Onward } from '../ui/kit';
import { kindColor, OwnerTag } from '../ui/Rows';
import { T } from '../ui/T';

export function Recurring({ theme, view }: { theme: Theme; view: RecurringView }) {
  if (!view) {
    return (
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: 12 }}>
        <T weight="semibold" style={{ fontSize: 15, textAlign: 'center' }}>{R.empty}</T>
        <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' }}>{R.emptySub}</T>
      </View>
    );
  }
  return (
    <View>
      {view.sections.map((section, i) => {
        const { part, title } = sectionHeadings(section);
        return (
          <View key={i}>
            {part ? (
              <View
                style={[
                  { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 6, marginBottom: 2 },
                  part.line ? { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.border } : null,
                ]}>
                <T weight="bold" accessibilityRole="header" style={{ fontSize: 16 }}>{part.title}</T>
                {part.sum ? <Sum theme={theme} text={part.sum} /> : null}
              </View>
            ) : null}
            {title ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 14, marginBottom: 4 }}>
                <T weight="bold" style={{ color: theme.textMuted, fontSize: 12 }}>{title.text}</T>
                {title.sum ? <Sum theme={theme} text={title.sum} /> : null}
              </View>
            ) : null}
            {section.rows.map((row, at) => <Row key={row.data.id} theme={theme} row={row} first={at === 0} />)}
          </View>
        );
      })}
    </View>
  );
}

/** "₪26,000 בחודש", beside a heading. */
function Sum({ theme, text }: { theme: Theme; text: string }) {
  return <T weight="medium" style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{text}</T>;
}

function Row({ theme, row, first }: { theme: Theme; row: RecurringRow; first: boolean }) {
  const tx = useTx();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={recurringLabel(row)}
      onPress={() => { tick(); tx.openSeries(row.data.id); }}
      // A line between rows and no grey tile: the rows sit on the card itself
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11,
        borderTopWidth: first ? 0 : 1, borderTopColor: theme.divider, opacity: pressed ? 0.6 : 1,
      })}>
      <T style={{ fontSize: 20, minWidth: 26, textAlign: 'center' }}>{row.icon}</T>
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <T weight="semibold" style={{ fontSize: 15, flexShrink: 1 }}>{row.name}</T>
          {row.owner ? <OwnerTag theme={theme} owner={row.owner} /> : null}
        </View>
        {recurringLines(row).map((line, i) => (
          <T key={i} style={{ color: theme.textMuted, fontSize: line.muted ? 11 : 12 }}>
            {line.tag ? <T weight="semibold" style={{ color: theme.goldText, fontSize: 12 }}>{line.tag}</T> : null}
            {line.text}
          </T>
        ))}
      </View>
      <T weight="bold" ltr style={{ color: kindColor(theme, row.data.type), fontSize: 15 }}>{row.amount}</T>
      <Onward color={theme.textMuted} />
    </Pressable>
  );
}
