/**
 * Going where one of the site's addresses leads (`lib/links.ts` says where;
 * this goes there). Every screen that shows a card or a row with an `href`
 * from the server uses this, so no screen reads an address by itself.
 */
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { linkTarget, type Target } from '../lib/links';
import { useTx } from '../tx/TxProvider';

/**
 * `go(address)`, or `go(target)`. `here` is the screen the address was found
 * on, for an address that is only a `#part`. Answers `false` when the address
 * leads nowhere in the app, and nothing happens.
 */
export function useGo() {
  const router = useRouter();
  const { openSeries, openReceipt } = useTx();
  return useCallback(
    (where: Target | string | null | undefined, here?: Target['to']): boolean => {
      const target = typeof where === 'string' ? linkTarget(where, here) : where ?? null;
      if (!target) return false;
      switch (target.to) {
        case 'home':
          router.navigate('/');
          return true;
        case 'recap':
          // Over the home screen, as on the site
          router.navigate('/');
          router.push({ pathname: '/recap', params: { month: target.month } });
          return true;
        case 'month':
          router.navigate({
            pathname: '/month',
            params: {
              year: target.year ? String(target.year) : '', month: target.month ? String(target.month) : '',
              section: target.section ?? '',
              // The budgets sheet, opened by the month screen once it has its categories
              budgets: target.budgets ? '1' : '', cat: target.category ?? '',
              // A new value every time: the same address asked for twice is two visits
              at: String(Date.now()),
            },
          });
          return true;
        case 'months':
          // With a category: its chart opens on it, and the screen stops there
          router.navigate(target.category
            ? { pathname: '/months', params: { cat: target.category, at: String(Date.now()) } }
            : '/months');
          return true;
        case 'project':
          router.push({ pathname: '/project/[id]', params: { id: target.id } });
          return true;
        case 'project-new':
          router.push('/project-new');
          return true;
        case 'project-edit':
          router.push({ pathname: '/project-edit/[id]', params: { id: target.id } });
          return true;
        case 'projects':
          router.navigate('/projects');
          return true;
        case 'settings':
          router.navigate('/settings');
          return true;
        case 'import':
          router.push('/import');
          return true;
        case 'onboarding':
          // In place of where it was asked from: there is nothing to go back to before it
          router.replace('/onboarding');
          return true;
        case 'series':
          openSeries(target.id);
          return true;
        case 'receipt':
          openReceipt(target.txId);
          return true;
        default:
          return false;
      }
    },
    [router, openSeries, openReceipt],
  );
}
