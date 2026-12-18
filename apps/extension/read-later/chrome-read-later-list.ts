import { chromeSavedValue } from '../saved-values/chrome-saved-value';
import { createReadLaterList } from './read-later-list';

/** The saved Read later list. */
export const readLaterList = createReadLaterList(chromeSavedValue('local', 'readLater'));
