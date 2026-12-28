import type { Ai } from '@tab-organiser/ai/ai-function';
import { askTwice } from './ask-twice';
import type { TabSnapshot } from './tab-snapshot';
import { askForTasks } from './task-prompt';

/** Asks about these tabs. A tab that fits no task gets `undefined`. */
export async function askAboutTabs(
  ai: Ai,
  tabs: TabSnapshot[],
  openTasks: string[],
  { isSample = false } = {},
): Promise<Map<TabSnapshot, string | undefined>> {
  const question = askForTasks(tabs, openTasks, isSample);
  const tasks = await askTwice(ai, question.prompt, question.read, {
    replySchema: question.replySchema,
  });
  const sizes = new Map<string, number>();
  for (const name of tasks.values())
    sizes.set(sameName(name), (sizes.get(sameName(name)) ?? 0) + 1);

  return new Map(
    tabs.map((tab) => {
      const name = tasks.get(tab);
      if (name === undefined) return [tab, undefined];
      const openTask = openTasks.find((each) => sameName(each) === sameName(name));
      // A new task needs two tabs. With one, the model only repeated the title.
      const isTask = openTask !== undefined || (sizes.get(sameName(name)) ?? 0) > 1;
      return [tab, isTask ? (openTask ?? name) : undefined];
    }),
  );
}

function sameName(name: string): string {
  return name.toLowerCase();
}
