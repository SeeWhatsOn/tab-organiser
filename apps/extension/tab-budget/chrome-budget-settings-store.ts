import type { BudgetSettingsStore } from './budget-settings';

/** The key in `chrome.storage.local`, for noticing changes. */
export const BUDGET_SETTINGS_KEY = 'tabBudget';

/** Keeps the budget settings in `chrome.storage.local`, which survives restarts. */
export const chromeBudgetSettingsStore: BudgetSettingsStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(BUDGET_SETTINGS_KEY);
    return stored[BUDGET_SETTINGS_KEY];
  },
  async set(settings) {
    await browser.storage.local.set({ [BUDGET_SETTINGS_KEY]: settings });
  },
};
