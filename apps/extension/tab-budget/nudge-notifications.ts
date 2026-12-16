import type { ParkOffer } from './over-budget-nudge';

/** The nudges shown as system notifications. A new one replaces the last of its kind. */
export const NUDGE = { overBudget: 'over-budget', duplicate: 'duplicate-tab' } as const;

// Notifications can show on a lock screen, so they never name a page.

/** Says the user is over budget. Has a Park button only if `canPark`. */
export async function showOverBudget(offer: ParkOffer, canPark: boolean): Promise<void> {
  const { over, parkIds } = offer;
  const oldest = parkIds.length === 1 ? 'oldest tab' : `${parkIds.length} oldest`;
  await show(NUDGE.overBudget, {
    title: `${over} ${over === 1 ? 'tab' : 'tabs'} over your budget`,
    message: canPark ? `Park the ${oldest}?` : 'Time to let a few go?',
    buttons: [...(canPark ? [{ title: `Park ${parkIds.length}` }] : []), { title: 'Not now' }],
    // Shown a few times a day at most, so it can wait for an answer.
    requireInteraction: true,
  });
}

/** Offers the tab that already has the page. */
export async function showDuplicate(): Promise<void> {
  await show(NUDGE.duplicate, {
    title: 'This page is already open',
    message: 'Switch to the other tab?',
    buttons: [{ title: 'Switch' }, { title: 'Not now' }],
  });
}

/** Says why parking didn't work, since the popup may be closed. */
export async function showParkProblem(reason: string): Promise<void> {
  await show('park-problem', { title: 'Could not park your tabs', message: reason });
}

async function show(
  id: string,
  options: Omit<Browser.notifications.NotificationCreateOptions, 'type' | 'iconUrl'>,
): Promise<void> {
  await browser.notifications.create(id, {
    type: 'basic',
    iconUrl: browser.runtime.getURL('/icon/128.png'),
    silent: true,
    ...options,
  });
}
