import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { scaleFor, scaleLabel, type Group } from '../lib/compare';
import type { Theme } from '../theme';
import { T } from './T';

/** Room for a month's name under its bars. */
const NAMES = 24;
/** The length of an amount written upwards over a narrow bar, by its letters ("₪128,401"). */
const uprightFor = (letters: number) => Math.max(4, letters) * 6.6 + 8;
/** Room for the amounts at the side of a chart with a scale: by the longest of them ("₪30,000"). */
const sideFor = (lines: number[]) => Math.max(0, ...lines.map((value) => scaleLabel(value).length)) * 7.4 + 12;

/**
 * A chart of bars, a group of them for each month (the site's Chart.js
 * charts on the comparison page). As Hebrew reads: the oldest month on the
 * right and the newest on the left, the first bar of a group on its right,
 * and the scale's amounts on the right side.
 *
 * `scale` draws the lines of the scale with their amounts; without it the
 * amount is written over each bar (`over`) and `average` is a dashed line
 * across. A touch anywhere on a month's column is a touch on the month.
 */
export function Bars({
  theme, groups, colors, height = 220, scale = false, over = false, average = null, lighter = null, label, onPress,
}: {
  theme: Theme;
  /** Oldest first. */
  groups: Group[];
  /** A colour for each bar of a group, in the group's order. */
  colors: string[];
  height?: number;
  scale?: boolean;
  over?: boolean;
  average?: number | null;
  /** The group drawn lighter: a month that is not over. */
  lighter?: number | null;
  label: string;
  onPress?: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const count = groups.length;
  const tallest = Math.max(0, ...groups.flatMap((group) => group.values));
  // With a scale, up to its round top; without, a little air over the tallest bar
  const { top, lines } = scale ? scaleFor(tallest) : { top: tallest > 0 ? tallest * 1.12 : 1, lines: [] };

  const side = scale ? sideFor(lines) : 0;
  const plotWidth = Math.max(0, width - side);
  // Many months: smaller letters under the bars, and the amount over a bar
  // is written upwards, since side by side the amounts run into each other
  const dense = count > 8;
  const upright = uprightFor(Math.max(0, ...groups.flatMap((group) => group.values.map((value) => (value > 0 ? scaleLabel(value).length : 0)))));
  const head = over ? (dense ? upright + 6 : 22) : 8;
  const plotHeight = height - NAMES - head;
  const band = count ? plotWidth / count : 0;
  const y = (value: number) => head + plotHeight * (1 - Math.min(Math.max(value, 0), top) / top);
  /** The right edge of a month's column: the oldest month is at the right. */
  const right = (index: number) => plotWidth - index * band;

  const bars: { key: string; d: string; fill: string; opacity: number }[] = [];
  const amounts: { key: string; x: number; y: number; text: string }[] = [];
  groups.forEach((group, i) => {
    const inner = band * 0.86;
    const slot = group.values.length ? inner / group.values.length : 0;
    const barWidth = slot * (group.values.length > 1 ? 0.92 : 0.8);
    group.values.forEach((value, j) => {
      if (!(value > 0)) return;
      const x1 = right(i) - (band - inner) / 2 - j * slot - (slot - barWidth) / 2;
      const x0 = x1 - barWidth;
      const yTop = y(value);
      const yBase = head + plotHeight;
      const r = Math.min(5, barWidth / 2, (yBase - yTop) / 2);
      bars.push({
        key: `${i}-${j}`,
        // Round at the top only: a bar stands on the line
        d: `M${x0},${yBase} L${x0},${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} L${x1 - r},${yTop} Q${x1},${yTop} ${x1},${yTop + r} L${x1},${yBase} Z`,
        fill: colors[j % colors.length],
        opacity: lighter === i ? 0.4 : 1,
      });
      if (over) amounts.push({ key: `${i}-${j}`, x: right(i) - band, y: yTop, text: scaleLabel(value) });
    });
  });

  // An amount over a bar, on the card's own colour: where the line of the
  // average passes behind it, the amount stays clear
  const plate = {
    alignSelf: 'flex-start' as const, color: theme.textMuted, backgroundColor: theme.card, paddingHorizontal: 2,
    borderRadius: 3, overflow: 'hidden' as const, fontVariant: ['tabular-nums' as const],
  };

  return (
    <View
      accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      // Placed by hand, from the left edge, whatever the screen's direction
      style={{ height, direction: 'ltr' }}>
      {width > 0 ? (
        <>
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            {lines.map((value) => (
              <Line key={value} x1={0} x2={plotWidth} y1={y(value)} y2={y(value)} stroke={theme.track} strokeWidth={1} />
            ))}
            {bars.map((bar) => <Path key={bar.key} d={bar.d} fill={bar.fill} opacity={bar.opacity} />)}
            {average !== null && average > 0 ? (
              <Line
                x1={0} x2={plotWidth} y1={y(average)} y2={y(average)}
                stroke={theme.textMuted} strokeWidth={1.2} strokeDasharray={[4, 4]}
              />
            ) : null}
          </Svg>

          {lines.map((value) => (
            <T
              key={value} ltr numberOfLines={1}
              style={{
                position: 'absolute', left: plotWidth + 6, width: side - 6, top: y(value) - 9,
                color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'],
              }}>
              {scaleLabel(value)}
            </T>
          ))}

          {amounts.map((amount) => (dense ? (
            // A box as long as the amount, turned a quarter about its middle: it
            // stands over the bar's middle, and the amount starts just above the bar
            <View
              key={amount.key} pointerEvents="none"
              style={{
                position: 'absolute', left: amount.x + band / 2 - upright / 2, top: amount.y - 4 - upright / 2 - 7,
                width: upright, height: 14, justifyContent: 'center', transform: [{ rotate: '-90deg' }],
              }}>
              <T ltr weight="semibold" numberOfLines={1} style={[plate, { fontSize: 10, lineHeight: 14 }]}>{amount.text}</T>
            </View>
          ) : (
            <View
              key={amount.key} pointerEvents="none"
              style={{ position: 'absolute', left: amount.x - 6, width: band + 12, top: amount.y - 18, alignItems: 'center' }}>
              <T ltr weight="semibold" numberOfLines={1} style={[plate, { alignSelf: 'center', fontSize: 12 }]}>{amount.text}</T>
            </View>
          )))}

          {groups.map((group, i) => (
            <Pressable
              key={`${group.year}-${group.month}`}
              accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={group.says}
              disabled={!onPress} onPress={() => onPress?.(i)}
              style={({ pressed }) => ({
                position: 'absolute', left: right(i) - band, width: band, top: 0, height,
                justifyContent: 'flex-end', alignItems: 'center', borderRadius: 8,
                backgroundColor: pressed ? theme.track : 'transparent',
              })}>
              <View style={{ height: NAMES, justifyContent: 'flex-end' }}>
                <T numberOfLines={1} style={{ color: theme.textMuted, fontSize: dense ? 10 : 13 }}>{group.label}</T>
              </View>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

/** Which colour is which bar: a dot and a name for each, under a chart. */
export function BarsLegend({ theme, items }: { theme: Theme; items: { color: string; name: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 6, marginTop: 10 }}>
      {items.map((item) => (
        <View key={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: item.color }} />
          <T style={{ color: theme.textMuted, fontSize: 14 }}>{item.name}</T>
        </View>
      ))}
    </View>
  );
}
