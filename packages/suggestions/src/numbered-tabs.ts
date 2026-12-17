import { asId } from './model-reply';
import { shortAddress } from './short-address';
import type { TabSnapshot } from './tab-snapshot';

/** Tabs numbered 1, 2, 3 for one prompt. Chrome's long ids made Gemini Nano group tabs worse. */
export type NumberedTabs = {
  /** The tabs as a table for the prompt, with a header row. Addresses are cut to site and path. */
  table: string;
  /** Finds the tab for a number in the reply. Undefined if the number isn't in the table. */
  find: (value: unknown) => TabSnapshot | undefined;
  /** Takes tab numbers out of a name or reason, as the user never sees the numbers. */
  withoutNumbers: (text: string) => string;
};

// Matches "tab 3", "Tabs 1, 2 and 5", "tabs 1-4" and "tab IDs 1 & 2".
const TAB_MENTION =
  /\b(?:tabs?(?: with)?(?: ids?| numbers?)?|ids?) #?\d+(?:(?:\s*(?:,|&|-|–|\band\b|\bor\b))+\s*#?\d+)*\b/gi;

/** Numbers tabs for a prompt. Use the same result to write the prompt and to read the reply. */
export function numberTabs(tabs: TabSnapshot[]): NumberedTabs {
  function find(value: unknown): TabSnapshot | undefined {
    return tabs[(asId(value) ?? 0) - 1];
  }

  function describeMention(mention: string): string {
    const mentioned = (mention.match(/\d+/g) ?? []).map(find);
    // Text such as "Galaxy Tab 2" in a title is a name, not one of our numbers.
    const isFromTitle = tabs.some(({ title }) =>
      title.toLowerCase().includes(mention.toLowerCase()),
    );
    if (isFromTitle || mentioned.includes(undefined)) return mention;
    if (mentioned.length === 1) return `"${mentioned[0]?.title}"`;
    return /^[A-Z]/.test(mention) ? 'These tabs' : 'these tabs';
  }

  return {
    table: [
      'id\ttitle\taddress',
      ...tabs.map(({ title, url }, index) => `${index + 1}\t${title}\t${shortAddress(url)}`),
    ].join('\n'),
    find,
    withoutNumbers: (text) => text.replace(TAB_MENTION, describeMention),
  };
}
