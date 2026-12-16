import type { ReadLaterItem } from './read-later-list';

const FOLDER_TITLE = 'Read later';

/** The parts of a Chrome bookmark or folder used here. Folders have no URL. */
export type BookmarkNode = { id: string; title: string; url?: string };

/** The parts of `chrome.bookmarks` used here, so tests can pass a fake. */
export type BookmarksApi = {
  search(query: { title: string }): Promise<BookmarkNode[]>;
  getChildren(id: string): Promise<BookmarkNode[]>;
  create(bookmark: { parentId?: string; title: string; url?: string }): Promise<BookmarkNode>;
};

/** Saves items into the "Read later" folder, creating it if missing and skipping URLs in it. */
export async function saveToBookmarks(
  items: readonly Pick<ReadLaterItem, 'title' | 'url'>[],
  bookmarks: BookmarksApi,
): Promise<{ added: number; skipped: number }> {
  const folder = await findOrCreateFolder(bookmarks);
  const children = await bookmarks.getChildren(folder.id);
  const savedUrls = new Set(children.flatMap(({ url }) => (url ? [standardUrl(url)] : [])));

  let added = 0;
  for (const { title, url } of items) {
    const key = standardUrl(url);
    if (savedUrls.has(key)) continue;
    await bookmarks.create({ parentId: folder.id, title, url });
    savedUrls.add(key);
    added += 1;
  }
  return { added, skipped: items.length - added };
}

async function findOrCreateFolder(bookmarks: BookmarksApi): Promise<BookmarkNode> {
  const matches = await bookmarks.search({ title: FOLDER_TITLE });
  const folder = matches.find((node) => node.url === undefined && node.title === FOLDER_TITLE);
  // With no parent given, Chrome puts the folder in "Other bookmarks".
  return folder ?? bookmarks.create({ title: FOLDER_TITLE });
}

// Chrome rewrites bookmark URLs (`https://a.com` becomes `https://a.com/`), so compare that form.
function standardUrl(url: string): string {
  return URL.canParse(url) ? new URL(url).href : url;
}
