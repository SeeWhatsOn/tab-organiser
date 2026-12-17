import { DEFAULT_BUDGET, parseSite } from '@tab-organiser/suggestions';

/** The smallest tab budget the user can set. */
export const MIN_TABS = 1;
/** The largest tab budget the user can set. */
export const MAX_TABS = 1000;
/** The smallest topic budget the user can set. */
export const MIN_TOPICS = 1;
/** The largest topic budget the user can set. */
export const MAX_TOPICS = 100;

/** The user's tab budget, and the sites whose tabs must be left alone. */
export type BudgetSettings = {
  maxTabs: number;
  /** The most topics to have open at once. */
  maxTopics: number;
  protectedSites: string[];
  /** Whether to mention being over budget and pages that are already open. */
  nudges: boolean;
};

/** Where the settings are kept. Reads are `unknown` because stored data can be old or damaged. */
export type BudgetSettingsStore = {
  get(): Promise<unknown>;
  set(settings: BudgetSettings): Promise<void>;
};

/** Settings for the settings page, which must open even when they are damaged. */
export type EditableBudgetSettings = {
  settings: BudgetSettings;
  /** What is wrong with the saved settings. `settings` then holds only what could be read. */
  problem?: string;
};

const DAMAGED_SITES =
  'Your saved list of protected sites is damaged. Open Settings, check the list and save it again.';

/** The saved budget settings. */
export type SavedBudgetSettings = {
  /** Fails if the protected sites are damaged, so no one acts on tabs without them. */
  load(): Promise<BudgetSettings>;
  /** Never use this to decide what to close or park. */
  loadForEditing(): Promise<EditableBudgetSettings>;
  save(settings: BudgetSettings): Promise<void>;
};

/** Creates the saved budget settings on top of a store. */
export function createBudgetSettings(store: BudgetSettingsStore): SavedBudgetSettings {
  const loadForEditing = async () => parseSettings(await store.get());
  return {
    async load() {
      const { settings, problem } = await loadForEditing();
      if (problem) throw new Error(problem);
      return settings;
    },
    loadForEditing,
    save: (settings) => store.set(settings),
  };
}

/** Reads protected sites typed one per line. Lines without a site in them are reported. */
export function parseSiteLines(text: string): { sites: string[]; unreadable: string[] } {
  const sites = new Set<string>();
  const unreadable: string[] = [];
  for (const line of text.split('\n').map((each) => each.trim())) {
    if (!line) continue;
    const site = parseSite(line);
    if (site) sites.add(site);
    else unreadable.push(line);
  }
  return { sites: [...sites], unreadable };
}

// A damaged maximum falls back to the default. Damaged sites are a problem instead, because
// reading them as "none" would leave those tabs unprotected.
function parseSettings(stored: unknown): EditableBudgetSettings {
  if (stored === undefined) {
    return { settings: { ...DEFAULT_BUDGET, protectedSites: [], nudges: true } };
  }
  const { maxTabs, maxTopics, protectedSites, nudges }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  const entries: unknown[] = Array.isArray(protectedSites) ? protectedSites : [];
  const sites = entries.filter(isSite);
  const isDamaged = !Array.isArray(protectedSites) || sites.length < entries.length;
  return {
    settings: {
      maxTabs: isWholeNumber(maxTabs, MIN_TABS, MAX_TABS) ? maxTabs : DEFAULT_BUDGET.maxTabs,
      maxTopics: isWholeNumber(maxTopics, MIN_TOPICS, MAX_TOPICS)
        ? maxTopics
        : DEFAULT_BUDGET.maxTopics,
      protectedSites: sites,
      nudges: nudges !== false,
    },
    ...(isDamaged && { problem: DAMAGED_SITES }),
  };
}

function isWholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isSite(value: unknown): value is string {
  return typeof value === 'string' && parseSite(value) !== undefined;
}
