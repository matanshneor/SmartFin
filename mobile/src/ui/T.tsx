import { Text, type TextProps } from 'react-native';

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
 * The side is never named. "right" and "left" are swapped by the phone when
 * the layout is right-to-left, and whether it is depends on the phone's
 * language and on how the app was started: on an iPhone in Hebrew, "right"
 * came out on the left (5.12). `auto` follows the writing direction, which is
 * stated here, so Hebrew starts on the right everywhere.
 *
 * The text size is the phone's own (Matan, 7.12: no setting of ours, as on the
 * site): the phone enlarges every text by itself, here up to the site's
 * largest size, 125%.
 */
export const LARGEST_TEXT = 1.25;

export function T({ style, weight = 'regular', ltr, center, ...rest }: Props) {
  const theme = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={LARGEST_TEXT}
      {...rest}
      style={[
        {
          fontFamily: font[weight],
          color: theme.text,
          textAlign: center ? 'center' : 'auto',
          writingDirection: ltr ? 'ltr' : 'rtl',
        },
        { fontSize: 16 },
        style,
      ]}
    />
  );
}
