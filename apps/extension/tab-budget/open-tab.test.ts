import { describe, expect, it } from 'vitest';
import { leaveOutOwnPages, tabsInView, type OpenTab } from './open-tab';

const OWN = 'chrome-extension://abc/';

function tab(id: number, url: string, change: Partial<OpenTab> = {}): OpenTab {
  return {
    id,
    url,
    title: `Page ${id}`,
    lastAccessed: 0,
    pinned: false,
    audible: false,
    active: false,
    incognito: false,
    ...change,
  };
}

describe('leaveOutOwnPages', () => {
  it("leaves out the extension's own pages, and nothing else", () => {
    const tabs = [
      tab(1, 'https://example.com/'),
      tab(2, `${OWN}overview.html#saved`),
      tab(3, `${OWN}options.html`),
      tab(4, 'chrome-extension://other/page.html'),
      tab(5, 'chrome://settings/'),
    ];
    expect(leaveOutOwnPages(tabs, OWN).map(({ id }) => id)).toEqual([1, 4, 5]);
  });

  it('still counts a tab as in view when it is shown beside one of those pages', () => {
    const tabs = [
      tab(1, `${OWN}overview.html`, { active: true, splitViewId: 7 }),
      tab(2, 'https://example.com/', { splitViewId: 7 }),
      tab(3, 'https://example.com/other'),
    ];
    expect([...tabsInView(leaveOutOwnPages(tabs, OWN))]).toEqual([2]);
  });
});
