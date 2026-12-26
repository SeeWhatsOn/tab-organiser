import { describe, expect, it } from 'vitest';
import type { SharedValue } from '../../saved-values/saved-value';
import { createActivityLog, type LoggedPage } from './activity-log';

const NOW = Date.UTC(2026, 9, 6, 12);
const DAY = 24 * 60 * 60_000;

function page(name: string | number): LoggedPage {
  return { action: 'park', url: `https://example.com/${name}`, title: `Page ${name}` };
}

const grouped = (id: number): LoggedPage => ({ ...page(id), action: 'group', group: 'Japan' });

const many = (count: number) => Array.from({ length: count }, (_, index) => page(index));

function setUp(stored?: unknown) {
  let value = stored;
  const store: SharedValue = {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    inTurn: (change) => change(),
  };
  return createActivityLog(store);
}

describe('createActivityLog', () => {
  it('is empty at first', async () => {
    expect(await setUp().list()).toEqual([]);
  });

  it('keeps the pages that were acted on, and drops the rest', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1), page(2)]);
    await log.settle(NOW, [page(1)]);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(1)] }]);
  });

  it('adds each batch of a run to the same entry', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, [page(1)]);
    await log.plan(NOW, [page(2)]);
    await log.settle(NOW, [page(2)]);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(1), page(2)] }]);
  });

  it('lists a page once when a run parks two tabs on it', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1), page(1)]);
    await log.settle(NOW, [page(1)]);
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, []);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(1)] }]);
  });

  it('keeps sleeping and parking apart when a run does both to tabs on one page', async () => {
    const log = setUp();
    const asleep: LoggedPage = { ...page(1), action: 'sleep' };
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, [page(1)]);
    await log.plan(NOW, [asleep]);
    expect(await log.unfinished()).toEqual([{ at: NOW, pages: [asleep] }]);
    await log.settle(NOW, [asleep]);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(1), asleep] }]);
  });

  it('logs a page that was parked after its tab moved on from the planned one', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, [page('next')]);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page('next')] }]);
  });

  it('forgets a run that did nothing', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, []);
    expect(await log.list()).toEqual([]);
  });

  it('finds runs that were cut off, and leaves their pages out until they are settled', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1), page(2)]);
    expect(await log.unfinished()).toEqual([{ at: NOW, pages: [page(1), page(2)] }]);
    expect(await log.list()).toEqual([]);
    await log.settle(NOW, [page(2)]);
    expect(await log.unfinished()).toEqual([]);
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(2)] }]);
  });

  it('records why a run stopped', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, [page(1)]);
    await log.addProblem(NOW, 'Storage is full');
    expect(await log.list()).toEqual([{ at: NOW, pages: [page(1)], problem: 'Storage is full' }]);
  });

  it('shows a problem that keeps happening once, with the latest time', async () => {
    const log = setUp();
    await log.addProblem(NOW, 'Damaged list');
    await log.addProblem(NOW + 1, 'Damaged list');
    await log.addProblem(NOW + 2, 'Storage is full');
    expect(await log.list()).toEqual([
      { at: NOW + 2, pages: [], problem: 'Storage is full' },
      { at: NOW + 1, pages: [], problem: 'Damaged list' },
    ]);
  });

  it('keeps the newest 50 runs', async () => {
    const log = setUp();
    for (let run = 0; run < 60; run += 1) {
      await log.plan(NOW + run, [page(run)]);
      await log.settle(NOW + run, [page(run)]);
    }
    const runs = await log.list();
    expect(runs).toHaveLength(50);
    expect(runs[0]?.at).toBe(NOW + 59);
  });

  it('keeps about 1,000 pages, but never cuts a run short', async () => {
    const log = setUp();
    const pageCounts: number[][] = [];
    for (const [run, count] of [400, 600, 600, 1500].entries()) {
      await log.plan(NOW + run, many(count));
      await log.settle(NOW + run, many(count));
      pageCounts.push((await log.list()).map(({ pages }) => pages.length));
    }
    expect(pageCounts).toEqual([[400], [600, 400], [600], [1500]]);
  });

  it('forgets runs after 30 days', async () => {
    const log = setUp();
    await log.plan(NOW, [page(1)]);
    await log.settle(NOW, [page(1)]);
    await log.plan(NOW + 30 * DAY, [page(2)]);
    await log.settle(NOW + 30 * DAY, [page(2)]);
    expect((await log.list()).map(({ at }) => at)).toEqual([NOW + 30 * DAY]);
  });

  it('can be cleared', async () => {
    const log = setUp();
    await log.addProblem(NOW, 'Storage is full');
    await log.clear();
    expect(await log.list()).toEqual([]);
  });

  it('skips damaged entries and keeps the rest', async () => {
    const good = { at: NOW, pages: [page(1)] };
    const log = setUp([
      null,
      { at: 'noon', pages: [] },
      { at: NOW - 1, pages: 'none' },
      { ...good, pages: [page(1), { url: 'x' }, { ...page(2), action: 'launch' }] },
    ]);
    expect(await log.list()).toEqual([good]);
    expect(await setUp('broken').list()).toEqual([]);
  });

  it('keeps groups and saved sessions apart, with what undoing them needs', async () => {
    const log = setUp();
    const kyoto = { url: 'https://example.com/1', title: 'Page 1', group: 'Japan' };
    const done = [
      { ...kyoto, action: 'group' as const },
      { ...kyoto, action: 'save' as const, sessionId: 'session-1' },
      { ...kyoto, action: 'save' as const, sessionId: 'session-2' },
    ];
    await log.plan(NOW, [{ ...kyoto, action: 'save' }]);
    await log.settle(NOW, done);
    expect((await log.list())[0]?.pages).toEqual(done);
  });

  it('remembers which pages of a run were undone', async () => {
    const log = setUp();
    await log.settle(NOW, []);
    await log.plan(NOW, [grouped(1), grouped(2)]);
    await log.settle(NOW, [grouped(1), grouped(2)]);
    await log.markUndone(NOW, [grouped(1)]);
    expect((await log.list())[0]?.pages).toEqual([{ ...grouped(1), isUndone: true }, grouped(2)]);
  });

  it('keeps a note on a run that did nothing else', async () => {
    const log = setUp();
    await log.addNote(NOW, 'The first run only groups tabs.');
    expect(await log.list()).toEqual([
      { at: NOW, pages: [], note: 'The first run only groups tabs.' },
    ]);
  });
});
