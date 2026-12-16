import { useCallback, useEffect, useState } from 'react';
import {
  formatTabAge,
  suggestTabs,
  type CloseSuggestion,
  type TabSnapshot,
} from '@tab-organiser/suggestions';
import { useProviderChoice } from '../../ai-provider/use-provider-choice';
import { AiSetupMessage } from '../../ai-status/AiSetupMessage';
import { useModelStatus } from '../../ai-status/use-model-status';
import { errorMessage } from '../../read-later/error-message';
import { ReadLaterHints } from '../../read-later/ReadLaterHints';
import { ReadLaterPanel } from '../../read-later/ReadLaterPanel';
import { SaveForLaterButton } from '../../read-later/SaveForLaterButton';
import { useReadLater } from '../../read-later/use-read-later';
import { useBudgetSettings } from '../../tab-budget/use-budget-settings';
import { CloseAllPanel } from '../../tab-cleanup/CloseAllPanel';
import { MergePanel } from '../../tab-cleanup/MergePanel';
import { useTabCleanup } from '../../tab-cleanup/use-tab-cleanup';
import { TabGroupsPanel } from '../../tab-groups/TabGroupsPanel';
import { useAiSuggestions } from '../../tab-groups/use-ai-suggestions';
import { hoursToMs } from '../../tab-cleanup/age-threshold';
import { AgeThresholdSetting } from '../../tab-cleanup/AgeThresholdSetting';
import { useAgeThreshold } from '../../tab-cleanup/use-age-threshold';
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
  const [now] = useState(() => Date.now());
  const readLater = useReadLater(setError);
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
  const tabCleanup = useTabCleanup(loadTabs, setError);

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

  function openSettings() {
    browser.runtime
      .openOptionsPage()
      .catch((e: unknown) => setError(`Could not open settings: ${errorMessage(e)}`));
  }

  return (
    <>
      {error && (
        <p role="alert" className="app-error">
          {error}
        </p>
      )}

      <button onClick={openSettings}>AI settings</button>
      <AiSetupMessage setup={modelSetup} />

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
      <CloseAllPanel tabIds={suggestions.map(({ tabId }) => tabId)} cleanup={tabCleanup} />
      <ul className="tab-list">
        {suggestions.map((suggestion) => (
          <li key={suggestion.tabId} className="tab-row suggestion-row">
            <div className="suggestion-text">
              <div className="tab-title">{suggestion.title}</div>
              <div className="suggestion-reason">{suggestion.reason}</div>
            </div>
            <button onClick={() => tabCleanup.close([suggestion.tabId])}>Close</button>
          </li>
        ))}
      </ul>

      <ReadLaterHints
        ai={ai.readLater}
        retry={() => retry('readLater')}
        tabs={snapshots}
        readLater={readLater}
      />
      <ReadLaterPanel readLater={readLater} showError={setError} />

      <h2>All tabs ({tabs.length})</h2>
      <ul className="tab-list">
        {tabs.map((tab, index) => (
          <li key={tab.id ?? `no-id-${index}`} className="tab-row suggestion-row">
            <div className="suggestion-text">
              <div className="tab-title">{tabTitle(tab)}</div>
              <div className="tab-url">{tab.url || '(no URL)'}</div>
              <div className="tab-age">{formatTabAge(tab.lastAccessed, now)}</div>
            </div>
            {tab.url && (
              <SaveForLaterButton url={tab.url} title={tabTitle(tab)} readLater={readLater} />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export default App;
