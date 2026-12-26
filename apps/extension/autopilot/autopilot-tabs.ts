import { createAi, type Ai, type ModelSettings } from '@tab-organiser/ai';
import { summarizeTabs, type TabsSummary } from '@tab-organiser/suggestions';
import { backgroundConsent } from '../ai-provider/chrome-background-consent';
import { providerChoice } from '../ai-provider/chrome-provider-choice';
import { getProviderStatus } from '../ai-provider/provider-status';
import { findReadyAi } from '../ai-provider/ready-ai';
import { isFocusing } from '../focus-mode/focus-tabs';
import type { OpenTab } from '../open-tabs/open-tab';
import { parkList } from '../park-list/chrome-park-list';
import { parkOpenTabs, readParkedTabs, restoreParkedTabs } from '../park-list/park-open-tabs';
import { reopenPagesTogether, sessionList } from '../sessions/chrome-sessions';
import type { Session } from '../sessions/session-list';
import { budgetSettings, budgetSettingsStore } from '../tab-budget/chrome-budget-settings';
import { ageThresholdStore } from '../tab-cleanup/chrome-age-threshold';
import { keepingAwake, readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import { unsentSites } from '../tab-groups/unsent-sites';
import type { LoggedRun } from './log/activity-log';
import { showAutopilotStarted } from './start/autopilot-notification';
import { isActive } from './autopilot-state';
import {
  activityLog,
  autopilotIntro,
  autopilotState,
  sleepSettings,
  stepSettings,
} from './chrome-autopilot-store';
import { describeLater } from './describe-run';
import { findGroupedAndSaved } from './groups/find-grouped-and-saved';
import { runFirstTime } from './start/first-run';
import {
  collapseSleepingGroups,
  groupOpenTabs,
  pickOpenTabsToGroup,
} from './groups/group-open-tabs';
import { loadRules } from './settings/load-rules';
import { pickTabsToSave, splitByGroup, splitByTask } from './groups/pick-groups';
import { JUST_USED_MS, pickTabsToPark } from './pick-tabs-to-park';
import { pickTabsToSleepInRun, type SleepRules } from './sleep/pick-tabs-to-sleep';
import {
  runAutopilot,
  settleCutOffRuns,
  type ActionResult,
  type AutopilotAction,
  type AutopilotRun,
} from './run-autopilot';
import { nameOfGroup, saveOpenGroup } from './groups/save-open-groups';
import { readSleepingUrls, sleepOpenTabs } from './sleep/sleep-open-tabs';
import { summarizeDueSessions } from './groups/summarize-saved-groups';
import { undoGroups, undoRun, undoSaves, type RunUndoCounts } from './log/undo-run';

/** The user's settings. Leaves out the check of `autopilotIntro`, which only turning on repairs. */
const readRules = () =>
  loadRules(budgetSettingsStore, ageThresholdStore, sleepSettings.load, stepSettings.load);

const groupAction: AutopilotAction = {
  kind: 'group',
  pick: pickOpenTabsToGroup,
  split: splitByTask,
  perform: async (tabIds) => groupOpenTabs(tabIds, await chromeRun.loadRules()),
};

const chromeRun: AutopilotRun = {
  log: activityLog,
  isAllowed: async () => isActive(await autopilotState.load(), Date.now()) && !(await isFocusing()),
  loadRules: async () => {
    // Fails if it is damaged. Without it, this could be a first run, which must only group.
    await autopilotIntro.load();
    return readRules();
  },
  readTabs: readTabsWithTasks,
  // Saving comes before grouping, so old tabs aren't grouped and closed before the user has seen the
  // group. Sleeping is last, as a tab about to close needs no sleep, and Chrome can change a tab's
  // id when it goes to sleep.
  actions: [
    {
      kind: 'save',
      pick: pickTabsToSave,
      split: splitByGroup,
      perform: async (tabIds, at) => saveOpenGroup(tabIds, await chromeRun.loadRules(), at),
    },
    groupAction,
    { kind: 'park', pick: pickTabsToPark, perform: park },
    { kind: 'sleep', pick: pickTabsToSleepInRun, perform: sleep },
  ],
};

/**
 * Does one run on the open tabs. While the user is focusing it does nothing, as `isAllowed` checks
 * for that. Asked inside the run, so the log says why if the check fails.
 */
export async function runOnOpenTabs(at: number): Promise<void> {
  if (await isFirstRun()) {
    await runFirstTime(at, {
      log: activityLog,
      isAllowed: chromeRun.isAllowed,
      group: () => runAutopilot(at, { ...chromeRun, actions: [groupAction] }),
      describeLater: async () => describeLater(await previewRun(at)),
      tell: showAutopilotStarted,
      finish: autopilotIntro.finishFirstRun,
    });
    return;
  }
  await runAutopilot(at, chromeRun);
  await tidyUpAfterRun();
}

/** False if it can't be read. The run itself fails then. */
async function isFirstRun(): Promise<boolean> {
  return autopilotIntro.load().then(
    ({ firstRun }) => firstRun === 'pending',
    () => false,
  );
}

/** Completes the log of runs that Chrome stopped half way. Not while a run is going. */
export async function settleLog(): Promise<void> {
  await settleCutOffRuns(activityLog, readParkedTabs, readSleepingUrls, async (at, pages) =>
    findGroupedAndSaved(at, pages, await readTabsWithTasks(), await sessionList.list()),
  );
}

/**
 * What a run would act on: the titles of tabs, and the names of groups. A step that is off is
 * missing. Grouping isn't in it, because tabs can still be sorted before then.
 */
export type RunPreview = {
  groups: boolean;
  toSave?: { name: string; titles: string[] }[];
  toPark?: string[];
  toSleep?: string[];
};

/** What a run at time `at` would do, if no tabs are used before then. Fails if a run would now. */
export async function previewRun(at: number): Promise<RunPreview> {
  const rules = await readRules();
  const tabs = await readTabsWithTasks();
  return {
    groups: rules.groupsTabs,
    ...(rules.saveAfterMs !== undefined && {
      toSave: splitByGroup(pickTabsToSave(tabs, rules, at)).map((groupTabs) => ({
        name: groupTabs[0] ? nameOfGroup(groupTabs[0]) : '',
        titles: titlesOf(groupTabs),
      })),
    }),
    ...(rules.parksTabs && { toPark: titlesOf(pickTabsToPark(tabs, rules, at)) }),
    ...(rules.sleepAfterMs !== undefined && {
      toSleep: titlesOf(pickTabsToSleepInRun(tabs, rules, at)),
    }),
  };
}

/** How undoing a whole run went. `parking` is about parked tabs, the rest about groups. */
export type UndoResult = {
  parking: RunUndoCounts;
  ungrouped: number;
  /** Grouped tabs that the user has since closed, moved or taken to another page. */
  ungroupedBefore: number;
  reopened: number;
  failedToReopen: number;
};

/**
 * Undoes one run, and puts the next run off: restores its tabs that are still parked, takes tabs out
 * of the groups it made, and opens the groups it saved. Their sessions stay saved.
 */
export async function undoLoggedRun(run: LoggedRun): Promise<UndoResult> {
  // First, so a run can't act on the tabs again right after they open.
  await autopilotState.postpone(Date.now());
  const readTabs = readTabsWithTasks;
  const groups = await undoGroups(run, {
    readTabs,
    ungroup: async (tabIds) => {
      await browser.tabs.ungroup(tabIds as [number, ...number[]]);
    },
  });
  await activityLog.markUndone(run.at, groups.undone);
  const saves = await undoSaves(run, { readTabs, reopen: reopenPagesTogether });
  await activityLog.markUndone(run.at, saves.undone);
  return {
    parking: await undoRun(run, readParkedTabs, restoreParkedTabs),
    ungrouped: groups.ungrouped,
    ungroupedBefore: groups.gone,
    reopened: saves.opened,
    failedToReopen: saves.failed,
  };
}

/** Only for looks and extras, so a failure isn't worth a problem in the log. */
async function tidyUpAfterRun(): Promise<void> {
  try {
    if (!(await chromeRun.isAllowed())) return;
    // Fails if a setting is damaged, so nothing more happens then.
    if ((await chromeRun.loadRules()).sleepAfterMs !== undefined) await collapseSleepingGroups();
    // Without an AI the sessions wait for their summary, so no try is used up.
    if (!(await findBackgroundAi())) return;
    await summarizeDueSessions(sessionList, summarizeSession, chromeRun.isAllowed);
  } catch (e: unknown) {
    console.error('Tidying up after a run failed:', e);
  }
}

/** Writes a summary. Fails if no AI is ready that may be used in the background. */
async function summarizeSession({ pages }: Session): Promise<TabsSummary | undefined> {
  const { protectedSites } = await budgetSettings.load();
  const settings = await findBackgroundAi();
  if (!settings) throw new Error('No AI is ready.');
  return summarizeTabs({
    tabs: pages.map(({ url, title }, id) => ({ id, url, title, pinned: false, audible: false })),
    ai: keepingAwake<Ai>(createAi(settings)),
    unsentSites: unsentSites(settings, protectedSites),
  });
}

/** The AI that is ready and may be used while the user isn't looking, if there is one. */
async function findBackgroundAi(): Promise<ModelSettings | undefined> {
  const { toUse } = await findReadyAi(await providerChoice.load(), getProviderStatus);
  return toUse && (await backgroundConsent.isGiven(toUse)) ? toUse : undefined;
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
    done: [
      ...entries.map(({ url, title }) => ({ url, title })),
      ...missing.map((url) => ({ url, title: url })),
    ],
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
