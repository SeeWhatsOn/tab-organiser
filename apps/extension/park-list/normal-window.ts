/** The normal window the user is in, or any other. Never an incognito one. */
export async function findNormalWindow(): Promise<number | undefined> {
  const windows = (await browser.windows.getAll({ windowTypes: ['normal'] })).filter(
    ({ incognito }) => !incognito,
  );
  if (windows.length === 0) return undefined;
  // Fails when the last window in use has gone. Any window will do then.
  const last = await browser.windows
    .getLastFocused({ windowTypes: ['normal'] })
    .catch(() => undefined);
  return (windows.find(({ id }) => id === last?.id) ?? windows[0])?.id;
}

/**
 * Opens a page in the background of a normal window, or in a new one if there is none. Without a
 * window, Chrome would use the one the popup is in, which can be incognito.
 */
export async function openInNormalWindow(url: string, windowId?: number): Promise<void> {
  const target = windowId ?? (await findNormalWindow());
  // In the background, because switching tabs can close the popup before the list is updated.
  if (target !== undefined) await browser.tabs.create({ url, windowId: target, active: false });
  else await browser.windows.create({ url, incognito: false, focused: false });
}
