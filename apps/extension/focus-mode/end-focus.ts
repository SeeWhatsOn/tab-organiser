import type { OpenPage, ParkList } from '../park-list/park-list';
import type { RestoreCounts } from '../park-list/restore-tabs';

/** The Chrome calls that ending a focus needs, so tests can pass a fake. */
export type EndFocusApi = {
  readOpenPages(): Promise<OpenPage[]>;
  /** Stops Autopilot and nudges from acting on the tabs the moment they are back. */
  holdOff(): Promise<void>;
  /** Opens parked tabs in the background, taking each off the list once it is open. */
  restore(urls: string[]): Promise<RestoreCounts>;
};

/**
 * Brings back the tabs of one focus that are still parked. Any that won't open stay set aside, so
 * the focus stays on and this can be called again.
 */
export async function endFocus(
  startedAt: number,
  list: ParkList,
  { readOpenPages, holdOff, restore }: EndFocusApi,
): Promise<RestoreCounts> {
  const parked = await list.list(await readOpenPages());
  const urls = parked.filter(({ focus }) => focus?.startedAt === startedAt).map(({ url }) => url);
  // The user asked for their tabs, so a setting that can't be saved doesn't stop this.
  await holdOff().catch(() => undefined);

  // A tab that never closed would otherwise bring the focus back once it does.
  await list.change((tabs) => {
    const isStillOpen = ({ url, focus }: (typeof tabs)[number]) =>
      focus?.startedAt === startedAt && !urls.includes(url);
    if (!tabs.some(isStillOpen)) return tabs;
    return tabs.map((tab) => {
      const { focus: _, ...rest } = tab;
      return isStillOpen(tab) ? rest : tab;
    });
  });
  return restore(urls);
}
