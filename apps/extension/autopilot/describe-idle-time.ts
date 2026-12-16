/** An idle time in words: "30 minutes", "1 hour" or "2 days". */
export function describeIdleTime(minutes: number): string {
  if (minutes % 60 !== 0) return count(minutes, 'minute');
  const hours = minutes / 60;
  return hours % 24 === 0 ? count(hours / 24, 'day') : count(hours, 'hour');
}

function count(amount: number, unit: string): string {
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}
