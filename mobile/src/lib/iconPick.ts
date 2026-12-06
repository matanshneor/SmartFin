/**
 * Choosing an icon from a screen inside the tabs (the settings' categories).
 * The grid (`IconSheet`) has to cover the bar at the bottom, which is drawn
 * outside every tab, so it opens as a screen of its own over them
 * (`app/icon-pick.tsx`), and its answer comes back here.
 *
 * One question at a time: a new one answers the one before with "nothing".
 */

/** An icon; "another emoji, from the keyboard"; or closed with nothing chosen. */
export type IconAnswer = { icon: string } | 'other' | null;

let waiting: ((answer: IconAnswer) => void) | null = null;

/** `open` shows the screen (`router.push('/icon-pick')`); the promise is its answer. */
export function askIcon(open: () => void): Promise<IconAnswer> {
  answerIcon(null);
  return new Promise((resolve) => {
    waiting = resolve;
    open();
  });
}

/** From the screen: the first answer counts, the rest are dropped. */
export function answerIcon(answer: IconAnswer) {
  const resolve = waiting;
  waiting = null;
  resolve?.(answer);
}
