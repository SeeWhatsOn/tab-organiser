import { pickKeeper } from './duplicate-tabs';
import { asId, isFilledText, isRecord, readReplyList } from './model-reply';
import { identifyPage } from './same-page';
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

/** Tabs that are one page, unless an unclear param turns out to pick other content. */
export interface MergeCandidates {
  /** One tab per URL, the copy that the exact-duplicate rule would keep. */
  tabs: { tab: TabSnapshot; unclearParams: Map<string, string> }[];
  questions: ParamQuestion[];
}

/** An unclear param that differs between tabs that could be the same page. */
interface ParamQuestion {
  id: number;
  name: string;
  pageTitle: string;
  values: string[];
}

/** Why each param the model called harmless doesn't change the page, by question id. */
export type HarmlessParams = Map<number, string>;

const NO_PARAMS_DIFFER = 'Only tracking or the place on the page differs';

const SCHEMA = '{"params":[{"id":1,"kind":"content","reason":"string"}]}';

/** Finds tabs that could be one page behind different URLs. Leaves out sets with nothing to close. */
export function findMergeCandidates(
  tabs: TabSnapshot[],
  protectedIds: Set<number>,
): MergeCandidates[] {
  const byPage = new Map<string, MergeCandidates['tabs']>();
  for (const copies of Map.groupBy(tabs, ({ url }) => url).values()) {
    const tab = pickKeeper(copies, protectedIds);
    const page = identifyPage(tab);
    if (!page) continue;
    const { key, unclearParams } = page;
    byPage.set(key, [...(byPage.get(key) ?? []), { tab, unclearParams }]);
  }

  let lastId = 0;
  return [...byPage.values()]
    .filter((set) => set.length >= 2 && set.some(({ tab }) => !protectedIds.has(tab.id)))
    .map((set) => {
      const names = new Set(set.flatMap(({ unclearParams }) => [...unclearParams.keys()]));
      const questions = [...names].flatMap((name) => {
        const values = new Set(set.map(({ unclearParams }) => unclearParams.get(name)));
        if (values.size < 2) return [];
        lastId += 1;
        const shown = [...values].map((value) => value ?? 'not set');
        return { id: lastId, name, pageTitle: set[0]?.tab.title ?? '', values: shown };
      });
      return { tabs: set, questions };
    });
}

/**
 * Asks what each unclear param does. Gemini Nano says yes to any pair when asked if two URLs are
 * the same page, but it can tell what a single param is for.
 */
export function buildMergePrompt(questions: ParamQuestion[]): string {
  return [
    'Say what each web address parameter does. Reply with one JSON object only.',
    `Shape: ${SCHEMA}`,
    'kind is "content" if the parameter picks what the page is about, such as a place, person, topic, item, version or category.',
    'kind is "display" if it only changes sorting, layout, theme or print view.',
    'kind is "tracking" if it only says where the visitor came from.',
    'If unsure, use "content".',
    'Add one entry for every parameter below. In the reason, say in a few words what it changes.',
    '',
    ...questions.map(
      ({ id, name, pageTitle, values }) =>
        `${id}. "${name}" on the page "${pageTitle}": ${values.join(', ')}`,
    ),
  ].join('\n');
}

/** Reads which params are harmless. A param counts as picking content unless the reply is clear. */
export function parseHarmlessParams(text: string): HarmlessParams {
  const harmless: HarmlessParams = new Map();
  const picksContent = new Set<number>();
  for (const value of readReplyList(text, 'params')) {
    const id = isRecord(value) ? asId(value.id) : undefined;
    if (!isRecord(value) || id === undefined) continue;
    const isHarmless = value.kind === 'display' || value.kind === 'tracking';
    if (isHarmless && isFilledText(value.reason)) harmless.set(id, value.reason);
    else picksContent.add(id);
  }
  for (const id of picksContent) harmless.delete(id);
  return harmless;
}

/** Makes the merges, keeping tabs apart if they differ in a param that isn't known to be harmless. */
export function buildMerges(
  candidates: MergeCandidates[],
  harmless: HarmlessParams,
  tabs: TabSnapshot[],
  protectedIds: Set<number>,
): MergeSuggestion[] {
  return candidates.flatMap(({ tabs: set, questions }) => {
    const contentParams = questions.filter(({ id }) => !harmless.has(id));
    const pages = Map.groupBy(set, ({ unclearParams }) =>
      JSON.stringify(contentParams.map(({ name }) => unclearParams.get(name) ?? null)),
    );
    return [...pages.values()].flatMap((samePage) => {
      if (samePage.length < 2) return [];
      const urls = new Set(samePage.map(({ tab }) => tab.url));
      const copies = tabs.filter(({ url }) => urls.has(url));
      const keeper = pickKeeper(copies, protectedIds);
      const close = copies.filter((tab) => tab !== keeper && !protectedIds.has(tab.id));
      if (close.length === 0) return [];

      const reasons = questions
        .filter(
          ({ name }) => new Set(samePage.map((page) => page.unclearParams.get(name))).size > 1,
        )
        .flatMap(({ id }) => harmless.get(id) ?? []);
      const reason = reasons.join(' ') || NO_PARAMS_DIFFER;
      return { keep: toMergeTab(keeper), close: close.map(toMergeTab), reason };
    });
  });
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
