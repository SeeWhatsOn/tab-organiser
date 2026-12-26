import { useState } from 'react';
import { errorMessage } from '../messages/error-message';
import { formatWhen } from '../messages/format-when';
import type { ShowError } from '../messages/show-error';
import { tabCount } from '../messages/tab-count';
import { reopenSavedSession } from './chrome-sessions';
import type { ReopenCounts } from './reopen-session';
import type { Session } from './session-list';
import './sessions.css';

/** The saved sessions, the latest first, to open again. Search, rename and delete come with #40. */
export function SessionsPanel({
  sessions,
  now,
  showError,
  showNotice,
}: {
  sessions: Session[] | undefined;
  now: number;
  showError: ShowError;
  showNotice(message: string): void;
}) {
  const [isBusy, setIsBusy] = useState(false);

  function reopen({ id, name }: Session, url?: string) {
    if (isBusy) return;
    setIsBusy(true);
    showError();
    showNotice('');
    reopenSavedSession(id, url)
      .then((counts) => showNotice(describeReopen(name, counts)))
      .catch((e: unknown) => showError(`Could not open ${name}: ${errorMessage(e)}`))
      .finally(() => setIsBusy(false));
  }

  if (!sessions) return null;
  return (
    <section aria-labelledby="sessions-heading">
      <h2 id="sessions-heading">Sessions ({sessions.length})</h2>
      {sessions.length === 0 && <p>No sessions yet. Autopilot saves groups you stop using here.</p>}
      <ul className="session-list">
        {sessions.map((session) => (
          <li key={session.id}>
            <div className="session-row">
              <h3>{session.name}</h3>
              <button
                aria-label={`Open all from ${session.name}`}
                aria-disabled={isBusy}
                onClick={() => reopen(session)}
              >
                Open all ({session.pages.length})
              </button>
            </div>
            {session.summary && <p>{session.summary}</p>}
            <details>
              <summary>
                {tabCount(session.pages.length)}, saved{' '}
                {formatWhen(session.savedAt ?? session.createdAt, now)}
              </summary>
              <ul>
                {session.pages.map(({ url, title }) => (
                  <li key={url} title={url}>
                    <button
                      className="session-page"
                      aria-label={`Open ${title || url}`}
                      aria-disabled={isBusy}
                      onClick={() => reopen(session, url)}
                    >
                      Open
                    </button>{' '}
                    {title || url}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

function describeReopen(name: string, { opened, failed }: ReopenCounts): string {
  const failure = failed > 0 ? ` ${tabCount(failed)} would not open.` : '';
  return `Opened ${tabCount(opened)} from ${name}. The session stays saved.${failure}`;
}
