/**
 * Sign in with Apple (8.12.2026): the system's own sheet (Face ID) gives an
 * ID token, and the server trades it at Supabase for a session.
 *
 * The nonce: Apple puts the SHA-256 of a one-time value into the token, and
 * Supabase checks it against the raw value the server sends along. A token
 * caught on its way can't be replayed without the raw value.
 *
 * Apple gives the name only the first time someone signs in to the app, so it
 * travels with that first request and fills the profile.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

export type AppleCredential = { idToken: string; nonce: string; name: string };

/** Whether this phone can show the Apple button (iOS 13 and up). */
export async function appleAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export { appleCancelled, appleName } from './oauth';
import { appleName } from './oauth';

/** Opens Apple's sheet. Resolves with the token, or throws (see `appleCancelled`). */
export async function askApple(): Promise<AppleCredential> {
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  const answer = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashed,
  });
  if (!answer.identityToken) throw new Error('no identity token');
  return { idToken: answer.identityToken, nonce, name: appleName(answer.fullName) };
}
