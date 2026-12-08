/**
 * The other tabs, asked for once the home screen is up (8.12.2026), so the
 * first visit to each is drawn at once instead of on a skeleton.
 *
 * One at a time and only what is not held yet: the home screen comes first,
 * the server sees one extra request at a time, and a tab already seen is left
 * to its own refresh when it comes into view. Nothing here knows about React
 * or the network: the cache's view and the fetch are handed in.
 */
import { COMPARE_PATH } from './compare.ts';
import { currentMonth, monthPath, type YearMonth } from './month.ts';
import { PROJECTS_PATH } from './projects.ts';
import { SETTINGS_PATH } from './settings.ts';

/** In the order people open them: the month first. */
export function tabsToWarm(now: YearMonth = currentMonth()): string[] {
  return [monthPath(now), PROJECTS_PATH, COMPARE_PATH, SETTINGS_PATH];
}

/**
 * Asks for each path in turn, skipping what is already held. Stops at the
 * first failure: no connection now means none for the next one either, and
 * each tab still asks for itself when opened. `stillWanted` is checked before
 * every request, so signing out halfway stops it.
 */
export async function warmInTurn(
  paths: string[],
  held: (path: string) => boolean,
  load: (path: string) => Promise<unknown>,
  stillWanted: () => boolean = () => true,
): Promise<number> {
  let asked = 0;
  for (const path of paths) {
    if (!stillWanted()) break;
    if (held(path)) continue;
    try {
      await load(path);
      asked++;
    } catch {
      break;
    }
  }
  return asked;
}
