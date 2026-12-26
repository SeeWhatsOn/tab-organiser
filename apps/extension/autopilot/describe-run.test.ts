import { describe, expect, it } from 'vitest';
import { describeLater, describeRun } from './describe-run';

const group = (name: string) => ({ name, titles: ['A', 'B'] });

describe('describeRun', () => {
  it('names each step that is on', () => {
    expect(
      describeRun({
        groups: true,
        toSave: [group('Japan')],
        toPark: ['A', 'B', 'C'],
        toSleep: ['D'],
      }),
    ).toBe('group tabs by task, save and close 1 unused group, park 3 tabs and put 1 tab to sleep');
  });

  it('leaves out steps that are off', () => {
    expect(describeRun({ groups: false, toPark: [] })).toBe('park 0 tabs');
    expect(describeRun({ groups: true, toSleep: ['A'] })).toBe(
      'group tabs by task and put 1 tab to sleep',
    );
    expect(describeRun({ groups: false })).toBe('do nothing, because every step is off');
  });
});

describe('describeLater', () => {
  it('says what the first run left for later, with the names of the groups', () => {
    const preview = { groups: true, toSave: [group('Japan'), group('Tax')], toSleep: ['A'] };
    expect(describeLater(preview)).toBe(
      'Later runs would put 1 tab to sleep (A), and save and close these groups: Japan, Tax.',
    );
  });

  it('names five tabs at most', () => {
    const toSleep = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    expect(describeLater({ groups: true, toSleep })).toBe(
      'Later runs would put 7 tabs to sleep (A, B, C, D, E and 2 more).',
    );
  });

  it('says so when there is nothing yet', () => {
    expect(describeLater({ groups: true, toSave: [], toSleep: [] })).toBe(
      'There is nothing to put to sleep or save yet.',
    );
  });
});
