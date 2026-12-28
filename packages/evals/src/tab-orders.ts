import type { EvalCase } from './eval-case';

/**
 * Repeats each case with its tabs in other orders, as the order alone can move a score. The first
 * is the order in the case file. The rest are mixed the same way on every run.
 */
export function inOrders(cases: EvalCase[], orders: number): EvalCase[] {
  return cases.flatMap((each) =>
    Array.from({ length: orders }, (_, order) =>
      order === 0
        ? each
        : { ...each, name: `${each.name}, order ${order + 1}`, tabs: mix(each.tabs, order) },
    ),
  );
}

function mix<T>(items: readonly T[], seed: number): T[] {
  const mixed = [...items];
  let state = seed;
  for (let last = mixed.length - 1; last > 0; last--) {
    // A common small random number generator (mulberry32), because `Math.random` takes no seed.
    state = (state + 0x6d2b79f5) | 0;
    let bits = Math.imul(state ^ (state >>> 15), 1 | state);
    bits = (bits + Math.imul(bits ^ (bits >>> 7), 61 | bits)) ^ bits;
    const other = (((bits ^ (bits >>> 14)) >>> 0) / 2 ** 32) * (last + 1);
    const index = Math.floor(other);
    [mixed[last], mixed[index]] = [mixed[index] as T, mixed[last] as T];
  }
  return mixed;
}
