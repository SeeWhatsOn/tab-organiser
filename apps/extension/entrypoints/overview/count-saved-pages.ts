type Page = { url: string };

/**
 * How many different pages are saved in sessions, parked tabs and the Read later list together.
 * Undefined until all three are read, because a lower count would look like lost tabs.
 */
export function countSavedPages(
  sessions: readonly { pages: readonly Page[] }[] | undefined,
  parkedTabs: readonly Page[] | undefined,
  readLater: readonly Page[] | undefined,
): number | undefined {
  if (!sessions || !parkedTabs || !readLater) return undefined;
  const pages = [...sessions.flatMap((session) => session.pages), ...parkedTabs, ...readLater];
  return new Set(pages.map(({ url }) => url)).size;
}
