import { useEffect, useState } from 'react';
import { errorMessage } from '../read-later/error-message';
import type { ShowError } from '../read-later/use-read-later';
import { createBudgetSettings, type BudgetSettings } from './budget-settings';
import { chromeBudgetSettingsStore } from './chrome-budget-settings-store';

const savedBudgetSettings = createBudgetSettings(chromeBudgetSettingsStore);

/** Loads the saved budget settings and saves changes to them. */
export function useBudgetSettings(showError: ShowError): {
  /**
   * Undefined until the settings have been read. Stays undefined if that fails or the protected
   * sites are damaged, because acting without them would leave those tabs unprotected.
   */
  budgetSettings: BudgetSettings | undefined;
  /** For the settings form only. Holds what could be read of damaged settings, to repair them. */
  settingsToEdit: BudgetSettings | undefined;
  saveBudgetSettings(settings: BudgetSettings): Promise<boolean>;
} {
  const [budgetSettings, setBudgetSettings] = useState<BudgetSettings>();
  const [settingsToEdit, setSettingsToEdit] = useState<BudgetSettings>();

  useEffect(() => {
    savedBudgetSettings
      .loadForEditing()
      .then(({ settings, problem }) => {
        setSettingsToEdit(settings);
        if (problem) showError(`Nothing will be suggested for closing. ${problem}`);
        else setBudgetSettings(settings);
      })
      .catch((e: unknown) => showError(`Could not read your tab budget: ${errorMessage(e)}`));
  }, [showError]);

  /** Resolves to whether the settings were saved. */
  async function saveBudgetSettings(settings: BudgetSettings): Promise<boolean> {
    showError();
    try {
      await savedBudgetSettings.save(settings);
      setBudgetSettings(settings);
      return true;
    } catch (e: unknown) {
      showError(`Could not save your tab budget: ${errorMessage(e)}`);
      return false;
    }
  }

  return { budgetSettings, settingsToEdit, saveBudgetSettings };
}
