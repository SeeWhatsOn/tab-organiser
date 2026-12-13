import type { ReadLaterItem } from './read-later-list';

/** Turns the list into text in one format. Add a new one to `exporters` and the menu shows it. */
export type Exporter = {
  id: string;
  label: string;
  fileExtension: string;
  mimeType: string;
  toText(items: readonly ReadLaterItem[]): string;
};

/** A Markdown bullet list of links. */
export const markdownExporter: Exporter = {
  id: 'markdown',
  label: 'Markdown',
  fileExtension: 'md',
  mimeType: 'text/markdown',
  toText: (items) => items.map((item) => `- ${markdownLink(item)}\n`).join(''),
};

/** A JSON array with every saved field. */
export const jsonExporter: Exporter = {
  id: 'json',
  label: 'JSON',
  fileExtension: 'json',
  mimeType: 'application/json',
  toText: (items) => `${JSON.stringify(items, null, 2)}\n`,
};

/** Every format the export menu offers. */
export const exporters: readonly Exporter[] = [markdownExporter, jsonExporter];

/** Copies the list to the clipboard in the exporter's format. */
export async function copyExport(
  exporter: Exporter,
  items: readonly ReadLaterItem[],
  clipboard: Pick<Clipboard, 'writeText'>,
): Promise<void> {
  await clipboard.writeText(exporter.toText(items));
}

function markdownLink({ title, url }: ReadLaterItem): string {
  const text = title.replace(/\s+/g, ' ').trim() || url;
  return `[${escapeLinkText(text)}](${escapeLinkUrl(url)})`;
}

function escapeLinkText(text: string): string {
  return text.replace(/[\\[\]`*_~<>&]/g, '\\$&');
}

function escapeLinkUrl(url: string): string {
  return (
    url
      .replace(/[\s<>\\]/g, encodeURIComponent)
      // encodeURIComponent leaves brackets alone, but an unmatched one ends the link early.
      .replaceAll('(', '%28')
      .replaceAll(')', '%29')
      // Markdown would turn `&copy;` inside a URL into a copyright sign.
      .replace(/&(?=#?\w+;)/g, '&amp;')
  );
}
