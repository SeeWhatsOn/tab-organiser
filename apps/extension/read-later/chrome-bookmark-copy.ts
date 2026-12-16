import { createBookmarkCopy } from './bookmark-copy';
import { saveToBookmarks } from './bookmarks';
import type { ReadLaterItem } from './read-later-list';

const STORAGE_KEY = 'copyToBookmarks';

/** Saves pages to the "Read later" bookmark folder, skipping pages already in it. */
export async function saveToChromeBookmarks(
  pages: readonly Pick<ReadLaterItem, 'title' | 'url'>[],
): Promise<{ added: number; skipped: number }> {
  // One at a time, even across pages, so two quick saves can't create the folder twice.
  return await navigator.locks.request('bookmarks', () =>
    saveToBookmarks(pages, browser.bookmarks),
  );
}

/** The saved setting that copies saved and parked tabs to bookmarks. */
export const bookmarkCopy = createBookmarkCopy(
  {
    async get() {
      const stored: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
      return stored[STORAGE_KEY];
    },
    async set(isOn) {
      await browser.storage.local.set({ [STORAGE_KEY]: isOn });
    },
  },
  saveToChromeBookmarks,
);
