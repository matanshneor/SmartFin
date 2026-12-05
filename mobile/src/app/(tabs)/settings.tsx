import { Pressable } from 'react-native';

import { useAuth } from '../../lib/auth';
import { useTheme } from '../../theme';
import { ComingSoon } from '../../ui/kit';
import { T } from '../../ui/T';

export default function Screen() {
  const theme = useTheme();
  const { signOut } = useAuth();
  return (
    <ComingSoon theme={theme} title="הגדרות">
      <Pressable
        accessibilityRole="button"
        onPress={signOut}
        style={({ pressed }) => ({
          marginTop: 22, alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 16,
          borderWidth: 1, borderColor: theme.goldBorder, opacity: pressed ? 0.7 : 1,
        })}>
        <T weight="semibold" style={{ color: theme.goldText }}>התנתקות</T>
      </Pressable>
    </ComingSoon>
  );
}
