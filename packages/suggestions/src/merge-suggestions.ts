import { isProtected, pickKeeper } from './close-suggestions';
import { asId, isFilledText, isRecord, readReplyList } from './model-reply';
import { samePageKey } from './same-page';
import type { TabSnapshot } from './tab-snapshot';

/** A tab in a merge. The URL is kept to check the tab hasn't moved on before closing it. */
export interface MergeTab {
  tabId: number;
  title: string;
  url: string;
}

/** Near-duplicate tabs: the one to keep, the others to close, and why. */
export interface MergeSuggestion {
  keep: MergeTab;
  close: MergeTab[];
  reason: string;
}

/** Tabs the model says show the same page. */
export interface SamePageAnswer {
  tabIds: number[];
  reason: string;
}

const SCHEMA = '{"merges":[{"tabIds":[1,2],"reason":"string"}]}';

/**
 * Finds sets of tabs that could be one page behind different URLs. Each URL appears once, as the
 * copy that the exact-duplicate rule would keep.
 */
export function findMergeCandidates(tabs: TabSnapshot[]): TabSnapshot[][] {
  return [...groupBy(tabs, samePageKey).values()]
    .map((samePage) => [...groupBy(samePage, ({ url }) => url).values()].map(pickKeeper))
    .filter((candidates) => candidates.length >= 2);
}

/** Asks which tabs in each set really show the same page. */
export function buildMergePrompt(sets: TabSnapshot[][]): string {
  return [
    'Find browser tabs that show the same page. Reply with JSON only.',
    `Shape: ${SCHEMA}`,
    'Tabs in a set have the same site, path and title, but different URL parameters.',
    'Parameters for tracking, layout, sorting or a place on the page still show the same page.',
    'Parameters that choose different content show a different page. Leave those tabs out.',
    'Add one merge for each set that has at least two tabs showing the same page.',
    'In the reason, say in a few words what differs between the URLs.',
    ...sets.flatMap((set, index) => [
      '',
      `Set ${index + 1}: ${set[0]?.title}`,
      'id\turl',
      ...set.map((tab) => `${tab.id}\t${tab.url}`),
    ]),
  ].join('\n');
}

/** Reads which tabs the model says are the same page. */
export function parseSamePageAnswers(text: string): SamePageAnswer[] {
  return readReplyList(text, 'merges').flatMap((value) => {
    if (!isRecord(value) || !Array.isArray(value.tabIds) || !isFilledText(value.reason)) return [];
    return [{ tabIds: value.tabIds.flatMap((id) => asId(id) ?? []), reason: value.reason }];
  });
}

/**
 * Turns the model's answers into merges that are safe to offer. The model can be wrong, so tabs
 * from different candidate sets are never merged. Each tab ends up in one merge at most.
 */
export function buildMerges(
  answers: SamePageAnswer[],
  sets: TabSnapshot[][],
  tabs: TabSnapshot[],
): MergeSuggestion[] {
  const usedIds = new Set<number>();
  const merges: MergeSuggestion[] = [];
  for (const { tabIds, reason } of answers) {
    for (const set of sets) {
      const samePage = set.filter(({ id }) => tabIds.includes(id) && !usedIds.has(id));
      if (samePage.length < 2) continue;
      for (const { id } of samePage) usedIds.add(id);

      const urls = new Set(samePage.map(({ url }) => url));
      const copies = tabs.filter(({ url }) => urls.has(url));
      const keeper = pickKeeper(copies);
      const close = copies.filter((tab) => tab !== keeper).map(toMergeTab);
      const merge = recheckMerge({ keep: toMergeTab(keeper), close, reason }, tabs);
      if (merge) merges.push(merge);
    }
  }
  return merges;
}

/**
 * Cuts a merge down to what is safe to close, or returns undefined if that is nothing. The tab to
 * keep must still be open on the same page. Run it on fresh tabs just before closing.
 */
export function recheckMerge(
  merge: MergeSuggestion,
  openTabs: TabSnapshot[],
): MergeSuggestion | undefined {
  const byId = new Map(openTabs.map((tab) => [tab.id, tab]));
  if (byId.get(merge.keep.tabId)?.url !== merge.keep.url) return undefined;
  const close = merge.close.filter(({ tabId, url }) => {
    const tab = byId.get(tabId);
    return tab !== undefined && tab.url === url && !isProtected(tab);
  });
  return close.length > 0 ? { ...merge, close } : undefined;
}

function toMergeTab({ id, title, url }: TabSnapshot): MergeTab {
  return { tabId: id, title, url };
}

/** Groups tabs by a key, in the order they first appear. Tabs without a key are left out. */
function groupBy(
  tabs: TabSnapshot[],
  getKey: (tab: TabSnapshot) => string | undefined,
): Map<string, TabSnapshot[]> {
  const groups = new Map<string, TabSnapshot[]>();
  for (const tab of tabs) {
    const key = getKey(tab);
    if (key !== undefined) groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return groups;
}
