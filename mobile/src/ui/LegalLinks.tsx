/**
 * "תנאי שימוש · מדיניות פרטיות": the two documents, on the site, opened in
 * the phone's browser. At the foot of the sign-in screen and of the settings,
 * where a store app is expected to show them.
 */
import * as Linking from 'expo-linking';
import { Pressable, View } from 'react-native';

import { LEGAL_TEXT, legalUrl } from '../lib/settings';
import type { Theme } from '../theme';
import { T } from './T';

export function LegalLinks({ theme }: { theme: Theme }) {
  const link = (page: 'terms' | 'privacy', label: string) => (
    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(legalUrl(page)).catch(() => undefined)}>
      {({ pressed }) => (
        <T style={{ color: theme.textMuted, fontSize: 13, textDecorationLine: 'underline', opacity: pressed ? 0.6 : 1 }}>{label}</T>
      )}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 10 }}>
      {link('terms', LEGAL_TEXT.terms)}
      <T style={{ color: theme.textMuted, fontSize: 13 }}>·</T>
      {link('privacy', LEGAL_TEXT.privacy)}
    </View>
  );
}
