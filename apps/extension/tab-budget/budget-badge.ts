import type { BudgetUse } from '@tab-organiser/suggestions';

/** Amber starts when this much of the budget is used. */
const NEARLY_FULL = 0.8;

// Each pair has a contrast of at least 4.5 to 1, so the number stays readable.
const COLOURS = {
  green: { background: '#15803d', color: '#ffffff' },
  amber: { background: '#fbbf24', color: '#000000' },
  red: { background: '#b91c1c', color: '#ffffff' },
} as const;

/** How the toolbar icon shows the tab count. */
export type BudgetBadge = {
  /** At most four characters, which is all that fits. */
  text: string;
  level: keyof typeof COLOURS;
  background: string;
  color: string;
  /** The same in words, for the icon's tooltip and screen readers. */
  title: string;
};

/**
 * Works out the badge for the open tabs: green, amber from 80% of the budget, red when over it. Being
 * over the topic budget makes it red too.
 */
export function budgetBadge(tabs: BudgetUse, topics?: BudgetUse): BudgetBadge {
  const isOver = tabs.over > 0 || (topics !== undefined && topics.over > 0);
  const level = isOver ? 'red' : tabs.count >= tabs.max * NEARLY_FULL ? 'amber' : 'green';
  const topicPart = topics && topics.count > 0 ? `. ${describe('topic', '', topics)}` : '';
  return {
    text: tabs.count > 999 ? '999+' : String(tabs.count),
    level,
    ...COLOURS[level],
    title: `Tab Overdrive: ${describeTabCount(tabs)}${topicPart}`,
  };
}

/** The tab count against the budget, such as "42 tabs open, 12 over your budget of 30". */
export function describeTabCount(tabs: BudgetUse): string {
  return describe('tab', ' open', tabs);
}

function describe(noun: string, state: string, { count, max, over }: BudgetUse): string {
  const budget = over > 0 ? `${over} over your budget of ${max}` : `budget ${max}`;
  return `${count} ${noun}${count === 1 ? '' : 's'}${state}, ${budget}`;
}
