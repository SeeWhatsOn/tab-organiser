/** A time in words: "14:30" today, or "Wed 7 Oct, 08:00" on another day. Adds another year. */
export function formatWhen(time: number, now: number): string {
  const date = new Date(time);
  const isThisYear = date.getFullYear() === new Date(now).getFullYear();
  const isToday = date.toDateString() === new Date(now).toDateString();
  return isToday
    ? date.toLocaleTimeString(undefined, { timeStyle: 'short' })
    : date.toLocaleString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(!isThisYear && { year: 'numeric' }),
        hour: 'numeric',
        minute: '2-digit',
      });
}
