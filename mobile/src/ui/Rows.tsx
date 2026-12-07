import { Keyboard, Pressable, View } from 'react-native';

import { type Kind, type Row } from '../lib/monthview';
import { txFromAttrs } from '../lib/tx';
import { type Theme } from '../theme';
import { Icon } from '../tx/fields';
import { useTx } from '../tx/TxProvider';
import { SwipeRow } from './SwipeRow';
import { T } from './T';

export type { Kind, Row };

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
 * One transaction, as the site lists it: the day, what it was, its marks, the
 * amount. A tap opens the transaction for editing; on a charge that has not
 * happened yet, it asks what to do with it.
 */
export function RowLine({ theme, row, first }: { theme: Theme; row: Row; first: boolean }) {
  const tx = useTx();
  const open = () => {
    // A search field on the screen under it lets go of the keyboard: the window comes up over it
    Keyboard.dismiss();
    if (!row.projected) {
      tx.openEdit(txFromAttrs(row.attrs), { receipt: Boolean(row.receipt) });
      return;
    }
    tx.openProjected({ templateId: attr(row, 'template-id'), date: attr(row, 'date'), label: attr(row, 'label') || row.text });
  };
  const marks = [row.installment, row.recurring, row.project_tag].filter(Boolean) as string[];
  const owner = row.owner;
  const label = [row.day, row.text, ...marks, owner?.name, row.amount, row.projected ? 'צפוי' : null, row.receipt ? 'קבלה מצורפת' : null]
    .filter(Boolean)
    .join(', ');
  // A charge still ahead with no series behind it has nothing to open
  const pressable = Boolean(rowId(row));
  // A real transaction is pulled aside for "מחיקה" and "עריכה"; a charge still ahead is not one yet
  const real = pressable && !row.projected && Boolean(attr(row, 'id'));
  return (
    <SwipeRow
      theme={theme} enabled={real} onEdit={open}
      onRemove={() => tx.remove(txFromAttrs(row.attrs), { receipt: Boolean(row.receipt) })}>
    <Pressable
      disabled={!pressable}
      accessibilityRole={pressable ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={!pressable ? undefined : row.projected ? 'דילוג או עריכת העסקה הקבועה' : 'עריכת העסקה'}
      onPress={open}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 44,
        borderTopWidth: first ? 0 : 1, borderTopColor: theme.border,
        opacity: row.projected ? 0.72 : pressed ? 0.55 : 1,
      })}>
      <T ltr numberOfLines={1} style={{ color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 40 }}>{row.day}</T>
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
      {row.receipt && !row.projected ? (
        <ReceiptMark theme={theme} onPress={() => { Keyboard.dismiss(); tx.openReceipt(attr(row, 'id')); }} />
      ) : null}
      <T weight="bold" ltr style={{ fontSize: 15, fontVariant: ['tabular-nums'], color: kindColor(theme, row.kind) }}>
        {row.amount}
      </T>
    </Pressable>
    </SwipeRow>
  );
}

const rowId = (row: Row) => attr(row, 'id') || attr(row, 'template-id');

/** What tells one listed row from the next: a series can be listed twice in a month. */
export const rowKey = (row: Row, index: number) => `${rowId(row)}-${row.day}-${index}`;

/** A list of transactions, one under the other. */
export function Rows({ theme, rows }: { theme: Theme; rows: Row[] }) {
  return (
    <View>
      {rows.map((row, i) => (
        <RowLine key={rowKey(row, i)} theme={theme} row={row} first={i === 0} />
      ))}
    </View>
  );
}
