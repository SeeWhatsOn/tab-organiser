/** Where the setting is kept. Reads are `unknown` because stored data can be old or damaged. */
export type BookmarkCopyStore = {
  get(): Promise<unknown>;
  set(isOn: boolean): Promise<void>;
};

/** The setting that also copies saved and parked tabs to bookmarks. Off until turned on. */
export type BookmarkCopy = {
  isOn(): Promise<boolean>;
  turn(isOn: boolean): Promise<void>;
  /** Copies the pages if the setting is on, and resolves to whether it did. */
  copyIfOn(pages: Page[]): Promise<boolean>;
};

type Page = { url: string; title: string };

/** Creates the setting on top of a store. `copy` saves pages to bookmarks. */
export function createBookmarkCopy(
  store: BookmarkCopyStore,
  copy: (pages: Page[]) => Promise<unknown>,
): BookmarkCopy {
  const isOn = async () => (await store.get()) === true;
  return {
    isOn,
    turn: (on) => store.set(on),
    async copyIfOn(pages) {
      if (!(await isOn())) return false;
      await copy(pages);
      return true;
    },
  };
}
