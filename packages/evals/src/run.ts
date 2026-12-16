import type { Ai } from '@tab-organiser/ai';
import { cases } from '../cases';
import { chooseModel, cloudNotice, modelName, withChosenModel } from './connect-model';
import { runCase, type CaseResult, type EvalCase } from './eval-case';

/** A finished case. One the model gave no usable answer to scores 0. */
type Outcome = { name: string; score: number; seconds: number; failed: boolean };

const settings = await chooseModel(Bun.argv.slice(2)).catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exit(1);
});
const label = `${settings.provider} / ${modelName(settings)}`;

const notice = cloudNotice(settings, cases.length);
if (notice) console.log(notice);

const outcomes: Outcome[] = [];
await withChosenModel(settings, async (ai) => {
  for (const evalCase of cases) outcomes.push(await scoreCase(evalCase, ai));
});
printTotal(outcomes);

// Misses are the result we came for. Only a case that couldn't be scored fails the run.
if (outcomes.some(({ failed }) => failed)) process.exitCode = 1;

async function scoreCase(evalCase: EvalCase, ai: Ai): Promise<Outcome> {
  const { name, tabs } = evalCase;
  console.log(`\n# ${name} (${tabs.length} tabs)`);
  const replies: string[] = [];
  const start = performance.now();
  let result: CaseResult | undefined;
  let problem = '';
  try {
    result = await runCase(evalCase, async (prompt) => {
      const reply = await ai(prompt);
      replies.push(reply);
      return reply;
    });
  } catch (error: unknown) {
    problem = errorMessage(error);
  }
  const seconds = (performance.now() - start) / 1000;
  const score = result?.score ?? 0;

  console.log(`${label} | ${percent(score)} | ${seconds.toFixed(1)}s`);
  if (replies.length > 1) console.log('The first reply could not be read, so it was asked again.');
  if (result) {
    console.log(`Checks passed: ${result.checks}`);
    for (const line of result.suggested) console.log(`  ${line}`);
    for (const line of result.misses) console.log(`  MISS ${line}`);
  } else {
    console.log(`  FAILED ${problem}`);
    const lastReply = replies.at(-1);
    if (lastReply !== undefined) console.log(`  Last reply: ${lastReply.slice(0, 500)}`);
  }
  return { name, score, seconds, failed: !result };
}

function printTotal(done: Outcome[]): void {
  const average = done.reduce((sum, { score }) => sum + score, 0) / done.length;
  const seconds = done.reduce((sum, outcome) => sum + outcome.seconds, 0);
  console.log(`\n# Total: ${label}`);
  for (const outcome of done) {
    const time = `${outcome.seconds.toFixed(1)}s`;
    const note = outcome.failed ? '  no usable answer' : '';
    console.log(
      `${percent(outcome.score).padStart(4)}  ${time.padStart(7)}  ${outcome.name}${note}`,
    );
  }
  console.log(
    `${percent(average).padStart(4)}  ${`${seconds.toFixed(1)}s`.padStart(7)}  Average score, total time`,
  );
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
