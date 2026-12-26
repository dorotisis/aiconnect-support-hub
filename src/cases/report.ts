import type { SupportCase } from './cases';
import { weigh } from './evidence';
import type { TestRun } from './evidence';
import { QUESTION } from '../lab/behaviours';
import { differences } from '../lab/outcome';
import type { Outcome } from '../lab/outcome';

export function describe(outcome: Outcome): string {
  if (outcome.stuck) {
    return 'stays on Connecting, no error';
  }
  const answer = outcome.answer === 'none' ? (outcome.trace.some((event) => event.text.includes('connect approved')) ? 'connects' : 'no answer') : `${outcome.answer} answer`;
  return `${answer}, ${outcome.errorText ? `error "${outcome.errorText}"` : 'no error'}${outcome.code ? ` (${outcome.code})` : ''}`;
}

const VERDICTS = {
  open: 'NOT READY. The evidence below is not complete.',
  confirmed: 'Confirmed in the lab.',
  'ask-user': 'More than one cause fits. We need the exact error text from the user.',
};

/** The report for engineers. It states only what was run in this session. */
export function engineerReport(support: SupportCase, runs: TestRun[], userAgent: string): string {
  const evidence = weigh(support, runs);
  const title = (id: string) => support.checks.find((check) => check.id === id)!.title;
  const connectCase = support.checks[0].behaviour.kind === 'connectOk';
  const lines = support.checks.map((check) => {
    const own = runs.filter((run) => run.checkId === check.id);
    if (own.length === 0) {
      return `- ${check.title}: not tested`;
    }
    const same = differences(support.symptoms, own.at(-1)!.outcome).length === 0;
    return `- ${check.title}: ${describe(own.at(-1)!.outcome)}. ${same ? 'Same as the report' : 'Different from the report'}. Runs: ${own.length}`;
  });
  const shown = evidence.matching.length > 0 ? runs.findLast((run) => run.checkId === evidence.matching[0]) : undefined;
  return [
    `# ${support.title}`, '',
    `Status: ${VERDICTS[evidence.verdict]}`, '',
    `Part: ${support.part}`,
    `Version: @tensorpass/aiconnect ${__SDK_VERSION__}, @tensorpass/aiconnect-react ${__REACT_SDK_VERSION__}`, '',
    '## What the user reported', `"${support.words}"`, `${support.from}`, '',
    '## Steps to reproduce',
    connectCase ? '1. Open the page with a wallet that is not connected to the site.' : '1. Open the chat with a connected wallet.',
    `2. ${evidence.verdict === 'confirmed' ? `Set the test to "${title(evidence.matching[0])}".` : 'Set one of the tests below.'}`,
    connectCase ? '3. Select Connect.' : `3. Ask "${QUESTION}"`, '',
    '## Expected', support.expected, '',
    '## Actual', shown ? describe(shown.outcome) : 'Not reproduced yet.',
    ...(evidence.verdict === 'confirmed' ? ['', support.finding] : []), '',
    '## Tests', ...lines, '',
    ...(shown ? ['## Trace', '```', ...shown.outcome.trace.map((event) => `${String(event.ms).padStart(5)} ms  ${event.source.padEnd(6)} ${event.text}`), '```', ''] : []),
    '## Limits of this test',
    'The SDK is real. The wallet, the AI account and the user\'s setup are scripted, so this shows how the SDK reacts to a failure. It does not prove what happened on the user\'s computer.', '',
    `Tested in: ${userAgent}`,
  ].join('\n');
}
