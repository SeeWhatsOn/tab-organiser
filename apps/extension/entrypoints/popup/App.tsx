import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatTabAge,
  suggestTabs,
  type CloseSuggestion,
  type TabSnapshot,
} from '@tab-organiser/suggestions';
import { useProviderChoice } from '../../ai-provider/use-provider-choice';
import { AiSetupMessage } from '../../ai-status/AiSetupMessage';
import { useModelStatus } from '../../ai-status/use-model-status';
import { AutopilotPanel } from '../../autopilot/AutopilotPanel';
import { SleepPanel } from '../../autopilot/SleepPanel';
import { FocusPanel } from '../../focus-mode/FocusPanel';
import { canPark, ParkButton, ParkManyBar } from '../../park-list/ParkControls';
import { ParkListPanel } from '../../park-list/ParkListPanel';
import { SnoozeControl } from '../../park-list/SnoozeControl';
import { useParkList } from '../../park-list/use-park-list';
import { errorMessage } from '../../read-later/error-message';
import { ReadLaterHints } from '../../read-later/ReadLaterHints';
import { ReadLaterPanel } from '../../read-later/ReadLaterPanel';
import { SaveForLaterButton } from '../../read-later/SaveForLaterButton';
import { useReadLater } from '../../read-later/use-read-later';
import { useBudgetSettings } from '../../tab-budget/use-budget-settings';
import { CloseAllPanel } from '../../tab-cleanup/CloseAllPanel';
import { MergePanel } from '../../tab-cleanup/MergePanel';
import { useReplacedTabs } from '../../tab-cleanup/use-replaced-tabs';
import { useTabCleanup } from '../../tab-cleanup/use-tab-cleanup';
import { TabGroupsPanel } from '../../tab-groups/TabGroupsPanel';
import { useAiSuggestions } from '../../tab-groups/use-ai-suggestions';
import { hoursToMs } from '../../tab-cleanup/age-threshold';
import { AgeThresholdSetting } from '../../tab-cleanup/AgeThresholdSetting';
import { useAgeThreshold } from '../../tab-cleanup/use-age-threshold';
import { WeeklyRecapPanel } from '../../weekly-recap/WeeklyRecapPanel';
import './App.css';

function tabTitle(tab: Browser.tabs.Tab): string {
  return tab.title || '(untitled)';
}

function toSnapshot(tab: Browser.tabs.Tab): TabSnapshot | undefined {
  if (tab.id === undefined || !tab.url) return undefined;
  return {
    id: tab.id,
    url: tab.url,
    title: tabTitle(tab),
    lastAccessed: tab.lastAccessed,
    pinned: tab.pinned,
    audible: tab.audible ?? false,
    windowId: tab.windowId,
    incognito: tab.incognito,
    isGrouped: tab.groupId !== browser.tabGroups.TAB_GROUP_ID_NONE,
  };
}

async function readSnapshots(): Promise<TabSnapshot[]> {
  return (await browser.tabs.query({})).flatMap((tab) => toSnapshot(tab) ?? []);
}

function App() {
  const [tabs, setTabs] = useState<Browser.tabs.Tab[]>([]);
  const [suggestions, setSuggestions] = useState<CloseSuggestion[]>([]);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState('');
  const noticeLine = useRef<HTMLParagraphElement>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [now] = useState(() => Date.now());
  const readLater = useReadLater(setError, setNotice);
  const { settings } = useProviderChoice(setError);
  const { staleAfterHours, saveStaleAfterHours } = useAgeThreshold(setError);
  const { budgetSettings } = useBudgetSettings(setError);
  const modelSetup = useModelStatus(settings, setError);
  const snapshots = tabs.flatMap((tab) => toSnapshot(tab) ?? []);
  const isModelReady = modelSetup.status?.state === 'ready';
  const protectedSites = budgetSettings?.protectedSites;
  const { ai, retry } = useAiSuggestions(
    snapshots,
    now,
    isModelReady && settings && protectedSites ? { settings, protectedSites } : undefined,
  );

  const loadTabs = useCallback(() => {
    browser.tabs
      .query({})
      .then(setTabs)
      .catch((e: unknown) => setError(`Could not read tabs: ${errorMessage(e)}`));
  }, []);

  useEffect(loadTabs, [loadTabs]);
  useReplacedTabs((oldId, newId) => {
    setSelectedIds((ids) => ids.map((id) => (id === oldId ? newId : id)));
    loadTabs();
  });
  const tabCleanup = useTabCleanup(loadTabs, setError);
  const parking = useParkList(loadTabs, setError, setNotice);
  const tabsByTitle = tabs.toSorted((a, b) =>
    tabTitle(a).localeCompare(tabTitle(b), undefined, { numeric: true }),
  );
  const parkableTabs = tabs.filter((tab) => canPark(tab, budgetSettings?.protectedSites));
  const suggestedIds = suggestions.map(({ tabId }) => tabId);
  const selectedToPark = parkableTabs
    .flatMap(({ id }) => id ?? [])
    .filter((id) => selectedIds.includes(id));

  useEffect(() => {
    // Wait for the saved settings, so the list doesn't flash suggestions made with the defaults.
    if (staleAfterHours === undefined || !budgetSettings) return;
    let isCurrent = true;
    // Rules only, so these show at once. `useAiSuggestions` asks the model separately.
    suggestTabs({
      tabs: tabs.flatMap((tab) => toSnapshot(tab) ?? []),
      now,
      staleAfterMs: hoursToMs(staleAfterHours),
      protectedSites: budgetSettings.protectedSites,
    })
      .then(({ close }) => {
        if (isCurrent) setSuggestions(close);
      })
      .catch((e: unknown) => setError(`Could not make suggestions: ${errorMessage(e)}`));
    return () => {
      isCurrent = false;
    };
  }, [tabs, now, staleAfterHours, budgetSettings]);

  function park(tabIds: number[]) {
    parking.park(tabIds);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    noticeLine.current?.focus({ preventScroll: true });
  }

  function snooze(tabId: number, until: number) {
    parking.snooze(tabId, until);
    noticeLine.current?.focus({ preventScroll: true });
  }

  function recapDismissed(message: string) {
    setNotice(message);
    noticeLine.current?.focus({ preventScroll: true });
  }

  function toggleSelected(tabId: number) {
    setSelectedIds((ids) =>
      ids.includes(tabId) ? ids.filter((id) => id !== tabId) : [...ids, tabId],
    );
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

      <button onClick={openSettings}>Settings</button>
      <AiSetupMessage setup={modelSetup} />

      <WeeklyRecapPanel now={now} showError={setError} onDismissed={recapDismissed} />

      <AutopilotPanel
        onTabsChanged={loadTabs}
        onOpenSettings={openSettings}
        showError={setError}
        showNotice={setNotice}
      />

      <FocusPanel
        tabs={tabs}
        protectedSites={protectedSites}
        parking={parking}
        now={now}
        showError={setError}
      />

      <SleepPanel
        tabs={tabs}
        onTabsChanged={loadTabs}
        showError={setError}
        showNotice={setNotice}
      />

      <TabGroupsPanel
        ai={ai.groups}
        retry={() => retry('groups')}
        tabs={snapshots}
        readTabs={readSnapshots}
        showError={setError}
      />

      <MergePanel
        ai={ai.merges}
        retry={() => retry('merges')}
        tabs={snapshots}
        cleanup={tabCleanup}
      />

      <h2>Suggested to close ({suggestions.length})</h2>
      <AgeThresholdSetting staleAfterHours={staleAfterHours} onChange={saveStaleAfterHours} />
      {suggestions.length === 0 && <p>Nothing to suggest.</p>}
      <CloseAllPanel
        tabIds={suggestedIds}
        parkableIds={suggestedIds.filter((id) => parkableTabs.some((tab) => tab.id === id))}
        isParking={parking.isBusy}
        onPark={park}
        cleanup={tabCleanup}
      />
      <ul className="tab-list">
        {suggestions.map((suggestion) => (
          <li key={suggestion.tabId} className="tab-row suggestion-row park-row">
            <div className="suggestion-text">
              <div className="tab-title">{suggestion.title}</div>
              <div className="suggestion-reason">{suggestion.reason}</div>
            </div>
            {parkableTabs.some(({ id }) => id === suggestion.tabId) && (
              <ParkButton
                title={suggestion.title}
                isBusy={parking.isBusy}
                onPark={() => park([suggestion.tabId])}
              />
            )}
            <button onClick={() => tabCleanup.close([suggestion.tabId])}>Close</button>
          </li>
        ))}
      </ul>

      <ParkListPanel parking={parking} now={now} />

      <ReadLaterHints
        ai={ai.readLater}
        retry={() => retry('readLater')}
        tabs={snapshots}
        readLater={readLater}
      />
      <ReadLaterPanel readLater={readLater} showError={setError} />

      <h2>All tabs ({tabs.length})</h2>
      <ParkManyBar
        tabs={tabs}
        selectedIds={selectedToPark}
        isBusy={parking.isBusy}
        onPark={park}
        showError={setError}
      />
      <ul className="tab-list">
        {tabsByTitle.map((tab, index) => (
          <li key={tab.id ?? `no-id-${index}`} className="tab-row suggestion-row park-row">
            {tab.id !== undefined && parkableTabs.includes(tab) && (
              <input
                type="checkbox"
                aria-label={`Select: ${tabTitle(tab)}`}
                checked={selectedIds.includes(tab.id)}
                onChange={() => tab.id !== undefined && toggleSelected(tab.id)}
              />
            )}
            <div className="suggestion-text">
              <div className="tab-title">{tabTitle(tab)}</div>
              <div className="tab-url">{tab.url || '(no URL)'}</div>
              <div className="tab-age">{formatTabAge(tab.lastAccessed, now)}</div>
            </div>
            {tab.url && (
              <SaveForLaterButton url={tab.url} title={tabTitle(tab)} readLater={readLater} />
            )}
            {tab.id !== undefined && parkableTabs.includes(tab) && (
              <ParkButton
                title={tabTitle(tab)}
                isBusy={parking.isBusy}
                onPark={() => tab.id !== undefined && park([tab.id])}
              />
            )}
            {tab.id !== undefined && parkableTabs.includes(tab) && (
              <SnoozeControl
                title={tabTitle(tab)}
                isBusy={parking.isBusy}
                onSnooze={(until) => tab.id !== undefined && snooze(tab.id, until)}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export default App;
