import type { BudgetSettingsStore } from './budget-settings';

const STORAGE_KEY = 'tabBudget';

/** Keeps the budget settings in `chrome.storage.local`, which survives restarts. */
export const chromeBudgetSettingsStore: BudgetSettingsStore = {
  async get() {
    const stored: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
    return stored[STORAGE_KEY];
  },
  async set(settings) {
    await browser.storage.local.set({ [STORAGE_KEY]: settings });
  },
};
