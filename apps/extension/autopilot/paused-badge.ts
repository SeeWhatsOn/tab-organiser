import type { BudgetBadge } from '../tab-budget/budget-badge';
import type { AutopilotState } from './autopilot-state';
import { formatWhen } from '../messages/format-when';

/** Turns the badge grey with a pause sign. The tab count moves to the tooltip. */
export function pausedBadge(
  budget: BudgetBadge,
  { pausedUntil }: AutopilotState,
  now: number,
): Omit<BudgetBadge, 'level'> {
  const end =
    typeof pausedUntil === 'number' ? formatWhen(pausedUntil, now) : 'you turn it back on';
  return {
    text: 'II',
    background: '#4b5563',
    color: '#ffffff',
    title: `${budget.title}. Autopilot is paused until ${end}`,
  };
}
