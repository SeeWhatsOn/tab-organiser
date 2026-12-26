import { describe, expect, it } from 'vitest';
import { createSessionList, type Session } from '../../sessions/session-list';
import { summarizeDueSessions } from './summarize-saved-groups';

const NOW = Date.UTC(2026, 11, 26, 12);
const KYOTO = { url: 'https://travel.test/kyoto', title: 'Kyoto' };
const ANSWER = { title: 'Kyoto trip', summary: 'You were planning a trip.' };

function setUp() {
  let value: unknown;
  let next = 0;
  return createSessionList(
    {
      get: async () => value,
      set: async (stored) => {
        value = JSON.parse(JSON.stringify(stored));
      },
      inTurn: (change) => change(),
    },
    () => `session-${++next}`,
  );
}

const always = async () => true;
const save = (sessions: ReturnType<typeof setUp>, task: string, needsTitle = false) =>
  sessions.saveTask({ task, name: task, pages: [KYOTO], needsTitle }, NOW);
const first = async (sessions: ReturnType<typeof setUp>): Promise<Session | undefined> =>
  (await sessions.list())[0];

describe('summarizeDueSessions', () => {
  it('adds the summary, and keeps the name of the group', async () => {
    const sessions = setUp();
    await save(sessions, 'Japan');
    await summarizeDueSessions(sessions, async () => ANSWER, always);
    const session = await first(sessions);
    expect(session).toMatchObject({ name: 'Japan', summary: ANSWER.summary });
    expect(session).not.toHaveProperty('summaryTriesLeft');
  });

  it('names the session if its group had no name', async () => {
    const sessions = setUp();
    await save(sessions, 'Kyoto', true);
    await summarizeDueSessions(sessions, async () => ANSWER, always);
    expect(await first(sessions)).toMatchObject({ name: 'Kyoto trip', task: 'Kyoto' });
  });

  it('asks only about sessions that need one', async () => {
    const sessions = setUp();
    await sessions.add({ name: 'A focus', pages: [KYOTO] }, NOW);
    let asked = 0;
    await summarizeDueSessions(sessions, async () => void asked++, always);
    expect(asked).toBe(0);
  });

  it('gives up after three failures, and keeps the session', async () => {
    const sessions = setUp();
    await save(sessions, 'Japan');
    let asked = 0;
    const ask = async () => {
      asked += 1;
      throw new Error('The AI took too long to answer.');
    };
    for (let run = 0; run < 5; run += 1) await summarizeDueSessions(sessions, ask, always);
    expect(asked).toBe(3);
    expect(await first(sessions)).toMatchObject({ name: 'Japan', summary: '' });
  });

  it('asks nothing, and uses up no try, once Autopilot is paused', async () => {
    const sessions = setUp();
    await save(sessions, 'Japan');
    await summarizeDueSessions(
      sessions,
      async () => ANSWER,
      async () => false,
    );
    expect(await first(sessions)).toMatchObject({ summary: '', summaryTriesLeft: 3 });
  });

  it('leaves a session alone that was saved again or renamed while the AI was busy', async () => {
    const sessions = setUp();
    await save(sessions, 'Kyoto', true);
    const ask = async () => {
      await sessions.rename('session-1', 'My trip');
      await sessions.saveTask({ task: 'Kyoto', name: 'Kyoto', pages: [KYOTO] }, NOW + 1);
      return ANSWER;
    };
    await summarizeDueSessions(sessions, ask, always);
    expect(await first(sessions)).toMatchObject({
      name: 'My trip',
      summary: '',
      summaryTriesLeft: 3,
    });
  });
});
