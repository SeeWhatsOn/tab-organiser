import type { SavedValue } from '../../saved-values/saved-value';
import { createBudgetSettings, type BudgetSettings } from '../../tab-budget/budget-settings';
import { createAgeThreshold, hoursToMs } from '../../tab-cleanup/age-threshold';
import type { AutopilotRules } from '../pick-tabs-to-park';
import { minutesToMs, type SleepSettings } from '../sleep/sleep-settings';
import type { StepSettings } from './step-settings';

/**
 * Reads the settings that decide what Autopilot does. Fails if any of them is damaged. Elsewhere a
 * damaged number becomes the default, but here that could close tabs the user chose to keep.
 */
export async function loadRules(
  budgetStore: SavedValue<BudgetSettings>,
  ageStore: SavedValue<number>,
  loadSleepSettings: () => Promise<SleepSettings>,
  loadSteps: () => Promise<StepSettings>,
): Promise<AutopilotRules> {
  const { maxTabs, protectedSites } = await createBudgetSettings(budgetStore).load();
  const savedBudget = await budgetStore.get();
  if (savedBudget !== undefined && savedMaxTabs(savedBudget) !== maxTabs) {
    throw new Error('Your saved tab budget is damaged. Open Settings and save it again.');
  }
  const staleAfterHours = await createAgeThreshold(ageStore).load();
  const savedHours = await ageStore.get();
  if (savedHours !== undefined && savedHours !== staleAfterHours) {
    throw new Error('Your saved tab age is damaged. Choose it again on the Tab Overdrive page.');
  }
  const { idleMinutes, inAutopilot } = await loadSleepSettings();
  const { group, save, park, saveAfterMinutes } = await loadSteps();
  return {
    maxTabs,
    protectedSites,
    staleAfterMs: hoursToMs(staleAfterHours),
    parksTabs: park,
    groupsTabs: group,
    ...(save && { saveAfterMs: minutesToMs(saveAfterMinutes) }),
    ...(inAutopilot && { sleepAfterMs: minutesToMs(idleMinutes) }),
  };
}

function savedMaxTabs(saved: unknown): unknown {
  return typeof saved === 'object' && saved !== null && 'maxTabs' in saved
    ? saved.maxTabs
    : undefined;
}
