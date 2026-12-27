import { isSameTask } from './groupable-tabs';
import { createSiteMatcher } from './protected-sites';
import { pageKey } from './same-page';
import { groupByTask } from './tab-budget';
import type { TabSnapshot } from './tab-snapshot';

/** What is known about one task. The decision model reads it to place new tabs. */
export type TaskCard = {
  id: string;
  name: string;
  /** A name the user gave is never sent to a model that writes text. */
  namedBy: 'model' | 'user';
  /** One line on what the task is about. Empty until someone writes it. */
  covers: string;
  /** Every site its pages were on, so a protected one is always noticed. */
  sites: string[];
  /** Titles of some of its pages, the latest first. */
  examples: string[];
  /** What doesn't belong in it. Only the user writes this. */
  notThis: string;
  /** When one of its tabs was last seen open. Milliseconds since the epoch. */
  lastUsedAt: number;
  /** How many times a model was asked what it covers. Missing if never. */
  timesAsked?: number;
  /** Set once the user changed it, so it is kept until they delete it. */
  isEdited?: true;
};

/** A task the decision model can pick, and how it is described to it. */
export type OfferedTask = { name: string; description: string };

const MAX_EXAMPLES = 5;
const MAX_EXAMPLE_LENGTH = 80;
/** Sites are only a hint, because one site can cover any subject. */
const MAX_SITES_SHOWN = 5;

/** What `updateCards` needs. `modelNames` are the task names a model gave. */
export type UpdateCardsInput = {
  cards: readonly TaskCard[];
  /** The open tabs with their tasks. */
  tabs: TabSnapshot[];
  modelNames: Iterable<string>;
  now: number;
  newId: () => string;
};

/**
 * Notes the open tabs on the card of their task, and makes a card for a task without one. What was
 * written on a card stays. Incognito tabs, and pages that aren't on the web, are left out.
 */
export function updateCards({ cards, tabs, modelNames, now, newId }: UpdateCardsInput): TaskCard[] {
  const byModel = [...modelNames];
  const updated = [...cards];
  const usable = tabs.filter(({ incognito, url }) => !incognito && pageKey(url) !== undefined);
  for (const [name, taskTabs] of groupByTask(usable)) {
    const index = updated.findIndex((card) => isSameTask(card.name, name));
    const card = updated[index] ?? {
      id: newId(),
      name,
      namedBy: byModel.some((each) => isSameTask(each, name)) ? 'model' : 'user',
      covers: '',
      sites: [],
      examples: [],
      notThis: '',
      lastUsedAt: now,
    };
    const titles = taskTabs.map(({ title }) => title.trim().slice(0, MAX_EXAMPLE_LENGTH));
    updated[index === -1 ? updated.length : index] = {
      ...card,
      sites: [...new Set([...card.sites, ...taskTabs.map(siteOf)])],
      examples: [...new Set([...titles.filter(Boolean), ...card.examples])].slice(0, MAX_EXAMPLES),
      lastUsedAt: now,
    };
  }
  return updated;
}

/**
 * The tasks to offer the decision model: the open ones, then the most recently used. Those with a
 * site in `unsentSites` are left out. Names the user gave are in, as this model runs on this
 * computer.
 */
export function tasksToOffer(
  openTasks: readonly string[],
  cards: readonly TaskCard[],
  unsentSites: string[],
): OfferedTask[] {
  const isUnsent = hasUnsentSite(unsentSites);
  const cardOf = (name: string) => cards.find((card) => isSameTask(card.name, name));
  const open = openTasks.filter((name) => {
    const card = cardOf(name);
    return !card || !isUnsent(card);
  });
  const others = cards
    .filter((card) => !isUnsent(card) && !open.some((each) => isSameTask(each, card.name)))
    .toSorted((a, b) => b.lastUsedAt - a.lastUsedAt)
    .map(({ name }) => name);
  return [...open, ...others].map((name) => {
    const card = cardOf(name);
    return { name, description: card ? describeCard(card) : name };
  });
}

/** Makes a check for task names that the text model may not see: the user's own, and private ones. */
export function keptFromTextModel(
  cards: readonly TaskCard[],
  unsentSites: string[],
): (name: string) => boolean {
  const isUnsent = hasUnsentSite(unsentSites);
  const kept = cards.filter((card) => card.namedBy === 'user' || isUnsent(card));
  return (name) => kept.some((card) => isSameTask(card.name, name));
}

function hasUnsentSite(unsentSites: string[]): (card: TaskCard) => boolean {
  const isUnsent = createSiteMatcher(unsentSites);
  return ({ sites }) => sites.some((site) => isUnsent(`https://${site}`));
}

/**
 * Kept short, because Clef Flash is less sure the more it reads. Example titles took it from 0.8 to
 * 0.5 for pages that did belong, so they are left out. Sites help only if `covers` is empty.
 */
function describeCard({ name, covers, notThis, sites }: TaskCard): string {
  const parts = [
    covers
      ? `Covers: ${covers}`
      : sites.length > 0 && `Sites so far: ${sites.slice(-MAX_SITES_SHOWN).join(', ')}`,
    notThis && `Not: ${notThis}`,
  ].filter(Boolean);
  return [name, ...parts].join('. ');
}

function siteOf({ url }: TabSnapshot): string {
  return new URL(url).hostname.replace(/^www\./, '');
}
