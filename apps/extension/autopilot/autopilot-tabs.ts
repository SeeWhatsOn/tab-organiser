import { isFocusing } from '../focus-mode/focus-tabs';
import { parkList } from '../park-list/chrome-park-list';
import { parkOpenTabs, readParkedTabs, restoreParkedTabs } from '../park-list/park-open-tabs';
import { chromeBudgetSettingsStore } from '../tab-budget/chrome-budget-settings-store';
import type { OpenTab } from '../open-tabs/open-tab';
import { readOpenTabs } from '../open-tabs/read-open-tabs';
import { chromeAgeThresholdStore } from '../tab-cleanup/chrome-age-threshold-store';
import type { LoggedRun } from './activity-log';
import { isActive } from './autopilot-state';
import { activityLog, autopilotState, sleepSettings } from './chrome-autopilot-store';
import { loadRules } from './load-rules';
import { JUST_USED_MS, pickTabsToPark } from './pick-tabs-to-park';
import { pickTabsToSleepInRun, type SleepRules } from './pick-tabs-to-sleep';
import {
  runAutopilot,
  settleCutOffRuns,
  type ActionResult,
  type AutopilotRun,
} from './run-autopilot';
import { readSleepingUrls, sleepOpenTabs } from './sleep-open-tabs';
import { undoRun, type RunUndoCounts } from './undo-run';

const chromeRun: AutopilotRun = {
  log: activityLog,
  isAllowed: async () => isActive(await autopilotState.load(), Date.now()) && !(await isFocusing()),
  loadRules: () =>
    loadRules(chromeBudgetSettingsStore, chromeAgeThresholdStore, sleepSettings.load),
  readTabs: readOpenTabs,
  // Grouping (#30) goes here, before parking. Sleeping is last, as a tab about to be parked needs no
  // sleep, and Chrome can change a tab's id when it goes to sleep.
  actions: [
    { kind: 'park', pick: pickTabsToPark, perform: park },
    { kind: 'sleep', pick: pickTabsToSleepInRun, perform: sleep },
  ],
};

/**
 * Does one run on the open tabs. While the user is focusing it does nothing, as `isAllowed` checks
 * for that. Asked inside the run, so the log says why if the check fails.
 */
export async function runOnOpenTabs(at: number): Promise<void> {
  await runAutopilot(at, chromeRun);
}

/** Completes the log of runs that Chrome stopped half way. Not while a run is going. */
export async function settleLog(): Promise<void> {
  await settleCutOffRuns(activityLog, readParkedTabs, readSleepingUrls);
}

/** The titles of the tabs a run would act on. `toSleep` is missing if it only parks. */
export type RunPreview = { toPark: string[]; toSleep?: string[] };

/** What a run at time `at` would do, if no tabs are used before then. Fails if a run would now. */
export async function previewRun(at: number): Promise<RunPreview> {
  const rules = await chromeRun.loadRules();
  const tabs = await readOpenTabs();
  return {
    toPark: titlesOf(pickTabsToPark(tabs, rules, at)),
    ...(rules.sleepAfterMs !== undefined && {
      toSleep: titlesOf(pickTabsToSleepInRun(tabs, rules, at)),
    }),
  };
}

/** Restores the tabs of one run that are still parked, and puts the next run off. */
export async function undoLoggedRun(run: LoggedRun): Promise<RunUndoCounts> {
  // First, so a run can't park the tabs again right after they open.
  await autopilotState.postpone(Date.now());
  return undoRun(run, readParkedTabs, restoreParkedTabs);
}

function titlesOf(tabs: OpenTab[]): string[] {
  return tabs.map(({ title, url }) => title || url);
}

async function park(tabIds: number[], at: number): Promise<ActionResult> {
  const { parkedUrls, backUpError } = await parkOpenTabs(tabIds, {
    keepActive: true,
    now: at,
    // A run takes a while, so the user can go back to a tab after it was picked.
    unusedSince: at - JUST_USED_MS,
  });
  // The list also holds tabs that may still close, once the user answers "Leave site?".
  const saved = await parkList.list([]).catch(() => []);
  const entries = saved.filter(({ parkedAt }) => parkedAt === at);
  const missing = parkedUrls.filter((each) => !entries.some(({ url }) => url === each));
  return {
    done: [...entries, ...missing.map((url) => ({ url, title: url }))],
    ...(backUpError !== undefined && { problem: `Not copied to bookmarks: ${backUpError}` }),
  };
}

async function sleep(tabIds: number[], at: number): Promise<ActionResult> {
  return { done: (await sleepOpenTabs(tabIds, at, loadSleepRulesForRun)).slept };
}

/** Undefined once the user pauses Autopilot or stops it from sleeping tabs. */
async function loadSleepRulesForRun(): Promise<SleepRules | undefined> {
  if (!(await chromeRun.isAllowed())) return undefined;
  const { protectedSites, sleepAfterMs } = await chromeRun.loadRules();
  return sleepAfterMs === undefined ? undefined : { protectedSites, sleepAfterMs };
}
