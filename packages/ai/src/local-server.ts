import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText } from 'ai';
import type { LocalServerSettings } from './model-settings';

/** Sends one prompt to the chosen model on a local server and returns its reply. */
export async function promptLocalServer(
  { baseUrl, model }: LocalServerSettings,
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  const server = createOpenAICompatible({ name: 'local-server', baseURL: baseUrl });
  const { text } = await generateText({
    model: server.chatModel(model),
    prompt,
    temperature: 0,
    maxRetries: 0,
    abortSignal: signal,
  });
  return text;
}
