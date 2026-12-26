import type { SavedValue, SharedValue } from '../saved-values/saved-value';
import { isWebPage, tabsInView, type OpenTab } from './open-tab';

/** Chrome opens the tabs from last time within about this long of starting. */
const RESTORING_MS = 60_000;

type LastUse = [url: string, time: number];
/** `before` is what was known when this browser session began. */
type SessionStart = { before: LastUse[]; startedAt?: number };

/**
 * Remembers when each page was last used while Chrome is closed. After a restart, Chrome says every
 * restored tab was used just now, so time away would never count.
 */
export type LastUseBeforeRestart = {
  /** Call when the browser starts. */
  started(now: number): Promise<void>;
  /** Saves when each open page was last used. Tabs in view count as used now. */
  save(tabs: readonly OpenTab[], now: number): Promise<void>;
  /** Gives restored tabs the time they were last used before the restart. */
  apply(tabs: OpenTab[]): Promise<OpenTab[]>;
};

/** Creates it on top of a value that is kept, and one that is cleared when the browser closes. */
export function createLastUseBeforeRestart(
  kept: SavedValue,
  session: SharedValue,
): LastUseBeforeRestart {
  // Taken before the first save of a session, which would replace the times from last time.
  async function begin(): Promise<SessionStart> {
    const stored = await session.get();
    if (stored !== undefined) return parseStart(stored);
    const start: SessionStart = { before: parseUses(await kept.get()) };
    await session.set(start);
    return start;
  }

  return {
    started: (now) =>
      session.inTurn(async () => {
        await session.set({ ...(await begin()), startedAt: now });
      }),

    save: (tabs, now) =>
      session.inTurn(async () => {
        await begin();
        const inView = tabsInView(tabs);
        const uses = new Map<string, number>();
        for (const { id, url, incognito, lastAccessed } of tabs) {
          const time = inView.has(id) ? now : lastAccessed;
          if (incognito || !isWebPage(url) || time === undefined) continue;
          uses.set(url, Math.max(time, uses.get(url) ?? 0));
        }
        await kept.set([...uses]);
      }),

    async apply(tabs) {
      const { before, startedAt } = parseStart(await session.get());
      if (startedAt === undefined) return tabs;
      const uses = new Map(before);
      return tabs.map((tab) => {
        const { url, lastAccessed } = tab;
        const time = uses.get(url);
        if (time === undefined || lastAccessed === undefined || time >= lastAccessed) return tab;
        const isRestored = Math.abs(lastAccessed - startedAt) <= RESTORING_MS;
        return isRestored ? { ...tab, lastAccessed: time } : tab;
      });
    },
  };
}

function parseStart(stored: unknown): SessionStart {
  const { before, startedAt }: Record<string, unknown> =
    typeof stored === 'object' && stored !== null ? { ...stored } : {};
  return { before: parseUses(before), ...(typeof startedAt === 'number' && { startedAt }) };
}

function parseUses(stored: unknown): LastUse[] {
  if (!Array.isArray(stored)) return [];
  return (stored as unknown[]).flatMap((value): LastUse[] => {
    if (!Array.isArray(value)) return [];
    const [url, time]: unknown[] = value;
    return typeof url === 'string' && typeof time === 'number' ? [[url, time]] : [];
  });
}
