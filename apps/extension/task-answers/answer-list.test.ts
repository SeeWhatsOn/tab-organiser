import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { SharedValue } from '../saved-values/saved-value';
import { createAnswerList } from './answer-list';

const RAMEN = { url: 'https://food.test/ramen', title: 'Ramen' };
const UDON = { url: 'https://food.test/udon', title: 'Udon' };

function fakeStore(initial?: unknown): SharedValue {
  return { ...fakeSavedValue(initial), inTurn: (change) => change() };
}

describe('createAnswerList', () => {
  it('keeps one answer for each page, the latest last', async () => {
    const answers = createAnswerList(fakeStore());
    await answers.add([
      { ...RAMEN, task: 'Noodles' },
      { ...UDON, task: 'Noodles' },
    ]);
    // Tracking doesn't make it another page.
    const moved = { url: `${RAMEN.url}?utm_source=mail`, title: 'Ramen' };
    await answers.add([{ ...moved, task: 'Dinner', notTask: 'Noodles' }]);
    expect(await answers.list()).toEqual([
      { ...UDON, task: 'Noodles' },
      { ...moved, task: 'Dinner', notTask: 'Noodles' },
    ]);
  });

  it('keeps a correction when the user later says the same task is right', async () => {
    const answers = createAnswerList(fakeStore());
    await answers.add([{ ...RAMEN, task: 'Dinner', notTask: 'Noodles' }]);
    await answers.add([{ ...RAMEN, task: 'dinner' }]);
    expect(await answers.list()).toEqual([{ ...RAMEN, task: 'dinner', notTask: 'Noodles' }]);
  });

  it('never saves a page that is not on the web', async () => {
    const answers = createAnswerList(fakeStore());
    await answers.add([{ url: 'chrome://newtab/', title: 'New Tab', task: 'Noodles' }]);
    expect(await answers.list()).toEqual([]);
  });

  it('drops the oldest yes before any correction once it is full', async () => {
    const answers = createAnswerList(fakeStore());
    await answers.add([{ ...RAMEN, task: 'Dinner', notTask: 'Noodles' }]);
    const many = Array.from({ length: 500 }, (_, index) => ({
      url: `https://many.test/${index}`,
      title: `Page ${index}`,
      task: 'Many',
    }));
    await answers.add(many);
    const kept = await answers.list();
    expect(kept).toHaveLength(500);
    expect(kept.map(({ title }) => title).slice(0, 2)).toEqual(['Ramen', 'Page 1']);
  });

  it('follows a task that is renamed, and forgets one that is deleted', async () => {
    const answers = createAnswerList(fakeStore());
    await answers.add([
      { ...RAMEN, task: 'Noodles' },
      { ...UDON, task: 'Dinner', notTask: 'Noodles' },
    ]);
    await answers.renameTask('noodles', 'Soups');
    expect(await answers.list()).toEqual([
      { ...RAMEN, task: 'Soups' },
      { ...UDON, task: 'Dinner', notTask: 'Soups' },
    ]);
    await answers.renameTask('Dinner', undefined);
    expect(await answers.list()).toEqual([{ ...RAMEN, task: 'Soups' }]);
  });

  it('skips damaged answers, and can be cleared', async () => {
    const good = { ...RAMEN, task: null };
    const answers = createAnswerList(
      fakeStore([good, { url: 4 }, { ...UDON, task: '' }, { ...UDON, task: 'A', notTask: 2 }]),
    );
    expect(await answers.list()).toEqual([good]);
    await answers.clear();
    expect(await answers.list()).toEqual([]);
  });
});
