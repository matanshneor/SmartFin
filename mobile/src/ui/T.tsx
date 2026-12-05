import { I18nManager, Text, type TextProps } from 'react-native';

import { font, useTheme } from '../theme';

type Props = TextProps & {
  weight?: keyof typeof font;
  /** Amounts and other left-to-right runs inside Hebrew. */
  ltr?: boolean;
  center?: boolean;
};

/**
 * Text in Hebrew: Rubik, right-aligned, right-to-left.
 *
 * The alignment is spelled out instead of relying on the phone's language:
 * the app is in Hebrew on every phone. Where the system already mirrors the
 * layout, "left" is the mirrored side, hence the condition.
 */
export function T({ style, weight = 'regular', ltr, center, ...rest }: Props) {
  const theme = useTheme();
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: font[weight],
          color: theme.text,
          fontSize: 16,
          textAlign: center ? 'center' : I18nManager.isRTL ? 'left' : 'right',
          writingDirection: ltr ? 'ltr' : 'rtl',
        },
        style,
      ]}
    />
  );
}
