import type { TabCheck } from '@tab-organiser/suggestions';
import { isPaused, type AutopilotState } from '../autopilot/autopilot-state';
import { pausedBadge } from '../autopilot/paused-badge';
import { budgetBadge } from './budget-badge';

/**
 * Draws the toolbar icon's badge and tooltip. Nothing else should set them. While Autopilot is
 * paused, the badge shows that instead of the tab count.
 */
export async function drawBadge(
  { tabs, topics }: Pick<TabCheck, 'tabs' | 'topics'>,
  autopilot: AutopilotState,
  now: number,
): Promise<void> {
  const budget = budgetBadge(tabs, topics);
  const { text, background, color, title } = isPaused(autopilot, now)
    ? pausedBadge(budget, autopilot, now)
    : budget;
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color: background }),
    browser.action.setBadgeTextColor({ color }),
    browser.action.setTitle({ title }),
  ]);
}
