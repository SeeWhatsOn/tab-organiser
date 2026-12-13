import type { LocalServerSettings } from './model-settings';
import type { ModelProblem, ModelStatus } from './model-status';

const REPLY_TIMEOUT_MS = 5_000;
const OLLAMA_ORIGINS_URL =
  'https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama';

/** Checks that a server is running, has the model and accepts prompts, without loading the model. */
export async function localServerStatus(
  { baseUrl, model }: LocalServerSettings,
  extensionOrigin: string,
  fetchFn: typeof fetch = fetch,
): Promise<ModelStatus> {
  const found = await listLocalModels(baseUrl, extensionOrigin, fetchFn);
  if ('problem' in found) return { state: 'unavailable', ...found.problem };
  // LM Studio answers with another model when it doesn't have this one, so check the list.
  if (!found.models.includes(model)) {
    return {
      state: 'unavailable',
      message: `The server isn't offering the model "${model}". Download or load it there, or choose another in AI settings.`,
    };
  }

  // Ollama lets extensions list models but can still refuse prompts, so a chat request is needed
  // too. An empty one gets a 400 if allowed. Naming the model would make LM Studio load it.
  const reply = await send(fetchFn, `${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  if (!reply) return { state: 'unavailable', ...notRunning(baseUrl) };
  if (reply.status === 403) return { state: 'unavailable', ...blocked(extensionOrigin) };
  if (!reply.ok && reply.status !== 400 && reply.status !== 422) {
    return { state: 'unavailable', ...serverError(baseUrl, reply.status) };
  }
  return { state: 'ready' };
}

/** Lists the models a server offers, or says why it can't. */
export async function listLocalModels(
  baseUrl: string,
  extensionOrigin: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ models: string[] } | { problem: ModelProblem }> {
  const reply = await send(fetchFn, `${baseUrl}/models`);
  if (!reply) return { problem: notRunning(baseUrl) };
  if (reply.status === 403) return { problem: blocked(extensionOrigin) };
  // A 404 means the address is wrong, which the message below covers.
  if (!reply.ok && reply.status !== 404) return { problem: serverError(baseUrl, reply.status) };
  const body: unknown = await reply.json().catch(() => undefined);
  const models = parseModelNames(body);
  if (!models) {
    return {
      problem: {
        message: `${baseUrl} didn't answer like an AI server. Check the address. It usually ends in /v1.`,
      },
    };
  }
  return { models };
}

async function send(
  fetchFn: typeof fetch,
  url: string,
  init?: RequestInit,
): Promise<Response | undefined> {
  try {
    return await fetchFn(url, { ...init, signal: AbortSignal.timeout(REPLY_TIMEOUT_MS) });
  } catch {
    return undefined;
  }
}

function parseModelNames(body: unknown): string[] | undefined {
  if (typeof body !== 'object' || body === null || !('data' in body)) return undefined;
  if (!Array.isArray(body.data)) return undefined;
  return (body.data as unknown[]).flatMap((entry) =>
    typeof entry === 'object' && entry !== null && 'id' in entry && typeof entry.id === 'string'
      ? [entry.id]
      : [],
  );
}

function notRunning(baseUrl: string): ModelProblem {
  return { message: `Can't reach ${baseUrl}. Check that the server is running.` };
}

function serverError(baseUrl: string, status: number): ModelProblem {
  if (status === 401) {
    return {
      message: `${baseUrl} asks for an API key, which isn't supported yet. Turn that off in the server's settings.`,
    };
  }
  return { message: `The server at ${baseUrl} has a problem (error ${status}).` };
}

function blocked(extensionOrigin: string): ModelProblem {
  return {
    message: `The server is blocking this extension. For Ollama, set OLLAMA_ORIGINS to ${extensionOrigin} and restart Ollama.`,
    help: { label: 'How to set OLLAMA_ORIGINS', url: OLLAMA_ORIGINS_URL },
  };
}
