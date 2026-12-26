// A stand-in for AI Wallet. It has the same interface as the wallet the SDK looks for at `window.aiwallet`, so
// everything above it (connection states, the tool loop, guards, failure codes and texts) is the real SDK.
// The wallet and the model are the only scripted parts, and no AI account is used.

import { AiConnect, WalletRequestError } from '@tensorpass/aiconnect';
import type { ChatMessage, ChatResponse, WalletProvider } from '@tensorpass/aiconnect';
import { CUT_ANSWER, FULL_ANSWER, isConnectTest } from './behaviours';
import type { Behaviour } from './behaviours';
import type { Trace } from './trace';

const WORD_MS = 14;
const MODEL = 'scripted-model';
const LINK = { connected: true, providerName: 'Test account', model: MODEL } as const;

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

function fail(code: ConstructorParameters<typeof WalletRequestError>[3], status: number): never {
  throw new WalletRequestError(`Scripted failure: ${code}`, status, undefined, code);
}

export function scriptedWallet(behaviour: Behaviour, trace: Trace): WalletProvider {
  async function chat(
    params: { messages: ChatMessage[]; tools?: unknown[] }, onEvent: Parameters<WalletProvider['request']>[2], signal?: AbortSignal,
  ): Promise<ChatResponse> {
    if (behaviour.kind === 'refuseChat') {
      await wait(80, signal);
      trace.add('wallet', `chat refused: ${behaviour.status} ${behaviour.code}`);
      fail(behaviour.code, behaviour.status);
    }
    onEvent?.({ kind: 'start', providerName: LINK.providerName, model: MODEL });
    const toolResult = params.messages.findLast((message) => message.role === 'tool');
    if (!toolResult && params.tools?.length) {
      await wait(80, signal);
      trace.add('wallet', 'model asks for tool search_articles');
      return {
        message: { role: 'assistant', content: '', toolCalls: [{ id: 'call_1', name: 'search_articles', arguments: { query: 'add website monitor' } }] },
        finishReason: 'toolCalls', model: MODEL,
      };
    }
    const cut = behaviour.kind === 'cutAnswer' || behaviour.kind === 'failMidAnswer';
    const text = behaviour.kind === 'toolCallFails'
      ? 'The article search is not available right now. Please open the article list instead.'
      : cut ? CUT_ANSWER : FULL_ANSWER;
    for (const word of text.match(/\S+\s*/g) ?? []) {
      await wait(WORD_MS, signal);
      onEvent?.({ kind: 'text', delta: word });
    }
    if (behaviour.kind === 'failMidAnswer') {
      trace.add('wallet', `answer broke off: ${behaviour.status} ${behaviour.code}`);
      fail(behaviour.code, behaviour.status);
    }
    const finishReason = behaviour.kind === 'cutAnswer' ? behaviour.finishReason : 'stop';
    trace.add('wallet', `answer ended, finishReason: ${finishReason}`);
    return { message: { role: 'assistant', content: text }, finishReason, model: MODEL };
  }

  async function connect() {
    await wait(250);
    if (behaviour.kind === 'connectNeverAnswers') {
      return new Promise<never>(() => undefined);
    }
    if (behaviour.kind === 'connectRefused') {
      trace.add('wallet', `connect refused: ${behaviour.status} ${behaviour.code}`);
      fail(behaviour.code, behaviour.status);
    }
    trace.add('wallet', 'connect approved');
    return LINK;
  }

  return {
    isAIWallet: true,
    host: 'extension',
    onLink: () => () => undefined,
    async request(method, params, onEvent, signal) {
      trace.add('sdk', `asks wallet: ${method}`);
      switch (method) {
        case 'status': return isConnectTest(behaviour) ? { connected: false } : LINK;
        case 'connect': return connect();
        case 'chat': return chat(params as Parameters<typeof chat>[0], onEvent, signal);
        default: return undefined;
      }
    },
  };
}

/** A real AiConnect client that finds the scripted wallet. A wallet installed in this browser is put back at once. */
export function clientWith(wallet: WalletProvider): AiConnect {
  const page = window as unknown as { aiwallet?: WalletProvider };
  const installed = Object.getOwnPropertyDescriptor(page, 'aiwallet');
  Object.defineProperty(page, 'aiwallet', { value: wallet, configurable: true, writable: true });
  try {
    return new AiConnect();
  } finally {
    if (installed) {
      Object.defineProperty(page, 'aiwallet', installed);
    } else {
      delete page.aiwallet;
    }
  }
}
