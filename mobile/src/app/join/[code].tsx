/**
 * An invitation link opened in the app (`/join/<code>`), as the site's
 * `/join/<code>`: without an account, opening one with the code filled in
 * (the sign-in screen gets the code with its address); with one, the
 * settings' "join another family" (or a new account's first screen) with the
 * code filled in: held in `lib/invite.ts` for whichever of the two it is.
 * Nothing is drawn here.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '../../lib/auth';
import { cleanInvite, holdInvite } from '../../lib/invite';

export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'guest') {
      // Back to the sign-in screen under this one (or a new one, when the app
      // was opened by the link), with the code: never a second one over it
      router.dismissTo({ pathname: '/login', params: { invite: cleanInvite(code), at: String(Date.now()) } });
      return;
    }
    router.replace(holdInvite(code) ? '/settings' : '/');
  }, [code, status, router]);
  return null;
}
