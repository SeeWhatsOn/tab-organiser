import { useRef, useState } from 'react';
import type { GroupSuggestion, TabSnapshot } from '@tab-organiser/suggestions';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { keepAgreed } from '../task-answers/apply-moves';
import { taskAnswers } from '../task-answers/chrome-task-answers';
import { createTabGroups, type GroupedCounts } from './create-tab-groups';
import type { AiSuggestions } from './use-ai-suggestions';
import './tab-groups.css';

/**
 * The AI's suggested tasks, with accept and reject. Accepting one makes a tab group. Hidden until
 * the AI has started.
 */
export function TabGroupsPanel({
  ai,
  retry,
  tabs,
  readTabs,
  showError,
}: {
  ai: AiSuggestions;
  retry(): void;
  tabs: TabSnapshot[];
  /** Reads the tabs as they are now, for the check just before grouping. */
  readTabs(): Promise<TabSnapshot[]>;
  showError: ShowError;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [answered, setAnswered] = useState<GroupSuggestion[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [result, setResult] = useState<string>();

  if (ai.state === 'waiting') return null;

  const titles = new Map(tabs.map((tab) => [tab.id, tab.title]));
  const groups = (ai.state === 'done' ? ai.suggestions.groups : [])
    .filter((group) => !answered.includes(group))
    // A tab closed on this page leaves its group, and a group needs two tabs.
    .map((group) => ({ group, tabIds: group.tabIds.filter((id) => titles.has(id)) }))
    .filter(({ tabIds }) => tabIds.length >= 2);

  function remove(group: GroupSuggestion) {
    setAnswered((current) => [...current, group]);
    // The clicked button is about to disappear, so give keyboard focus a place to go.
    heading.current?.focus();
  }

  function reject(group: GroupSuggestion) {
    setResult(undefined);
    remove(group);
  }

  function accept(group: GroupSuggestion, shown: number) {
    showError();
    setResult(undefined);
    setIsCreating(true);
    Promise.all([readTabs(), taskAnswers.list()])
      .then(([openTabs, answers]) =>
        createTabGroups(keepAgreed(group, openTabs, answers), openTabs),
      )
      .then((counts) => {
        setResult(describeResult(group.name, counts, shown));
        remove(group);
      })
      .catch((e: unknown) => showError(`Could not create the group: ${errorMessage(e)}`))
      .finally(() => setIsCreating(false));
  }

  return (
    <section aria-labelledby="tab-groups-heading">
      <h2 id="tab-groups-heading" ref={heading} tabIndex={-1}>
        Suggested tasks ({groups.length})
      </h2>
      <p role="status">
        {result ?? (ai.state === 'working' ? 'Looking for related tabs…' : undefined)}
        {ai.state === 'done' && !result && groups.length === 0 && 'No tasks to suggest.'}
      </p>
      {ai.state === 'failed' && (
        <div role="alert">
          <p>The AI could not suggest tasks: {ai.message}</p>
          <button onClick={retry}>Try again</button>
        </div>
      )}
      <ul className="tab-groups-list">
        {groups.map(({ group, tabIds }) => (
          <li key={tabIds.join()} className="tab-group">
            <h3>{group.name}</h3>
            <p className="tab-group-reason">{group.reason}</p>
            <ul className="tab-group-tabs">
              {tabIds.map((id) => (
                <li key={id}>{titles.get(id)}</li>
              ))}
            </ul>
            <button
              aria-label={`Accept task: ${group.name}`}
              aria-disabled={isCreating}
              onClick={() => !isCreating && accept(group, tabIds.length)}
            >
              Accept
            </button>{' '}
            <button
              aria-label={`Reject task: ${group.name}`}
              aria-disabled={isCreating}
              onClick={() => !isCreating && reject(group)}
            >
              Reject
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function describeResult(name: string, { grouped, joined }: GroupedCounts, shown: number): string {
  if (grouped === 0) return `"${name}" was not created, because its tabs have changed.`;
  const left = shown - grouped;
  const done = joined > 0 ? `Added to your open group "${name}"` : `Created "${name}"`;
  if (left <= 0) return `${done}.`;
  return `${done} without ${left} ${left === 1 ? 'tab that has' : 'tabs that have'} changed.`;
}
