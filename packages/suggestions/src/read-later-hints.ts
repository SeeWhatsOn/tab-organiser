import { pickKeeper } from './duplicate-tabs';
import { asId, isFilledText, isRecord, readReplyList } from './model-reply';
import { identifyPage } from './same-page';
import type { TabSnapshot } from './tab-snapshot';

/** A tab that looks worth saving to read later, and why. */
export interface ReadLaterHint {
  tabId: number;
  title: string;
  url: string;
  reason: string;
}

const SCHEMA = '{"readLater":[{"tabId":1,"reason":"string"}]}';

/**
 * The web pages worth asking about. Copies that differ only in tracking or the place on the page
 * count once. Protected tabs are left out, as the user keeps them open.
 */
export function findReadable(tabs: TabSnapshot[], protectedIds: Set<number>): TabSnapshot[] {
  const byPage = Map.groupBy(
    tabs.filter((tab) => !protectedIds.has(tab.id)),
    (tab) => {
      const page = identifyPage(tab);
      return page && JSON.stringify([page.key, ...page.unclearParams]);
    },
  );
  byPage.delete(undefined);
  return [...byPage.values()].map((copies) => pickKeeper(copies, protectedIds));
}

/** Asks which tabs are something to read, rather than a tool or a home page. */
export function buildReadLaterPrompt(tabs: TabSnapshot[]): string {
  return [
    'Pick the browser tabs that are worth saving to read later. Reply with JSON only.',
    `Shape: ${SCHEMA}`,
    'Pick articles, essays, guides, research papers and long posts about one subject.',
    'Leave out home pages, inboxes, search results, shops, dashboards, apps, code and videos.',
    'Use only the tab ids listed below. In the reason, say in a few words what the page is.',
    '',
    'id\ttitle\turl',
    ...tabs.map((tab) => `${tab.id}\t${tab.title}\t${tab.url}`),
  ].join('\n');
}

/** Reads the model's picks, leaving out unknown tabs, repeats and picks without a reason. */
export function parseReadLaterHints(text: string, tabs: TabSnapshot[]): ReadLaterHint[] {
  const unused = new Map(tabs.map((tab) => [tab.id, tab]));
  return readReplyList(text, 'readLater').flatMap((value) => {
    if (!isRecord(value) || !isFilledText(value.reason)) return [];
    const tab = unused.get(asId(value.tabId) ?? -1);
    if (!tab) return [];
    unused.delete(tab.id);
    return [{ tabId: tab.id, title: tab.title, url: tab.url, reason: value.reason }];
  });
}
