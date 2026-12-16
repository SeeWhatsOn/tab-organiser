import type { Recap } from './weekly-recap';

/** Puts a recap in one line. Leaves out what didn't happen, rather than showing zeros. */
export function describeRecap({ from, parked, restored, slept, peakTabs }: Recap): string {
  const day = from !== undefined && new Date(from).toLocaleDateString('en', { weekday: 'long' });
  const parts = [
    parked > 0 && `parked ${parked}`,
    // None restored is good news when some were parked, so that zero is shown.
    (restored > 0 || parked > 0) && `restored ${restored}`,
    slept > 0 && `slept ${slept}`,
    peakTabs > 0 && `peak tabs ${peakTabs}`,
  ].filter(Boolean);
  return `Last week${day ? `, from ${day}` : ''}: ${parts.join(', ')}.`;
}
