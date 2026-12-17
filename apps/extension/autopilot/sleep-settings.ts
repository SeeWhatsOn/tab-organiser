import type { SavedValue } from '../saved-values/saved-value';

const MIN_MINUTES = 15;
const MAX_MINUTES = 7 * 24 * 60;

/** When a tab counts as idle, and whether Autopilot may put idle tabs to sleep. */
export type SleepSettings = { idleMinutes: number; inAutopilot: boolean };

/** Off in Autopilot, as people who turned it on before sleeping existed only agreed to parking. */
export const DEFAULT_SLEEP_SETTINGS: SleepSettings = { idleMinutes: 120, inAutopilot: false };

/** Where the settings are kept. Changes run one at a time, including those from other pages. */
export type SleepSettingsStore = SavedValue & {
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** The saved sleep settings. */
export type SavedSleepSettings = {
  /** Fails if they are damaged, so tabs aren't put to sleep sooner than the user chose. */
  load(): Promise<SleepSettings>;
  /** Uses the default for each damaged part, so the user can see and save them again. */
  loadForEditing(): Promise<SleepSettings>;
  /** Saves the given settings and keeps the others. */
  save(change: Partial<SleepSettings>): Promise<void>;
};

/** Creates the sleep settings on top of a store. */
export function createSleepSettings(store: SleepSettingsStore): SavedSleepSettings {
  const loadForEditing = async () => repair(await store.get());
  return {
    async load() {
      const stored = await store.get();
      if (stored === undefined) return DEFAULT_SLEEP_SETTINGS;
      const { idleMinutes, inAutopilot } = readParts(stored);
      if (!isIdleTime(idleMinutes) || typeof inAutopilot !== 'boolean') {
        throw new Error('Your saved sleep settings are damaged. Choose them again in Settings.');
      }
      return { idleMinutes, inAutopilot };
    },
    loadForEditing,
    save: (change) =>
      store.inTurn(async () => {
        await store.set({ ...(await loadForEditing()), ...change });
      }),
  };
}

/** Converts the saved minutes to the milliseconds the rules take. */
export function minutesToMs(minutes: number): number {
  return minutes * 60_000;
}

function repair(stored: unknown): SleepSettings {
  const { idleMinutes, inAutopilot } = readParts(stored);
  return {
    idleMinutes: isIdleTime(idleMinutes) ? idleMinutes : DEFAULT_SLEEP_SETTINGS.idleMinutes,
    inAutopilot: inAutopilot === true,
  };
}

function readParts(stored: unknown): Record<string, unknown> {
  return typeof stored === 'object' && stored !== null ? { ...stored } : {};
}

function isIdleTime(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_MINUTES &&
    value <= MAX_MINUTES
  );
}
