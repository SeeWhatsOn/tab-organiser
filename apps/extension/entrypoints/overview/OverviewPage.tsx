import { useRef, useState } from 'react';
import { checkTabs } from '@tab-organiser/suggestions';
import { useProviderChoice } from '../../ai-provider/use-provider-choice';
import { AiSetupMessage } from '../../ai-status/AiSetupMessage';
import { useModelStatus } from '../../ai-status/use-model-status';
import { AutopilotNotice } from '../../autopilot/start/AutopilotNotice';
import { AutopilotPanel } from '../../autopilot/AutopilotPanel';
import { SleepPanel } from '../../autopilot/sleep/SleepPanel';
import { canPark } from '../../park-list/ParkControls';
import { ParkListPanel } from '../../park-list/ParkListPanel';
import { useParkList } from '../../park-list/use-park-list';
import { errorMessage } from '../../messages/error-message';
import { tabCount } from '../../messages/tab-count';
import { ReadLaterHints } from '../../read-later/ReadLaterHints';
import { ReadLaterPanel } from '../../read-later/ReadLaterPanel';
import { useReadLater } from '../../read-later/use-read-later';
import { SessionsPanel } from '../../sessions/SessionsPanel';
import { useSessions } from '../../sessions/use-sessions';
import { describeTabCount } from '../../tab-budget/budget-badge';
import { useBudgetSettings } from '../../tab-budget/use-budget-settings';
import { readChromeTabs, useOpenTabs } from '../../open-tabs/use-open-tabs';
import { MergePanel } from '../../tab-cleanup/MergePanel';
import { useAgeThreshold } from '../../tab-cleanup/use-age-threshold';
import { toSnapshot } from '../../open-tabs/tab-details';
import { useCloseSuggestions } from '../../tab-cleanup/use-close-suggestions';
import { useTabCleanup } from '../../tab-cleanup/use-tab-cleanup';
import { TabGroupsPanel } from '../../tab-groups/TabGroupsPanel';
import { QuestionPanel } from '../../task-answers/QuestionPanel';
import { listTaskTabs } from '../../task-cards/list-task-tabs';
import { TaskCardsPanel } from '../../task-cards/TaskCardsPanel';
import { useTabsWithTasks } from '../../task-cards/use-tabs-with-tasks';
import { useTaskCards } from '../../task-cards/use-task-cards';
import { useAiSuggestions } from '../../tab-groups/use-ai-suggestions';
import { WeeklyRecapPanel } from '../../weekly-recap/WeeklyRecapPanel';
import { AllTabsView } from './AllTabsView';
import { CloseSuggestionsSection } from './CloseSuggestionsSection';
import { countSavedPages } from './count-saved-pages';
import { useReloadOnNewSettings } from './use-reload-on-new-settings';
import './overview.css';

/** The views by their name in the address, so loading the page again keeps the same one. */
const VIEWS = {
  tidy: 'Tidy up',
  tabs: 'All tabs',
  tasks: 'Tasks',
  saved: 'Saved',
  autopilot: 'Autopilot',
};
type View = keyof typeof VIEWS;

/** The full page, one view at a time: suggestions, all tabs, tasks, saved pages and Autopilot. */
export function OverviewPage() {
  const [view, setView] = useState<View>(viewInAddress);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState('');
  const noticeLine = useRef<HTMLParagraphElement>(null);
  const { tabs, now, loadTabs } = useOpenTabs(setError);
  const readLater = useReadLater(setError, setNotice);
  const { settings } = useProviderChoice(setError);
  const { staleAfterHours, saveStaleAfterHours } = useAgeThreshold(setError);
  const { budgetSettings, settingsToEdit } = useBudgetSettings(setError);
  const modelSetup = useModelStatus(settings, setError);
  useReloadOnNewSettings();

  const snapshots = tabs.flatMap(toSnapshot);
  const protectedSites = budgetSettings?.protectedSites;

  // Chrome can reopen this page in the background, and then no tabs should be sent yet.
  const aiToUse = document.hidden ? undefined : modelSetup.toUse;
  const { ai, retry } = useAiSuggestions(
    snapshots,
    now,
    aiToUse && protectedSites ? { settings: aiToUse, protectedSites } : undefined,
  );
  const suggestions = useCloseSuggestions({ tabs, now }, staleAfterHours, protectedSites, setError);
  const cleanup = useTabCleanup(loadTabs, setError);
  const parking = useParkList(loadTabs, setError, setNotice);
  const parkableSuggestedIds = (suggestions ?? [])
    .map(({ tabId }) => tabId)
    .filter((tabId) => tabs.some((tab) => tab.id === tabId && canPark(tab, protectedSites)));

  const sessions = useSessions(setError);
  const cards = useTaskCards(setError);
  const { parkedTabs } = parking;
  const savedCount = countSavedPages(sessions, parkedTabs, readLater.items);
  const openTabs = useTabsWithTasks(tabs, setError);
  const tabLists =
    cards && openTabs && sessions && parkedTabs && readLater.items
      ? listTaskTabs({ cards, openTabs, sessions, parkedTabs, readLater: readLater.items })
      : undefined;
  const counts: Partial<Record<View, number>> = {
    tabs: tabs.length,
    tasks: cards?.length,
    saved: savedCount,
  };

  // The clicked button is about to disappear, so give keyboard focus a place to go.
  function focusNotice() {
    noticeLine.current?.focus({ preventScroll: true });
  }

  function park(tabIds: number[]) {
    parking.park(tabIds);
    focusNotice();
  }

  function snooze(tabId: number, until: number) {
    parking.snooze(tabId, until);
    focusNotice();
  }

  function noticeDone(message: string) {
    setNotice(message);
    focusNotice();
  }

  function show(next: View) {
    setView(next);
    history.replaceState(null, '', `#${next}`);
  }

  function openSettings() {
    browser.runtime
      .openOptionsPage()
      .catch((e: unknown) => setError(`Could not open settings: ${errorMessage(e)}`));
  }

  return (
    <main>
      <header className="overview-header">
        <div>
          <h1>Tab Overdrive</h1>
          {settingsToEdit && tabs.length > 0 && (
            <p>
              {describeTabCount(checkTabs({ tabs: snapshots, now, budget: settingsToEdit }).tabs)}
            </p>
          )}
          {savedCount !== undefined && <p>{tabCount(savedCount)} saved in total</p>}
        </div>
        <button onClick={() => location.reload()}>Check again</button>
        <button onClick={openSettings}>Settings</button>
      </header>

      <div className="app-messages">
        {error && <p role="alert">{error}</p>}
        <p role="status" ref={noticeLine} tabIndex={-1}>
          {notice}
        </p>
      </div>

      <AutopilotNotice onOpenSettings={openSettings} showError={setError} />
      <WeeklyRecapPanel now={now} showError={setError} onDismissed={noticeDone} />
      <QuestionPanel
        taskNames={(cards ?? []).map(({ name }) => name)}
        showError={setError}
        onAnswered={noticeDone}
      />

      <nav className="overview-views" aria-label="Views">
        {(Object.keys(VIEWS) as View[]).map((each) => (
          <button
            key={each}
            aria-current={each === view ? 'page' : undefined}
            onClick={() => show(each)}
          >
            {VIEWS[each]}
            {counts[each] !== undefined && ` (${counts[each]})`}
          </button>
        ))}
      </nav>

      {/* Hidden, not removed, so answered suggestions and searches are still there on return. */}
      <div hidden={view !== 'tidy'}>
        <AiSetupMessage setup={modelSetup} />
        <CloseSuggestionsSection
          suggestions={suggestions}
          parkableIds={parkableSuggestedIds}
          staleAfterHours={staleAfterHours}
          onStaleAfterHoursChange={saveStaleAfterHours}
          isParking={parking.isBusy}
          onPark={park}
          cleanup={cleanup}
        />
        <TabGroupsPanel
          ai={ai.groups}
          retry={() => retry('groups')}
          tabs={snapshots}
          readTabs={async () => (await readChromeTabs()).flatMap(toSnapshot)}
          showError={setError}
        />
        <MergePanel
          ai={ai.merges}
          retry={() => retry('merges')}
          tabs={snapshots}
          cleanup={cleanup}
        />
        <ReadLaterHints
          ai={ai.readLater}
          retry={() => retry('readLater')}
          tabs={snapshots}
          readLater={readLater}
        />
      </div>

      <div hidden={view !== 'tabs'}>
        <AllTabsView
          tabs={tabs}
          now={now}
          protectedSites={protectedSites}
          parking={parking}
          readLater={readLater}
          onPark={park}
          onSnooze={snooze}
          showError={setError}
        />
      </div>

      <div hidden={view !== 'tasks'}>
        <TaskCardsPanel
          cards={cards}
          tabLists={tabLists}
          now={now}
          showError={setError}
          showNotice={setNotice}
        />
      </div>

      <div hidden={view !== 'saved'}>
        <SessionsPanel sessions={sessions} now={now} showError={setError} showNotice={setNotice} />
        <ParkListPanel parking={parking} now={now} />
        <ReadLaterPanel readLater={readLater} showError={setError} />
      </div>

      <div hidden={view !== 'autopilot'}>
        <AutopilotPanel
          showLog
          onTabsChanged={loadTabs}
          onOpenSettings={openSettings}
          showError={setError}
          showNotice={setNotice}
        />
        <SleepPanel
          tabs={tabs}
          onTabsChanged={loadTabs}
          showError={setError}
          showNotice={setNotice}
        />
      </div>
    </main>
  );
}

function viewInAddress(): View {
  const name = location.hash.slice(1);
  return name in VIEWS ? (name as View) : 'tidy';
}
