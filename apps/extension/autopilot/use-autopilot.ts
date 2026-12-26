import { useCallback, useEffect, useState } from 'react';
import { onParkListChange } from '../park-list/chrome-park-list';
import type { ParkedTab } from '../park-list/park-list';
import { readParkedTabs } from '../park-list/park-open-tabs';
import { listFocusSets, type FocusSet } from '../focus-mode/focus-sets';
import { onSessionsChange, sessionList } from '../sessions/chrome-sessions';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { readSortProblem } from '../tab-groups/watch-tabs-to-sort';
import type { LoggedRun } from './log/activity-log';
import type { AutopilotState } from './autopilot-state';
import { previewRun } from './autopilot-tabs';
import {
  activityLog,
  autopilotIntro,
  autopilotState,
  onAutopilotChange,
  stepSettings,
} from './chrome-autopilot-store';
import { describeRun } from './describe-run';

/** What the popup and the settings page show about Autopilot. */
export type AutopilotView = {
  state: AutopilotState;
  runs: LoggedRun[];
  parkedTabs: ParkedTab[];
  /** The focuses that are on. Autopilot waits while there are any. */
  focusSets: FocusSet[];
  /** Why new tabs aren't being sorted in the background, if they should be. */
  sortProblem?: string;
  /** When this was read. */
  now: number;
};

/** Reads Autopilot's state and log, and reads them again when they change. */
export function useAutopilot(showError: ShowError): {
  /** Undefined until everything has been read, and if that fails. */
  view: AutopilotView | undefined;
  /** What the next run would do, in words. Empty until that is known. */
  preview: string;
  isBusy: boolean;
  /** Does one action at a time, and shows `failure` with the reason if it fails. */
  run(action: () => Promise<void>, failure: string): void;
} {
  const [view, setView] = useState<AutopilotView>();
  const [preview, setPreview] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const reload = useCallback(() => {
    Promise.all([
      autopilotState.load(),
      activityLog.list(),
      readParkedTabs(),
      sessionList.list(),
      readShownSortProblem(),
    ])
      .then(([state, runs, parkedTabs, sessions, sortProblem]) =>
        setView({
          state,
          runs,
          parkedTabs,
          focusSets: listFocusSets(sessions),
          ...(sortProblem !== undefined && { sortProblem }),
          now: Date.now(),
        }),
      )
      .catch((e: unknown) => showError(`Could not read Autopilot: ${errorMessage(e)}`));
    describeNextRun()
      .then(setPreview)
      .catch((e: unknown) => setPreview(`It can't run yet. ${errorMessage(e)}`));
  }, [showError]);

  useEffect(() => {
    reload();
    const stops = [onAutopilotChange(reload), onParkListChange(reload), onSessionsChange(reload)];
    // A page can stay open for days, so its times and preview would go out of date.
    document.addEventListener('visibilitychange', reload);
    return () => {
      stops.forEach((stop) => stop());
      document.removeEventListener('visibilitychange', reload);
    };
  }, [reload]);

  function run(action: () => Promise<void>, failure: string) {
    if (isBusy) return;
    setIsBusy(true);
    showError();
    action()
      .catch((e: unknown) => showError(`${failure}: ${errorMessage(e)}`))
      .finally(() => setIsBusy(false));
  }

  return { view, preview, isBusy, run };
}

async function describeNextRun(): Promise<string> {
  const { nextRunAt } = await autopilotState.load();
  if (nextRunAt === undefined) return '';
  const { firstRun } = await autopilotIntro.load();
  if (firstRun === 'pending') return 'The first run only groups tabs, and says what comes next.';
  return `It would ${describeRun(await previewRun(nextRunAt))}, if you don't use them before then.`;
}

async function readShownSortProblem(): Promise<string | undefined> {
  const { sortInBackground } = await stepSettings.loadForEditing();
  return sortInBackground ? readSortProblem() : undefined;
}
