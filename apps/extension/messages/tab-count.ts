/** "1 tab" or "3 tabs". */
export function tabCount(count: number): string {
  return `${count} ${count === 1 ? 'tab' : 'tabs'}`;
}
