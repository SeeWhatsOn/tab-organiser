import { useRef, useState } from 'react';
import { checkTabs } from '@tab-organiser/suggestions';
import { AutopilotNotice } from '../../autopilot/start/AutopilotNotice';
import { AutopilotPanel } from '../../autopilot/AutopilotPanel';
import { FocusPanel } from '../../focus-mode/FocusPanel';
import { canPark } from '../../park-list/ParkControls';
import { useParkList } from '../../park-list/use-park-list';
import { errorMessage } from '../../messages/error-message';
import { describeTabCount } from '../../tab-budget/budget-badge';
import { useBudgetSettings } from '../../tab-budget/use-budget-settings';
import { useOpenTabs } from '../../open-tabs/use-open-tabs';
import { CloseAllPanel } from '../../tab-cleanup/CloseAllPanel';
import { useAgeThreshold } from '../../tab-cleanup/use-age-threshold';
import { toSnapshot } from '../../open-tabs/tab-details';
import { useCloseSuggestions } from '../../tab-cleanup/use-close-suggestions';
import { useTabCleanup } from '../../tab-cleanup/use-tab-cleanup';
import { openOverviewPage } from '../overview/open-overview-page';
import './App.css';

/** Quick actions. Everything else is on the full page. Never asks a model. */
function App() {
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState('');
  const noticeLine = useRef<HTMLParagraphElement>(null);
  const { tabs, now, loadTabs } = useOpenTabs(setError);
  const { staleAfterHours } = useAgeThreshold(setError);
  const { budgetSettings, settingsToEdit } = useBudgetSettings(setError);
  const protectedSites = budgetSettings?.protectedSites;
  const suggestions = useCloseSuggestions({ tabs, now }, staleAfterHours, protectedSites, setError);
  const cleanup = useTabCleanup(loadTabs, setError);
  const parking = useParkList(loadTabs, setError, setNotice);

  const suggestedIds = suggestions?.map(({ tabId }) => tabId) ?? [];
  const parkableIds = tabs
    .filter((tab) => canPark(tab, protectedSites))
    .flatMap(({ id }) => id ?? [])
    .filter((id) => suggestedIds.includes(id));

  function park(tabIds: number[]) {
    parking.park(tabIds);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    noticeLine.current?.focus({ preventScroll: true });
  }

  function openPage() {
    openOverviewPage()
      .then(() => window.close())
      .catch((e: unknown) => setError(`Could not open the page: ${errorMessage(e)}`));
  }

  function openSettings() {
    browser.runtime
      .openOptionsPage()
      .catch((e: unknown) => setError(`Could not open settings: ${errorMessage(e)}`));
  }

  return (
    <>
      <div className="app-messages">
        {error && <p role="alert">{error}</p>}
        <p role="status" ref={noticeLine} tabIndex={-1}>
          {notice}
        </p>
      </div>

      <AutopilotNotice onOpenSettings={openSettings} showError={setError} />

      {settingsToEdit && tabs.length > 0 && (
        <p className="popup-count">
          <strong>
            {describeTabCount(
              checkTabs({ tabs: tabs.flatMap(toSnapshot), now, budget: settingsToEdit }).tabs,
            )}
          </strong>
        </p>
      )}
      <div className="popup-links">
        <button className="open-page" onClick={openPage}>
          Open Tab Overdrive
        </button>
        <button onClick={openSettings}>Settings</button>
      </div>

      <h2>Suggested to put away{suggestions && ` (${parkableIds.length})`}</h2>
      {suggestions && parkableIds.length === 0 && <p>Nothing to suggest.</p>}
      <CloseAllPanel
        tabIds={parkableIds}
        parkableIds={parkableIds}
        isParking={parking.isBusy}
        canCloseAll={false}
        onPark={park}
        cleanup={cleanup}
      />

      <FocusPanel
        tabs={tabs}
        protectedSites={protectedSites}
        parking={parking}
        now={now}
        showError={setError}
      />

      <AutopilotPanel
        showLog={false}
        onTabsChanged={loadTabs}
        onOpenSettings={openSettings}
        showError={setError}
        showNotice={setNotice}
      />
    </>
  );
}

export default App;
