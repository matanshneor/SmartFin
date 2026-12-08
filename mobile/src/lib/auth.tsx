/**
 * Who is signed in on this phone, and the one `api` every screen uses.
 *
 * `status` starts as `loading` while the Keychain is read: the first screen is
 * decided only once it is known, so a signed-in person never sees the sign-in
 * form flash.
 */
import { askApple } from './apple';
import { askGoogle, forgetGoogle } from './google';
import Constants from 'expo-constants';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { createApi, type Api } from './api';
import { screens } from './cache';
import { forgetLock } from './lockStore';
import { forgetPrefs } from './prefs';
import { forgetInvite } from './invite';
import { forgetPush } from './notifications';
import { forgetShared } from './share';
import { sessionStore } from './session';

type Status = 'loading' | 'guest' | 'signed-in';
type Update = { message: string; storeUrl: string | null };

type Auth = {
  status: Status;
  api: Api;
  /** Set when the server refuses this version: nothing else is shown. */
  update: Update | null;
  signIn(identifier: string, password: string): Promise<void>;
  /** Opens an account and signs in; when no session opened, the server's sentence, and whether a code from the email is needed. */
  signUp(body: Record<string, string>): Promise<{ signedIn: true } | { signedIn: false; message: string; needsCode: boolean; email: string }>;
  /** The code from the sign-up email: confirms the account and signs in. */
  verifyCode(email: string, code: string): Promise<void>;
  /** Sign in with Apple. A first sign-in comes back with `needsProfile` and Apple's name, and stays at the door until `completeProfile`. */
  signInWithApple(): Promise<{ needsProfile: boolean; name: string }>;
  /** The same with Google; null when the person closed Google's sheet. */
  signInWithGoogle(): Promise<{ needsProfile: boolean; name: string } | null>;
  /** Finishes a first Apple / Google sign-in and enters. */
  completeProfile(body: { first_name: string; last_name: string; phone: string; invite_code: string }): Promise<void>;
  signOut(): Promise<void>;
};

const Context = createContext<Auth | null>(null);

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://smartfinplus.com';
const PLATFORM = Platform.OS === 'android' ? 'android' : 'ios';
const CLIENT = `${PLATFORM}/${Constants.expoConfig?.version ?? '1.0.0'}`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [update, setUpdate] = useState<Update | null>(null);

  const api = useMemo(
    () =>
      createApi({
        baseUrl: BASE_URL,
        client: CLIENT,
        store: sessionStore,
        onSignedOut: () => {
          screens.clear();
          forgetPrefs();
          forgetShared();
          forgetPush();
          forgetLock();
          forgetInvite();
          setStatus('guest');
        },
        onUpdateRequired: setUpdate,
      }),
    [],
  );

  useEffect(() => {
    api.hasSession().then(
      (has) => setStatus(has ? 'signed-in' : 'guest'),
      () => setStatus('guest'),
    );
  }, [api]);

  const value = useMemo<Auth>(() => {
    // Whatever the screens held belongs to whoever was here before
    const enter = async () => {
      screens.clear();
      await forgetPrefs();
      forgetShared();
      forgetPush();
      forgetLock();
      forgetInvite();
      setStatus('signed-in');
    };
    return {
      status,
      api,
      update,
      async signIn(identifier, password) {
        await api.signIn(identifier, password);
        await enter();
      },
      async signUp(body) {
        const answer = await api.signUp(body);
        if (!answer?.signed_in) {
          return { signedIn: false, message: answer?.message ?? '', needsCode: Boolean(answer?.needs_code), email: answer?.email ?? '' };
        }
        await enter();
        return { signedIn: true };
      },
      async verifyCode(email, code) {
        await api.verifyCode(email, code);
        await enter();
      },
      async signInWithApple() {
        const apple = await askApple();
        const answer = await api.oauth('apple', apple.idToken, apple.nonce, apple.name);
        if (answer?.needs_profile) return { needsProfile: true, name: apple.name || answer.user?.name || '' };
        await enter();
        return { needsProfile: false, name: '' };
      },
      async signInWithGoogle() {
        const google = await askGoogle();
        if (!google) return null;
        const answer = await api.oauth('google', google.idToken, '', google.name);
        if (answer?.needs_profile) return { needsProfile: true, name: google.name || answer.user?.name || '' };
        await enter();
        return { needsProfile: false, name: '' };
      },
      async completeProfile(body) {
        await api.completeProfile(body);
        await enter();
      },
      async signOut() {
        try {
          await api.signOut();
        } catch {
          // The phone has forgotten the session either way
        }
        screens.clear();
        await forgetPrefs();
        forgetShared();
        forgetPush();
        forgetLock();
        forgetInvite();
        forgetGoogle();
        setStatus('guest');
      },
    };
  }, [status, api, update]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(Context);
  if (!value) throw new Error('useAuth outside AuthProvider');
  return value;
}
