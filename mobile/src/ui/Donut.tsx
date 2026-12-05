import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/**
 * A ring of slices, clockwise from the top, with whatever is given in its
 * middle. `slices` are shares of any unit; they are scaled to the whole ring.
 */
export function Donut({
  slices, size = 168, thickness = 22, track, label, children,
}: {
  slices: { value: number; color: string }[];
  size?: number;
  thickness?: number;
  /** Shown when there is nothing to draw. */
  track: string;
  label: string;
  children?: ReactNode;
}) {
  const r = (size - thickness) / 2;
  const around = 2 * Math.PI * r;
  const shown = slices.filter((s) => s.value > 0);
  const total = shown.reduce((sum, s) => sum + s.value, 0);
  let from = 0;
  return (
    <View
      accessible accessibilityRole="image" accessibilityLabel={label}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Drawn left-to-right whatever the screen's direction: a ring has no reading side */}
      <Svg width={size} height={size} style={{ position: 'absolute', direction: 'ltr', transform: [{ rotate: '-90deg' }] }}>
        {total > 0
          ? shown.map((slice, i) => {
              const length = (slice.value / total) * around;
              const start = from;
              from += length;
              // A hair of the card showing between slices, when there is more than one
              const gap = shown.length > 1 ? Math.min(2, length / 2) : 0;
              return (
                <Circle
                  key={i} cx={size / 2} cy={size / 2} r={r} fill="none"
                  stroke={slice.color} strokeWidth={thickness}
                  strokeDasharray={[Math.max(length - gap, 0.1), around]}
                  strokeDashoffset={-start}
                />
              );
            })
          : <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={thickness} fill="none" />}
      </Svg>
      {children}
    </View>
  );
}
