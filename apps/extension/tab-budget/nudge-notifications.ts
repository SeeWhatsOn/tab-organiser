import type { ParkOffer } from './over-budget-nudge';

/** The nudges shown as system notifications. A new one replaces the last of its kind. */
export const NUDGE = { overBudget: 'over-budget', duplicate: 'duplicate-tab' } as const;

// Notifications can show on a lock screen, so they never name a page.

/** Says the user is over budget, and offers to park the oldest tabs. */
export async function showOverBudget({ over, topicsOver, parkIds }: ParkOffer): Promise<void> {
  const count = parkIds.length;
  await show(NUDGE.overBudget, {
    title: `${describeOver(over, topicsOver)} over your budget`,
    message:
      topicsOver > 0
        ? `Park ${count === 1 ? '1 tab' : `${count} tabs`}, starting with the topics you used longest ago?`
        : `Park the ${count === 1 ? 'oldest tab' : `${count} oldest`}?`,
    buttons: [{ title: `Park ${count}` }, { title: 'Not now' }],
    // Shown a few times a day at most, so it can wait for an answer.
    requireInteraction: true,
  });
}

function describeOver(tabs: number, topics: number): string {
  const parts = [
    ...(tabs > 0 ? [`${tabs} ${tabs === 1 ? 'tab' : 'tabs'}`] : []),
    ...(topics > 0 ? [`${topics} ${topics === 1 ? 'topic' : 'topics'}`] : []),
  ];
  return parts.join(' and ');
}

/** Offers the tab that already has the page. */
export async function showDuplicate(): Promise<void> {
  await show(NUDGE.duplicate, {
    title: 'This page is already open',
    message: 'Switch to the other tab?',
    buttons: [{ title: 'Switch' }, { title: 'Not now' }],
  });
}

/** Says what parking couldn't do, since the popup may be closed. */
export async function showParkResult(message: string): Promise<void> {
  await show('park-result', { title: 'Not everything was parked', message });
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
