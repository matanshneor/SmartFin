/**
 * A transaction's row pulled aside (Matan, 7.12): one direction only, and
 * behind it two buttons, "מחיקה" and "עריכה". The row goes with the finger,
 * resists past either end, and on release it carries on to where it was
 * heading: open or closed.
 *
 * `x` is how far the row stands from its place, 0 to `width` (the buttons'
 * width); the screen decides which way that is.
 */

/** The two buttons together. */
export const ACTIONS_WIDTH = 148;

/** How far ahead a released row is taken to be heading (milliseconds of its speed). */
const AHEAD_MS = 140;

/** Past an end the row follows less and less, never as far as `width` again. */
function resisted(over: number, width: number): number {
  return (over * width * 0.55) / (width + 0.55 * over);
}

/** Where the row stands when the finger has moved `dx` from a row that stood at `from`. */
export function dragged(from: number, dx: number, width: number): number {
  const x = from + dx;
  if (x < 0) return -resisted(-x, width);
  if (x > width) return width + resisted(x - width, width);
  return x;
}

/** Released at `x`, moving at `vx` points a millisecond: does it settle open? */
export function settlesOpen(x: number, vx: number, width: number): boolean {
  return x + vx * AHEAD_MS > width / 2;
}
