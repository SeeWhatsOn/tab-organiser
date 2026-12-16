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

/** Works out the badge: green, amber from 80% of the budget, red when over it. */
export function budgetBadge({ count, max, over }: BudgetUse): BudgetBadge {
  const level = over > 0 ? 'red' : count >= max * NEARLY_FULL ? 'amber' : 'green';
  const budget = over > 0 ? `${over} over your budget of ${max}` : `budget ${max}`;
  return {
    text: count > 999 ? '999+' : String(count),
    level,
    ...COLOURS[level],
    title: `Tab Overdrive: ${count} ${count === 1 ? 'tab' : 'tabs'} open, ${budget}`,
  };
}
