/**
 * The ring chart's geometry, as plain code: which slice a finger landed on.
 * The ring itself is drawn in `ui/Donut.tsx`, clockwise from the top.
 */

/**
 * The slice under a touch at (`x`, `y`), measured from the top left corner of
 * the ring's square box of `size`. Answers the slice's place in `shares`
 * (those that are not above zero are not drawn, and are passed over), or
 * `null` for a touch in the hole or outside the ring. `slack` is how far off
 * the ring a finger may be and still count: a ring is a thin thing to hit.
 */
export function sliceAt(
  shares: number[], size: number, thickness: number, x: number, y: number, slack = 8,
): number | null {
  const total = shares.reduce((sum, share) => sum + (share > 0 ? share : 0), 0);
  const dx = x - size / 2;
  const dy = y - size / 2;
  const far = Math.hypot(dx, dy);
  if (far > size / 2 + slack || far < size / 2 - thickness - slack) return null;
  // How much of a full turn, clockwise from the top
  const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
  // The last slice takes whatever is left of the turn: shares that end a hair
  // short of a whole one leave no gap
  let passed = 0;
  let found: number | null = null;
  for (let i = 0; i < shares.length; i += 1) {
    if (!(shares[i] > 0)) continue;
    found = i;
    passed += shares[i] / total;
    if (turn < passed) break;
  }
  return found;
}
