/**
 * The welcome screen (the site's landing page): the real month screen in a
 * phone, one sentence, and the two ways in. The picture takes the height the
 * words leave and is cut there, fading out, so the buttons are always in view.
 */
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polyline, Rect, Stop } from 'react-native-svg';

import { currentMonth, monthLabel } from '../lib/month';
import { shotBox, WELCOME_TEXT as W } from '../lib/welcome';
import { useTheme } from '../theme';
import { LegalLinks } from './LegalLinks';
import { T } from './T';

const LIGHT = require('../../assets/welcome-month.webp');
const DARK = require('../../assets/welcome-month-dark.webp');
const SHOT = 264;
const FRAME = 8;
const FADE = 64;

export function Welcome({ onSignup, onLogin }: { onSignup: () => void; onLogin: () => void }) {
  const theme = useTheme();
  const dark = theme.bg !== '#F7F4ED';
  const [room, setRoom] = useState(0);
  const box = shotBox(room - 12 - FRAME, SHOT);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: theme.heroBg, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.goldBright}
              strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden>
              <Polyline points="3,17 9,11 13,15 21,7" />
              <Polyline points="15,7 21,7 21,13" />
            </Svg>
          </View>
          <T weight="bold" style={{ fontSize: 18, writingDirection: 'ltr' }}>SmartFin+</T>
        </View>

        <View
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
          style={{ flex: 1, minHeight: 160, alignItems: 'center', paddingTop: 12, marginBottom: 16, overflow: 'hidden' }}>
          {box.height > 0 ? (
            <View
              style={{
                width: SHOT + FRAME * 2, height: box.height + FRAME, paddingTop: FRAME, paddingHorizontal: FRAME,
                borderTopLeftRadius: 40, borderTopRightRadius: 40, backgroundColor: theme.heroBg, overflow: 'hidden',
                borderWidth: dark ? 1 : 0, borderBottomWidth: 0, borderColor: 'rgba(255, 248, 231, 0.14)',
              }}>
              <View style={{ height: box.height, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' }}>
                <Image source={dark ? DARK : LIGHT} style={{ width: SHOT, height: box.full }} />
                {/* The month's name over the picture, where the screen's own title sits: always this month */}
                <T weight="bold" style={{
                  position: 'absolute', top: SHOT * 28 / 390, start: SHOT * 20 / 390,
                  color: theme.heroText, fontSize: SHOT * 24 / 390, lineHeight: SHOT * 36 / 390,
                }}>
                  {monthLabel(currentMonth())}
                </T>
              </View>
            </View>
          ) : null}
          {/* The cut edge fades into the page */}
          <Svg pointerEvents="none" width="100%" height={FADE} style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
            <Defs>
              <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.bg} stopOpacity={0} />
                <Stop offset="1" stopColor={theme.bg} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height={FADE} fill="url(#fade)" />
          </Svg>
        </View>

        <View accessibilityRole="header" accessible accessibilityLabel={`${W.titleTop} ${W.titleGold}`}>
          <T weight="bold" center style={{ fontSize: 33, lineHeight: 39 }}>{W.titleTop}</T>
          <T weight="bold" center style={{ fontSize: 33, lineHeight: 39, color: theme.goldText }}>{W.titleGold}</T>
        </View>
        <T center style={{ color: theme.textMuted, fontSize: 16, lineHeight: 25, marginTop: 10, marginBottom: 20 }}>{W.lede}</T>

        <View style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="button" onPress={onSignup}
            style={({ pressed }) => ({ height: 56, borderRadius: 16, backgroundColor: theme.button, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <T weight="bold" style={{ color: theme.buttonText, fontSize: 18 }}>{W.signup}</T>
          </Pressable>
          <Pressable
            accessibilityRole="button" onPress={onLogin}
            style={({ pressed }) => ({
              height: 56, borderRadius: 16, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border,
              alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1,
            })}>
            <T weight="semibold" style={{ fontSize: 18 }}>{W.login}</T>
          </Pressable>
        </View>
        <LegalLinks theme={theme} />
      </View>
    </SafeAreaView>
  );
}
