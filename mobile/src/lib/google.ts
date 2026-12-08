/**
 * Sign in with Google in the app (8.12.2026): Google's own sheet gives an ID
 * token, and the server trades it at Supabase for a session, like Apple.
 *
 * Two client IDs from the Google Cloud project "SmartFinPlus": the iOS one
 * opens the sheet on the iPhone, and the web one is the audience Supabase
 * checks. Neither is a secret. Android needs its own client (not made yet), so
 * the button shows on iOS only for now.
 */
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { appleName } from './oauth';

export const GOOGLE_WEB_CLIENT_ID = '958858507013-luduqaplkei1e37p072n8rh7i9j4n692.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID = '958858507013-sr8q26irqnbkrlkvf2er0a6g0emgvh54.apps.googleusercontent.com';

export type GoogleCredential = { idToken: string; name: string };

let configured = false;

/** Whether this phone shows the Google button. */
export function googleAvailable(): boolean {
  return Platform.OS === 'ios';
}

/** True when the person closed Google's sheet (or tapped twice): not an error worth showing. */
export function googleCancelled(e: unknown): boolean {
  return isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS);
}

/** Opens Google's sheet. Resolves with the token, or null when the person closed it. */
export async function askGoogle(): Promise<GoogleCredential | null> {
  if (!configured) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
    configured = true;
  }
  const answer = await GoogleSignin.signIn();
  if (!isSuccessResponse(answer)) return null;
  if (!answer.data.idToken) throw new Error('no id token');
  return { idToken: answer.data.idToken, name: appleName(answer.data.user) };
}

/** Lets the next tap choose an account again, after signing out of the app. */
export async function forgetGoogle(): Promise<void> {
  if (!configured) return;
  try {
    await GoogleSignin.signOut();
  } catch {
    // Nothing to forget
  }
}
