/** Turns a caught value into text to show the user. */
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
