import { checkTabs, type TabCheck } from '@tab-organiser/suggestions';
import type { BudgetSettings } from './budget-settings';
import { isWebPage, type OpenTab } from './open-tab';
import type { SavedValue } from './saved-value';

const HOUR_MS = 60 * 60_000;
const QUIET_AFTER_SHOWING_MS = 4 * HOUR_MS;
const QUIET_AFTER_DISMISSING_MS = 24 * HOUR_MS;

/** What to offer: how far over budget the user is, and the tabs that could be parked. */
export type ParkOffer = { over: number; parkIds: number[] };

/** Decides when to mention the budget, and which tabs a click on "Park" may park. */
export type OverBudgetNudge = {
  /** Call when a tab is opened. Gives the offer to show, if it is time for one. */
  offer(tabs: OpenTab[], settings: BudgetSettings, now: number): Promise<ParkOffer | undefined>;
  /** The offered tabs that are still right to park. Empty if there is no offer. */
  accept(tabs: OpenTab[], settings: BudgetSettings, now: number): Promise<number[]>;
  dismiss(now: number): Promise<void>;
};

/** Creates the nudge. `quietUntil` should survive a restart. `offeredIds` must not, as tab ids don't. */
export function createOverBudgetNudge({
  quietUntil,
  offeredIds,
}: {
  quietUntil: SavedValue;
  offeredIds: SavedValue;
}): OverBudgetNudge {
  return {
    async offer(tabs, settings, now) {
      if (!settings.nudges || isQuiet(await quietUntil.get(), now)) return undefined;
      const { tabs: use, parkFirstIds } = checkOpenTabs(tabs, settings, now);
      if (parkFirstIds.length === 0) return undefined;
      await quietUntil.set(now + QUIET_AFTER_SHOWING_MS);
      await offeredIds.set(parkFirstIds);
      return { over: use.over, parkIds: parkFirstIds };
    },

    async accept(tabs, settings, now) {
      const offered: unknown = await offeredIds.get();
      await offeredIds.set([]);
      if (!Array.isArray(offered)) return [];
      // Checked again, as a tab may have been closed, pinned or looked at since the offer.
      return checkOpenTabs(tabs, settings, now).parkFirstIds.filter((id) => offered.includes(id));
    },

    async dismiss(now) {
      await offeredIds.set([]);
      await quietUntil.set(now + QUIET_AFTER_DISMISSING_MS);
    },
  };
}

function checkOpenTabs(tabs: OpenTab[], settings: BudgetSettings, now: number): TabCheck {
  return checkTabs({
    tabs,
    now,
    budget: { maxTabs: settings.maxTabs },
    protectedSites: settings.protectedSites,
    // Parking saves the address, so leave out private tabs and tabs without a page to save.
    skipTabIds: tabs
      .filter((tab) => tab.active || tab.incognito || !isWebPage(tab.url))
      .map((tab) => tab.id),
  });
}

/** A time further away than any quiet spell is damaged, or the clock has changed. Ignore it. */
function isQuiet(quietUntil: unknown, now: number): boolean {
  return (
    typeof quietUntil === 'number' &&
    now < quietUntil &&
    quietUntil - now <= QUIET_AFTER_DISMISSING_MS
  );
}
