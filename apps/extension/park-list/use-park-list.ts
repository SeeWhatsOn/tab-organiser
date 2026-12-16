import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { useRefreshOnLoad } from '../tab-cleanup/use-refresh-on-load';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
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
  restore(urls: string[]): void;
  remove(url: string): void;
  setStarred(url: string, isStarred: boolean): void;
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
  const [hasRestored, setHasRestored] = useState(false);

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

  useRefreshOnLoad(hasRestored, onTabsChanged);

  function run(action: () => Promise<string>, failure: string) {
    if (isBusy) return;
    setIsBusy(true);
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
    restore(urls) {
      setHasRestored(true);
      run(async () => describeRestore(await restoreParkedTabs(urls)), 'Could not restore tabs');
    },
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

function describePark({ counts, backUpError }: ParkResult): string {
  return [
    counts.parked > 0 && `Parked ${tabCount(counts.parked)}. Find them under Parked tabs.`,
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

function describeRestore({ opened, failed, stillListed }: RestoreCounts): string {
  return [
    `Opened ${tabCount(opened)} in the background.`,
    failed > 0 && `${tabCount(failed)} would not open, and stayed on the list.`,
    stillListed > 0 && `${tabCount(stillListed)} could not be taken off the list.`,
  ]
    .filter(Boolean)
    .join(' ');
}
