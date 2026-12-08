/**
 * The top of a screen in the Ivory look: a surface that runs from gold to a
 * soft sage and ends in a curve, with the screen's title and what belongs to
 * it drawn over it. `Ring` is the circle a share is shown on.
 */
import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polyline, Rect, Stop } from 'react-native-svg';

import type { Theme } from '../theme';

/**
 * How tall the top stands under the status bar, so the curve sits at one
 * height across tabs: the tall one where the month's figures live (Home,
 * Month), the short one where a title and a line do (Compare, Projects). Settings, a title alone, keeps its own.
 */
export const TOP_TALL = 236;
export const TOP_SHORT = 120;

/** How deep the curve at the bottom dips, at its middle. */
const CURVE = 20;

export function Top({ theme, style, children }: { theme: Theme; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  return (
    <View
      onLayout={(e) => setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}
      style={[{ paddingBottom: CURVE }, style]}>
      {w ? (
        <Svg width={w} height={h} style={{ position: 'absolute', top: 0, left: 0 }}>
          <Defs>
            <LinearGradient id="top" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={theme.top[0]} />
              <Stop offset="0.48" stopColor={theme.top[1]} />
              <Stop offset="1" stopColor={theme.top[2]} />
            </LinearGradient>
          </Defs>
          <Path d={`M0 0H${w}V${h - CURVE}Q${w / 2} ${h + CURVE} 0 ${h - CURVE}Z`} fill="url(#top)" />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** A ring: a faint track, and over it the share, starting at the top. */
export function Ring({
  size, width, share, color, track, children, sweep = 360, parts, fill,
}: {
  size: number; width: number; share: number; color: string; track: string; children?: ReactNode;
  sweep?: number; parts?: { share: number; color: string }[]; fill?: string;
}) {
  const r = (size - width) / 2;
  const around = 2 * Math.PI * r;
  const whole = around * (sweep / 360);
  const turn = sweep === 360 ? -90 : 90 + (360 - sweep) / 2;
  const list = parts ?? [{ share: Math.max(0, Math.min(1, share)), color }];
  let from = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: `${turn}deg` }] }}>
        {fill ? <Circle cx={size / 2} cy={size / 2} r={r - width / 2} fill={fill} /> : null}
        <Circle
          cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={width} fill="none"
          strokeLinecap="round" strokeDasharray={`${whole} ${around}`}
        />
        {list.map((p, i) => {
          const len = whole * p.share;
          const at = from;
          from += len;
          return len > 0 ? (
            <Circle
              key={i} cx={size / 2} cy={size / 2} r={r} stroke={p.color} strokeWidth={width} fill="none"
              strokeLinecap={parts ? 'butt' : 'round'} strokeDasharray={`${len} ${around}`} strokeDashoffset={-at}
            />
          ) : null;
        })}
      </Svg>
      {children}
    </View>
  );
}

/** A block filled with the gold run: the + and the avatar. */
export function GoldBlock({ theme, width, height, radius }: { theme: Theme; width: number; height: number; radius: number }) {
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', top: 0, left: 0 }}>
      <Defs>
        <LinearGradient id="gold" x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={theme.goldRun[0]} />
          <Stop offset="1" stopColor={theme.goldRun[1]} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} rx={radius} fill="url(#gold)" />
    </Svg>
  );
}

/** The app's mark: a line going up, white on the gold block. Drawn, not typed: as a character the iPhone shows a blue emoji. */
export function Mark({ theme, size }: { theme: Theme; size: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GoldBlock theme={theme} width={size} height={size} radius={size * 0.285} />
      <Svg width={size * 0.48} height={size * 0.48} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF"
        strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden>
        <Polyline points="3,17 9,11 13,15 21,7" />
        <Polyline points="15,7 21,7 21,13" />
      </Svg>
    </View>
  );
}
