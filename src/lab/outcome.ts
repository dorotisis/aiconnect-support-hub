import type { ConnectionState, WalletFailureCode } from '@tensorpass/aiconnect';
import { CUT_ANSWER } from './behaviours';
import type { TraceEvent } from './trace';

export interface Outcome {
  connection: ConnectionState['status'];
  answer: 'none' | 'partial' | 'complete';
  answerText: string;
  errorText: string | null;
  code: WalletFailureCode | null;
  stuck: boolean;
  trace: TraceEvent[];
}

export const answerKind = (text: string): Outcome['answer'] =>
  !text.trim() ? 'none' : text.trim() === CUT_ANSWER.trim() ? 'partial' : 'complete';

/** What the person reported, in terms a test can check. A field left out means the report does not say. */
export interface Symptoms {
  answer?: Outcome['answer'];
  error?: boolean;
  errorIncludes?: string;
  stuck?: boolean;
}

export interface Difference { what: string; reported: string; observed: string }

/** Where a test differs from the report. An empty list means that the test shows the same problem. */
export function differences(symptoms: Symptoms, outcome: Outcome): Difference[] {
  const found: Difference[] = [];
  const yes = (value: boolean) => (value ? 'yes' : 'no');
  if (symptoms.answer && symptoms.answer !== outcome.answer) {
    found.push({ what: 'Answer', reported: symptoms.answer, observed: outcome.answer });
  }
  if (symptoms.error !== undefined && symptoms.error !== (outcome.errorText !== null)) {
    found.push({ what: 'Error shown', reported: yes(symptoms.error), observed: yes(outcome.errorText !== null) });
  } else if (symptoms.errorIncludes && !outcome.errorText?.includes(symptoms.errorIncludes)) {
    found.push({ what: 'Error text', reported: `"${symptoms.errorIncludes}"`, observed: `"${outcome.errorText}"` });
  }
  if (symptoms.stuck !== undefined && symptoms.stuck !== outcome.stuck) {
    found.push({ what: 'Stuck on Connecting', reported: yes(symptoms.stuck), observed: yes(outcome.stuck) });
  }
  return found;
}

export type LinkState = 'ok' | 'broken' | 'skipped';
export interface ChainLink { name: string; state: LinkState; note: string }

const WALLET_CODES = ['wallet_locked', 'wallet_not_set_up', 'wallet_stopped', 'wallet_updated', 'wallet_error'];

/** The path of a question, link by link, with the first link that broke. */
export function chainOf(outcome: Outcome): ChainLink[] {
  const { code, answer, connection, stuck } = outcome;
  const connected = connection === 'connected';
  const listed = outcome.trace.some((event) => event.text.startsWith('tool list loaded'));
  let broken = -1;
  let note = '';
  if (stuck) {
    [broken, note] = [1, 'No reply from wallet'];
  } else if (!connected && code && WALLET_CODES.includes(code)) {
    [broken, note] = [0, code];
  } else if (!connected) {
    [broken, note] = [1, code ?? connection];
  } else if (code === 'site_tools_failed') {
    [broken, note] = [2, code];
  } else if (code && answer === 'none') {
    [broken, note] = [3, code];
  } else if (answer === 'partial') {
    [broken, note] = [4, code ?? 'Cut, no error'];
  }
  const reached = connected ? (listed || code === 'site_tools_failed' ? 4 : 1) : 1;
  return ['AI Wallet', 'Site connection', 'Site tools', 'Account in the wallet', 'Full answer'].map((name, index) => {
    if (index === broken) {
      return { name, state: 'broken', note };
    }
    const skipped = broken >= 0 ? index > broken : index > reached;
    return { name, state: skipped ? 'skipped' : 'ok', note: skipped ? 'Not reached' : 'Works' };
  });
}
