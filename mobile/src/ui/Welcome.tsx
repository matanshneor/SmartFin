/**
 * The welcome screen (the site's landing page): the real month screen in a
 * phone, one sentence, and the two ways in. The picture takes the height the
 * words leave and is cut there, fading out, so the buttons are always in view.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, Pressable, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { currentMonth, monthLabel } from '../lib/month';
import { shotBox, WELCOME_TEXT as W } from '../lib/welcome';
import { useTheme } from '../theme';
import { GoogleButton } from './GoogleButton';
import { LegalLinks } from './LegalLinks';
import { T } from './T';
import { Mark } from './Top';

const LIGHT = require('../../assets/welcome-month.webp');
const DARK = require('../../assets/welcome-month-dark.webp');
const SHOT = 264;
const FRAME = 8;
const FADE = 64;

/** `onApple` / `onGoogle`: given only on a phone that can show that button (8.12.2026). */
export function Welcome({ onSignup, onLogin, onApple, onGoogle }: {
  onSignup: () => void; onLogin: () => void; onApple?: () => void; onGoogle?: () => void;
}) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const [room, setRoom] = useState(0);
  const box = shotBox(room - 12 - FRAME, SHOT);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Mark theme={theme} size={34} />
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
                borderTopLeftRadius: 40, borderTopRightRadius: 40, backgroundColor: dark ? theme.heroBg : theme.text, overflow: 'hidden',
                borderWidth: dark ? 1 : 0, borderBottomWidth: 0, borderColor: 'rgba(255, 248, 231, 0.14)',
              }}>
              <View style={{ height: box.height, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' }}>
                <Image source={dark ? DARK : LIGHT} style={{ width: SHOT, height: box.full }} />
                {/* The month's name over the picture, where the screen's own title sits: always this month */}
                <T weight={dark ? 'bold' : 'medium'} style={{
                  position: 'absolute', top: SHOT * (dark ? 28 : 29) / 390, start: SHOT * (dark ? 20 : 19) / 390,
                  color: theme.heroText, fontSize: SHOT * (dark ? 24 : 20.5) / 390, lineHeight: SHOT * (dark ? 36 : 28) / 390,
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
          {onApple ? (
            // Apple's own button, as its guidelines ask; it signs up the first time and signs in after
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={16}
              style={{ height: 56, width: '100%' }}
              onPress={onApple}
            />
          ) : null}
          {onGoogle ? <GoogleButton onPress={onGoogle} /> : null}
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
