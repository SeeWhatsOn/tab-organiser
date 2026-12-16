import type { Ai, AiOptions } from '@tab-organiser/ai/ai-function';

/** Sends a prompt, and sends it once more if the reply can't be read. A failed call isn't retried. */
export async function askTwice<T>(
  ai: Ai,
  prompt: string,
  parse: (reply: string) => T,
  options?: AiOptions,
): Promise<T> {
  const reply = await ai(prompt, options);
  try {
    return parse(reply);
  } catch (e: unknown) {
    // Models run at temperature 0, so the same prompt would usually get the same bad reply.
    return parse(
      await ai(`${prompt}\n\nYour last reply could not be used. ${messageOf(e)}`, options),
    );
  }
}

/** The message of anything thrown. */
export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
