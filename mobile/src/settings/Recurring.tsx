/**
 * The settings' recurring transactions and installments (the site's group in
 * `settings_view.html`, `fillRecurring` in `settings.js`): a box a type with
 * what comes in, goes out and is saved every month, then the parts ("קבועות",
 * "בתשלומים"), each with its types and their rows. A tap on a row opens the
 * series for editing, where a change applies from this month on, or it can
 * be stopped (the transaction window, `openSeries`). With none, the site's
 * empty sentence.
 */
import { Pressable, View } from 'react-native';

import { tick } from '../lib/haptics';
import { RECURRING_TEXT as R, recurringLabel, recurringLines, type RecurringRow, type RecurringView } from '../lib/recurring';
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
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
        {view.summary.map((s) => (
          <View key={s.type} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 10, backgroundColor: theme.track }}>
            <T numberOfLines={1} style={{ color: theme.textMuted, fontSize: 12 }}>{s.label}</T>
            <T weight="bold" ltr numberOfLines={1} style={{ color: kindColor(theme, s.type), fontSize: 15 }}>{s.value}</T>
          </View>
        ))}
      </View>
      {view.sections.map((section, i) => (
        <View key={i}>
          {section.part ? (
            <T
              weight="bold" accessibilityRole="header"
              style={[
                { fontSize: 16, marginTop: 6, marginBottom: 2 },
                section.part.line ? { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.divider } : null,
              ]}>
              {section.part.title}
            </T>
          ) : null}
          {section.title ? (
            <T weight="bold" style={{ color: theme.textMuted, fontSize: 12, marginTop: 14, marginBottom: 8 }}>{section.title}</T>
          ) : null}
          <View style={{ gap: 6 }}>
            {section.rows.map((row) => <Row key={row.data.id} theme={theme} row={row} />)}
          </View>
        </View>
      ))}
    </View>
  );
}

function Row({ theme, row }: { theme: Theme; row: RecurringRow }) {
  const tx = useTx();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={recurringLabel(row)}
      onPress={() => { tick(); tx.openSeries(row.data.id); }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52,
        paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12,
        backgroundColor: theme.track, opacity: pressed ? 0.6 : 1,
      })}>
      <T style={{ fontSize: 22 }}>{row.icon}</T>
      <View style={{ flex: 1, gap: 2 }}>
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
