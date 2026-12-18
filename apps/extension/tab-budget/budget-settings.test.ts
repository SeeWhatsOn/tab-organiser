import { describe, expect, it } from 'vitest';
import type { SavedValue } from '../saved-values/saved-value';
import { createBudgetSettings, parseSiteLines, type BudgetSettings } from './budget-settings';

const DEFAULTS: BudgetSettings = {
  maxTabs: 30,
  maxTasks: 8,
  protectedSites: [],
  nudges: true,
};

function fakeStore(initial?: unknown): SavedValue {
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
    const changed = { maxTabs: 50, maxTasks: 5, protectedSites: ['mail.test'], nudges: false };
    await createBudgetSettings(store).save(changed);
    expect(await createBudgetSettings(store).load()).toEqual(changed);
  });

  it.each([1, 1000])('accepts %s tabs, the edge of the allowed range', async (maxTabs) => {
    const { load } = createBudgetSettings(fakeStore({ maxTabs, protectedSites: [] }));
    expect((await load()).maxTabs).toBe(maxTabs);
  });

  it('has nudges on for settings saved before they could be turned off', async () => {
    const { load } = createBudgetSettings(fakeStore({ maxTabs: 50, protectedSites: [] }));
    expect((await load()).nudges).toBe(true);
  });

  it('allows 8 tasks for settings saved before there was a task budget', async () => {
    const { load } = createBudgetSettings(fakeStore({ maxTabs: 50, protectedSites: [] }));
    expect((await load()).maxTasks).toBe(8);
  });

  it('keeps a limit saved when tasks were called topics', async () => {
    const { load } = createBudgetSettings(
      fakeStore({ maxTabs: 50, maxTopics: 5, protectedSites: [] }),
    );
    expect((await load()).maxTasks).toBe(5);
  });

  it.each([0, 1.5, 101, '5', null])('allows 8 tasks when the saved maximum is %j', async (max) => {
    const saved = { maxTabs: 50, maxTasks: max, protectedSites: [] };
    expect((await createBudgetSettings(fakeStore(saved)).load()).maxTasks).toBe(8);
  });

  it.each([0, -1, 1.5, 1001, '50', Number.NaN])(
    'keeps the protected sites when the saved maximum is %j',
    async (maxTabs) => {
      const { load } = createBudgetSettings(fakeStore({ maxTabs, protectedSites: ['mail.test'] }));
      expect(await load()).toEqual({ ...DEFAULTS, protectedSites: ['mail.test'] });
    },
  );

  it.each([
    ['sites that are not a list', { maxTabs: 50, protectedSites: 'mail.test' }],
    ['an entry that is not text', { maxTabs: 50, protectedSites: ['mail.test', 7] }],
    ['an entry that is not a site', { maxTabs: 50, protectedSites: ['mail.test', 'two words'] }],
    ['no list of sites', { maxTabs: 50 }],
    ['null', null],
    ['text', 'text'],
    ['a list', []],
  ])('refuses to load %s, so no tab loses its protection', async (_, stored) => {
    const { load } = createBudgetSettings(fakeStore(stored));
    await expect(load()).rejects.toThrow('list of protected sites is damaged');
  });
});

describe('createBudgetSettings: editing', () => {
  it('reports no problem when nothing is saved', async () => {
    expect(await createBudgetSettings(fakeStore()).loadForEditing()).toEqual({
      settings: DEFAULTS,
    });
  });

  it('gives what can be read of a damaged list, and says there is a problem', async () => {
    const stored = { maxTabs: 50, protectedSites: ['mail.test', 7, null, 'two words'] };
    const { settings, problem } = await createBudgetSettings(fakeStore(stored)).loadForEditing();
    expect(settings).toEqual({ ...DEFAULTS, maxTabs: 50, protectedSites: ['mail.test'] });
    expect(problem).toContain('list of protected sites is damaged');
  });

  it('loads again once a good list is saved', async () => {
    const budget = createBudgetSettings(fakeStore({ maxTabs: 50, protectedSites: 'mail.test' }));
    const repaired = { maxTabs: 50, maxTasks: 8, protectedSites: ['mail.test'], nudges: true };
    await budget.save(repaired);
    expect(await budget.load()).toEqual(repaired);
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
