/**
 * A summary: of a month (`?month=2026-11`) or of a year (`?year=2026`), the
 * site's `_year_recap.html` and `year-recap.js`. It opens from the home
 * screen's cards, from a month that is over, and from under the tables of the
 * comparison. What it says is `lib/recap.ts`; the server sends the numbers
 * (`/api/month-recap`, `/api/year-recap`).
 *
 * A screen of its own, see-through, over whatever opened it: so it also
 * covers the bar at the bottom, which is drawn outside every screen.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { monthStory, RECAP_TEXT, recapAsked, yearStory, type MonthRecap, type YearRecap } from '../lib/recap';
import { useScreen } from '../lib/useScreen';
import { StoryCard } from '../recap/cards';
import { StorySheet } from '../recap/StorySheet';
import { useTheme } from '../theme';
import { useGo } from '../ui/go';
import { ErrorState } from '../ui/kit';
import { T } from '../ui/T';

type Asked = NonNullable<ReturnType<typeof recapAsked>>;

export default function RecapScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string; month?: string }>();
  const asked = useMemo(() => recapAsked({ year: params.year, month: params.month }), [params.year, params.month]);
  // An address that names no summary: there is nothing to open
  const missing = asked === null;
  useEffect(() => {
    if (!missing) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [missing, router]);
  return asked ? <Summary asked={asked} /> : null;
}

function Summary({ asked }: { asked: Asked }) {
  const theme = useTheme();
  const router = useRouter();
  const go = useGo();
  const { state, retry } = useScreen<MonthRecap | YearRecap>(asked.path);
  const data = state.kind === 'ready' ? state.data : null;
  const story = useMemo(
    () => (data === null ? null : asked.kind === 'year' ? yearStory(data as YearRecap) : monthStory(data as MonthRecap)),
    [data, asked.kind],
  );

  const [visible, setVisible] = useState(true);
  /** Where to go once the sheet is away: a split on the month's own screen. */
  const next = useRef<string | null>(null);
  const close = () => setVisible(false);
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
    if (next.current) go(next.current);
  };

  return (
    <StorySheet
      visible={visible} onClose={close} onGone={leave}
      kicker={story?.kicker ?? ''} title={story?.title ?? asked.title} sub={story?.sub ?? ''} figures={story?.figures ?? []}>
      {story ? (
        <>
          {story.cards.map((card, i) => (
            <StoryCard
              key={`${card.kind}-${i}`} theme={theme} card={card}
              onMore={(href) => {
                next.current = href;
                close();
              }}
            />
          ))}
          <Pressable
            accessibilityRole="button" onPress={close}
            style={({ pressed }) => ({
              marginTop: 4, minHeight: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.text, opacity: pressed ? 0.8 : 1,
            })}>
            <T weight="bold" style={{ color: theme.bg, fontSize: 16 }}>{RECAP_TEXT.close}</T>
          </Pressable>
        </>
      ) : state.kind === 'error' ? (
        <ErrorState theme={theme} message={state.message} onRetry={retry} />
      ) : (
        <T center accessibilityLiveRegion="polite" style={{ color: theme.textMuted, paddingVertical: 40 }}>{RECAP_TEXT.loading}</T>
      )}
    </StorySheet>
  );
}
