import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { font, useTheme } from '../theme';
import { T } from '../ui/T';

export default function Login() {
  const theme = useTheme();
  const { signIn } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (busy) return; // a second tap while the first is on its way
    if (!identifier.trim() || !password) {
      setError('נא למלא מייל או טלפון, וסיסמה');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(identifier.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : MESSAGES.server);
      setBusy(false);
    }
  }

  const input = {
    backgroundColor: theme.input,
    borderColor: theme.inputBorder,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 54,
    fontFamily: font.regular,
    fontSize: 17,
    color: theme.text,
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: 48 }} keyboardShouldPersistTaps="handled">
          <View
            style={{
              width: 64, height: 64, borderRadius: 18, backgroundColor: theme.heroBg,
              alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.goldBorder,
            }}>
            {/* The site's mark: a line going up. Drawn, not typed: as a character
                the iPhone shows it as a blue emoji. */}
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={theme.goldBright}
              strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden>
              <Polyline points="3,17 9,11 13,15 21,7" />
              <Polyline points="15,7 21,7 21,13" />
            </Svg>
          </View>

          <T weight="bold" accessibilityRole="header" style={{ fontSize: 30, marginTop: 22 }}>
            שלום, טוב לראות אתכם
          </T>
          <T style={{ color: theme.textMuted, marginTop: 6 }}>התחברות ל-SmartFin</T>

          <T weight="semibold" style={{ fontSize: 14, marginTop: 28, marginBottom: 8 }} nativeID="idLabel">
            מייל או טלפון
          </T>
          <TextInput
            accessibilityLabelledBy="idLabel"
            accessibilityLabel="מייל או טלפון"
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="050-1234567 / your@email.com"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            style={[input, { textAlign: 'left', writingDirection: 'ltr' }]}
          />

          <T weight="semibold" style={{ fontSize: 14, marginTop: 20, marginBottom: 8 }} nativeID="pwLabel">
            סיסמה
          </T>
          <View>
            <TextInput
              ref={passwordRef}
              accessibilityLabelledBy="pwLabel"
              accessibilityLabel="סיסמה"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!shown}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
              style={[input, { textAlign: 'left', writingDirection: 'ltr', paddingEnd: 76 }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={shown ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
              onPress={() => setShown(!shown)}
              hitSlop={8}
              style={{ position: 'absolute', end: 6, top: 5, height: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center' }}>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{shown ? 'הסתרה' : 'הצגה'}</T>
            </Pressable>
          </View>

          {error ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              style={{ backgroundColor: theme.dangerBg, borderRadius: 12, padding: 12, marginTop: 16 }}>
              <T style={{ color: theme.expense, fontSize: 15 }}>{error}</T>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy }}
            onPress={submit}
            disabled={busy}
            style={({ pressed }) => ({
              backgroundColor: theme.button, borderRadius: 16, height: 54, marginTop: 24,
              alignItems: 'center', justifyContent: 'center', opacity: pressed || busy ? 0.8 : 1,
            })}>
            {busy ? (
              <ActivityIndicator color={theme.buttonText} />
            ) : (
              <T weight="bold" style={{ color: theme.buttonText, fontSize: 18 }}>התחברות</T>
            )}
          </Pressable>

          <View style={{ flex: 1 }} />
          <T center style={{ color: theme.textMuted, fontSize: 13, marginTop: 32 }}>
            החיבור מוצפן ומאובטח
          </T>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
