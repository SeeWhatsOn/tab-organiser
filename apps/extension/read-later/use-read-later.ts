import { useEffect, useState } from 'react';
import { chromeStore } from './chrome-store';
import { errorMessage } from './error-message';
import { createReadLaterList, type ReadLaterItem } from './read-later-list';

const readLaterList = createReadLaterList(chromeStore);

/** Shows an error in the popup, or clears it when called with nothing. */
export type ShowError = (message?: string) => void;

/** The saved list plus the actions the popup offers on it. */
export type ReadLater = {
  /** Undefined until the list has been read. */
  items: ReadLaterItem[] | undefined;
  save(page: { url: string; title: string }): void;
  reopen(url: string): void;
  remove(url: string): void;
};

/** Loads the read-later list and connects its actions to Chrome. */
export function useReadLater(showError: ShowError): ReadLater {
  const [items, setItems] = useState<ReadLaterItem[]>();

  useEffect(() => {
    readLaterList
      .list()
      .then(setItems)
      .catch((e: unknown) => showError(`Could not read your saved list: ${errorMessage(e)}`));
  }, [showError]);

  function save(page: { url: string; title: string }) {
    showError();
    readLaterList
      .add(page, Date.now())
      .then(setItems)
      .catch((e: unknown) => showError(`Could not save for later: ${errorMessage(e)}`));
  }

  function reopen(url: string) {
    showError();
    browser.tabs
      .create({ url })
      .catch((e: unknown) => showError(`Could not reopen the page: ${errorMessage(e)}`));
  }

  function remove(url: string) {
    showError();
    readLaterList
      .remove(url)
      .then(setItems)
      .catch((e: unknown) => showError(`Could not remove the item: ${errorMessage(e)}`));
  }

  return { items, save, reopen, remove };
}
