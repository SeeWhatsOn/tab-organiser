import type { Ai } from '@tab-organiser/ai/ai-function';
import { askAboutTabs } from './ask-about-tabs';
import { describeCards } from './describe-cards';
import { pageKey } from './same-page';
import type { SavedTasks } from './sort-tasks';
import type { TabSnapshot } from './tab-snapshot';
import { updateCards } from './task-cards';

/** How many tabs the text model reads to name the first tasks. The decision model files the rest. */
export const SAMPLE_SIZE = 20;

/** Asks the text model to name the first tasks from a sample. `sorted` has the tabs that got one. */
export async function startFromSample(
  ai: Ai,
  newPages: readonly TabSnapshot[],
): Promise<{ found: SavedTasks; sorted: TabSnapshot[] }> {
  const tasks = [...(await askAboutTabs(ai, pickSample(newPages), [], { isSample: true }))];
  return {
    found: new Map(tasks.map(([tab, task]) => [pageKey(tab.url) ?? '', task ?? { timesSent: 1 }])),
    sorted: tasks.flatMap(([tab, task]) => (task === undefined ? [] : [{ ...tab, task }])),
  };
}

/** Picks tabs spread evenly over the list, because tabs next to each other are often alike. */
function pickSample(tabs: readonly TabSnapshot[]): TabSnapshot[] {
  return Array.from({ length: SAMPLE_SIZE }, (_, index) => {
    const tab = tabs[Math.floor((index * tabs.length) / SAMPLE_SIZE)];
    return tab ? [tab] : [];
  }).flat();
}

/** Asks the text model what each new task covers. A task it says nothing about is left out. */
export async function describeNewTasks(
  ai: Ai,
  sorted: TabSnapshot[],
): Promise<Map<string, string>> {
  const names = new Set(sorted.flatMap(({ task }) => task ?? []));
  const cards = updateCards({ cards: [], tabs: sorted, modelNames: names, now: 0, newId });
  const answers = await describeCards({ cards, ai });
  return new Map(
    cards.flatMap(({ id, name }): [string, string][] => {
      const covers = answers.find((answer) => answer.id === id)?.covers;
      return covers ? [[name, covers]] : [];
    }),
  );
}

function newId(): string {
  return crypto.randomUUID();
}
