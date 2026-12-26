// The same two failures in the chat module that ships with the SDK, not in the lab's own view.
import { cleanup, render, waitFor } from '@testing-library/react';
import { AiChatInline, AiConnectProvider, builtInFailureMessages } from '@tensorpass/aiconnect-react';
import type { AiModuleHandle } from '@tensorpass/aiconnect-react';
import { createRef } from 'react';
import { afterEach, expect, it } from 'vitest';
import type { Behaviour } from '../src/lab/behaviours';
import { CUT_ANSWER, QUESTION } from '../src/lab/behaviours';
import { labTools } from '../src/lab/labTools';
import { clientWith, scriptedWallet } from '../src/lab/scriptedWallet';
import { Trace } from '../src/lab/trace';

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.scrollTo ??= () => undefined;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
afterEach(() => { cleanup(); sessionStorage.clear(); });

async function shownBy(behaviour: Behaviour): Promise<string> {
  const trace = new Trace();
  const client = clientWith(scriptedWallet(behaviour, trace));
  const ref = createRef<AiModuleHandle>();
  const { container } = render(
    <AiConnectProvider client={client}><AiChatInline ref={ref} system="x" tools={labTools(behaviour, trace)} /></AiConnectProvider>,
  );
  await waitFor(() => expect(client.state.status).toBe('connected'));
  ref.current!.ask(QUESTION);
  await waitFor(() => expect(trace.events.some((event) => /answer (ended|broke off)/.test(event.text))).toBe(true), { timeout: 5000 });
  await new Promise((resolve) => setTimeout(resolve, 600));
  return container.textContent ?? '';
}

const WARNING = builtInFailureMessages.en.codes.answer_interrupted;

it('warns when the provider drops the answer', async () => {
  expect(await shownBy({ kind: 'failMidAnswer', code: 'answer_interrupted', status: 502 })).toContain(WARNING);
});
it.each(['length', 'contentFilter'] as const)('gives no warning when the answer is cut with %s', async (finishReason) => {
  const text = await shownBy({ kind: 'cutAnswer', finishReason });
  expect(text).toContain(CUT_ANSWER.trim());
  expect(text).not.toContain(WARNING);
});
