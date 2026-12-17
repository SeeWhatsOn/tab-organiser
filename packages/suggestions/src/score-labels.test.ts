import { describe, expect, it } from 'vitest';
import { scoreLabels } from './evals';
import type { TabSnapshot } from './index';

const tabs: TabSnapshot[] = [
  tab(1, 'Sprint board'),
  tab(2, 'Pull request'),
  tab(3, 'Oven gloves'),
  tab(4, 'Boiler service'),
  tab(5, 'Weather'),
];
const expected = { work: [1, 2], home: [3, 4] };

function tab(id: number, title: string): TabSnapshot {
  return { id, title, url: `https://example.com/${id}`, pinned: false, audible: false };
}

function answer(labels: Record<number, string>): Map<number, string> {
  return new Map(Object.entries(labels).map(([id, label]) => [Number(id), label]));
}

describe('scoreLabels', () => {
  it('gives full marks when every listed tab is right, and ignores the others', () => {
    const labels = answer({ 1: 'work', 2: 'work', 3: 'home', 4: 'home', 5: 'work' });
    expect(scoreLabels(labels, expected, tabs)).toEqual({
      score: 1,
      passed: 4,
      total: 4,
      misses: [],
    });
  });

  it('gives no marks for the same answer everywhere, or for no answers', () => {
    const allWork = answer({ 1: 'work', 2: 'work', 3: 'work', 4: 'work' });
    expect(scoreLabels(allWork, expected, tabs).score).toBe(0);
    expect(scoreLabels(new Map(), expected, tabs).score).toBe(0);
  });

  it('lowers the score for each wrong tab and says what it should have been', () => {
    const labels = answer({ 1: 'work', 2: 'home', 3: 'home' });
    expect(scoreLabels(labels, expected, tabs)).toEqual({
      score: 0.25,
      passed: 2,
      total: 4,
      misses: [
        '"Pull request" should be work, not home',
        '"Boiler service" should be home, but got no answer',
      ],
    });
  });

  it('gives no marks if one tab with a label that must never be missed is wrong', () => {
    const labels = answer({ 1: 'work', 2: 'home', 3: 'home', 4: 'home' });
    expect(scoreLabels(labels, expected, tabs, 'work').score).toBe(0);
    expect(scoreLabels(labels, expected, tabs, 'home').score).toBe(0.5);
  });
});
