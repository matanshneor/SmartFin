/**
 * The cards of a summary (the site's `year-recap.js`): one subject each, in
 * the look of the home screen's "the month closed" card. What each says is
 * decided in `lib/recap.ts`; this draws it.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { tick } from '../lib/haptics';
import { type Card, type CompareRow, type MemberPart, type Part, type Tone } from '../lib/recap';
import { type Theme } from '../theme';
import { card as cardStyle, Chevron, Onward } from '../ui/kit';
import { T } from '../ui/T';

type IconName = 'calendar' | 'pie' | 'chart' | 'star' | 'users' | 'target' | 'up' | 'down';

/** The site's line icons (`backend/icons.py`). */
function Icon({ name, color, size = 18 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'calendar' ? (
        <>
          <Rect x="3" y="4" width="18" height="18" rx="2" />
          <Path d="M16 2v4M8 2v4M3 10h18" />
        </>
      ) : name === 'pie' ? (
        <>
          <Path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
          <Path d="M22 12A10 10 0 0 0 12 2v10z" />
        </>
      ) : name === 'chart' ? (
        <>
          <Path d="M3 3v18h18" />
          <Path d="m7 15 4-4 3 3 5-6" />
        </>
      ) : name === 'star' ? (
        <Path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      ) : name === 'users' ? (
        <>
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <Circle cx="9" cy="7" r="4" />
          <Path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ) : name === 'target' ? (
        <>
          <Circle cx="12" cy="12" r="10" />
          <Circle cx="12" cy="12" r="6" />
          <Circle cx="12" cy="12" r="2" />
        </>
      ) : name === 'up' ? (
        <>
          <Path d="m22 7-8.5 8.5-5-5L2 17" />
          <Path d="M16 7h6v6" />
        </>
      ) : (
        <>
          <Path d="m22 17-8.5-8.5-5 5L2 7" />
          <Path d="M16 17h6v-6" />
        </>
      )}
    </Svg>
  );
}

const ICONS: Record<Exclude<Card['kind'], 'list'>, IconName> = {
  balance: 'calendar', top: 'pie', members: 'users', compare: 'chart', versus: 'chart', peaks: 'star',
};

const toneColor = (theme: Theme, tone: Tone | null | undefined, plain: string) =>
  tone === 'good' ? theme.income : tone === 'bad' ? theme.expense : plain;

function Frame({ theme, icon, title, children }: { theme: Theme; icon: IconName; title: string; children: ReactNode }) {
  return (
    <View style={cardStyle(theme)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: theme.goldDim, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} color={theme.goldText} />
        </View>
        <T weight="bold" accessibilityRole="header" style={{ flex: 1, fontSize: 16 }}>{title}</T>
      </View>
      {children}
    </View>
  );
}

/** An amount and, small beside it, its part of the whole. */
function AmountShare({ theme, amount, share, children }: { theme: Theme; amount: string; share: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T ltr weight="bold" style={{ fontSize: 16, fontVariant: ['tabular-nums'] }}>{amount}</T>
      {/* A place of its own width, so the amounts above and below stand in one column */}
      <View style={{ minWidth: 34, alignItems: 'flex-end' }}>
        <T ltr style={{ color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{share}</T>
      </View>
      {children}
    </View>
  );
}

function Balance({ theme, card }: { theme: Theme; card: Extract<Card, { kind: 'balance' }> }) {
  const colors = { income: theme.income, expense: theme.expense, savings: theme.goldText };
  return (
    <>
      {card.figures.length ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.divider }}>
          {card.figures.map((figure) => (
            <View
              key={figure.kind} accessible accessibilityLabel={`${figure.label}: ${figure.value}`}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, backgroundColor: theme.bg }}>
              <T center style={{ color: theme.textMuted, fontSize: 12 }}>{figure.label}</T>
              <T center weight="bold" ltr numberOfLines={1} adjustsFontSizeToFit style={{ color: colors[figure.kind], fontSize: 16, marginTop: 2, fontVariant: ['tabular-nums'] }}>
                {figure.value}
              </T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        {card.lines.map((line) => (
          <View key={line.label} accessible accessibilityLabel={`${line.label}: ${line.value}`} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <T style={{ fontSize: 16, flexShrink: 1 }}>{line.label}</T>
            <T ltr weight="bold" style={{ fontSize: 16, color: toneColor(theme, line.tone, theme.text), fontVariant: ['tabular-nums'] }}>{line.value}</T>
          </View>
        ))}
      </View>
    </>
  );
}

/** A plain row of a name and an amount, with a small note after the name. */
function NameAmount({ theme, name, note, amount, first, small, soft, parts }: {
  theme: Theme; name: string; note: string; amount: string; first: boolean; small?: boolean;
  /** The row that sums up the rest: its name is quieter. */
  soft?: boolean;
  /** Amounts that each say what they are, one under the other, instead of the one amount. */
  parts?: Part[];
}) {
  const size = small ? 14 : 16;
  return (
    <View
      accessible accessibilityLabel={[name, note, amount].filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        paddingTop: first ? (small ? 9 : 0) : small ? 7 : 10, paddingBottom: small ? 7 : 10,
        borderTopWidth: first || small ? 0 : 1, borderTopColor: theme.divider,
      }}>
      {/* A long name is cut short; the day after it stays whole */}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <T numberOfLines={1} weight={small ? 'medium' : 'semibold'} style={{ flexShrink: 1, fontSize: size, color: soft ? theme.textSoft : theme.text }}>{name}</T>
        {note ? <T style={{ fontSize: 12, color: theme.textMuted, fontVariant: ['tabular-nums'] }}>{note}</T> : null}
      </View>
      {parts ? (
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {parts.map((part) => (
            <View key={part.label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
              <T weight="medium" style={{ fontSize: 12, color: theme.textSoft }}>{part.label}</T>
              <T ltr weight="bold" style={{ fontSize: size, fontVariant: ['tabular-nums'], color: part.saved ? theme.goldText : theme.text }}>{part.amount}</T>
            </View>
          ))}
        </View>
      ) : (
        <T ltr weight={small ? 'semibold' : 'bold'} style={{ fontSize: size, fontVariant: ['tabular-nums'] }}>{amount}</T>
      )}
    </View>
  );
}

function Top({ theme, card }: { theme: Theme; card: Extract<Card, { kind: 'top' }> }) {
  // The categories whose expenses are open, by their place
  const [open, setOpen] = useState<number[]>([]);
  return (
    <View style={{ gap: 13 }}>
      {card.rows.map((row) => {
        const opens = row.items.length > 0;
        const isOpen = open.includes(row.rank);
        return (
          <View key={row.rank}>
            <Pressable
              disabled={!opens}
              accessible accessibilityRole={opens ? 'button' : undefined} accessibilityState={opens ? { expanded: isOpen } : undefined}
              accessibilityLabel={`${row.rank}. ${row.name}, ${row.amount}, ${row.share}`}
              onPress={() => {
                tick();
                setOpen((held) => (held.includes(row.rank) ? held.filter((rank) => rank !== row.rank) : [...held, row.rank]));
              }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
              <View
                style={{
                  width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: row.rank === 1 ? theme.button : theme.goldDim,
                }}>
                <T weight="bold" style={{ fontSize: 13, color: row.rank === 1 ? '#FFFFFF' : theme.goldText }}>{row.rank}</T>
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T numberOfLines={1} weight="semibold" style={{ flex: 1, fontSize: 16 }}>{row.name}</T>
                  <AmountShare theme={theme} amount={row.amount} share={row.share}>
                    {opens ? <Chevron color={theme.textMuted} open={isOpen} size={15} /> : null}
                  </AmountShare>
                </View>
                {/* Against the first category, not against everything */}
                <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.track, overflow: 'hidden' }}>
                  <View style={{ width: `${row.width}%`, height: 8, borderRadius: 4, backgroundColor: theme.gold }} />
                </View>
              </View>
            </Pressable>
            {isOpen ? (
              // On the card's own white, a thin gold line at its side (Matan, 7.12:
              // the grey box "does not suit the app")
              <View style={{ marginTop: 10, marginStart: 36, paddingStart: 12, borderStartWidth: 2, borderStartColor: theme.goldBorder }}>
                {row.items.map((item, i) => (
                  <NameAmount key={i} theme={theme} name={item.name} note={item.note} amount={item.amount} first={i === 0} small soft={item.soft} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function Members({ theme, card, onMore }: { theme: Theme; card: Extract<Card, { kind: 'members' }>; onMore: (href: string) => void }) {
  const color = (person: MemberPart['people'][number]) =>
    (person.color === null ? theme.ownerShared : theme.owner[Number(person.color) % 8] ?? theme.ownerShared).fg;
  return (
    <>
      {card.parts.map((part, i) => {
        const inner = (
          <>
            <T weight="semibold" style={{ color: theme.textMuted, fontSize: 13, marginBottom: 8 }}>{part.label}</T>
            {/* One bar split between the people, each in the colour they have everywhere */}
            <View style={{ flexDirection: 'row', gap: 2, height: 12, borderRadius: 6, overflow: 'hidden' }}>
              {part.people.map((person, n) => (
                <View key={n} style={{ flexGrow: person.grow, flexBasis: 0, minWidth: 4, backgroundColor: color(person) }} />
              ))}
            </View>
            <View style={{ marginTop: 10, gap: 8 }}>
              {part.people.map((person, n) => (
                <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color(person) }} />
                  <T numberOfLines={1} weight="semibold" style={{ flex: 1, fontSize: 16 }}>{person.name}</T>
                  <AmountShare theme={theme} amount={person.amount} share={person.share} />
                </View>
              ))}
            </View>
          </>
        );
        const between = i ? { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.divider } : null;
        const more = part.more;
        if (!more) return <View key={part.label} style={between}>{inner}</View>;
        return (
          // The whole split leads to the same split on the month's own screen
          <Pressable
            key={part.label} accessibilityRole="link" accessibilityHint={more.label}
            onPress={() => { tick(); onMore(more.href); }}
            style={({ pressed }) => [between, { opacity: pressed ? 0.6 : 1 }]}>
            {inner}
            <View
              style={{
                marginTop: 12, minHeight: 40, paddingVertical: 9, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'center',
                alignItems: 'center', gap: 8, borderRadius: 11, backgroundColor: theme.goldDim, borderWidth: 1, borderColor: theme.goldBorder,
              }}>
              <T weight="bold" style={{ color: theme.goldText, fontSize: 13 }}>{more.label}</T>
              <Onward color={theme.goldText} size={12} />
            </View>
          </Pressable>
        );
      })}
    </>
  );
}

function CompareRows({ theme, rows }: { theme: Theme; rows: CompareRow[] }) {
  return (
    <>
      {rows.map((row, i) => (
        <View
          key={row.name} accessible
          accessibilityLabel={`${row.name}: ${row.diff}. ${row.both.map((side) => `${side.label} ${side.amount}`).join(', ')}`}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: i ? 10 : 0, paddingBottom: 10,
            borderTopWidth: i ? 1 : 0, borderTopColor: theme.divider,
          }}>
          <View style={{ width: 20, alignSelf: 'flex-start', alignItems: 'center', marginTop: 2 }}>
            {row.arrow ? <Icon name={row.arrow} color={toneColor(theme, row.tone, theme.textMuted)} size={17} /> : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T weight="bold" numberOfLines={1} style={{ fontSize: 16 }}>{row.name}</T>
            {/* A line for each month: side by side they wrap on a phone */}
            {row.both.map((side) => (
              <T key={side.label} style={{ color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] }}>
                {`${side.label} `}
                <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{side.amount}</T>
              </T>
            ))}
          </View>
          <T weight="bold" style={{ fontSize: 15, color: toneColor(theme, row.tone, theme.textMuted), fontVariant: ['tabular-nums'] }}>{row.diff}</T>
        </View>
      ))}
    </>
  );
}

function Compare({ theme, card }: { theme: Theme; card: Extract<Card, { kind: 'compare' }> }) {
  return (
    <View style={{ marginBottom: -10 }}>
      <CompareRows theme={theme} rows={card.rows} />
      {card.categories.length ? (
        <>
          <T
            weight="semibold"
            style={{ marginTop: 4, paddingTop: 12, marginBottom: 10, borderTopWidth: 1, borderTopColor: theme.border, color: theme.textMuted, fontSize: 13 }}>
            {card.label}
          </T>
          <CompareRows theme={theme} rows={card.categories} />
        </>
      ) : null}
    </View>
  );
}

function Versus({ theme, card }: { theme: Theme; card: Extract<Card, { kind: 'versus' }> }) {
  return (
    <View style={{ gap: 11 }}>
      {card.lines.map((line, i) => {
        const color = toneColor(theme, line.tone, theme.text);
        return (
          <View
            key={i} accessible accessibilityLabel={`${line.strong}${line.text} ${line.amount}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 20, alignItems: 'center' }}>
              <Icon name={line.arrow} color={color} size={17} />
            </View>
            <T style={{ flex: 1, fontSize: 16 }}>
              {line.strong ? <T weight="bold" style={{ fontSize: 16 }}>{line.strong}</T> : null}
              {line.text}
            </T>
            <T ltr weight="bold" style={{ fontSize: 16, color, fontVariant: ['tabular-nums'] }}>{line.amount}</T>
          </View>
        );
      })}
    </View>
  );
}

function Peaks({ theme, card }: { theme: Theme; card: Extract<Card, { kind: 'peaks' }> }) {
  const colors = { income: theme.income, expense: theme.expense, savings: theme.goldText, balance: theme.text };
  return (
    <>
      {card.rows.map((row, i) => (
        <View
          key={row.of} accessible accessibilityLabel={`${row.kind}, ${row.what}: ${row.answer}, ${row.amount}`}
          style={{
            gap: 2, paddingTop: i ? 11 : 0, paddingBottom: i === card.rows.length - 1 ? 0 : 11,
            borderTopWidth: i ? 1 : 0, borderTopColor: theme.divider,
          }}>
          {/* What is measured, in its colour, and the question in words */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors[row.of] }} />
            <T style={{ flex: 1, color: theme.textMuted, fontSize: 13 }}>
              <T weight="semibold" style={{ color: colors[row.of], fontSize: 13 }}>{row.kind}</T>
              {` · ${row.what}`}
            </T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <T weight="semibold" numberOfLines={1} style={{ flex: 1, fontSize: 16 }}>{row.answer}</T>
            <T ltr weight="bold" style={{ fontSize: 16, color: colors[row.of], fontVariant: ['tabular-nums'] }}>{row.amount}</T>
          </View>
          {row.hint ? <T style={{ color: theme.textMuted, fontSize: 12 }}>{row.hint}</T> : null}
        </View>
      ))}
    </>
  );
}

/** One card of a summary. `onMore`: a split's link to the month's own screen was touched. */
export function StoryCard({ theme, card, onMore }: { theme: Theme; card: Card; onMore: (href: string) => void }) {
  return (
    <Frame theme={theme} icon={card.kind === 'list' ? card.icon : ICONS[card.kind]} title={card.title}>
      {card.kind === 'balance' ? <Balance theme={theme} card={card} />
        : card.kind === 'top' ? <Top theme={theme} card={card} />
          : card.kind === 'members' ? <Members theme={theme} card={card} onMore={onMore} />
            : card.kind === 'compare' ? <Compare theme={theme} card={card} />
              : card.kind === 'versus' ? <Versus theme={theme} card={card} />
                : card.kind === 'peaks' ? <Peaks theme={theme} card={card} />
                  : (
                    <View style={{ marginBottom: -10 }}>
                      {card.rows.map((row, i) => (
                        <NameAmount key={i} theme={theme} name={row.name} note={row.note} amount={row.amount} first={i === 0} parts={row.parts} />
                      ))}
                    </View>
                  )}
    </Frame>
  );
}
