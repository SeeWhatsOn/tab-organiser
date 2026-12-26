import { describe, expect, it } from 'vitest';
import { readSaveTime, splitSaveTime } from './save-time';

describe('readSaveTime', () => {
  it.each([
    ['40', 'minutes', 40],
    ['1', 'days', 1440],
    [' 10 ', 'days', 14_400],
    ['3', 'hours', 180],
  ] as const)('reads %s %s', (amount, unit, minutes) => {
    expect(readSaveTime(amount, unit)).toBe(minutes);
  });

  it.each([
    ['', 'days'],
    ['0', 'days'],
    ['-1', 'days'],
    ['1.5', 'days'],
    ['9', 'minutes'],
    ['366', 'days'],
    ['two', 'days'],
  ] as const)('refuses "%s" %s', (amount, unit) => {
    expect(readSaveTime(amount, unit)).toBeUndefined();
  });
});

describe('splitSaveTime', () => {
  it.each([
    [40, { amount: 40, unit: 'minutes' }],
    [90, { amount: 90, unit: 'minutes' }],
    [120, { amount: 2, unit: 'hours' }],
    [2880, { amount: 2, unit: 'days' }],
  ])('shows %i minutes in the largest whole unit', (minutes, expected) => {
    expect(splitSaveTime(minutes)).toEqual(expected);
  });
});
