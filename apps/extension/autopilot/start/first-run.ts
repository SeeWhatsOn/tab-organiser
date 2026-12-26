import { errorMessage } from '../../messages/error-message';
import type { ActivityLog } from '../log/activity-log';

/** What the first run needs, so tests can pass fakes. */
export type FirstRun = {
  log: ActivityLog;
  isAllowed(): Promise<boolean>;
  /** Does a run that only groups tabs. */
  group(): Promise<void>;
  /** What a full run would do to the tabs as they are, in words. */
  describeLater(): Promise<string>;
  /** Tells the user what happens next, and that unsent text can be lost. */
  tell(): Promise<void>;
  finish(): Promise<void>;
};

/**
 * Does the first run, which only groups. Until the user has been told what comes next, the next run
 * is a first run too, so no tab sleeps or closes before that.
 */
export async function runFirstTime(at: number, first: FirstRun): Promise<void> {
  await first.group();
  try {
    if (!(await first.isAllowed())) return;
    await first.log.addNote(at, `The first run only groups tabs. ${await first.describeLater()}`);
    await first.tell();
    await first.finish();
  } catch (e: unknown) {
    await first.log.addProblem(at, errorMessage(e));
  }
}
