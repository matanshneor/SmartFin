/**
 * The app's own calendar, the same as the site's (`transactions.js`,
 * `buildCal`): the title opens the year's months, a tap on a month opens its
 * days, and only a tap on a day picks and closes.
 */
import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { dayIso, isIso, MONTHS } from '../lib/tx';
import { useTheme, type Theme } from '../theme';
import { T } from './T';

const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export function Calendar({
  visible, title, value, opensOn, min = '', optional = false, onPick, onClose,
}: {
  visible: boolean;
  /** What is being picked, for a screen reader: "בחירת תאריך". */
  title: string;
  /** The date held now, or '' when none is. */
  value: string;
  /** The month an empty value opens on. */
  opensOn?: string;
  /** The earliest day that can be picked, or ''. */
  min?: string;
  /** The date may be emptied: "ניקוי" is offered when one is held. */
  optional?: boolean;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(0);
  const [view, setView] = useState<'days' | 'months'>('days');
  const today = dayIso(0);

  useEffect(() => {
    if (!visible) return;
    const base = isIso(value) ? value : opensOn && isIso(opensOn) ? opensOn : dayIso(0);
    setYear(Number(base.slice(0, 4)));
    setMonth(Number(base.slice(5, 7)) - 1);
    setView('days');
    // Decided when it opens; what changes while it is open is the person's own doing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const step = (by: number) => {
    if (view === 'months') {
      setYear(year + by);
      return;
    }
    const d = new Date(year, month + by, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const months = view === 'months';
  const lead = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityLabel="סגירה" onPress={onClose}
        style={{ flex: 1, direction: 'rtl', backgroundColor: 'rgba(8, 6, 3, 0.55)', justifyContent: 'center', padding: 22 }}>
        <Pressable
          accessibilityViewIsModal accessibilityLabel={title} onPress={() => {}}
          style={{ backgroundColor: theme.card, borderRadius: 20, padding: 14, alignSelf: 'center', width: '100%', maxWidth: 360 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            {/* Right to left: "previous" sits on the right and points right */}
            <Arrow theme={theme} label={months ? 'השנה הקודמת' : 'החודש הקודם'} points="9 6 15 12 9 18" onPress={() => step(-1)} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={months ? `${year}, חזרה לימים` : `${MONTHS[month]} ${year}, בחירת חודש`}
              onPress={() => setView(months ? 'days' : 'months')}
              style={({ pressed }) => ({ flex: 1, minHeight: 44, justifyContent: 'center', borderRadius: 11, opacity: pressed ? 0.6 : 1 })}>
              <T weight="bold" center style={{ fontSize: 17 }}>{months ? String(year) : `${MONTHS[month]} ${year}`}</T>
            </Pressable>
            <Arrow theme={theme} label={months ? 'השנה הבאה' : 'החודש הבא'} points="15 6 9 12 15 18" onPress={() => step(1)} />
          </View>

          {months ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
              {MONTHS.map((name, m) => {
                const ym = iso(year, m, 1).slice(0, 7);
                const picked = value.slice(0, 7) === ym;
                const now = today.slice(0, 7) === ym;
                return (
                  <View key={name} style={{ width: '33.333%', padding: 3 }}>
                    <Pressable
                      accessibilityRole="button" accessibilityState={{ selected: picked }}
                      onPress={() => {
                        // A month: straight to its days, and the calendar stays open
                        setMonth(m);
                        setView('days');
                      }}
                      style={({ pressed }) => [cell(theme, picked, now), { minHeight: 52, borderRadius: 11, opacity: pressed ? 0.6 : 1 }]}>
                      <T weight={picked || now ? 'bold' : 'medium'} center style={{ fontSize: 15, color: picked ? '#FFFFFF' : now ? theme.goldText : theme.text }}>
                        {name}
                      </T>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {WEEK.map((w) => (
                  <T key={w} weight="semibold" center style={{ width: '14.2857%', paddingVertical: 4, fontSize: 12, color: theme.textSoft, opacity: 0.8 }}>{w}</T>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {Array.from({ length: lead }, (_, i) => <View key={`lead-${i}`} style={{ width: '14.2857%' }} />)}
                {Array.from({ length: count }, (_, i) => {
                  const day = i + 1;
                  const date = iso(year, month, day);
                  const picked = date === value;
                  const now = date === today;
                  const off = Boolean(min) && date < min;
                  return (
                    <View key={date} style={{ width: '14.2857%', padding: 1, aspectRatio: 1 }}>
                      <Pressable
                        disabled={off} accessibilityRole="button"
                        accessibilityLabel={`${day} ב${MONTHS[month]} ${year}`}
                        accessibilityState={{ selected: picked, disabled: off }}
                        onPress={() => onPick(date)}
                        style={({ pressed }) => [cell(theme, picked, now), { flex: 1, borderRadius: 999, opacity: off ? 0.3 : pressed ? 0.6 : 1 }]}>
                        <T ltr weight={picked || now ? 'bold' : 'regular'} center style={{ fontSize: 15, color: picked ? '#FFFFFF' : now ? theme.goldText : theme.text }}>
                          {day}
                        </T>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            {optional && value ? <Foot theme={theme} label="ניקוי" onPress={() => onPick('')} /> : <View />}
            <Foot theme={theme} label="ביטול" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function cell(theme: Theme, picked: boolean, now: boolean) {
  return {
    alignItems: 'center', justifyContent: 'center', borderWidth: 1,
    borderColor: picked ? theme.gold : now ? theme.goldBorder : 'transparent',
    backgroundColor: picked ? theme.gold : 'transparent',
  } as const;
}

function Arrow({ theme, label, points, onPress }: { theme: Theme; label: string; points: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.textSoft} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Polyline points={points} />
      </Svg>
    </Pressable>
  );
}

function Foot({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <T weight="semibold" style={{ color: theme.goldText, fontSize: 15 }}>{label}</T>
    </Pressable>
  );
}
