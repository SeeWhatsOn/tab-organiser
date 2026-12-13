import { describe, expect, it } from 'vitest';
import type { LocalServerSettings } from './model-settings';
import { listLocalModels, localServerStatus } from './local-server-status';

const EXTENSION = 'chrome-extension://abcdefghijklmnop';

const ollama: LocalServerSettings = {
  provider: 'local-server',
  baseUrl: 'http://localhost:11434/v1',
  model: 'qwen3.5:9b',
};

// Replies recorded from Ollama 0.40.22 and LM Studio in December 2026.
const OLLAMA_MODELS =
  '{"object":"list","data":[{"id":"qwen3.5:9b","object":"model","created":1793129959,"owned_by":"library"},{"id":"clef-flash:latest","object":"model","created":1793094788,"owned_by":"library"}]}';
const OLLAMA_EMPTY_REQUEST =
  '{"error":{"message":"[] is too short - \'messages\'","type":"invalid_request_error","param":null,"code":null}}';
const LM_STUDIO_WRONG_PATH = '{"error":"Unexpected endpoint or method. (GET /models)"}';

type Reply = { status: number; body: string };

/** A server that answers the model list (GET) and chat (POST) as given, and records chat bodies. */
function fakeServer({ models, chat }: { models: Reply; chat?: Reply }) {
  const chatBodies: unknown[] = [];
  async function fetchFn(_url: unknown, init?: RequestInit): Promise<Response> {
    if (init?.method === 'POST') {
      chatBodies.push(init.body);
      if (!chat) throw new Error('unexpected chat request');
      return new Response(chat.body, { status: chat.status });
    }
    return new Response(models.body, { status: models.status });
  }
  return { fetchFn, chatBodies };
}

async function stoppedServer(): Promise<Response> {
  throw new TypeError('Failed to fetch');
}

describe('localServerStatus', () => {
  it('is ready when the server has the model and accepts prompts', async () => {
    const { fetchFn } = fakeServer({
      models: { status: 200, body: OLLAMA_MODELS },
      chat: { status: 400, body: OLLAMA_EMPTY_REQUEST },
    });
    expect(await localServerStatus(ollama, EXTENSION, fetchFn)).toEqual({ state: 'ready' });
  });

  it('never names a model when checking, because that makes LM Studio load it', async () => {
    const { fetchFn, chatBodies } = fakeServer({
      models: { status: 200, body: OLLAMA_MODELS },
      chat: { status: 400, body: OLLAMA_EMPTY_REQUEST },
    });
    await localServerStatus(ollama, EXTENSION, fetchFn);
    expect(chatBodies).toEqual(['{}']);
  });

  it('says the server is not running when nothing answers', async () => {
    const status = await localServerStatus(ollama, EXTENSION, stoppedServer);
    expect(status).toMatchObject({
      state: 'unavailable',
      message: expect.stringMatching(/localhost:11434.*running/),
    });
  });

  it('names the model when the server does not have it', async () => {
    const { fetchFn } = fakeServer({ models: { status: 200, body: OLLAMA_MODELS } });
    const status = await localServerStatus({ ...ollama, model: 'gone:7b' }, EXTENSION, fetchFn);
    expect(status).toMatchObject({
      state: 'unavailable',
      message: expect.stringContaining('gone:7b'),
    });
  });

  // Ollama lets an extension list models, and only refuses once it sends a prompt.
  it('explains the Ollama fix when only prompts are blocked', async () => {
    const { fetchFn } = fakeServer({
      models: { status: 200, body: OLLAMA_MODELS },
      chat: { status: 403, body: '' },
    });
    const status = await localServerStatus(ollama, EXTENSION, fetchFn);
    expect(status).toMatchObject({
      state: 'unavailable',
      message: expect.stringContaining(`OLLAMA_ORIGINS to ${EXTENSION}`),
      help: { url: expect.stringContaining('docs.ollama.com') },
    });
  });

  it('explains the Ollama fix when the model list is blocked too', async () => {
    const { fetchFn } = fakeServer({ models: { status: 403, body: '' } });
    expect(await localServerStatus(ollama, EXTENSION, fetchFn)).toMatchObject({
      state: 'unavailable',
      message: expect.stringContaining('OLLAMA_ORIGINS'),
    });
  });

  it.each([
    ['LM Studio without /v1', { status: 200, body: LM_STUDIO_WRONG_PATH }],
    ['Ollama without /v1', { status: 404, body: '404 page not found' }],
    ['a web page', { status: 200, body: '<!doctype html>' }],
  ])('points at the address for %s', async (_name, models) => {
    const { fetchFn } = fakeServer({ models });
    expect(await localServerStatus(ollama, EXTENSION, fetchFn)).toMatchObject({
      state: 'unavailable',
      message: expect.stringContaining('/v1'),
    });
  });

  it.each([
    [401, /sign-in|key/],
    [500, /error 500/],
  ])('does not blame the address for error %i', async (status, expected) => {
    const { fetchFn } = fakeServer({ models: { status, body: '' } });
    const result = await localServerStatus(ollama, EXTENSION, fetchFn);
    expect(result).toMatchObject({ message: expect.stringMatching(expected) });
    expect(result).not.toMatchObject({ message: expect.stringContaining('usually ends in') });
  });

  it('reports a server error on the prompt check', async () => {
    const { fetchFn } = fakeServer({
      models: { status: 200, body: OLLAMA_MODELS },
      chat: { status: 500, body: '' },
    });
    expect(await localServerStatus(ollama, EXTENSION, fetchFn)).toMatchObject({
      state: 'unavailable',
      message: expect.stringContaining('500'),
    });
  });
});

describe('listLocalModels', () => {
  it('lists the model names', async () => {
    const { fetchFn } = fakeServer({ models: { status: 200, body: OLLAMA_MODELS } });
    expect(await listLocalModels(ollama.baseUrl, EXTENSION, fetchFn)).toEqual({
      models: ['qwen3.5:9b', 'clef-flash:latest'],
    });
  });

  it('gives a message when the server is not running', async () => {
    expect(await listLocalModels(ollama.baseUrl, EXTENSION, stoppedServer)).toEqual({
      problem: expect.objectContaining({ message: expect.stringContaining('running') }),
    });
  });
});
