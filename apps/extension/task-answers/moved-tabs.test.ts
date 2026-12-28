import { describe, expect, it } from 'vitest';
import { findMovedTabs, type GroupedTab, type TabPlaces } from './moved-tabs';

const NOODLES = { groupId: 1, groupTitle: 'Noodles' };
const TRIP = { groupId: 2, groupTitle: 'Trip' };

function tab(id: number, group: Partial<GroupedTab> = {}, url = 'https://food.test/a'): GroupedTab {
  return { id, url, title: `Tab ${id}`, ...group };
}

/** Goes through these states in order, and returns the moves found at each. */
function movesThrough(...states: GroupedTab[][]) {
  let places: TabPlaces = {};
  return states.map((tabs) => {
    const { moved, after } = findMovedTabs(places, tabs);
    places = after;
    return moved.map(({ tab: { id }, from, to }) => `${id}: ${from} to ${to}`);
  });
}

describe('findMovedTabs', () => {
  it('finds a tab that went from one named group to another, once', () => {
    expect(movesThrough([tab(1, NOODLES)], [tab(1, TRIP)], [tab(1, TRIP)])).toEqual([
      [],
      ['1: Noodles to Trip'],
      [],
    ]);
  });

  it('finds it when the tab was in no group for a while', () => {
    expect(movesThrough([tab(1, NOODLES)], [tab(1)], [tab(1, TRIP)])[2]).toEqual([
      '1: Noodles to Trip',
    ]);
  });

  it('ignores that once the tab shows another page', () => {
    const other = tab(1, TRIP, 'https://trip.test/b');
    expect(movesThrough([tab(1, NOODLES)], [tab(1)], [other])[2]).toEqual([]);
    const alone = tab(1, {}, other.url);
    expect(movesThrough([tab(1, NOODLES)], [tab(1)], [alone], [other])[3]).toEqual([]);
  });

  it('ignores new tabs, tabs that were in no group, and tabs taken out of one', () => {
    expect(movesThrough([tab(1), tab(2, NOODLES)], [tab(1, TRIP), tab(2), tab(3, TRIP)])).toEqual([
      [],
      [],
    ]);
  });

  it('ignores a group that gets a new name, or the same name in another window', () => {
    const renamed = { groupId: 1, groupTitle: 'Soups' };
    const elsewhere = { groupId: 9, groupTitle: 'soups ' };
    expect(movesThrough([tab(1, NOODLES)], [tab(1, renamed)], [tab(1, elsewhere)])).toEqual([
      [],
      [],
      [],
    ]);
  });

  it('ignores a group without a name, but still knows where the tab came from', () => {
    const states = [[tab(1, NOODLES)], [tab(1, { groupId: 3 })], [tab(1, TRIP)]];
    expect(movesThrough(...states)).toEqual([[], [], ['1: Noodles to Trip']]);
  });

  it('forgets tabs that have closed', () => {
    const { after } = findMovedTabs({ 1: { groupId: 1, task: 'Noodles', url: 'x' } }, []);
    expect(after).toEqual({});
  });
});
