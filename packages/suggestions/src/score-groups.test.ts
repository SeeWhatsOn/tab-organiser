import { describe, expect, it } from 'vitest';
import { scoreGroups, type GroupExpectation } from './evals';
import type { TabSnapshot } from './index';

const tabs: TabSnapshot[] = [
  tab(1, 'Python 3 docs'),
  tab(2, 'Python list sorting'),
  tab(3, 'Ball python care'),
  tab(4, 'Python tank heater'),
  tab(5, 'Dentist booking'),
];

const expected: GroupExpectation = {
  together: [
    [1, 2],
    [3, 4],
  ],
  apart: [[1, 3]],
  ungrouped: [5],
};

function tab(id: number, title: string): TabSnapshot {
  return { id, title, url: `https://example.com/${id}`, pinned: false, audible: false };
}

function group(name: string, tabIds: number[]) {
  return { name, tabIds, reason: 'Made up' };
}

describe('scoreGroups', () => {
  it('gives no marks for one group that holds every tab', () => {
    const { score } = scoreGroups([group('Everything', [1, 2, 3, 4, 5])], expected, tabs);
    expect(score).toBe(0);
  });

  it('gives no marks for suggesting no groups', () => {
    expect(scoreGroups([], expected, tabs).score).toBe(0);
  });

  it('gives full marks when every check passes', () => {
    const groups = [group('Coding', [1, 2]), group('Snakes', [3, 4])];
    expect(scoreGroups(groups, expected, tabs)).toEqual({
      score: 1,
      joined: { passed: 2, total: 2 },
      separate: { passed: 2, total: 2 },
      misses: [],
    });
  });

  it('lowers the score for each failed check and names the tabs', () => {
    const groups = [group('Python', [1, 2, 3])];
    expect(scoreGroups(groups, expected, tabs)).toEqual({
      score: 0.25,
      joined: { passed: 1, total: 2 },
      separate: { passed: 1, total: 2 },
      misses: [
        'Should be together: "Ball python care", "Python tank heater"',
        'Should be apart: "Python 3 docs", "Ball python care" in "Python"',
      ],
    });
  });

  it('gives part marks when only some of a set is grouped, and names the tab left out', () => {
    const groups = [group('Reading', [1, 2, 3])];
    expect(scoreGroups(groups, { together: [[1, 2, 3, 4]] }, tabs)).toMatchObject({
      joined: { passed: 2, total: 3 },
      misses: ['Should also be in "Reading": "Python tank heater"'],
    });
  });

  it('gives no marks for a set spread over separate groups', () => {
    const groups = [group('Coding', [1, 5]), group('Snakes', [2, 3])];
    expect(scoreGroups(groups, { together: [[1, 2]] }, tabs)).toMatchObject({
      score: 0,
      misses: ['Should be together: "Python 3 docs", "Python list sorting"'],
    });
  });

  it('says which group a tab that fits nowhere was put in', () => {
    const groups = [group('Coding', [1, 2]), group('Snakes', [3, 4, 5])];
    expect(scoreGroups(groups, expected, tabs).misses).toEqual([
      'Should be left out: "Dentist booking" is in "Snakes"',
    ]);
  });

  it('ignores tabs the case says nothing about', () => {
    const groups = [group('Coding', [1, 2, 4])];
    expect(scoreGroups(groups, { together: [[1, 2]] }, tabs).score).toBe(1);
  });
});
