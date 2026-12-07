/**
 * How a sheet answers the finger that pulls it (Matan, 7.12): it goes with
 * the finger downwards, stretches a little and resists upwards, and on
 * release it carries on at the finger's speed.
 */

/** Pulled down further than this, a released sheet closes. */
export const CLOSE_DISTANCE = 110;
/** Flung down faster than this (points a millisecond), it closes from anywhere. */
export const CLOSE_SPEED = 0.9;
/** Above this speed the closing starts fast, as the finger left it. */
export const FLING_SPEED = 0.5;

/**
 * Where the sheet stands for a pull of `dy` points: with the finger on the
 * way down; on the way up less and less the further it is pulled, never as far
 * as `room`.
 */
export function pulled(dy: number, room: number): number {
  if (dy >= 0) return dy;
  const over = -dy;
  return -(over * room * 0.55) / (room + 0.55 * over);
}

/** Does a sheet released after `dy` points, moving at `vy`, close? */
export function closes(dy: number, vy: number): boolean {
  if (dy <= 0) return false;
  return dy > CLOSE_DISTANCE || vy > CLOSE_SPEED;
}

/** Was the sheet let go in a throw? Then its closing starts at speed instead of from rest. */
export function flung(vy: number): boolean {
  return vy > FLING_SPEED;
}
