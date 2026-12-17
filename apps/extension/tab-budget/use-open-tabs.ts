import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { readOpenTabs } from './read-open-tabs';

/** Several tabs often change at once, such as when a window opens. */
const REFRESH_PAUSE_MS = 300;
const MINUTE_MS = 60_000;

/** The open tabs as Chrome has them, and when they were read. */
export type OpenTabsView = { tabs: Browser.tabs.Tab[]; now: number };

/**
 * Reads the open tabs, and again when they change while the page is in view. Leaves out this
 * extension's own pages. `lastAccessed` is when the user was last on the tab.
 */
export function useOpenTabs(showError: ShowError): OpenTabsView & { loadTabs(): void } {
  const [view, setView] = useState<OpenTabsView>(() => ({ tabs: [], now: Date.now() }));

  const loadTabs = useCallback(() => {
    readChromeTabs()
      .then((tabs) => setView({ tabs, now: Date.now() }))
      .catch((e: unknown) => showError(`Could not read tabs: ${errorMessage(e)}`));
  }, [showError]);

  useEffect(() => {
    loadTabs();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Not started again by each change, because a page that keeps changing its title would hold it up.
    const refreshSoon = () => {
      if (document.hidden) return;
      timer ??= setTimeout(() => {
        timer = undefined;
        loadTabs();
      }, REFRESH_PAUSE_MS);
    };
    const { onCreated, onRemoved, onUpdated, onActivated, onAttached, onReplaced } = browser.tabs;
    const events = [onCreated, onRemoved, onUpdated, onActivated, onAttached, onReplaced];
    for (const event of events) event.addListener(refreshSoon);
    document.addEventListener('visibilitychange', refreshSoon);
    // Keeps the ages right.
    const everyMinute = setInterval(refreshSoon, MINUTE_MS);
    return () => {
      for (const event of events) event.removeListener(refreshSoon);
      document.removeEventListener('visibilitychange', refreshSoon);
      clearInterval(everyMinute);
      clearTimeout(timer);
    };
  }, [loadTabs]);

  return { ...view, loadTabs };
}

/** Reads the same tabs as `readOpenTabs`, with everything Chrome knows about them. */
export async function readChromeTabs(): Promise<Browser.tabs.Tab[]> {
  const [chromeTabs, openTabs] = await Promise.all([browser.tabs.query({}), readOpenTabs()]);
  const lastUses = new Map(openTabs.map(({ id, lastAccessed }) => [id, lastAccessed]));
  return chromeTabs.flatMap((tab) =>
    tab.id !== undefined && lastUses.has(tab.id)
      ? { ...tab, lastAccessed: lastUses.get(tab.id) ?? tab.lastAccessed }
      : [],
  );
}
