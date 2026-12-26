import type { SharedValue } from '../../saved-values/saved-value';

/** The shortest wait before a group is saved. Tabs used this recently are always left alone. */
export const MIN_SAVE_MINUTES = 10;
/** The longest wait before a group is saved: a year. */
export const MAX_SAVE_MINUTES = 365 * 24 * 60;

/**
 * What Autopilot may do. Whether it sleeps tabs is kept in the sleep settings, which are older.
 */
export type StepSettings = {
  /** Put tabs of the same task in a tab group. */
  group: boolean;
  /** Save and close a whole group that isn't used any more. */
  save: boolean;
  /** Park single tabs that are old or over budget. */
  park: boolean;
  /** Ask the AI which task new tabs belong to while the full page is closed. */
  sortInBackground: boolean;
  /** How long a group goes unused before it is saved. */
  saveAfterMinutes: number;
};

const TWO_DAYS = 2 * 24 * 60;

/** The steps a new user starts with. */
export const NEW_USER: StepSettings = {
  group: true,
  save: true,
  park: false,
  sortInBackground: true,
  saveAfterMinutes: TWO_DAYS,
};

/** Before there were steps, turning Autopilot on meant agreeing to parking and nothing else. */
const BEFORE_STEPS: StepSettings = {
  group: false,
  save: false,
  park: true,
  sortInBackground: false,
  saveAfterMinutes: TWO_DAYS,
};

/** The saved steps. */
export type SavedStepSettings = {
  /** Fails if they are damaged, so Autopilot does nothing the user didn't choose. */
  load(): Promise<StepSettings>;
  /** Turns damaged steps off, so the user can see and save them again. */
  loadForEditing(): Promise<StepSettings>;
  /** Whether any steps have been saved. If not, `load` gives what Autopilot did before steps. */
  isChosen(): Promise<boolean>;
  /** Saves the steps a new user starts with. */
  startWithDefaults(): Promise<void>;
  /** Saves the given steps and keeps the others. */
  save(change: Partial<StepSettings>): Promise<void>;
};

/** Creates the steps on top of a store. */
export function createStepSettings(store: SharedValue<StepSettings>): SavedStepSettings {
  const loadForEditing = async () => {
    const stored = await store.get();
    return stored === undefined ? BEFORE_STEPS : repair(stored);
  };
  return {
    async load() {
      const stored = await store.get();
      if (stored === undefined) return BEFORE_STEPS;
      const steps = parseSteps(stored);
      if (!steps) {
        throw new Error('Your saved Autopilot steps are damaged. Choose them again in Settings.');
      }
      return steps;
    },
    loadForEditing,
    isChosen: async () => (await store.get()) !== undefined,
    startWithDefaults: () => store.inTurn(() => store.set(NEW_USER)),
    save: (change) =>
      store.inTurn(async () => {
        await store.set({ ...(await loadForEditing()), ...change });
      }),
  };
}

/** Whether a time can be saved as the wait before a group is saved. */
export function isSaveTime(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SAVE_MINUTES &&
    value <= MAX_SAVE_MINUTES
  );
}

function parseSteps(stored: unknown): StepSettings | undefined {
  const { group, save, park, sortInBackground, saveAfterMinutes } = readParts(stored);
  if (typeof group !== 'boolean' || typeof save !== 'boolean') return undefined;
  if (typeof park !== 'boolean' || typeof sortInBackground !== 'boolean') return undefined;
  if (!isSaveTime(saveAfterMinutes)) return undefined;
  return { group, save, park, sortInBackground, saveAfterMinutes };
}

function repair(stored: unknown): StepSettings {
  const { group, save, park, sortInBackground, saveAfterMinutes } = readParts(stored);
  const hasTime = isSaveTime(saveAfterMinutes);
  return {
    group: group === true,
    // The default time could close groups far sooner than the user chose.
    save: save === true && hasTime,
    park: park === true,
    sortInBackground: sortInBackground === true,
    saveAfterMinutes: hasTime ? saveAfterMinutes : TWO_DAYS,
  };
}

function readParts(stored: unknown): Record<string, unknown> {
  return typeof stored === 'object' && stored !== null ? { ...stored } : {};
}
