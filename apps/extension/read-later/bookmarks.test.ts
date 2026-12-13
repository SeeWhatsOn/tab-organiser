import { describe, expect, it } from 'vitest';
import { saveToBookmarks, type BookmarkNode, type BookmarksApi } from './bookmarks';
import type { ReadLaterItem } from './read-later-list';

function item(url: string, title = 'Page'): ReadLaterItem {
  return { url, title, savedAt: Date.UTC(2026, 9, 6) };
}

type StoredNode = BookmarkNode & { parentId?: string };

/** Acts like Chrome: rewrites URLs to their standard form and gives each node an id. */
function fakeBookmarks(nodes: StoredNode[] = []) {
  const api: BookmarksApi = {
    search: async ({ title }) => nodes.filter((node) => node.title === title),
    getChildren: async (id) => nodes.filter((node) => node.parentId === id),
    create: async ({ parentId, title, url }) => {
      const node = {
        id: `new-${nodes.length}`,
        parentId,
        title,
        url: url === undefined ? undefined : new URL(url).href,
      };
      nodes.push(node);
      return node;
    },
  };
  return { api, nodes };
}

const folder = { id: 'folder', title: 'Read later' };

describe('saveToBookmarks', () => {
  it('creates the folder when missing and saves every item in it', async () => {
    const { api, nodes } = fakeBookmarks();
    const result = await saveToBookmarks([item('https://example.com/a', 'A')], api);
    expect(result).toEqual({ added: 1, skipped: 0 });
    expect(nodes).toEqual([
      { id: 'new-0', parentId: undefined, title: 'Read later', url: undefined },
      { id: 'new-1', parentId: 'new-0', title: 'A', url: 'https://example.com/a' },
    ]);
  });

  it('uses the existing folder and skips URLs already in it', async () => {
    const { api, nodes } = fakeBookmarks([
      folder,
      { id: '1', parentId: 'folder', title: 'Old title', url: 'https://example.com/a' },
    ]);
    const items = [item('https://example.com/a'), item('https://example.com/b')];
    expect(await saveToBookmarks(items, api)).toEqual({ added: 1, skipped: 1 });
    expect(nodes.map((node) => node.url)).toEqual([
      undefined,
      'https://example.com/a',
      'https://example.com/b',
    ]);
  });

  it('adds nothing the second time, even when Chrome rewrote the URL', async () => {
    const { api } = fakeBookmarks();
    const items = [item('https://example.com'), item('https://EXAMPLE.com/a')];
    await saveToBookmarks(items, api);
    expect(await saveToBookmarks(items, api)).toEqual({ added: 0, skipped: 2 });
  });

  it('skips two saved URLs that Chrome treats as the same', async () => {
    const { api } = fakeBookmarks([folder]);
    const items = [item('https://example.com'), item('https://example.com/')];
    expect(await saveToBookmarks(items, api)).toEqual({ added: 1, skipped: 1 });
  });

  it('still saves a URL that is bookmarked somewhere else', async () => {
    const { api } = fakeBookmarks([
      folder,
      { id: '1', parentId: 'other', title: 'A', url: 'https://example.com/a' },
    ]);
    expect(await saveToBookmarks([item('https://example.com/a')], api)).toEqual({
      added: 1,
      skipped: 0,
    });
  });

  it('does not mistake a bookmark named "Read later" for the folder', async () => {
    const { api, nodes } = fakeBookmarks([
      { id: '1', parentId: 'other', title: 'Read later', url: 'https://example.com/tips' },
    ]);
    await saveToBookmarks([item('https://example.com/a')], api);
    expect(nodes.at(-1)?.parentId).toBe('new-1');
  });

  it('passes on an error from Chrome', async () => {
    const { api } = fakeBookmarks([folder]);
    const failing: BookmarksApi = {
      ...api,
      create: async () => {
        throw new Error('bookmarks are read-only');
      },
    };
    await expect(saveToBookmarks([item('https://example.com/a')], failing)).rejects.toThrow(
      'bookmarks are read-only',
    );
  });
});
