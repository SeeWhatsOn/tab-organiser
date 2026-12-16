const MAX_RUNS = 50;
const MAX_PAGES = 1000;
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;

/** What Autopilot can do to a tab. Add grouping (#30) here. */
export type ActionKind = 'park' | 'sleep';

/** A page Autopilot acted on. */
export type LoggedPage = { action: ActionKind; url: string; title: string };

/** One run. `at` identifies it, and is also the `parkedAt` time of the tabs it parked. */
export type LoggedRun = {
  at: number;
  pages: LoggedPage[];
  /** Why the run stopped early, or what went wrong on the way. */
  problem?: string;
};

/** A page is pending from just before Autopilot acts until it is known whether that worked. */
type SavedPage = LoggedPage & { isPending?: true };
type SavedRun = Omit<LoggedRun, 'pages'> & { pages: SavedPage[] };

/** Where the log is kept. Reads are `unknown` because stored data can be old or damaged. */
export type ActivityLogStore = {
  get(): Promise<unknown>;
  set(runs: LoggedRun[]): Promise<void>;
  /** Runs changes one at a time, including changes from other pages and the service worker. */
  inTurn<T>(change: () => Promise<T>): Promise<T>;
};

/** Everything Autopilot did, the latest run first. Old runs are dropped to limit its size. */
export type ActivityLog = {
  /** Leaves out pages that are still pending. */
  list(): Promise<LoggedRun[]>;
  /** Saves pages before acting on them, so an action can't go unlogged if Chrome stops the run. */
  plan(at: number, pages: readonly LoggedPage[]): Promise<void>;
  /** Replaces the pending pages of a run with the ones that were really acted on. */
  settle(at: number, done: readonly LoggedPage[]): Promise<void>;
  /** The runs that still have pending pages, with only those pages. */
  unfinished(): Promise<LoggedRun[]>;
  addProblem(at: number, problem: string): Promise<void>;
  clear(): Promise<void>;
};

/** Creates an activity log on top of a store. */
export function createActivityLog(store: ActivityLogStore): ActivityLog {
  const read = async () => parseRuns(await store.get());

  const change = (edit: (runs: SavedRun[]) => SavedRun[]): Promise<void> =>
    store.inTurn(async () => {
      await store.set(edit(await read()));
    });

  return {
    list: async () =>
      (await read())
        .map((run) => ({ ...run, pages: run.pages.filter(({ isPending }) => !isPending) }))
        .filter(hasContent),

    plan: (at, pages) =>
      change((runs) => {
        const { run, others } = takeRun(runs, at);
        const byKey = new Map(run.pages.map((page) => [keyOf(page), page]));
        for (const { action, url, title } of pages) {
          const page: SavedPage = { action, url, title, isPending: true };
          if (!byKey.has(keyOf(page))) byKey.set(keyOf(page), page);
        }
        return dropOld([{ ...run, pages: [...byKey.values()] }, ...others], at);
      }),

    settle: (at, done) =>
      change((runs) =>
        runs
          .map((run) => (run.at === at ? { ...run, pages: settlePages(run.pages, done) } : run))
          .filter(hasContent),
      ),

    unfinished: async () =>
      (await read()).flatMap(({ at, pages }) => {
        const pending = pages.flatMap(({ isPending, ...page }) => (isPending ? page : []));
        return pending.length > 0 ? { at, pages: pending } : [];
      }),

    addProblem: (at, problem) =>
      change((runs) => {
        const { run, others } = takeRun(runs, at);
        const [last, ...older] = others;
        const isRepeat = last?.problem === problem && last.pages.length === 0;
        return dropOld([{ ...run, problem }, ...(isRepeat ? older : others)], at);
      }),

    clear: () => change(() => []),
  };
}

/** Finds a run, or starts one, and returns the other runs next to it. */
function takeRun(runs: SavedRun[], at: number): { run: SavedRun; others: SavedRun[] } {
  return {
    run: runs.find((each) => each.at === at) ?? { at, pages: [] },
    others: runs.filter((each) => each.at !== at),
  };
}

function settlePages(pages: SavedPage[], done: readonly LoggedPage[]): SavedPage[] {
  const byKey = new Map(
    pages.filter(({ isPending }) => !isPending).map((page) => [keyOf(page), page]),
  );
  for (const page of done) if (!byKey.has(keyOf(page))) byKey.set(keyOf(page), page);
  return [...byKey.values()];
}

/** One run can park one tab on a page and put another to sleep. */
function keyOf({ action, url }: LoggedPage): string {
  return `${action} ${url}`;
}

/** The latest run always stays whole, so it can be undone. */
function dropOld(runs: SavedRun[], now: number): SavedRun[] {
  let pageCount = 0;
  return runs.slice(0, MAX_RUNS).filter(({ at, pages }, index) => {
    pageCount += pages.length;
    return index === 0 || (pageCount <= MAX_PAGES && now - at < MAX_AGE_MS);
  });
}

function hasContent({ pages, problem }: LoggedRun): boolean {
  return pages.length > 0 || problem !== undefined;
}

function parseRuns(stored: unknown): SavedRun[] {
  if (!Array.isArray(stored)) return [];
  return (stored as unknown[]).flatMap((value) => parseRun(value) ?? []);
}

function parseRun(value: unknown): SavedRun | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { at, pages, problem }: Record<string, unknown> = { ...value };
  if (typeof at !== 'number' || !Array.isArray(pages)) return undefined;
  return {
    at,
    pages: (pages as unknown[]).flatMap((page) => parsePage(page) ?? []),
    ...(typeof problem === 'string' && { problem }),
  };
}

function parsePage(value: unknown): SavedPage | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { action, url, title, isPending }: Record<string, unknown> = { ...value };
  if (action !== 'park' && action !== 'sleep') return undefined;
  if (typeof url !== 'string' || typeof title !== 'string') return undefined;
  return { action, url, title, ...(isPending === true && { isPending }) };
}
