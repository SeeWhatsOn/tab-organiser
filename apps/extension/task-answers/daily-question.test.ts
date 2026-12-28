import type { SavedTasks, TaskAnswer } from '@tab-organiser/suggestions';
import { describe, expect, it } from 'vitest';
import { fakeSavedValue } from '../saved-values/fake-saved-value';
import type { SharedValue } from '../saved-values/saved-value';
import { createDailyQuestion, findTasksToCheck, type TabToCheck } from './daily-question';

const NOW = Date.UTC(2026, 11, 28, 9);
const HOUR = 3_600_000;

function fakeStore(initial?: unknown): SharedValue {
  return { ...fakeSavedValue(initial), inTurn: (change) => change() };
}

describe('createDailyQuestion', () => {
  it('asks about one task a day at most', async () => {
    const question = createDailyQuestion(fakeStore());
    expect(await question.next(['Noodles', 'Trip'], NOW)).toBe('Noodles');
    await question.close(NOW);
    expect(await question.next(['Trip'], NOW + 23 * HOUR)).toBeUndefined();
    expect(await question.next(['Trip'], NOW + 24 * HOUR)).toBe('Trip');
  });

  it('shows the same question again until it is answered', async () => {
    const question = createDailyQuestion(fakeStore());
    await question.next(['Noodles'], NOW);
    expect(await question.next(['Trip', 'Noodles'], NOW + HOUR)).toBe('Noodles');
    expect(await question.next(['Trip', 'Noodles'], NOW + 30 * HOUR)).toBe('Noodles');
  });

  it('waits a day after the answer too, if the question was open for long', async () => {
    const question = createDailyQuestion(fakeStore());
    await question.next(['Noodles'], NOW);
    await question.close(NOW + 25 * HOUR);
    expect(await question.next(['Trip'], NOW + 26 * HOUR)).toBeUndefined();
    expect(await question.next(['Trip'], NOW + 49 * HOUR)).toBe('Trip');
  });

  it('drops a question about a task that is no longer open, and still waits a day', async () => {
    const question = createDailyQuestion(fakeStore());
    await question.next(['Noodles'], NOW);
    expect(await question.next(['Trip'], NOW + HOUR)).toBeUndefined();
    expect(await question.next(['Trip'], NOW + 25 * HOUR)).toBe('Trip');
  });

  it('asks about a task it has not asked about before first', async () => {
    const question = createDailyQuestion(fakeStore());
    await question.next(['Noodles', 'Trip'], NOW);
    await question.close(NOW);
    expect(await question.next(['Noodles', 'Trip'], NOW + 25 * HOUR)).toBe('Trip');
    await question.close(NOW + 25 * HOUR);
    expect(await question.next(['Noodles', 'Trip'], NOW + 50 * HOUR)).toBe('Noodles');
  });

  it('uses up no question when there is nothing to ask', async () => {
    const question = createDailyQuestion(fakeStore());
    expect(await question.next([], NOW)).toBeUndefined();
    expect(await question.next(['Trip'], NOW + 1)).toBe('Trip');
  });

  it('is on until turned off, and then never asks', async () => {
    const question = createDailyQuestion(fakeStore());
    expect(await question.isOn()).toBe(true);
    await question.turn(false);
    expect(await question.isOn()).toBe(false);
    expect(await question.next(['Noodles'], NOW)).toBeUndefined();
    await question.turn(true);
    expect(await question.next(['Noodles'], NOW)).toBe('Noodles');
  });

  it('counts a damaged setting as off, as the user may have turned it off', async () => {
    const question = createDailyQuestion(fakeStore({ isOn: 'yes' }));
    expect(await question.isOn()).toBe(false);
    expect(await question.next(['Noodles'], NOW)).toBeUndefined();
  });

  it('forgets the tasks it asked about, but not that it asked today', async () => {
    const store = fakeStore();
    const question = createDailyQuestion(store);
    await question.next(['Noodles'], NOW);
    await question.forgetTasks();
    expect(JSON.stringify(await store.get())).not.toContain('Noodles');
    expect(await question.next(['Noodles'], NOW + HOUR)).toBeUndefined();
  });

  it('is not silenced for good by a clock that was wrong', async () => {
    const question = createDailyQuestion(fakeStore());
    await question.next(['Noodles'], NOW + 1000 * 24 * HOUR);
    await question.close(NOW + 1000 * 24 * HOUR);
    expect(await question.next(['Trip'], NOW)).toBe('Trip');
  });
});

/** Pages a model put in a task. */
function sorted(task: string, ...names: string[]): SavedTasks {
  return new Map(names.map((name) => [key(name), task]));
}

function key(name: string): string {
  return JSON.stringify(['https://site.test', `/${name}`, [], '']);
}

describe('findTasksToCheck', () => {
  let nextId = 1;
  const tab = (task: string | undefined, name: string, state: Partial<TabToCheck> = {}) => ({
    id: nextId++,
    url: `https://site.test/${name}`,
    title: name,
    incognito: false,
    ...(task && { task }),
    ...state,
  });

  it('finds open tasks that a model sorted, those with most unchecked pages first', () => {
    const tabs = ['a', 'b'].map((name) => tab('Trip', name));
    const more = ['c', 'd', 'e'].map((name) => tab('Noodles', name));
    const saved = new Map([...sorted('Trip', 'a', 'b'), ...sorted('Noodles', 'c', 'd', 'e')]);
    const found = findTasksToCheck([...tabs, ...more], saved, []);
    expect(found.map(({ task }) => task)).toEqual(['Noodles', 'Trip']);
    expect(found[0]?.tabs.map(({ title }) => title)).toEqual(['c', 'd', 'e']);
  });

  it('leaves out groups the user made, and tasks they have checked already', () => {
    const tabs = [tab('Mine', 'a'), tab('Mine', 'b'), tab('Trip', 'c'), tab('Trip', 'd')];
    const answers: TaskAnswer[] = ['c', 'd'].map((name) => ({
      url: `https://site.test/${name}`,
      title: name,
      task: 'Trip',
    }));
    expect(findTasksToCheck(tabs, sorted('Trip', 'c', 'd'), answers)).toEqual([]);
  });

  it('needs two pages, and never counts an incognito tab or the same page twice', () => {
    const saved = sorted('Trip', 'a', 'b');
    expect(
      findTasksToCheck([tab('Trip', 'a'), tab('Trip', 'b', { incognito: true })], saved, []),
    ).toEqual([]);
    expect(findTasksToCheck([tab('Trip', 'a'), tab('Trip', 'a')], saved, [])).toEqual([]);
  });
});
