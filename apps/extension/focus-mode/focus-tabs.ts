import { autopilotState } from '../autopilot/chrome-autopilot-store';
import { parkList } from '../park-list/chrome-park-list';
import {
  parkOpenTabs,
  readOpenPages,
  readParkedTabs,
  restoreParkedTabs,
} from '../park-list/park-open-tabs';
import type { ParkResult } from '../park-list/park-tabs';
import type { RestoreCounts } from '../park-list/restore-tabs';
import { overBudgetNudge } from '../tab-budget/chrome-over-budget-nudge';
import { endFocus } from './end-focus';
import { releaseFocusSet } from './focus-sets';

/** Parks these tabs as one set. Each is checked again first, and the tabs in view stay open. */
export function startFocus(name: string, tabIds: readonly number[]): Promise<ParkResult> {
  const now = Date.now();
  return parkOpenTabs(tabIds, { keepActive: true, now, focus: { name, startedAt: now } });
}

/** Ends a focus by opening its tabs again, in the background of the window the user is in. */
export function bringBackFocusSet(startedAt: number): Promise<RestoreCounts> {
  return endFocus(startedAt, parkList, {
    readOpenPages,
    async holdOff() {
      const now = Date.now();
      await Promise.all([autopilotState.postpone(now), overBudgetNudge.stayQuiet(now)]);
    },
    restore: restoreParkedTabs,
  });
}

/** Ends a focus without opening its tabs. They stay on the parked list, and can expire again. */
export function leaveFocusSetParked(startedAt: number): Promise<void> {
  return parkList.change((tabs) => releaseFocusSet(tabs, startedAt, Date.now()));
}

/** Whether a focus is on. Autopilot and the over-budget nudge wait while it is. */
export async function isFocusing(): Promise<boolean> {
  return (await readParkedTabs()).some(({ focus }) => focus !== undefined);
}
