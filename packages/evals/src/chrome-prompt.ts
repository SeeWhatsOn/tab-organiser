import { spawn, type ChildProcess } from 'node:child_process';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import type { Ai, AiOptions } from '@tab-organiser/ai/ai-function';

const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

interface EvaluateResult {
  result: { type: string; value?: unknown; description?: string };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

interface CdpMessage {
  id?: number;
  method?: string;
  sessionId?: string;
  result?: unknown;
  error?: { message: string };
  params?: { args?: { value?: unknown; description?: string }[] };
}

export async function withModel(
  extensionDir: string,
  run: (model: Ai) => Promise<void>,
): Promise<void> {
  if (!(await Bun.file(path.join(extensionDir, 'manifest.json')).exists())) {
    throw new Error(`Extension build not found at ${extensionDir}. Run bun run build first.`);
  }
  if (!(await Bun.file(CHROME).exists())) {
    throw new Error(`Chrome not found at ${CHROME}. Set CHROME_PATH.`);
  }

  try {
    await runInChrome(extensionDir, true, run);
  } catch (error) {
    if (!shouldOpenAWindow(error)) throw error;
    console.log('Headless Chrome could not run the Prompt API. Opening a Chrome window.');
    await runInChrome(extensionDir, false, run);
  }
}

function shouldOpenAWindow(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('Prompt API is not in this page') || message.includes('did not load');
}

async function runInChrome(
  extensionDir: string,
  headless: boolean,
  run: (model: Ai) => Promise<void>,
): Promise<void> {
  const profile = path.resolve(import.meta.dir, '../.chrome-profile');
  await Promise.all(
    ['SingletonLock', 'SingletonSocket', 'SingletonCookie'].map((name) =>
      rm(path.join(profile, name), { force: true }),
    ),
  );

  const args = [
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--enable-features=PromptAPIForGeminiNano,OptimizationGuideOnDeviceModel',
    '--window-size=1280,800',
    'about:blank',
  ];
  if (headless) args.splice(args.length - 1, 0, '--headless=new');

  let stderr = '';
  const proc = spawn(CHROME, args, {
    detached: true,
    stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
  });
  proc.stderr?.setEncoding('utf8');
  proc.stderr?.on('data', (chunk: string) => {
    stderr = (stderr + chunk).slice(-8_000);
  });

  const cdp = new Cdp(proc);
  try {
    const loaded = (await cdp.send('Extensions.loadUnpacked', { path: extensionDir })) as {
      id?: string;
    };
    if (!loaded.id) throw new Error('Chrome did not return an extension id.');
    const pageUrl = `chrome-extension://${loaded.id}/model-bridge.html`;
    console.log(`model page: ${pageUrl}`);
    const created = (await cdp.send('Target.createTarget', { url: pageUrl })) as {
      targetId: string;
    };
    const attached = (await cdp.send('Target.attachToTarget', {
      targetId: created.targetId,
      flatten: true,
    })) as { sessionId: string };
    await cdp.send('Runtime.enable', {}, attached.sessionId);
    await waitForBridge(cdp, attached.sessionId);
    await run((prompt, options) => evaluatePrompt(cdp, attached.sessionId, prompt, options));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (stderr.trim()) throw new Error(`${message}\n${stderr.trim()}`, { cause: error });
    throw error;
  } finally {
    cdp.close();
    killChrome(proc);
  }
}

class Cdp {
  private next = 0;
  private buffer = '';
  private readonly pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private readonly outgoing: NodeJS.WritableStream;

  constructor(proc: ChildProcess) {
    const outgoing = proc.stdio[3];
    const incoming = proc.stdio[4];
    if (!outgoing || !incoming || !('write' in outgoing) || !('setEncoding' in incoming)) {
      throw new Error('Chrome debugging pipes were not created.');
    }
    this.outgoing = outgoing;
    const readable = incoming as NodeJS.ReadableStream;
    readable.setEncoding('utf8');
    readable.on('data', (chunk: string) => this.receive(chunk));
  }

  send(
    method: string,
    params: object = {},
    sessionId?: string,
    timeoutMs = 30_000,
  ): Promise<unknown> {
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out waiting for Chrome (${method}).`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.outgoing.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }

  close(): void {
    this.outgoing.end();
  }

  private receive(chunk: string): void {
    this.buffer += chunk;
    let end = this.buffer.indexOf('\0');
    while (end !== -1) {
      const raw = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      end = this.buffer.indexOf('\0');
      if (!raw) continue;
      const message = JSON.parse(raw) as CdpMessage;
      if (message.method === 'Runtime.consoleAPICalled') {
        const line = (message.params?.args ?? [])
          .map((arg) => arg.value ?? arg.description ?? '')
          .join(' ');
        if (line) console.log(`chrome: ${line}`);
      }
      if (message.id === undefined) continue;
      const waiter = this.pending.get(message.id);
      if (!waiter) continue;
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
    }
  }
}

async function evaluatePrompt(
  cdp: Cdp,
  sessionId: string,
  prompt: string,
  options: AiOptions = {},
): Promise<string> {
  const evaluated = (await cdp.send(
    'Runtime.evaluate',
    {
      expression: `window.__runPrompt(${JSON.stringify(prompt)}, ${JSON.stringify(options)})`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    },
    sessionId,
    15 * 60_000,
  )) as EvaluateResult;
  if (evaluated.exceptionDetails) {
    const detail =
      evaluated.exceptionDetails.exception?.description ??
      evaluated.result.description ??
      evaluated.exceptionDetails.text ??
      'Model call failed.';
    throw new Error(detail);
  }
  if (typeof evaluated.result.value !== 'string') {
    throw new Error(evaluated.result.description ?? 'Model did not return text.');
  }
  return evaluated.result.value;
}

async function waitForBridge(cdp: Cdp, sessionId: string): Promise<void> {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < 20_000) {
    const evaluated = (await cdp.send(
      'Runtime.evaluate',
      {
        expression:
          'JSON.stringify({ href: location.href, kind: typeof window.__runPrompt, text: document.body?.innerText ?? "" })',
        returnByValue: true,
      },
      sessionId,
    )) as EvaluateResult;
    last =
      typeof evaluated.result.value === 'string'
        ? evaluated.result.value
        : JSON.stringify(evaluated);
    if (evaluated.result.value && typeof evaluated.result.value === 'string') {
      const page = JSON.parse(evaluated.result.value) as { kind?: string };
      if (page.kind === 'function') return;
    }
    await Bun.sleep(200);
  }
  throw new Error(`The model bridge page did not load. Last page state: ${last}`);
}

function killChrome(proc: ChildProcess): void {
  if (!proc.pid) return;
  try {
    process.kill(-proc.pid, 'SIGKILL');
  } catch {
    proc.kill('SIGKILL');
  }
}
