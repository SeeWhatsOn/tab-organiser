/** Parks tabs: saves them to the park list, then closes them. Fails with the reason if it can't. */
export type ParkTabs = (tabIds: number[]) => Promise<void>;

/**
 * Parks the tabs the over-budget nudge offered. Undefined until the park list is built (#27), and
 * the nudge has no Park button until then. Connect it here, and never close tabs instead.
 */
export const parkOldest: ParkTabs | undefined = undefined;
