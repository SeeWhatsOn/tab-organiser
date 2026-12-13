import type { ReadLater } from './use-read-later';

/** Saves one tab to the read-later list. It never closes the tab. */
export function SaveForLaterButton({
  url,
  title,
  readLater,
}: {
  url: string;
  title: string;
  readLater: ReadLater;
}) {
  const isSaved = readLater.items?.some((item) => item.url === url) ?? false;
  // Stays enabled once saved, so keyboard focus isn't lost. Saving again changes nothing.
  return (
    <button
      aria-label={isSaved ? `Saved for later: ${title}` : `Save for later: ${title}`}
      onClick={() => readLater.save({ url, title })}
    >
      {isSaved ? 'Saved' : 'Save for later'}
    </button>
  );
}
