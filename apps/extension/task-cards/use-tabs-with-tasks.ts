import { useEffect, useState } from 'react';
import { errorMessage } from '../messages/error-message';
import type { ShowError } from '../messages/show-error';
import type { OpenTab } from '../open-tabs/open-tab';
import { TASKS_KEY } from '../tab-groups/chrome-saved-tasks';
import { readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import { onTaskAnswersChange } from '../task-answers/chrome-task-answers';

/**
 * Reads the open tabs with their known tasks, and again when `tabs`, a task or a tab group changes.
 * Never asks a model. Undefined until read.
 */
export function useTabsWithTasks(
  tabs: readonly Browser.tabs.Tab[],
  showError: ShowError,
): OpenTab[] | undefined {
  const [tabsWithTasks, setTabsWithTasks] = useState<OpenTab[]>();
  useEffect(() => {
    // An older read can finish last, and must not replace a newer one.
    let latest = 0;
    function reload() {
      latest += 1;
      const read = latest;
      readTabsWithTasks()
        .then((found) => {
          if (read === latest) setTabsWithTasks(found);
        })
        .catch((e: unknown) => {
          if (read === latest) showError(`Could not read the tabs of tasks: ${errorMessage(e)}`);
        });
    }
    function onStorageChange(changes: Record<string, unknown>) {
      if (TASKS_KEY in changes) reload();
    }
    reload();
    browser.storage.local.onChanged.addListener(onStorageChange);
    browser.tabGroups.onUpdated.addListener(reload);
    const stopAnswers = onTaskAnswersChange(reload);
    return () => {
      latest = -1;
      browser.storage.local.onChanged.removeListener(onStorageChange);
      browser.tabGroups.onUpdated.removeListener(reload);
      stopAnswers();
    };
    // `tabs` isn't read here, but a new one means the open tabs have changed.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [tabs, showError]);
  return tabsWithTasks;
}
