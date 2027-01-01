import { tabCount } from '../messages/tab-count';
import type { TaskTab } from './list-task-tabs';

/** A task's tabs, folded away, each marked as live, saved or both. */
export function TaskTabList({ tabs }: { tabs: TaskTab[] }) {
  if (tabs.length === 0) return <p>No open or saved tabs.</p>;
  const live = tabs.filter(({ liveCount }) => liveCount > 0).length;
  const saved = tabs.filter(({ isSaved }) => isSaved).length;
  return (
    <details className="task-tabs">
      <summary>
        {tabCount(tabs.length)}: {live} live, {saved} saved
      </summary>
      <ul>
        {tabs.map(({ url, title, liveCount, isSaved }) => (
          <li key={url} title={url}>
            <span className="task-tab-title">{title || url || 'Untitled'}</span>
            {liveCount > 0 && (
              <span className="task-tab-state is-live">
                Live{liveCount > 1 && ` in ${tabCount(liveCount)}`}
              </span>
            )}
            {isSaved && <span className="task-tab-state">Saved</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
