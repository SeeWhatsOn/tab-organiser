import { useEffect, useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { onSessionsChange, sessionList } from './chrome-sessions';
import type { Session } from './session-list';

/** Reads the saved sessions, and reads them again when they change. Undefined until read. */
export function useSessions(showError: ShowError): Session[] | undefined {
  const [sessions, setSessions] = useState<Session[]>();
  useEffect(() => {
    const reload = () => {
      sessionList
        .list()
        .then(setSessions)
        .catch((e: unknown) => showError(`Could not read your sessions: ${errorMessage(e)}`));
    };
    reload();
    return onSessionsChange(reload);
  }, [showError]);
  return sessions;
}
