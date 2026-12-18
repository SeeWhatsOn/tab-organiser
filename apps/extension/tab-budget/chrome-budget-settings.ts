import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createBudgetSettings } from './budget-settings';

/** The key in `chrome.storage.local`, for noticing changes. */
export const BUDGET_SETTINGS_KEY = 'tabBudget';

/** The settings as saved, for `loadRules`, which must notice damage that `budgetSettings` repairs. */
export const budgetSettingsStore = chromeSavedValue('local', BUDGET_SETTINGS_KEY);

/** The saved tab budget and protected sites. Works in every page and the service worker. */
export const budgetSettings = createBudgetSettings(budgetSettingsStore);
