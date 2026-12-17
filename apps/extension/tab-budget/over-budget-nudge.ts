import { checkTabs, type TabCheck } from '@tab-organiser/suggestions';
import type { BudgetSettings } from './budget-settings';
import { isWebPage, tabsInView, type OpenTab } from '../open-tabs/open-tab';
import type { SavedValue } from '../saved-values/saved-value';

const HOUR_MS = 60 * 60_000;
const QUIET_AFTER_SHOWING_MS = 4 * HOUR_MS;
const QUIET_AFTER_DISMISSING_MS = 24 * HOUR_MS;

/** What to offer: how many tabs and topics are over budget, and the tabs that could be parked. */
export type ParkOffer = { over: number; topicsOver: number; parkIds: number[] };

/** The tabs to park after a click, and how many the nudge offered. There may be fewer now. */
export type AcceptedOffer = { offered: number; parkIds: number[] };

/** Decides when to mention the budget, and which tabs a click on "Park" may park. */
export type OverBudgetNudge = {
  /** Call when a tab is opened. Gives the offer to show, if it is time for one. */
  offer(tabs: OpenTab[], settings: BudgetSettings, now: number): Promise<ParkOffer | undefined>;
  /** Picks the oldest tabs again, at most as many as were offered. Undefined without an offer. */
  accept(
    tabs: OpenTab[],
    settings: BudgetSettings,
    now: number,
  ): Promise<AcceptedOffer | undefined>;
  dismiss(now: number): Promise<void>;
  /** Call before the user brings many tabs back at once, so they aren't asked to park them again. */
  stayQuiet(now: number): Promise<void>;
};

/** Creates the nudge. `quietUntil` should survive a restart, but an offer shouldn't. */
export function createOverBudgetNudge({
  quietUntil,
  offeredCount,
}: {
  quietUntil: SavedValue;
  offeredCount: SavedValue;
}): OverBudgetNudge {
  return {
    async offer(tabs, settings, now) {
      if (!settings.nudges || isQuiet(await quietUntil.get(), now)) return undefined;
      const { tabs: use, topics, parkFirstIds } = checkOpenTabs(tabs, settings, now);
      if (parkFirstIds.length === 0) return undefined;
      await quietUntil.set(now + QUIET_AFTER_SHOWING_MS);
      await offeredCount.set(parkFirstIds.length);
      return { over: use.over, topicsOver: topics.over, parkIds: parkFirstIds };
    },

    async accept(tabs, settings, now) {
      const offered = await offeredCount.get();
      await offeredCount.set(0);
      if (typeof offered !== 'number' || offered < 1) return undefined;
      const { parkFirstIds } = checkOpenTabs(tabs, settings, now);
      return { offered, parkIds: parkFirstIds.slice(0, offered) };
    },

    async dismiss(now) {
      await offeredCount.set(0);
      await quietUntil.set(now + QUIET_AFTER_DISMISSING_MS);
    },

    async stayQuiet(now) {
      const end = now + QUIET_AFTER_SHOWING_MS;
      if (!isQuiet(await quietUntil.get(), end)) await quietUntil.set(end);
    },
  };
}

function checkOpenTabs(tabs: OpenTab[], settings: BudgetSettings, now: number): TabCheck {
  const inView = tabsInView(tabs);
  return checkTabs({
    tabs,
    now,
    budget: settings,
    protectedSites: settings.protectedSites,
    // Parking saves the address, so leave out private tabs and tabs without a page to save.
    skipTabIds: tabs
      .filter((tab) => inView.has(tab.id) || tab.incognito || !isWebPage(tab.url))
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
