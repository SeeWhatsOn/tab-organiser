import { useEffect } from 'react';
import { PROVIDER_KEY } from '../../ai-provider/chrome-provider-store';
import { DECISION_KEY } from '../../ai-provider/decision-choice';
import { EXPIRY_KEY } from '../../park-list/chrome-park-list';
import { BUDGET_SETTINGS_KEY } from '../../tab-budget/chrome-budget-settings-store';

/**
 * Loads the page again after a change on the settings page. Without it, a page left open would still
 * send tabs to the AI provider used before, and would miss newly protected sites.
 */
export function useReloadOnNewSettings(): void {
  useEffect(() => {
    let hasChanged = false;
    // Waits until the page is in view, because loading it can send tabs to the AI.
    const reloadInView = () => {
      if (hasChanged && !document.hidden) location.reload();
    };
    const note = (changes: Record<string, unknown>) => {
      hasChanged ||= [PROVIDER_KEY, DECISION_KEY, BUDGET_SETTINGS_KEY, EXPIRY_KEY].some(
        (key) => key in changes,
      );
      reloadInView();
    };
    browser.storage.local.onChanged.addListener(note);
    document.addEventListener('visibilitychange', reloadInView);
    return () => {
      browser.storage.local.onChanged.removeListener(note);
      document.removeEventListener('visibilitychange', reloadInView);
    };
  }, []);
}
