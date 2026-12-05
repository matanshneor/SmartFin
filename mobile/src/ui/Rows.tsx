import { Pressable, View } from 'react-native';

import { txFromAttrs } from '../lib/tx';
import { type Theme } from '../theme';
import { Icon } from '../tx/fields';
import { useTx } from '../tx/TxProvider';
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

/** Whose a transaction is: the person's name in the colour they chose, or "משותפת" in grey. */
export function OwnerTag({ theme, owner }: { theme: Theme; owner: { color: string | number; name: string } }) {
  const colors = owner.color === 'shared' ? theme.ownerShared : theme.owner[Number(owner.color) % 8] ?? theme.ownerShared;
  return (
    <View style={{ backgroundColor: colors.bg, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 }}>
      <T weight="semibold" style={{ color: colors.fg, fontSize: 11 }}>{owner.name}</T>
    </View>
  );
}

/**
 * The sign on a row that a receipt is attached (the site's `.receipt-badge`):
 * small, so the row is no taller for it, with a finger's room around it. A tap
 * on it shows the receipt; the row around it opens the transaction.
 */
export function ReceiptMark({ theme, onPress }: { theme: Theme; onPress: () => void }) {
  return (
    <Pressable
      accessible={false} onPress={onPress} hitSlop={13}
      style={({ pressed }) => ({
        width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? theme.goldBorder : theme.goldDim,
      })}>
      <Icon name="receipt" color={theme.goldText} size={11} />
    </Pressable>
  );
}

/**
 * Transactions, as the site lists them: the day, what it was, its marks, the
 * amount. A tap opens the transaction for editing; on a charge that has not
 * happened yet, it asks what to do with it.
 */
export function Rows({ theme, rows }: { theme: Theme; rows: Row[] }) {
  const tx = useTx();
  const open = (row: Row) => {
    if (!row.projected) {
      tx.openEdit(txFromAttrs(row.attrs), { receipt: Boolean(row.receipt) });
      return;
    }
    tx.openProjected({ templateId: attr(row, 'template-id'), date: attr(row, 'date'), label: attr(row, 'label') || row.text });
  };
  return (
    <View>
      {rows.map((row, i) => {
        const marks = [row.installment, row.recurring, row.project_tag].filter(Boolean) as string[];
        const owner = row.owner;
        const id = attr(row, 'id') || attr(row, 'template-id');
        const label = [row.day, row.text, ...marks, owner?.name, row.amount, row.projected ? 'צפוי' : null, row.receipt ? 'קבלה מצורפת' : null]
          .filter(Boolean)
          .join(', ');
        // A charge still ahead with no series behind it has nothing to open
        const pressable = Boolean(id);
        return (
          <Pressable
            key={`${id}-${row.day}-${i}`}
            disabled={!pressable}
            accessibilityRole={pressable ? 'button' : undefined}
            accessibilityLabel={label}
            accessibilityHint={!pressable ? undefined : row.projected ? 'דילוג או עריכת העסקה הקבועה' : 'עריכת העסקה'}
            onPress={() => open(row)}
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
                  {owner ? <OwnerTag theme={theme} owner={owner} /> : null}
                  {marks.map((mark) => (
                    <T key={mark} style={{ color: theme.textMuted, fontSize: 12 }}>{mark}</T>
                  ))}
                </View>
              ) : null}
            </View>
            {row.receipt && !row.projected ? <ReceiptMark theme={theme} onPress={() => tx.openReceipt(attr(row, 'id'))} /> : null}
            <T weight="bold" ltr style={{ fontSize: 15, fontVariant: ['tabular-nums'], color: kindColor(theme, row.kind) }}>
              {row.amount}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
