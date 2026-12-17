import { describe, expect, it } from 'vitest';
import { searchSessions } from './search-sessions';
import type { Session } from './session-list';

const trip: Session = {
  id: 'trip',
  name: 'Japan trip',
  summary: 'Temples to see in April',
  createdAt: 2,
  pages: [
    { url: 'https://travel.test/kyoto', title: 'Kyoto temples' },
    { url: 'https://rail.test/jr-pass', title: 'Rail pass prices' },
  ],
};
const taxes: Session = {
  id: 'taxes',
  name: 'Tax return',
  summary: '',
  createdAt: 1,
  pages: [{ url: 'https://tax.test/expenses', title: 'Which expenses can I claim?' }],
};

function ids(query: string): string[] {
  return searchSessions([trip, taxes], query).map(({ id }) => id);
}

describe('searchSessions', () => {
  it('finds sessions by name, summary, page title or address, in any case', () => {
    expect(ids('JAPAN')).toEqual(['trip']);
    expect(ids('april')).toEqual(['trip']);
    expect(ids('rail pass')).toEqual(['trip']);
    expect(ids('tax.test')).toEqual(['taxes']);
  });

  it('needs every word, each anywhere in the session', () => {
    expect(ids('kyoto april')).toEqual(['trip']);
    expect(ids('kyoto expenses')).toEqual([]);
  });

  it('lists every session for an empty search, in the order given', () => {
    expect(ids('  ')).toEqual(['trip', 'taxes']);
  });
});
