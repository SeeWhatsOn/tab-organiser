import { chromeSavedValue, chromeSharedValue } from '../saved-values/chrome-saved-value';
import { createLastInView } from './last-in-view';
import { createLastUseBeforeRestart } from './last-use-before-restart';
import { leaveOutOwnPages, type OpenTab } from './open-tab';

/** `tabs.SPLIT_VIEW_ID_NONE`, which is missing before Chrome 140. */
const NO_SPLIT_VIEW = -1;

const lastInView = createLastInView(chromeSharedValue('session', 'lastInView'));
const beforeRestart = createLastUseBeforeRestart(
  chromeSavedValue('local', 'lastUses'),
  chromeSharedValue('session', 'lastUsesAtStart'),
);

/**
 * Reads the open tabs in every window, without this extension's own pages. `lastAccessed` is when the
 * user was last on the tab, even if that was before Chrome restarted.
 */
export async function readOpenTabs(): Promise<OpenTab[]> {
  return leaveOutOwnPages(await readWithLastUse(), browser.runtime.getURL('/'));
}

async function readWithLastUse(): Promise<OpenTab[]> {
  const tabs = (await browser.tabs.query({})).flatMap(toOpenTab);
  return lastInView.apply(await beforeRestart.apply(tabs), Date.now());
}

/** Saves which tabs are in view, so `readOpenTabs` knows when the user leaves them. */
export async function noteTabsInView(): Promise<void> {
  await lastInView.note((await browser.tabs.query({})).flatMap(toOpenTab), Date.now());
  await beforeRestart.save(await readWithLastUse(), Date.now());
}

/** Call when the browser starts, so restored tabs keep the time they were last used. */
export function noteBrowserStarted(): Promise<void> {
  return beforeRestart.started(Date.now());
}

/** Keeps the times right when Chrome gives an open tab a new id. */
export function followTabInView(oldId: number, newId: number): Promise<void> {
  return lastInView.replaceTabId(oldId, newId);
}

/** Turns a Chrome tab into plain data. Empty if it has no id, as in a devtools window. */
export function toOpenTab(tab: Browser.tabs.Tab): OpenTab[] {
  if (tab.id === undefined) return [];
  const { id, url = '', title = '', lastAccessed, pinned, audible = false, windowId } = tab;
  const { active, incognito, discarded, autoDiscardable } = tab;
  const isInSplitView = tab.splitViewId !== undefined && tab.splitViewId !== NO_SPLIT_VIEW;
  return [
    {
      id,
      url,
      title,
      lastAccessed,
      pinned,
      audible,
      windowId,
      active,
      incognito,
      discarded,
      isLoading: tab.status === 'loading',
      autoDiscardable,
      ...(isInSplitView && { splitViewId: tab.splitViewId }),
    },
  ];
}
