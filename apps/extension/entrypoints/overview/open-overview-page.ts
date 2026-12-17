import { findNormalWindow } from '../../park-list/normal-window';

/** Shows the full page: goes to it if it is open already, and opens it if not. */
export async function openOverviewPage(): Promise<void> {
  const address = browser.runtime.getURL('/overview.html');
  const open = (await browser.tabs.query({})).find(({ url = '', pendingUrl }) =>
    (pendingUrl || url).startsWith(address),
  );
  if (open?.id !== undefined) {
    await browser.tabs.update(open.id, { active: true });
    await browser.windows.update(open.windowId, { focused: true });
    return;
  }
  // Chrome can't show an extension's page in an incognito window, which the popup may be in.
  const windowId = await findNormalWindow();
  if (windowId === undefined) {
    await browser.windows.create({ url: address, incognito: false });
    return;
  }
  await browser.tabs.create({ url: address, windowId });
  await browser.windows.update(windowId, { focused: true });
}
