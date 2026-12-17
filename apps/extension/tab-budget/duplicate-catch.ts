import { checkTabs } from '@tab-organiser/suggestions';
import type { BudgetSettings } from './budget-settings';
import { isWebPage, type OpenTab } from '../open-tabs/open-tab';
import type { SavedValue } from '../saved-values/saved-value';

/** A page can redirect to its real address just after it loads, so keep watching this long. */
const REDIRECT_MS = 10_000;
const QUIET_AFTER_DISMISSING_MS = 24 * 60 * 60_000;

/** A new tab that hasn't settled on a page. `firstPageAt` is unset while it is blank. */
type WatchedTab = { tabId: number; firstPageAt?: number };
type OfferedPage = { tabId: number; url: string };
type DismissedPage = { url: string; until: number };

/** Notices when a new tab opens a page that another tab already has. Never acts by itself. */
export type DuplicateCatch = {
  /** Call for each tab the user opens. Its address may not be known yet. */
  opened(tab: { id: number; incognito: boolean }): Promise<void>;
  /** Call when a tab finishes loading. Says whether to offer the tab that already has the page. */
  loaded(tabId: number, tabs: OpenTab[], settings: BudgetSettings, now: number): Promise<boolean>;
  /** Call when Chrome gives a tab a new id, as it can when the tab goes to sleep. */
  replaced(oldId: number, newId: number): Promise<void>;
  /** Says whether the offer was about this tab, so is now pointless. */
  closed(tabId: number): Promise<boolean>;
  /** The tab to switch to, if it still has the page. */
  accept(tabs: OpenTab[], settings: BudgetSettings, now: number): Promise<OpenTab | undefined>;
  dismiss(now: number): Promise<void>;
};

/**
 * Creates the duplicate catch. The saved values hold page addresses and tab ids, so use a store
 * that stays in memory and is cleared when the browser closes.
 */
export function createDuplicateCatch(saved: {
  watched: SavedValue;
  offered: SavedValue;
  dismissed: SavedValue;
}): DuplicateCatch {
  const loadWatched = async () => readList(await saved.watched.get(), isWatchedTab);

  async function stopWatching(tabId: number): Promise<void> {
    const watched = await loadWatched();
    const others = watched.filter((each) => each.tabId !== tabId);
    if (others.length < watched.length) await saved.watched.set(others);
  }

  async function loadOffer(): Promise<OfferedPage | undefined> {
    const offer = await saved.offered.get();
    return isOfferedPage(offer) ? offer : undefined;
  }

  return {
    async opened({ id, incognito }) {
      if (!incognito) await saved.watched.set([...(await loadWatched()), { tabId: id }]);
    },

    async loaded(tabId, tabs, settings, now) {
      const watched = (await loadWatched()).find((each) => each.tabId === tabId);
      const tab = tabs.find((each) => each.id === tabId);
      if (!watched || !tab || !isWebPage(tab.url)) return false;

      const { firstPageAt = now } = watched;
      await stopWatching(tabId);
      if (now - firstPageAt > REDIRECT_MS) return false;

      const copy = findOpenCopy(tab, tabs, settings, now);
      if (!copy) {
        await saved.watched.set([...(await loadWatched()), { tabId, firstPageAt }]);
        return false;
      }
      const dismissed = readList(await saved.dismissed.get(), isDismissedPage);
      const isDismissed = dismissed.some(({ url, until }) => url === tab.url && now < until);
      const isInView = copy.active && copy.windowId === tab.windowId;
      if (!settings.nudges || isDismissed || isInView) return false;

      await saved.offered.set({ tabId, url: tab.url });
      return true;
    },

    async replaced(oldId, newId) {
      const watched = await loadWatched();
      if (watched.some(({ tabId }) => tabId === oldId)) {
        await saved.watched.set(
          watched.map((each) => (each.tabId === oldId ? { ...each, tabId: newId } : each)),
        );
      }
      const offer = await loadOffer();
      if (offer?.tabId === oldId) await saved.offered.set({ ...offer, tabId: newId });
    },

    async closed(tabId) {
      await stopWatching(tabId);
      if ((await loadOffer())?.tabId !== tabId) return false;
      await saved.offered.set(null);
      return true;
    },

    async accept(tabs, settings, now) {
      const offer = await loadOffer();
      await saved.offered.set(null);
      const tab = tabs.find((each) => each.id === offer?.tabId);
      if (!offer || !tab) return undefined;
      // The new tab may have moved on since, but the offer was about the page it opened.
      return findOpenCopy({ ...tab, url: offer.url }, tabs, settings, now);
    },

    async dismiss(now) {
      const offer = await loadOffer();
      await saved.offered.set(null);
      if (!offer) return;
      const dismissed = readList(await saved.dismissed.get(), isDismissedPage);
      const current = dismissed.filter(({ until }) => now < until);
      const until = now + QUIET_AFTER_DISMISSING_MS;
      await saved.dismissed.set([...current, { url: offer.url, until }]);
    },
  };
}

/** Finds the best other tab with the same page: a protected one, then the most recently used. */
function findOpenCopy(
  tab: OpenTab,
  tabs: OpenTab[],
  { protectedSites }: BudgetSettings,
  now: number,
): OpenTab | undefined {
  const others = tabs.filter((each) => each.id !== tab.id && !each.incognito);
  const findSet = (among: OpenTab[]) =>
    checkTabs({ tabs: among, now, protectedSites }).duplicates.find(({ url }) => url === tab.url);

  const otherIds = findSet([...others, tab])?.tabIds.filter((id) => id !== tab.id) ?? [];
  // The new tab is the most recently used, so leave it out when picking between several copies.
  const bestId = otherIds.length > 1 ? findSet(others)?.keepId : otherIds[0];
  return others.find((each) => each.id === bestId);
}

function readList<T>(stored: unknown, isItem: (value: unknown) => value is T): T[] {
  return Array.isArray(stored) ? (stored as unknown[]).filter(isItem) : [];
}

function isWatchedTab(value: unknown): value is WatchedTab {
  if (typeof value !== 'object' || value === null || !('tabId' in value)) return false;
  const { tabId, firstPageAt }: { tabId: unknown; firstPageAt?: unknown } = value;
  return (
    typeof tabId === 'number' && (firstPageAt === undefined || typeof firstPageAt === 'number')
  );
}

function isOfferedPage(value: unknown): value is OfferedPage {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'tabId' in value &&
    typeof value.tabId === 'number' &&
    'url' in value &&
    typeof value.url === 'string'
  );
}

function isDismissedPage(value: unknown): value is DismissedPage {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'url' in value &&
    typeof value.url === 'string' &&
    'until' in value &&
    typeof value.until === 'number'
  );
}
