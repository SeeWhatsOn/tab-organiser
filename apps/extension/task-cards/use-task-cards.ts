import type { TaskCard } from '@tab-organiser/suggestions';
import { useEffect, useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import { onTaskCardsChange, taskCards } from './chrome-task-cards';

/** Reads the task cards, the latest used first, and again when they change. Undefined until read. */
export function useTaskCards(showError: ShowError): TaskCard[] | undefined {
  const [cards, setCards] = useState<TaskCard[]>();
  useEffect(() => {
    function reload() {
      taskCards
        .list()
        .then((all) => setCards(all.toSorted((a, b) => b.lastUsedAt - a.lastUsedAt)))
        .catch((e: unknown) => showError(errorMessage(e)));
    }
    reload();
    return onTaskCardsChange(reload);
  }, [showError]);
  return cards;
}
