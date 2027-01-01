import { describe, expect, it } from 'vitest';
import { countSavedPages } from './count-saved-pages';

const page = (url: string) => ({ url });

describe('countSavedPages', () => {
  it('counts every page in a session, not the session', () => {
    const sessions = [{ pages: [page('https://a.test/1'), page('https://a.test/2')] }];
    expect(countSavedPages(sessions, [page('https://b.test/')], [page('https://c.test/')])).toBe(4);
  });

  it('counts a page saved in several places once', () => {
    const same = page('https://a.test/1');
    expect(countSavedPages([{ pages: [same] }, { pages: [same] }], [same], [same])).toBe(1);
  });

  it('counts pages that differ only in a small part of the address', () => {
    const sessions = [{ pages: [page('https://a.test/?view=print'), page('https://a.test/')] }];
    expect(countSavedPages(sessions, [], [])).toBe(2);
  });

  it('gives no count while a list is not read, so it never looks like pages are gone', () => {
    expect(countSavedPages(undefined, [], [])).toBeUndefined();
    expect(countSavedPages([], undefined, [])).toBeUndefined();
    expect(countSavedPages([], [], undefined)).toBeUndefined();
  });
});
