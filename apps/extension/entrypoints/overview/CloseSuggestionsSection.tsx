import type { CloseSuggestion } from '@tab-organiser/suggestions';
import { ParkButton } from '../../park-list/ParkControls';
import { AgeThresholdSetting } from '../../tab-cleanup/AgeThresholdSetting';
import { CloseAllPanel } from '../../tab-cleanup/CloseAllPanel';
import type { TabCleanup } from '../../tab-cleanup/use-tab-cleanup';

/** The tabs suggested for closing, to park or close one by one or all at once. */
export function CloseSuggestionsSection({
  suggestions: checked,
  parkableIds,
  staleAfterHours,
  onStaleAfterHoursChange,
  isParking,
  onPark,
  cleanup,
}: {
  /** Undefined until the tabs have been checked. */
  suggestions: CloseSuggestion[] | undefined;
  /** Those of the suggested tabs that can be parked. */
  parkableIds: number[];
  staleAfterHours: number | undefined;
  onStaleAfterHoursChange(hours: number): void;
  isParking: boolean;
  onPark(tabIds: number[]): void;
  cleanup: TabCleanup;
}) {
  const suggestions = checked ?? [];
  return (
    <>
      <h2>Suggested to close{checked && ` (${checked.length})`}</h2>
      <AgeThresholdSetting staleAfterHours={staleAfterHours} onChange={onStaleAfterHoursChange} />
      {checked?.length === 0 && <p>Nothing to suggest.</p>}
      <CloseAllPanel
        tabIds={suggestions.map(({ tabId }) => tabId)}
        parkableIds={parkableIds}
        isParking={isParking}
        onPark={onPark}
        cleanup={cleanup}
      />
      <ul className="tab-list">
        {suggestions.map(({ tabId, title, reason }) => (
          <li key={tabId} className="tab-row suggestion-row park-row">
            <div className="suggestion-text">
              <div className="tab-title">{title}</div>
              <div className="suggestion-reason">{reason}</div>
            </div>
            {parkableIds.includes(tabId) && (
              <ParkButton title={title} isBusy={isParking} onPark={() => onPark([tabId])} />
            )}
            <button onClick={() => cleanup.close([tabId])}>Close</button>
          </li>
        ))}
      </ul>
    </>
  );
}
