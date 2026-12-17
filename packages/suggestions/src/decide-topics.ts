import type { ChoiceQuestion, Decide } from '@tab-organiser/ai/decide';
import { shortAddress } from './short-address';
import type { TabSnapshot } from './tab-snapshot';

/** Clef takes 2 to 26 options, and one is always "none". Options are keyed t1, t2… for short. */
const MAX_TASKS = 25;

const NONE = 'none';

/**
 * How sure Clef must be to put a tab in a task without the text model. Below it, the tab is left
 * for the text model.
 */
const SURE_ENOUGH = 0.5;

/**
 * Asks the decision model which task each tab belongs to, one tab at a time. Returns the tabs it
 * is sure about. A tab it is unsure about, or that fits none, is left out. Throws if it fails.
 */
export async function decideTopics(
  decide: Decide,
  tabs: readonly TabSnapshot[],
  tasks: readonly string[],
): Promise<Map<TabSnapshot, string>> {
  const matches = new Map<TabSnapshot, string>();
  const offered = [...new Set(tasks)].slice(0, MAX_TASKS);
  if (offered.length === 0) return matches;
  const criteria: ChoiceQuestion['criteria'] = {
    ...Object.fromEntries(offered.map((name, index) => [`t${index + 1}`, name])),
    [NONE]: 'None of these: a new task',
  };
  const question = {
    type: 'choice',
    instructions: "Which of the user's tasks does this tab belong to?",
    criteria,
  } as const;
  // One at a time, so a failure stops the rest from being sent.
  for (const tab of tabs) {
    const { task } = await decide(describeNewTab(tab), { task: question });
    const name = task.choice === NONE ? undefined : criteria[task.choice];
    if (name !== undefined && task.confidence >= SURE_ENOUGH) matches.set(tab, name);
  }
  return matches;
}

/** The title, site and path. Params are left out, as in every prompt. */
function describeNewTab({ title, url }: TabSnapshot): string {
  return `A new browser tab was opened: ${title} (${shortAddress(url)})`;
}
