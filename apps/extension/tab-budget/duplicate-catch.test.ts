import { describe, expect, it } from 'vitest';
import { createDuplicateCatch } from './duplicate-catch';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { OpenTab } from '../open-tabs/open-tab';

const NOW = Date.UTC(2026, 9, 6, 12, 0, 0);
const SECOND = 1000;
const HOUR = 60 * 60 * SECOND;
const PAGE = 'https://example.com/page';
const SETTINGS = { maxTabs: 30, maxTopics: 8, protectedSites: [], nudges: true };

function tab(overrides: Partial<OpenTab> & { id: number }): OpenTab {
  return {
    url: `https://example.com/${overrides.id}`,
    title: '',
    lastAccessed: NOW - overrides.id * HOUR,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    windowId: 1,
    ...overrides,
  };
}

/** The tab that was just opened. It is in view, and more recently used than any other. */
function newTab(url: string): OpenTab {
  return tab({ id: 9, url, active: true, lastAccessed: NOW });
}

const EXISTING = tab({ id: 1, url: PAGE });

function setUp() {
  const saved = {
    watched: fakeSavedValue(),
    offered: fakeSavedValue(),
    dismissed: fakeSavedValue(),
  };
  return { saved, duplicates: createDuplicateCatch(saved) };
}

/** Opens tab 9 on `url` next to `others`, and says whether an offer was made. */
async function open(
  duplicates: ReturnType<typeof createDuplicateCatch>,
  { url = PAGE, others = [EXISTING], now = NOW, settings = SETTINGS } = {},
): Promise<boolean> {
  await duplicates.opened(newTab(''));
  return duplicates.loaded(9, [...others, newTab(url)], settings, now);
}

describe('duplicate catch: when it offers', () => {
  it('offers the tab that already has the page, and gives it when accepted', async () => {
    const { duplicates } = setUp();
    expect(await open(duplicates)).toBe(true);
    const tabs = [EXISTING, newTab(PAGE)];
    expect((await duplicates.accept(tabs, SETTINGS, NOW))?.id).toBe(1);
    expect(await duplicates.accept(tabs, SETTINGS, NOW)).toBeUndefined();
  });

  it('offers nothing for a page that is not open yet', async () => {
    expect(await open(setUp().duplicates, { url: 'https://example.com/new' })).toBe(false);
  });

  it('ignores a page loading in a tab that was already open', async () => {
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await setUp().duplicates.loaded(9, tabs, SETTINGS, NOW)).toBe(false);
  });

  it('offers nothing when nudges are off', async () => {
    const settings = { ...SETTINGS, nudges: false };
    expect(await open(setUp().duplicates, { settings })).toBe(false);
  });

  it.each(['', 'about:blank', 'chrome://newtab/', 'chrome://extensions/'])(
    'does not treat two tabs on %j as the same page',
    async (url) => {
      expect(await open(setUp().duplicates, { url, others: [tab({ id: 1, url })] })).toBe(false);
    },
  );

  it('keeps private and normal tabs apart', async () => {
    const { duplicates } = setUp();
    expect(await open(duplicates, { others: [{ ...EXISTING, incognito: true }] })).toBe(false);
    await duplicates.opened({ id: 8, incognito: true });
    const privateTab = tab({ id: 8, url: PAGE, incognito: true });
    expect(await duplicates.loaded(8, [EXISTING, privateTab], SETTINGS, NOW)).toBe(false);
  });

  it('offers nothing when the user is already looking at the other copy', async () => {
    const { duplicates } = setUp();
    await duplicates.opened(newTab(''));
    const tabs = [
      { ...EXISTING, active: true },
      { ...newTab(PAGE), active: false },
    ];
    expect(await duplicates.loaded(9, tabs, SETTINGS, NOW)).toBe(false);
  });

  it('prefers a protected copy, such as a pinned tab, over a newer one', async () => {
    const { duplicates } = setUp();
    const others = [EXISTING, tab({ id: 2, url: PAGE, pinned: true })];
    await open(duplicates, { others });
    expect((await duplicates.accept([...others, newTab(PAGE)], SETTINGS, NOW))?.id).toBe(2);
  });
});

describe('duplicate catch: pages that arrive late', () => {
  it('waits on a new-tab page until the user goes somewhere', async () => {
    const { duplicates } = setUp();
    expect(await open(duplicates, { url: 'chrome://newtab/' })).toBe(false);
    const later = NOW + HOUR;
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await duplicates.loaded(9, tabs, SETTINGS, later)).toBe(true);
  });

  it('follows a redirect that happens soon after the first page', async () => {
    const { duplicates } = setUp();
    expect(await open(duplicates, { url: 'https://short.test/x' })).toBe(false);
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await duplicates.loaded(9, tabs, SETTINGS, NOW + 10 * SECOND)).toBe(true);
  });

  it('stops watching after that, so ordinary browsing in the tab is left alone', async () => {
    const { duplicates } = setUp();
    await open(duplicates, { url: 'https://example.com/new' });
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await duplicates.loaded(9, tabs, SETTINGS, NOW + 10 * SECOND + 1)).toBe(false);
  });

  it('keeps watching when Chrome restarts the service worker', async () => {
    const { duplicates, saved } = setUp();
    await duplicates.opened(newTab(''));
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await createDuplicateCatch(saved).loaded(9, tabs, SETTINGS, NOW)).toBe(true);
  });
});

describe('duplicate catch: not nagging', () => {
  it('offers only once when the page reloads', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    const tabs = [EXISTING, newTab(PAGE)];
    expect(await duplicates.loaded(9, tabs, SETTINGS, NOW + SECOND)).toBe(false);
  });

  it('leaves a dismissed page alone for a day, but not other pages', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    await duplicates.dismiss(NOW);
    expect(await open(duplicates, { now: NOW + 24 * HOUR - 1 })).toBe(false);
    const other = 'https://example.com/other';
    expect(await open(duplicates, { url: other, others: [tab({ id: 2, url: other })] })).toBe(true);
    expect(await open(duplicates, { now: NOW + 24 * HOUR })).toBe(true);
  });
});

describe('duplicate catch: a tab that gets a new id when it goes to sleep', () => {
  it('still knows the new tab the offer was about', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    await duplicates.replaced(9, 90);
    const tabs = [EXISTING, { ...newTab(PAGE), id: 90 }];
    expect((await duplicates.accept(tabs, SETTINGS, NOW))?.id).toBe(1);
  });

  it('still watches a new tab that has not settled on a page', async () => {
    const { duplicates } = setUp();
    await duplicates.opened(newTab(''));
    await duplicates.replaced(9, 90);
    const tabs = [EXISTING, { ...newTab(PAGE), id: 90 }];
    expect(await duplicates.loaded(90, tabs, SETTINGS, NOW)).toBe(true);
  });
});

describe('duplicate catch: changes before the user answers', () => {
  it('withdraws the offer when the new tab is closed', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    expect(await duplicates.closed(5)).toBe(false);
    expect(await duplicates.closed(9)).toBe(true);
    expect(await duplicates.accept([EXISTING], SETTINGS, NOW)).toBeUndefined();
  });

  it('switches nowhere if the other tab has closed or moved on', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    const tabs = [tab({ id: 1, url: 'https://example.com/elsewhere' }), newTab(PAGE)];
    expect(await duplicates.accept(tabs, SETTINGS, NOW)).toBeUndefined();
  });

  it('still switches if the new tab has moved on', async () => {
    const { duplicates } = setUp();
    await open(duplicates);
    const tabs = [EXISTING, newTab('https://example.com/elsewhere')];
    expect((await duplicates.accept(tabs, SETTINGS, NOW))?.id).toBe(1);
  });
});
