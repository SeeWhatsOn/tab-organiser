import { pickKeeper } from './duplicate-tabs';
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
 * copy that the exact-duplicate rule would keep. Sets with nothing to close are left out.
 */
export function findMergeCandidates(
  tabs: TabSnapshot[],
  protectedIds: Set<number>,
): TabSnapshot[][] {
  const samePages = Map.groupBy(tabs, samePageKey);
  samePages.delete(undefined);
  return [...samePages.values()]
    .map((samePage) =>
      [...Map.groupBy(samePage, ({ url }) => url).values()].map((copies) =>
        pickKeeper(copies, protectedIds),
      ),
    )
    .filter((set) => set.length >= 2 && set.some(({ id }) => !protectedIds.has(id)));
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
  protectedIds: Set<number>,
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
      const keeper = pickKeeper(copies, protectedIds);
      const close = copies.filter((tab) => tab !== keeper && !protectedIds.has(tab.id));
      if (close.length === 0) continue;
      merges.push({ keep: toMergeTab(keeper), close: close.map(toMergeTab), reason });
    }
  }
  return merges;
}

/**
 * Cuts a merge down to the tabs that are still on the same page, or returns undefined if none are
 * left. The tab to keep must still be there too. Run it on fresh tabs just before closing, then
 * close with `closeTabs`, which checks for protected tabs.
 */
export function recheckMerge(
  merge: MergeSuggestion,
  openTabs: Pick<TabSnapshot, 'id' | 'url'>[],
): MergeSuggestion | undefined {
  const urls = new Map(openTabs.map(({ id, url }) => [id, url]));
  const isUnchanged = ({ tabId, url }: MergeTab) => urls.get(tabId) === url;
  if (!isUnchanged(merge.keep)) return undefined;
  const close = merge.close.filter(isUnchanged);
  return close.length > 0 ? { ...merge, close } : undefined;
}

function toMergeTab({ id, title, url }: TabSnapshot): MergeTab {
  return { tabId: id, title, url };
}
