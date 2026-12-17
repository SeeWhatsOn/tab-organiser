import type { ParkedTab } from '../park-list/park-list';
import { errorMessage } from '../read-later/error-message';
import type { OpenTab } from '../tab-budget/open-tab';
import type { ActionKind, ActivityLog, LoggedPage } from './activity-log';
import type { AutopilotRules } from './pick-tabs-to-park';

/** Small enough that a pause stops a big run almost at once. */
const BATCH_SIZE = 10;

/** The pages an action was done to, and anything to warn about. */
export type ActionResult = { done: Pick<LoggedPage, 'url' | 'title'>[]; problem?: string };

/** Something Autopilot does to tabs. The user must be able to get the tab back as it was. */
export type AutopilotAction = {
  kind: ActionKind;
  pick(tabs: OpenTab[], rules: AutopilotRules, now: number): OpenTab[];
  /** Acts on the tabs, checking each again first. */
  perform(tabIds: number[], at: number): Promise<ActionResult>;
};

/** What a run needs, so tests can pass fakes. */
export type AutopilotRun = {
  log: ActivityLog;
  /** Whether Autopilot is still on and not paused. Asked again before each batch. */
  isAllowed(): Promise<boolean>;
  /** Must fail if any setting can't be read. Then nothing is done. */
  loadRules(): Promise<AutopilotRules>;
  readTabs(): Promise<OpenTab[]>;
  /** Done in this order. */
  actions: AutopilotAction[];
};

/** Does one run. If something fails it stops, and logs why. Fails only if the log can't be saved. */
export async function runAutopilot(at: number, run: AutopilotRun): Promise<void> {
  try {
    const rules = await run.loadRules();
    for (const action of run.actions) {
      const picked = action.pick(await run.readTabs(), rules, at);
      for (let start = 0; start < picked.length; start += BATCH_SIZE) {
        const isStopped = !(await runBatch(
          at,
          run,
          action,
          picked.slice(start, start + BATCH_SIZE),
        ));
        if (isStopped) return;
      }
    }
  } catch (e: unknown) {
    await run.log.addProblem(at, errorMessage(e));
  }
}

/** Resolves to whether the run may go on. */
async function runBatch(
  at: number,
  { log, isAllowed }: AutopilotRun,
  action: AutopilotAction,
  tabs: OpenTab[],
): Promise<boolean> {
  const { kind } = action;
  await log.plan(
    at,
    tabs.map(({ url, title }) => ({ action: kind, url, title })),
  );
  // Asked last, as the user can pause while the run is busy.
  if (!(await isAllowed())) {
    await log.settle(at, []);
    return false;
  }
  const { done, problem } = await action.perform(
    tabs.map(({ id }) => id),
    at,
  );
  await log.settle(
    at,
    done.map((page) => ({ ...page, action: kind })),
  );
  if (problem) await log.addProblem(at, problem);
  return true;
}

/** Logs what runs did before Chrome stopped them, going by the park list and what is asleep. */
export async function settleCutOffRuns(
  log: ActivityLog,
  readParkedTabs: () => Promise<ParkedTab[]>,
  readSleepingUrls: () => Promise<string[]>,
): Promise<void> {
  const unfinished = await log.unfinished();
  if (unfinished.length === 0) return;
  const parked = await readParkedTabs();
  const sleepingUrls = new Set(await readSleepingUrls());
  for (const { at, pages } of unfinished) {
    const parkedThen = parked
      .filter(({ parkedAt }) => parkedAt === at)
      .map(({ url, title }): LoggedPage => ({ action: 'park', url, title }));
    const slept = pages.filter(({ action, url }) => action === 'sleep' && sleepingUrls.has(url));
    await log.settle(at, [...parkedThen, ...slept]);
  }
}
