import { useState } from 'react';
import { formatTabAge } from '@tab-organiser/suggestions';
import { canPark, ParkButton, ParkManyBar } from '../../park-list/ParkControls';
import { SnoozeControl } from '../../park-list/SnoozeControl';
import type { Parking } from '../../park-list/use-park-list';
import { SaveForLaterButton } from '../../read-later/SaveForLaterButton';
import type { ShowError } from '../../messages/show-error';
import type { ReadLater } from '../../read-later/use-read-later';
import { tabTitle } from '../../open-tabs/tab-details';
import { useReplacedTabs } from '../../open-tabs/use-replaced-tabs';

/** Every open tab from A to Z, to save, park or snooze one by one, or park several at once. */
export function AllTabsView({
  tabs,
  now,
  protectedSites,
  parking,
  readLater,
  onPark,
  onSnooze,
  showError,
}: {
  tabs: Browser.tabs.Tab[];
  now: number;
  /** Undefined until read. Nothing can be parked without them. */
  protectedSites: string[] | undefined;
  parking: Parking;
  readLater: ReadLater;
  onPark(tabIds: number[]): void;
  onSnooze(tabId: number, until: number): void;
  showError: ShowError;
}) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  useReplacedTabs((oldId, newId) =>
    setSelectedIds((ids) => ids.map((id) => (id === oldId ? newId : id))),
  );

  const tabsByTitle = tabs.toSorted((a, b) =>
    tabTitle(a).localeCompare(tabTitle(b), undefined, { numeric: true }),
  );
  const parkableIds = tabs
    .filter((tab) => canPark(tab, protectedSites))
    .flatMap(({ id }) => id ?? []);

  function toggleSelected(tabId: number) {
    setSelectedIds((ids) =>
      ids.includes(tabId) ? ids.filter((id) => id !== tabId) : [...ids, tabId],
    );
  }

  return (
    <>
      <h2>All tabs ({tabs.length})</h2>
      <ParkManyBar
        tabs={tabs}
        selectedIds={parkableIds.filter((id) => selectedIds.includes(id))}
        isBusy={parking.isBusy}
        onPark={onPark}
        showError={showError}
      />
      <ul className="tab-list">
        {tabsByTitle.map((tab) => {
          const { id, url } = tab;
          const title = tabTitle(tab);
          const isParkable = id !== undefined && parkableIds.includes(id);
          return (
            <li key={id} className="tab-row suggestion-row park-row">
              {isParkable && (
                <input
                  type="checkbox"
                  aria-label={`Select: ${title}`}
                  checked={selectedIds.includes(id)}
                  onChange={() => toggleSelected(id)}
                />
              )}
              <div className="suggestion-text">
                <div className="tab-title">{title}</div>
                <div className="tab-url">{url || '(no URL)'}</div>
                <div className="tab-age">{formatTabAge(tab.lastAccessed, now)}</div>
              </div>
              {/* The list is kept after the window closes, so private pages must not go on it. */}
              {url && !tab.incognito && (
                <SaveForLaterButton url={url} title={title} readLater={readLater} />
              )}
              {isParkable && (
                <>
                  <ParkButton title={title} isBusy={parking.isBusy} onPark={() => onPark([id])} />
                  <SnoozeControl
                    title={title}
                    isBusy={parking.isBusy}
                    onSnooze={(until) => onSnooze(id, until)}
                  />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
