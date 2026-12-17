import { findNormalWindow } from '../open-tabs/normal-window';
import { chromeParkingApi, countParkedTabs } from '../park-list/park-open-tabs';
import { chromeSharedValue } from '../saved-values/chrome-saved-value';
import { reopenSession, type ReopenApi, type ReopenCounts } from './reopen-session';
import { saveSession, type SaveResult } from './save-session';
import { createSessionList } from './session-list';

/** The key in `chrome.storage.local`, for noticing changes. */
export const SESSIONS_KEY = 'sessions';

/** The saved sessions. Works in every page and the service worker. */
export const sessionList = createSessionList(chromeSharedValue('local', SESSIONS_KEY), () =>
  crypto.randomUUID(),
);

/** Saves open tabs as a session and closes them, with the same checks as parking. */
export async function saveOpenTabsAsSession(
  tabIds: readonly number[],
  name: string,
): Promise<SaveResult> {
  const result = await saveSession(tabIds, name, sessionList, chromeParkingApi, Date.now());
  // Counted as parked in the weekly recap, like any other tabs set aside.
  await countParkedTabs();
  return result;
}

/** Opens a whole session, or one page of it with `url`. The session stays saved. */
export async function reopenSavedSession(id: string, url?: string): Promise<ReopenCounts> {
  const session = (await sessionList.list()).find((each) => each.id === id);
  if (!session) return { opened: 0, failed: 0 };
  return reopenSession(session, url, chromeReopenApi);
}

/** Calls back when sessions change, from any page or the service worker. Returns a way to stop. */
export function onSessionsChange(callback: () => void): () => void {
  function listener(changes: Record<string, unknown>, area: string) {
    if (area === 'local' && SESSIONS_KEY in changes) callback();
  }
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

function idOf(window: Browser.windows.Window | undefined): number {
  const id = window?.tabs?.[0]?.id;
  if (id === undefined) throw new Error('Chrome did not open the page.');
  return id;
}

/** New windows start with an empty tab, which goes once a page is open in them. */
const emptyTabs = new Map<number, number>();

const chromeReopenApi: ReopenApi = {
  async openWindow() {
    const window = await browser.windows.create({ incognito: false, focused: false });
    if (window?.id === undefined) throw new Error('Chrome did not open a window.');
    const emptyTab = window.tabs?.[0]?.id;
    if (emptyTab !== undefined) emptyTabs.set(window.id, emptyTab);
    return window.id;
  },
  async openTab(url, windowId) {
    // Never the popup's own window, which can be incognito.
    const target = windowId ?? (await findNormalWindow());
    if (target === undefined) return idOf(await browser.windows.create({ url, focused: false }));
    const tab = await browser.tabs.create({ url, active: false, windowId: target });
    const emptyTab = emptyTabs.get(target);
    if (emptyTab !== undefined) {
      emptyTabs.delete(target);
      await browser.tabs.remove(emptyTab).catch(() => undefined);
    }
    if (tab.id === undefined) throw new Error('Chrome did not open the page.');
    return tab.id;
  },
  async group(tabIds, { title, color }) {
    const groupId = await browser.tabs.group({ tabIds: tabIds as [number, ...number[]] });
    await browser.tabGroups.update(groupId, {
      title,
      color: color as Browser.tabGroups.Color,
    });
  },
};
