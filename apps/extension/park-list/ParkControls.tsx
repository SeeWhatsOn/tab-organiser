import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { tabCount } from '../tab-cleanup/use-tab-cleanup';
import { isProtected } from '../tab-cleanup/last-close';
import { canReopen } from './park-tabs';
import './park-list.css';

/** Whether to offer parking for a tab. Parking checks again, so this only hides useless buttons. */
export function canPark(tab: Browser.tabs.Tab, protectedSites: string[] | undefined): boolean {
  const { url = '', pendingUrl, pinned, audible = false, incognito } = tab;
  return (
    protectedSites !== undefined &&
    canReopen({ url, pendingUrl, incognito }) &&
    !isProtected({ url, pendingUrl, pinned, audible }, protectedSites)
  );
}

/** Saves one tab to the park list and closes it. */
export function ParkButton({
  title,
  isBusy,
  onPark,
}: {
  title: string;
  isBusy: boolean;
  onPark(): void;
}) {
  return (
    <button aria-label={`Park: ${title}`} aria-disabled={isBusy} onClick={onPark}>
      Park
    </button>
  );
}

/** Parks the ticked tabs, or all the tabs of one Chrome tab group. */
export function ParkManyBar({
  tabs,
  selectedIds,
  isBusy,
  onPark,
  showError,
}: {
  tabs: Browser.tabs.Tab[];
  selectedIds: number[];
  isBusy: boolean;
  onPark(tabIds: number[]): void;
  showError: ShowError;
}) {
  const [groups, setGroups] = useState<Browser.tabGroups.TabGroup[]>([]);

  useEffect(() => {
    if (tabs.length === 0) return;
    browser.tabGroups
      .query({})
      .then(setGroups)
      .catch((e: unknown) => showError(`Could not read tab groups: ${errorMessage(e)}`));
  }, [tabs, showError]);

  const groupsWithTabs = groups
    .map(({ id, title }) => ({
      id,
      name: title?.trim() ? `"${title.trim()}"` : 'unnamed group',
      tabIds: tabs.filter((tab) => tab.groupId === id).flatMap((tab) => tab.id ?? []),
    }))
    .filter(({ tabIds }) => tabIds.length > 0);

  return (
    <div className="park-actions">
      <button
        aria-disabled={isBusy || selectedIds.length === 0}
        onClick={() => selectedIds.length > 0 && onPark(selectedIds)}
      >
        Park selected ({selectedIds.length})
      </button>
      {groupsWithTabs.map(({ id, name, tabIds }) => (
        <button key={id} aria-disabled={isBusy} onClick={() => onPark(tabIds)}>
          Park {name} ({tabCount(tabIds.length)})
        </button>
      ))}
    </div>
  );
}
