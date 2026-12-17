import { describe, expect, it } from 'vitest';
import { createDecide, type DecisionSettings } from './decide';

const clef: DecisionSettings = { baseUrl: 'http://localhost:11434/v1', model: 'clef-flash' };

// Recorded from Ollama 0.40.22 with clef-flash in December 2026.
const OLLAMA_REPLY =
  '{"model":"clef-flash","answers":{"task":{"type":"choice","choice":"japan","probabilities":{"japan":0.9708478178993547,"tax":0.005595259541594137,"none":0.023556922559051285},"confidence":0.8670701079470026},"follows":{"type":"noul","noul":0.9381240142763573}},"usage":{"input_tokens":255,"output_tokens":0},"prompt_eval_cached_count":0}';

const questions = {
  task: {
    type: 'choice',
    instructions: "Which of the user's tasks does this tab belong to?",
    criteria: { japan: 'Planning a holiday to Japan', tax: 'Doing a tax return', none: 'None' },
  },
  follows: { type: 'noul', instructions: 'Is this a tab about travel?' },
} as const;

type Sent = { url: string; body: unknown };

function fakeOllama(reply: { status: number; body: string }) {
  const sent: Sent[] = [];
  async function fetchFn(url: unknown, init?: RequestInit): Promise<Response> {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response(reply.body, { status: reply.status });
  }
  return { fetchFn, sent };
}

describe('decide', () => {
  it('asks Ollama the typed questions and reads each answer', async () => {
    const { fetchFn, sent } = fakeOllama({ status: 200, body: OLLAMA_REPLY });
    const decide = createDecide(clef, 'chrome-extension://abc', fetchFn);

    const answers = await decide('A new browser tab was opened: Kyoto temples', questions);

    expect(sent).toEqual([
      {
        url: 'http://localhost:11434/v1/systemone',
        body: {
          model: 'clef-flash',
          state: 'A new browser tab was opened: Kyoto temples',
          questions,
        },
      },
    ]);
    expect(answers.task).toEqual({
      type: 'choice',
      choice: 'japan',
      probabilities: {
        japan: 0.9708478178993547,
        tax: 0.005595259541594137,
        none: 0.023556922559051285,
      },
      confidence: 0.8670701079470026,
    });
    expect(answers.follows).toEqual({ type: 'noul', noul: 0.9381240142763573 });
  });
});

async function stopped(): Promise<Response> {
  throw new TypeError('Failed to fetch');
}

function ask(fetchFn: typeof fetch) {
  return createDecide(clef, 'chrome-extension://abc', fetchFn)('state', questions);
}

describe('decide problems', () => {
  it('says Ollama is not running when nothing answers', async () => {
    await expect(ask(stopped)).rejects.toThrow(
      "Can't reach http://localhost:11434/v1. Check that Ollama is running, and that Chrome still lets Tab Overdrive reach it.",
    );
  });

  it('says how to get the model when Ollama does not have it', async () => {
    const { fetchFn } = fakeOllama({
      status: 404,
      body: '{"error":"model \'clef-flash\' not found"}',
    });
    await expect(ask(fetchFn)).rejects.toThrow(
      'Ollama doesn\'t have the model "clef-flash". Run: ollama pull clef-flash',
    );
  });

  it('says the model cannot make decisions', async () => {
    const { fetchFn } = fakeOllama({
      status: 400,
      body: '{"error":"registry.ollama.ai/library/qwen3.5:9b does not support decision"}',
    });
    await expect(ask(fetchFn)).rejects.toThrow(
      'The model "clef-flash" can\'t answer decision questions. Choose Clef Flash under "Sorting tabs into tasks" in Settings.',
    );
  });

  it('says how to let the extension in when Ollama blocks it', async () => {
    const { fetchFn } = fakeOllama({ status: 403, body: '' });
    await expect(ask(fetchFn)).rejects.toThrow(
      'Ollama is blocking this extension. Set OLLAMA_ORIGINS to chrome-extension://abc and restart Ollama.',
    );
  });

  it('fails when the reply leaves out an answer', async () => {
    const { fetchFn } = fakeOllama({
      status: 200,
      body: '{"answers":{"follows":{"type":"noul","noul":0.5}}}',
    });
    await expect(ask(fetchFn)).rejects.toThrow("The decision model's answer couldn't be read.");
  });

  it('gives up and cancels the request when Ollama takes too long', async () => {
    let cancelled = false;
    const stalled = (_url: unknown, init?: RequestInit) =>
      new Promise<Response>(() => {
        init?.signal?.addEventListener('abort', () => {
          cancelled = true;
        });
      });
    const decide = createDecide(clef, 'chrome-extension://abc', stalled, { waitMs: 10 });
    await expect(decide('state', questions)).rejects.toThrow('The AI took too long to answer.');
    expect(cancelled).toBe(true);
  });

  it('fails when the model picks an option that was not offered', async () => {
    const body = OLLAMA_REPLY.replace('"choice":"japan"', '"choice":"paris"');
    const { fetchFn } = fakeOllama({ status: 200, body });
    const decide = createDecide(clef, 'chrome-extension://abc', fetchFn);
    await expect(decide('state', questions)).rejects.toThrow("couldn't be read");
  });
});
