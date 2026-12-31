import { describe, expect, it } from 'vitest';
import { listTaskTabs, type TaskTabSources } from './list-task-tabs';

const cards = [
  { id: 'card-1', name: 'Noodles' },
  { id: 'card-2', name: 'Travel' },
];

function page(name: string) {
  return { url: `https://${name}.test/`, title: name };
}

function list(sources: Partial<TaskTabSources>) {
  return listTaskTabs({
    cards,
    openTabs: [],
    sessions: [],
    parkedTabs: [],
    readLater: [],
    ...sources,
  });
}

describe('listTaskTabs', () => {
  it('lists the open tabs of a task as live', () => {
    const { byCard, withoutTask } = list({ openTabs: [{ ...page('ramen'), task: 'noodles' }] });
    expect(byCard.get('card-1')).toEqual([{ ...page('ramen'), liveCount: 1, isSaved: false }]);
    expect(byCard.get('card-2')).toEqual([]);
    expect(withoutTask).toEqual([]);
  });

  it('lists pages from sessions and parked tabs as saved', () => {
    const { byCard } = list({
      sessions: [
        { cardId: 'card-1', task: 'Old name', pages: [page('ramen')] },
        { task: 'Noodles', pages: [page('udon')] },
      ],
      parkedTabs: [{ ...page('soba'), task: 'Noodles' }],
    });
    expect(byCard.get('card-1')).toEqual(
      ['ramen', 'udon', 'soba'].map((name) => ({ ...page(name), liveCount: 0, isSaved: true })),
    );
  });

  it('lists a page that is open and saved once, as both', () => {
    const { byCard, withoutTask } = list({
      openTabs: [{ ...page('ramen'), task: 'Noodles' }],
      sessions: [{ cardId: 'card-1', pages: [page('ramen')] }],
      readLater: [page('ramen')],
    });
    expect(byCard.get('card-1')).toEqual([{ ...page('ramen'), liveCount: 1, isSaved: true }]);
    expect(withoutTask).toEqual([]);
  });

  it('knows a saved page is open even if its tab has another task', () => {
    const { byCard } = list({
      openTabs: [{ ...page('ramen'), task: 'Travel' }],
      sessions: [{ cardId: 'card-1', pages: [page('ramen')] }],
    });
    const row = { ...page('ramen'), liveCount: 1, isSaved: true };
    expect(byCard.get('card-1')).toEqual([row]);
    expect(byCard.get('card-2')).toEqual([row]);
  });

  it('counts the same page open twice', () => {
    const tab = { ...page('ramen'), task: 'Noodles' };
    const { byCard } = list({ openTabs: [tab, tab] });
    expect(byCard.get('card-1')).toEqual([{ ...page('ramen'), liveCount: 2, isSaved: false }]);
  });

  it('keeps everything that is on no card in a list of its own', () => {
    const { withoutTask } = list({
      openTabs: [page('news')],
      sessions: [{ pages: [page('focus')] }, { cardId: 'deleted', pages: [page('old')] }],
      parkedTabs: [page('parked'), { ...page('other'), task: 'No card' }],
      readLater: [page('later')],
    });
    expect(withoutTask.map(({ title }) => title)).toEqual([
      'news',
      'focus',
      'old',
      'parked',
      'other',
      'later',
    ]);
  });
});
