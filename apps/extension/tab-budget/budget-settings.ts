import { DEFAULT_BUDGET, parseSite } from '@tab-organiser/suggestions';

export const MIN_TABS = 1;
export const MAX_TABS = 1000;

/** The user's tab budget, and the sites whose tabs must be left alone. */
export type BudgetSettings = {
  maxTabs: number;
  protectedSites: string[];
};

/** Where the settings are kept. Reads are `unknown` because stored data can be old or damaged. */
export type BudgetSettingsStore = {
  get(): Promise<unknown>;
  set(settings: BudgetSettings): Promise<void>;
};

/** The saved budget settings. */
export type SavedBudgetSettings = {
  load(): Promise<BudgetSettings>;
  save(settings: BudgetSettings): Promise<void>;
};

/** Creates the saved budget settings on top of a store. */
export function createBudgetSettings(store: BudgetSettingsStore): SavedBudgetSettings {
  return {
    load: async () => parseSettings(await store.get()),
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

// Each part falls back on its own, so a damaged maximum can't switch off the protected sites.
function parseSettings(stored: unknown): BudgetSettings {
  const { maxTabs, protectedSites }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  return {
    maxTabs: isTabMaximum(maxTabs) ? maxTabs : DEFAULT_BUDGET.maxTabs,
    protectedSites: Array.isArray(protectedSites) ? protectedSites.filter(isSite) : [],
  };
}

function isTabMaximum(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= MIN_TABS && value <= MAX_TABS
  );
}

function isSite(value: unknown): value is string {
  return typeof value === 'string' && parseSite(value) !== undefined;
}
