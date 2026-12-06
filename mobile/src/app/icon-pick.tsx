/**
 * The icon grid as a screen of its own, see-through, over the tabs: so it also
 * covers the bar at the bottom. Whoever opened it waits on `askIcon`
 * (`lib/iconPick.ts`); every way out answers it, and leaving without a choice
 * answers "nothing".
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { answerIcon } from '../lib/iconPick';
import { useTheme } from '../theme';
import { IconSheet } from '../ui/IconPicker';

export default function IconPickScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [visible, setVisible] = useState(true);

  // However the screen goes, no one is left waiting
  useEffect(() => () => answerIcon(null), []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  return (
    <IconSheet
      theme={theme} visible={visible} onGone={leave}
      onClose={() => { answerIcon(null); setVisible(false); }}
      onPick={(icon) => { answerIcon({ icon }); setVisible(false); }}
      onOther={() => { answerIcon('other'); setVisible(false); }}
    />
  );
}
