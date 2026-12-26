import type { Session, SessionPage } from './session-list';

/** The Chrome calls that reopening needs, so tests can pass a fake. */
export type ReopenApi = {
  /** Opens an empty normal window and returns its id. */
  openWindow(): Promise<number>;
  /** Opens a page in the background and returns the tab's id. No window means the current one. */
  openTab(url: string, windowId: number | undefined): Promise<number>;
  /** Groups tabs that are all in this window. */
  group(tabIds: number[], windowId: number, group: { title: string; color: string }): Promise<void>;
};

/** How a reopen went. */
export type ReopenCounts = { opened: number; failed: number };

/**
 * Opens a whole session, each saved window in a new window with its pages in order and their
 * groups, or only `url`, in the window the user is in. The session stays saved either way.
 */
export async function reopenSession(
  session: Session,
  url: string | undefined,
  api: ReopenApi,
): Promise<ReopenCounts> {
  const counts: ReopenCounts = { opened: 0, failed: 0 };
  if (url !== undefined) {
    if (!session.pages.some((page) => page.url === url)) return counts;
    await api.openTab(url, undefined).then(
      () => (counts.opened += 1),
      () => (counts.failed += 1),
    );
    return counts;
  }

  for (const pages of byWindow(session.pages)) {
    const windowId = await api.openWindow();
    const groups = new Map<
      string,
      { group: NonNullable<SessionPage['group']>; tabIds: number[] }
    >();
    for (const page of pages) {
      try {
        const tabId = await api.openTab(page.url, windowId);
        counts.opened += 1;
        if (!page.group) continue;
        const key = JSON.stringify(page.group);
        const entry = groups.get(key) ?? { group: page.group, tabIds: [] };
        groups.set(key, { ...entry, tabIds: [...entry.tabIds, tabId] });
      } catch {
        counts.failed += 1;
      }
    }
    // A group that can't be made leaves its pages open, which is what matters.
    for (const { group, tabIds } of groups.values())
      await api.group(tabIds, windowId, group).catch(() => undefined);
  }
  return counts;
}

/**
 * Opens pages in the background of one window as one tab group, and returns those that opened. No
 * window means a new one.
 */
export async function reopenTogether(
  pages: readonly Pick<SessionPage, 'url'>[],
  group: { title: string; color: string },
  windowId: number | undefined,
  api: ReopenApi,
): Promise<string[]> {
  if (pages.length === 0) return [];
  const target = windowId ?? (await api.openWindow());
  const opened: { url: string; tabId: number }[] = [];
  for (const { url } of pages) {
    const tabId = await api.openTab(url, target).catch(() => undefined);
    if (tabId !== undefined) opened.push({ url, tabId });
  }
  if (opened.length > 0) {
    const tabIds = opened.map(({ tabId }) => tabId);
    // The pages are open either way, which is what matters.
    await api.group(tabIds, target, group).catch(() => undefined);
  }
  return opened.map(({ url }) => url);
}

/** The pages of each saved window in tab order. Pages without a place share the last window. */
function byWindow(pages: readonly SessionPage[]): SessionPage[][] {
  const windows = new Map<number, SessionPage[]>();
  for (const page of pages) {
    const window = page.place?.window ?? Number.MAX_SAFE_INTEGER;
    windows.set(window, [...(windows.get(window) ?? []), page]);
  }
  return [...windows]
    .toSorted(([a], [b]) => a - b)
    .map(([, each]) =>
      each.toSorted((a, b) => (a.place?.index ?? Infinity) - (b.place?.index ?? Infinity)),
    );
}
