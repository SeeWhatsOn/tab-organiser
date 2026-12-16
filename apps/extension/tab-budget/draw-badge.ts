import type { BudgetUse } from '@tab-organiser/suggestions';
import { budgetBadge } from './budget-badge';

/** Draws the toolbar icon's badge and tooltip. Nothing else should set them. */
export async function drawBadge(use: BudgetUse): Promise<void> {
  const { text, background, color, title } = budgetBadge(use);
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color: background }),
    browser.action.setBadgeTextColor({ color }),
    browser.action.setTitle({ title }),
  ]);
}
