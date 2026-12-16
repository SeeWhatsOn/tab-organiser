import { parkList } from '../park-list/chrome-park-list';
import { parkOpenTabs, readParkedTabs, restoreParkedTabs } from '../park-list/park-open-tabs';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import { readOpenTabs } from '../tab-budget/read-open-tabs';
import { chromeAgeThresholdStore } from '../tab-cleanup/chrome-age-threshold-store';
import type { LoggedRun } from './activity-log';
import { isActive } from './autopilot-state';
import { activityLog, autopilotState } from './chrome-autopilot-store';
import { loadRules } from './load-rules';
import { pickTabsToPark } from './pick-tabs-to-park';
import {
  runAutopilot,
  settleCutOffRuns,
  type ActionResult,
  type AutopilotRun,
} from './run-autopilot';
import { undoRun, type UndoCounts } from './undo-run';

const chromeRun: AutopilotRun = {
  log: activityLog,
  isAllowed: async () => isActive(await autopilotState.load(), Date.now()),
  loadRules: () => loadRules(chromeBudgetSettingsStore, chromeAgeThresholdStore),
  readTabs: readOpenTabs,
  // Sleeping (#29) and grouping (#30) go here, before parking.
  actions: [{ kind: 'park', pick: pickTabsToPark, perform: park }],
};

/** Does one run on the open tabs. */
export async function runOnOpenTabs(at: number): Promise<void> {
  await runAutopilot(at, chromeRun);
}

/** Completes the log of runs that Chrome stopped half way. Not while a run is going. */
export async function settleLog(): Promise<void> {
  await settleCutOffRuns(activityLog, readParkedTabs);
}

/**
 * The titles of the tabs a run at time `at` would park, if none are used before then. Fails if a
 * run would fail now.
 */
export async function previewRun(at: number): Promise<string[]> {
  const rules = await chromeRun.loadRules();
  return pickTabsToPark(await readOpenTabs(), rules, at).map(({ title, url }) => title || url);
}

/** Restores the tabs of one run that are still parked, and puts the next run off. */
export async function undoLoggedRun(run: LoggedRun): Promise<UndoCounts> {
  // First, so a run can't park the tabs again right after they open.
  await autopilotState.postpone(Date.now());
  return undoRun(run, readParkedTabs, restoreParkedTabs);
}

async function park(tabIds: number[], at: number): Promise<ActionResult> {
  const { parkedUrls, backUpError } = await parkOpenTabs(tabIds, { keepActive: true, now: at });
  // The list also holds tabs that may still close, once the user answers "Leave site?".
  const saved = await parkList.list([]).catch(() => []);
  const entries = saved.filter(({ parkedAt }) => parkedAt === at);
  const missing = parkedUrls.filter((each) => !entries.some(({ url }) => url === each));
  return {
    done: [...entries, ...missing.map((url) => ({ url, title: url }))],
    ...(backUpError !== undefined && { problem: `Not copied to bookmarks: ${backUpError}` }),
  };
}
