/**
 * The cards of the home screen, between the three totals and the recent
 * transactions (the `<template>`s of the site's `index_view.html`): the
 * month that closed, someone who joined, the budget alerts, the pinned
 * project, what is due this week. Each draws what the server sent; what to
 * show and what was closed is decided in `lib/home.ts`.
 */
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Path, Polyline } from 'react-native-svg';

import { HOME_TEXT, joinedText, pinnedLine, recapLines, type Home, type Member, type Piece, type Pinned, type Recap, type UpcomingPart } from '../lib/home';
import { type Theme } from '../theme';
import { card } from '../ui/kit';
import { T } from '../ui/T';

/** The ✕ at the end of a note: a finger's room around a small mark. */
function Close({ color, label, onPress }: { color: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => ({ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.35 : 0.6 })}>
      <Svg width={13} height={13} viewBox="0 0 24 24" stroke={color} strokeWidth={2.6} strokeLinecap="round">
        <Line x1="5" y1="5" x2="19" y2="19" />
        <Line x1="19" y1="5" x2="5" y2="19" />
      </Svg>
    </Pressable>
  );
}

/** A sentence whose number stands out, as the site marks it with `<b>` and a colour. */
function Pieces({ theme, pieces, color, size = 15 }: { theme: Theme; pieces: Piece[]; color: string; size?: number }) {
  return (
    <T style={{ color, fontSize: size, flexShrink: 1 }}>
      {pieces.map((piece, i) => (
        <T
          key={i} weight={piece.strong || piece.tone ? 'bold' : 'regular'}
          style={{
            fontSize: size,
            color: piece.tone === 'good' ? theme.income : piece.tone === 'bad' ? theme.expense : piece.strong ? theme.text : color,
          }}>
          {piece.text}
        </T>
      ))}
    </T>
  );
}

function Trend({ up, color }: { up: boolean; color: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {up ? (
        <>
          <Polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <Polyline points="16 7 22 7 22 13" />
        </>
      ) : (
        <>
          <Polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
          <Polyline points="16 17 22 17 22 11" />
        </>
      )}
    </Svg>
  );
}

/** "נובמבר נסגר": the month that just ended, in three numbers and a line or two. */
export function RecapCard({ theme, recap, onClose, children }: {
  theme: Theme; recap: Recap; onClose: () => void; children?: ReactNode;
}) {
  const figures = [
    { label: 'הכנסות', value: recap.income, color: theme.income },
    { label: 'הוצאות', value: recap.expense, color: theme.expense },
    { label: 'חיסכון', value: recap.savings, color: theme.goldText },
  ];
  return (
    <View accessibilityLabel={recap.aria} style={[card(theme), { paddingBottom: 14 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: theme.goldDim, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Line x1="18" y1="20" x2="18" y2="10" />
            <Line x1="12" y1="20" x2="12" y2="4" />
            <Line x1="6" y1="20" x2="6" y2="14" />
          </Svg>
        </View>
        <T weight="bold" accessibilityRole="header" style={{ flex: 1, fontSize: 16 }}>{recap.title}</T>
        <Close color={theme.text} label={HOME_TEXT.close} onPress={onClose} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {figures.map((figure) => (
          <View
            key={figure.label} accessible accessibilityLabel={`${figure.label}: ${figure.value}`}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, backgroundColor: theme.bg }}>
            <T center style={{ color: theme.textMuted, fontSize: 11 }}>{figure.label}</T>
            <T center weight="bold" ltr style={{ color: figure.color, fontSize: 16, marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {figure.value}
            </T>
          </View>
        ))}
      </View>
      {recapLines(recap).map((line, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: i ? 7 : 12 }}>
          <View style={{ width: 20, alignItems: 'center' }}>
            {line.icon === 'up' || line.icon === 'down' ? (
              <Trend up={line.icon === 'up'} color={line.tone === 'good' ? theme.income : theme.expense} />
            ) : (
              <T center style={{ fontSize: 15 }}>{line.icon}</T>
            )}
          </View>
          <Pieces theme={theme} pieces={line.pieces} color={theme.text} />
        </View>
      ))}
      {children}
    </View>
  );
}

/** "אור במשפחה!": once, for whoever was already in the family. */
export function JoinedNote({ theme, member, onClose }: { theme: Theme; member: Member; onClose: () => void }) {
  const colors = member.color === null || member.color === undefined ? null : theme.owner[Number(member.color) % 8];
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingStart: 14, paddingEnd: 6,
        borderRadius: 12, backgroundColor: colors?.bg ?? theme.goldDim,
      }}>
      <T weight="semibold" style={{ flex: 1, fontSize: 16, color: colors?.fg ?? theme.text }}>{joinedText(member.name)}</T>
      <Close color={colors?.fg ?? theme.text} label={HOME_TEXT.close} onPress={onClose} />
    </View>
  );
}

/** A budget alert: a tap opens the month at what it speaks of, ✕ hides it until its words change. */
export function AlertCard({ theme, alert, onOpen, onClose }: {
  theme: Theme; alert: Home['alerts'][number]; onOpen: () => void; onClose: () => void;
}) {
  const danger = alert.severity === 'danger';
  const ink = danger ? theme.alertInk : theme.warnInk;
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', borderRadius: 12, overflow: 'hidden',
        backgroundColor: danger ? theme.alertBg : theme.warnBg,
        borderStartWidth: 3, borderStartColor: danger ? theme.expense : theme.gold,
      }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={alert.text} accessibilityHint="פתיחת החודש" onPress={onOpen}
        style={({ pressed }) => ({ flex: 1, paddingVertical: 11, paddingStart: 14, opacity: pressed ? 0.6 : 1 })}>
        <T weight="medium" style={{ color: ink, fontSize: 15, lineHeight: 22 }}>{alert.text}</T>
      </Pressable>
      <View style={{ paddingEnd: 6 }}>
        <Close color={ink} label={HOME_TEXT.closeAlert} onPress={onClose} />
      </View>
    </View>
  );
}

/** The project kept on the home screen: a tap opens it, the + adds a transaction straight into it. */
export function PinnedCard({ theme, pinned, onOpen, onAdd }: {
  theme: Theme; pinned: Pinned; onOpen: () => void; onAdd: () => void;
}) {
  const pieces = pinnedLine(pinned.line);
  const barColor = pinned.bar?.kind === 'danger' ? theme.expense : theme.gold;
  return (
    <View style={[card(theme), { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[pinned.name, pieces.map((piece) => piece.text).join('')].filter(Boolean).join(', ')}
        accessibilityHint="פתיחת הפרויקט"
        onPress={onOpen}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.goldDim, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 19 }}>{pinned.icon}</T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="bold" numberOfLines={1} style={{ fontSize: 16 }}>{pinned.name}</T>
          {pieces.length ? <Pieces theme={theme} pieces={pieces} color={theme.textMuted} size={14} /> : null}
          {pinned.bar ? (
            <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.track, marginTop: 4 }}>
              <View style={{ height: 5, borderRadius: 3, width: `${Math.max(0, Math.min(100, pinned.bar.width))}%`, backgroundColor: barColor }} />
            </View>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button" accessibilityLabel={pinned.add_label} onPress={onAdd} hitSlop={5}
        style={({ pressed }) => ({
          width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
          backgroundColor: theme.field, transform: [{ scale: pressed ? 0.94 : 1 }],
        })}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2.6} strokeLinecap="round">
          <Line x1="12" y1="5" x2="12" y2="19" />
          <Line x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      </Pressable>
    </View>
  );
}

/** "צפוי השבוע": the recurring charges and incomes still to come this week, on a line of dots. */
export function UpcomingCard({ theme, parts, onOpen }: { theme: Theme; parts: UpcomingPart[]; onOpen: (href: string) => void }) {
  return (
    <View style={card(theme)}>
      <T weight="bold" accessibilityRole="header" style={{ fontSize: 18 }}>{HOME_TEXT.upcoming}</T>
      {parts.map((part) => (
        <View key={`${part.kind}-${part.title}`} style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <T style={{ color: theme.textMuted, fontSize: 12 }}>{part.title}</T>
            <T
              weight="bold" ltr
              style={{
                fontSize: 15, fontVariant: ['tabular-nums'],
                color: part.kind === 'income' ? theme.income : part.kind === 'expense' ? theme.expense : part.kind === 'savings' ? theme.goldText : theme.text,
              }}>
              {part.total}
            </T>
          </View>
          <View>
            {/* The line the dots sit on */}
            {part.items.length > 1 ? (
              <View style={{ position: 'absolute', top: 20, bottom: 20, start: 4, width: 2, backgroundColor: theme.divider }} />
            ) : null}
            {part.items.map((item, i) => (
              <Pressable
                key={`${item.href}-${i}`}
                accessibilityRole="button"
                accessibilityLabel={[item.day, item.name, item.amount].join(', ')}
                accessibilityHint="עריכת העסקה הקבועה"
                onPress={() => onOpen(item.href)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, opacity: pressed ? 0.55 : 1 })}>
                <View
                  style={{
                    width: 10, height: 10, borderRadius: 5, borderWidth: 2,
                    borderColor: item.soon ? theme.gold : theme.textMuted, backgroundColor: item.soon ? theme.gold : theme.card,
                  }}
                />
                <T
                  weight={item.soon ? 'bold' : 'regular'}
                  style={{ width: 38, fontSize: 12, color: item.soon ? theme.goldText : theme.textMuted }}>
                  {item.day}
                </T>
                <T numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{item.icon} {item.name}</T>
                <T weight="bold" ltr style={{ fontSize: 15, fontVariant: ['tabular-nums'] }}>{item.amount}</T>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The arrow that leads on, at the end of a row: it points the way Hebrew reads. */
export function Onward({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}
