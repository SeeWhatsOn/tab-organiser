import { describe, expect, it } from 'vitest';
import { budgetBadge } from './budget-badge';

function badge(count: number, max: number) {
  return budgetBadge({ count, max, over: Math.max(0, count - max) });
}

describe('budgetBadge', () => {
  it.each([
    [1, 30, 'green'],
    [23, 30, 'green'],
    [24, 30, 'amber'],
    [30, 30, 'amber'],
    [31, 30, 'red'],
    [1, 1, 'amber'],
    [2, 1, 'red'],
  ])('%i tabs with a budget of %i is %s', (count, max, level) => {
    expect(badge(count, max)).toMatchObject({ text: String(count), level });
  });

  it('fits a huge count into four characters', () => {
    expect(badge(999, 30).text).toBe('999');
    expect(badge(1000, 30).text).toBe('999+');
  });

  it('says the same in words, for people who cannot see the colour', () => {
    expect(badge(34, 30).title).toBe('Tab Overdrive: 34 tabs open, 4 over your budget of 30');
    expect(badge(1, 30).title).toBe('Tab Overdrive: 1 tab open, budget 30');
  });

  it('is red when over the topic budget, and says so', () => {
    const tabs = { count: 12, max: 30, over: 0 };
    const over = budgetBadge(tabs, { count: 9, max: 8, over: 1 });
    expect(over).toMatchObject({ text: '12', level: 'red' });
    expect(over.title).toBe(
      'Tab Overdrive: 12 tabs open, budget 30. 9 topics, 1 over your budget of 8',
    );
    const within = budgetBadge(tabs, { count: 1, max: 8, over: 0 });
    expect(within).toMatchObject({ level: 'green' });
    expect(within.title).toBe('Tab Overdrive: 12 tabs open, budget 30. 1 topic, budget 8');
  });

  it('leaves topics out until there are some', () => {
    const none = { count: 0, max: 8, over: 0 };
    expect(budgetBadge({ count: 12, max: 30, over: 0 }, none).title).toBe(
      'Tab Overdrive: 12 tabs open, budget 30',
    );
  });

  it.each([1, 30, 31])('has readable contrast with %i tabs open', (count) => {
    const { background, color } = badge(count, 30);
    expect(contrast(background, color)).toBeGreaterThanOrEqual(4.5);
  });
});

/** The WCAG contrast ratio of two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].toSorted((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}
