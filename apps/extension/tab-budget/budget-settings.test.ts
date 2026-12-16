import { describe, expect, it } from 'vitest';
import {
  createBudgetSettings,
  parseSiteLines,
  type BudgetSettings,
  type BudgetSettingsStore,
} from './budget-settings';

const DEFAULTS: BudgetSettings = { maxTabs: 30, protectedSites: [] };

function fakeStore(initial?: unknown): BudgetSettingsStore {
  let value = initial;
  return {
    get: async () => value,
    set: async (settings) => {
      value = settings;
    },
  };
}

describe('createBudgetSettings', () => {
  it('starts at 30 tabs and no protected sites when nothing is saved', async () => {
    expect(await createBudgetSettings(fakeStore()).load()).toEqual(DEFAULTS);
  });

  it('keeps changed settings after a restart', async () => {
    const store = fakeStore();
    const changed = { maxTabs: 50, protectedSites: ['mail.test'] };
    await createBudgetSettings(store).save(changed);
    expect(await createBudgetSettings(store).load()).toEqual(changed);
  });

  it.each([1, 1000])('accepts %s tabs, the edge of the allowed range', async (maxTabs) => {
    const { load } = createBudgetSettings(fakeStore({ maxTabs, protectedSites: [] }));
    expect((await load()).maxTabs).toBe(maxTabs);
  });

  it.each([null, 'text', [], {}])(
    'uses the defaults when the saved value is %j',
    async (stored) => {
      expect(await createBudgetSettings(fakeStore(stored)).load()).toEqual(DEFAULTS);
    },
  );

  it.each([0, -1, 1.5, 1001, '50', Number.NaN])(
    'keeps the protected sites when the saved maximum is %j',
    async (maxTabs) => {
      const { load } = createBudgetSettings(fakeStore({ maxTabs, protectedSites: ['mail.test'] }));
      expect(await load()).toEqual({ maxTabs: 30, protectedSites: ['mail.test'] });
    },
  );

  it('keeps the readable sites when part of the saved list is damaged', async () => {
    const { load } = createBudgetSettings(
      fakeStore({ maxTabs: 50, protectedSites: ['mail.test', 7, null, 'two words'] }),
    );
    expect(await load()).toEqual({ maxTabs: 50, protectedSites: ['mail.test'] });
  });
});

describe('parseSiteLines', () => {
  it('reads one site per line, tidied up, without blanks or repeats', () => {
    const text = 'https://www.Mail.test/inbox\n\n  docs.test \nmail.test\n';
    expect(parseSiteLines(text)).toEqual({ sites: ['mail.test', 'docs.test'], unreadable: [] });
  });

  it('reports the lines it cannot read, so the user knows they are not protected', () => {
    expect(parseSiteLines('mail.test\ntwo words')).toEqual({
      sites: ['mail.test'],
      unreadable: ['two words'],
    });
  });
});
