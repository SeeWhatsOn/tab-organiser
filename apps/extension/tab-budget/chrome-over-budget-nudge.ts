import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createOverBudgetNudge } from './over-budget-nudge';

/** The over-budget nudge, with its quiet time kept in `chrome.storage.local`. */
export const overBudgetNudge = createOverBudgetNudge({
  quietUntil: chromeSavedValue('local', 'overBudgetQuietUntil'),
  offeredCount: chromeSavedValue('session', 'overBudgetOffer'),
});
