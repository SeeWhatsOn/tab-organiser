import { autopilotState } from '../autopilot/chrome-autopilot-store';
import { openSavedPages, readOpenPages, readParkedTabs } from '../park-list/park-open-tabs';
import { saveOpenTabsAsSession, sessionList } from '../sessions/chrome-sessions';
import type { ReopenCounts } from '../sessions/reopen-session';
import type { SaveResult } from '../sessions/save-session';
import { overBudgetNudge } from '../tab-budget/chrome-over-budget-nudge';
import { endFocus } from './end-focus';
import { endFocusIn } from './focus-sets';

/**
 * Saves these tabs as a session that is a focus, and closes them. Each is checked again first, and
 * the tabs in view stay open.
 */
export function startFocus(name: string, tabIds: readonly number[]): Promise<SaveResult> {
  const now = Date.now();
  return saveOpenTabsAsSession(tabIds, name, { keepActive: true, focus: { startedAt: now } });
}

/** Ends a focus by opening its pages again, in the background of the window the user is in. */
export function bringBackFocusSet(sessionId: string): Promise<ReopenCounts> {
  return endFocus(sessionId, sessionList, {
    readOpenPages,
    async holdOff() {
      const now = Date.now();
      await Promise.all([autopilotState.postpone(now), overBudgetNudge.stayQuiet(now)]);
    },
    open: openSavedPages,
  });
}

/** Ends a focus without opening its pages. They stay saved in its session. */
export function leaveFocusSetSaved(sessionId: string): Promise<void> {
  return sessionList.change((sessions) => endFocusIn(sessions, sessionId));
}

/**
 * Whether a focus is on. Autopilot and the over-budget nudge wait while it is. A focus still on
 * the parked list, from before sessions, counts too, until it has moved.
 */
export async function isFocusing(): Promise<boolean> {
  const [sessions, parked] = await Promise.all([sessionList.list(), readParkedTabs()]);
  return sessions.some(({ focus }) => focus) || parked.some(({ focus }) => focus !== undefined);
}
