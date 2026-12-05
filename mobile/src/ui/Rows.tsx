import { Pressable, View } from 'react-native';

import { type Theme } from '../theme';
import { T } from './T';

export type Kind = 'income' | 'expense' | 'savings';

/** A transaction as the server lists it (`tx_row` in `_month_payload`). */
export type Row = {
  projected: boolean;
  /** What the site keeps in `data-*`: the transaction itself, for the edit window. */
  attrs: [string, string][];
  day: string;
  text: string;
  installment: string | null;
  recurring: string | null;
  project_tag: string | null;
  owner: { color: string; name: string } | null;
  receipt?: string | null;
  amount: string;
  kind: Kind;
};

export function attr(row: Row, key: string): string {
  return row.attrs.find(([name]) => name === key)?.[1] ?? '';
}

export function kindColor(theme: Theme, kind: Kind) {
  return kind === 'income' ? theme.income : kind === 'expense' ? theme.expense : theme.goldText;
}

/** Transactions, as the site lists them: the day, what it was, its marks, the amount. */
export function Rows({ theme, rows, onPress }: { theme: Theme; rows: Row[]; onPress?: (row: Row) => void }) {
  return (
    <View>
      {rows.map((row, i) => {
        const marks = [row.installment, row.recurring, row.project_tag].filter(Boolean) as string[];
        const owner = row.owner
          ? {
              ...(row.owner.color === 'shared'
                ? theme.ownerShared
                : theme.owner[Number(row.owner.color) % 8] ?? theme.ownerShared),
              name: row.owner.name,
            }
          : null;
        const id = attr(row, 'id') || attr(row, 'template-id');
        const label = [row.day, row.text, ...marks, owner?.name, row.amount, row.projected ? 'צפוי' : null]
          .filter(Boolean)
          .join(', ');
        const pressable = Boolean(onPress) && !row.projected;
        return (
          <Pressable
            key={`${id}-${row.day}-${i}`}
            disabled={!pressable}
            accessibilityRole={pressable ? 'button' : undefined}
            accessibilityLabel={label}
            accessibilityHint={pressable ? 'עריכת העסקה' : undefined}
            onPress={() => onPress?.(row)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 44,
              borderTopWidth: i ? 1 : 0, borderTopColor: theme.border,
              opacity: row.projected ? 0.72 : pressed ? 0.55 : 1,
            })}>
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
            <T weight="bold" ltr style={{ fontSize: 15, fontVariant: ['tabular-nums'], color: kindColor(theme, row.kind) }}>
              {row.amount}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
