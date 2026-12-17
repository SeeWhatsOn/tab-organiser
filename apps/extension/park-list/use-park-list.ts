import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { useRefreshOnLoad } from '../open-tabs/use-refresh-on-load';
import { tabCount } from '../messages/tab-count';
import { formatWhen } from '../messages/format-when';
import { expireAfterDays, onParkListChange, parkList } from './chrome-park-list';
import type { ParkedTab } from './park-list';
import { parkOpenTabs, readParkedTabs, restoreParkedTabs } from './park-open-tabs';
import type { ParkResult } from './park-tabs';
import type { RestoreCounts } from './restore-tabs';

/** Parking and the parked list, as the popup uses them. */
export type Parking = {
  /** Undefined until the list has been read. */
  parkedTabs: ParkedTab[] | undefined;
  /** How many days parked tabs are kept. Undefined until read, and if that fails. */
  days: number | undefined;
  isBusy: boolean;
  park(tabIds: number[]): void;
  /** Parks one tab until a time, when it opens again by itself. */
  snooze(tabId: number, until: number): void;
  restore(urls: string[]): void;
  remove(url: string): void;
  setStarred(url: string, isStarred: boolean): void;
  /** Does another action on parked tabs, and shows what it says, or `failure` with the reason. */
  run(action: () => Promise<string>, failure: string): void;
};

/** Deletes expired tabs, loads the park list, and connects its actions to the popup. */
export function useParkList(
  onTabsChanged: () => void,
  showError: ShowError,
  showNotice: (message: string) => void,
): Parking {
  const [parkedTabs, setParkedTabs] = useState<ParkedTab[]>();
  const [days, setDays] = useState<number>();
  const [isBusy, setIsBusy] = useState(false);
  const [hasActed, setHasActed] = useState(false);

  const reload = useCallback(() => {
    readParkedTabs()
      .then(setParkedTabs)
      .catch((e: unknown) => showError(`Could not read your parked tabs: ${errorMessage(e)}`));
  }, [showError]);

  useEffect(() => {
    // If the time can't be read, nothing is deleted.
    deleteExpired()
      .then(({ keptDays, deleted }) => {
        setDays(keptDays);
        if (deleted > 0) {
          showNotice(`Deleted ${tabCount(deleted)} parked more than ${dayCount(keptDays)} ago.`);
        }
      })
      .catch((e: unknown) => showError(`Could not check for expired tabs: ${errorMessage(e)}`))
      .finally(reload);
    return onParkListChange(reload);
  }, [reload, showError, showNotice]);

  useRefreshOnLoad(hasActed, onTabsChanged);

  function run(action: () => Promise<string>, failure: string) {
    if (isBusy) return;
    setIsBusy(true);
    // Tabs that an action opens get their titles once they load.
    setHasActed(true);
    showNotice('');
    showError();
    action()
      .then(showNotice)
      .catch((e: unknown) => showError(`${failure}: ${errorMessage(e)}`))
      .finally(() => {
        setIsBusy(false);
        onTabsChanged();
        reload();
      });
  }

  return {
    parkedTabs,
    days,
    isBusy,
    park: (tabIds) =>
      run(async () => describePark(await parkOpenTabs(tabIds)), 'Could not park tabs'),
    snooze: (tabId, until) =>
      run(
        async () => describeSnooze(await parkOpenTabs([tabId], { snoozedUntil: until }), until),
        'Could not snooze the tab',
      ),
    restore: (urls) =>
      run(async () => describeRestore(await restoreParkedTabs(urls)), 'Could not restore tabs'),
    run,
    remove: (url) =>
      run(async () => {
        await parkList.remove(url);
        return 'Removed from your parked tabs.';
      }, 'Could not remove the tab'),
    setStarred: (url, isStarred) =>
      run(async () => {
        await parkList.setStarred(url, isStarred);
        return '';
      }, 'Could not change the star'),
  };
}

/** "1 day" or "30 days". */
export function dayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

async function deleteExpired(): Promise<{ keptDays: number; deleted: number }> {
  const keptDays = await expireAfterDays.load();
  const deleted = await parkList.removeExpired(Date.now(), keptDays);
  return { keptDays, deleted: deleted.length };
}

function describePark(result: ParkResult): string {
  const { parked } = result.counts;
  return [
    parked > 0 && `Parked ${tabCount(parked)}. Find them under Parked tabs.`,
    describeUnparked(result),
  ]
    .filter(Boolean)
    .join(' ');
}

function describeSnooze(result: ParkResult, until: number): string {
  return [
    result.counts.parked > 0 && `Snoozed until ${formatWhen(until, Date.now())}.`,
    describeUnparked(result),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Says which tabs stayed open and why, and if copying to bookmarks failed. Can be empty. */
export function describeUnparked({
  counts,
  backUpError,
}: {
  counts: Pick<ParkResult['counts'], 'protected' | 'unsupported' | 'waiting' | 'failed'>;
  backUpError?: string;
}): string {
  return [
    counts.protected > 0 && `Kept ${tabCount(counts.protected)} open, because protected.`,
    counts.unsupported > 0 &&
      `Kept ${tabCount(counts.unsupported)} open. Only normal web pages can be parked.`,
    counts.waiting > 0 && `${tabCount(counts.waiting)} may be asking if you want to leave.`,
    counts.failed > 0 && `Could not park ${tabCount(counts.failed)}, because of a change.`,
    backUpError && `Not copied to bookmarks: ${backUpError}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Says how many tabs opened, and which didn't. */
export function describeRestore({
  opened,
  failed,
  stillListed = 0,
}: Omit<RestoreCounts, 'stillListed'> & { stillListed?: number }): string {
  return [
    `Opened ${tabCount(opened)} in the background.`,
    failed > 0 && `${tabCount(failed)} would not open, and stayed on the list.`,
    stillListed > 0 && `${tabCount(stillListed)} could not be taken off the list.`,
  ]
    .filter(Boolean)
    .join(' ');
}
