import { useRef, useState } from 'react';
import { formatWhen } from '../messages/format-when';
import type { ParkExpiry } from './expire-after-days';
import { groupParkedTabs, startOfDay, type ParkedTask } from './group-parked-tabs';
import { expiresAt, type ParkedTab } from './park-list';
import { dayCount, type Parking } from './use-park-list';
import './park-list.css';

/** The parked tabs by task and day, with search, restore, star and remove. */
export function ParkListPanel({ parking, now }: { parking: Parking; now: number }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [search, setSearch] = useState('');
  const { parkedTabs = [], days, isBusy } = parking;
  const tasks = groupParkedTabs(parkedTabs, search);

  // The clicked button is about to disappear, so give keyboard focus a place to go.
  function restore(tabs: ParkedTab[]) {
    parking.restore(tabs.map(({ url }) => url));
    heading.current?.focus();
  }

  function remove(url: string) {
    parking.remove(url);
    heading.current?.focus();
  }

  return (
    <section aria-labelledby="park-list-heading">
      <h2 id="park-list-heading" ref={heading} tabIndex={-1}>
        Parked tabs ({parkedTabs.length})
      </h2>
      {days !== undefined && (
        <p className="park-note">
          {days === 'never'
            ? 'Parked tabs are kept until you restore or remove them.'
            : `Parked tabs are deleted after ${dayCount(days)}, unless you star them. Snoozed tabs are kept. Change this in Settings.`}
        </p>
      )}
      {parkedTabs.length > 0 && (
        <input
          type="search"
          className="park-search"
          aria-label="Search parked tabs"
          placeholder="Search parked tabs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {parking.parkedTabs?.length === 0 && <p>Nothing parked yet.</p>}
      {parkedTabs.length > 0 && tasks.length === 0 && <p>No parked tabs match.</p>}

      {tasks.map((group) => {
        const { key, days: parkedDays } = group;
        const name = nameOf(group, now);
        const taskTabs = parkedDays.flatMap(({ tabs }) => tabs);
        return (
          <section key={key} aria-label={name}>
            <div className="park-task">
              <h3>{name}</h3>
              {group.task && (
                <button
                  aria-label={`Restore ${taskTabs.length} from ${name}`}
                  aria-disabled={isBusy}
                  onClick={() => restore(taskTabs)}
                >
                  {search.trim() ? 'Restore found' : 'Restore all'} ({taskTabs.length})
                </button>
              )}
            </div>
            {parkedDays.map(({ startsAt, tabs }) => (
              <div key={startsAt}>
                <h4>{formatDay(startsAt, now)}</h4>
                <ul className="park-list">
                  {tabs.map((tab) => (
                    <li key={tab.url}>
                      <div className="park-text" title={tab.url}>
                        <div>{tab.title}</div>
                        <div className="park-detail">{tab.url}</div>
                        <div className="park-detail">{describeEnd(tab, days, now)}</div>
                      </div>
                      <button
                        aria-label={`Star: ${tab.title}`}
                        aria-pressed={tab.starred ?? false}
                        aria-disabled={isBusy}
                        title={
                          tab.starred ? 'Remove star' : days === 'never' ? 'Star' : 'Star to keep'
                        }
                        onClick={() => parking.setStarred(tab.url, !tab.starred)}
                      >
                        {tab.starred ? '★' : '☆'}
                      </button>
                      <button
                        aria-label={`Restore: ${tab.title}`}
                        aria-disabled={isBusy}
                        onClick={() => restore([tab])}
                      >
                        Restore
                      </button>
                      <button
                        aria-label={`Remove from parked tabs: ${tab.title}`}
                        aria-disabled={isBusy}
                        onClick={() => remove(tab.url)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </section>
  );
}

function nameOf({ task, focus, isSnoozed }: ParkedTask, now: number): string {
  if (focus) return `Set aside for ${focus.name}, ${formatWhen(focus.startedAt, now)}`;
  return isSnoozed ? 'Snoozed' : (task ?? 'No task');
}

function describeEnd(
  tab: ParkedTab,
  days: ParkExpiry | undefined,
  now: number,
): string | undefined {
  if (tab.snoozedUntil !== undefined) {
    return tab.snoozedUntil > now
      ? `Opens again ${formatWhen(tab.snoozedUntil, now)}`
      : 'Opens again in a moment';
  }
  if (tab.focus) return 'Kept until you end the focus';
  if (days === undefined || days === 'never') return undefined;
  const end = expiresAt(tab, days);
  return end === undefined ? 'Starred, so never deleted' : `Will be deleted on ${formatDate(end)}`;
}

function formatDay(startsAt: number, now: number): string {
  if (startsAt === startOfDay(now)) return 'Today';
  if (startsAt === startOfDay(startOfDay(now) - 1)) return 'Yesterday';
  return formatDate(startsAt);
}

function formatDate(time: number): string {
  return new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' });
}
