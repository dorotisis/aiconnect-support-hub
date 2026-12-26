// One test in the page: a new client, the scripted wallet, and the SDK's own chat hook. It shows what the visitor
// would see and reports the outcome once the test is over.

import { useEffect, useRef, useState } from 'react';
import { failureCodeOf } from '@tensorpass/aiconnect';
import { AiConnectProvider, builtInFailureMessages, failureText, useAiChat, useAiConnect } from '@tensorpass/aiconnect-react';
import { isConnectTest, QUESTION } from './behaviours';
import type { Behaviour } from './behaviours';
import { labTools } from './labTools';
import { answerKind } from './outcome';
import type { Outcome } from './outcome';
import { clientWith, scriptedWallet } from './scriptedWallet';
import { Trace } from './trace';

export const STUCK_AFTER_MS = 2500;
const SYSTEM = 'You are the CloudPulse help assistant. Answer from the help articles.';

interface LabRunProps { behaviour: Behaviour; onDone: (outcome: Outcome) => void }

export function LabRun(props: LabRunProps) {
  const [{ client, tools, trace }] = useState(() => {
    const trace = new Trace();
    const client = clientWith(scriptedWallet(props.behaviour, trace));
    return { client, trace, tools: labTools(props.behaviour, trace) };
  });
  useEffect(() => client.subscribe((state) => trace.add('sdk', `connection: ${state.status}`)), [client, trace]);
  return (
    <AiConnectProvider client={client} locale="en">
      <Visitor {...props} tools={tools} trace={trace} />
    </AiConnectProvider>
  );
}

function Visitor({ behaviour, onDone, tools, trace }: LabRunProps & { tools: ReturnType<typeof labTools>; trace: Trace }) {
  const { client, state } = useAiConnect();
  const { turns, send, failure } = useAiChat({ system: SYSTEM, tools });
  const [ended, setEnded] = useState<'no' | 'yes' | 'stuck'>('no');
  const started = useRef(false);
  const reported = useRef(false);
  const connectTest = isConnectTest(behaviour);

  useEffect(() => {
    if (started.current || state.status !== (connectTest ? 'disconnected' : 'connected')) {
      return;
    }
    started.current = true;
    if (connectTest) {
      trace.add('page', 'visitor selects Connect');
      const timer = setTimeout(() => setEnded('stuck'), STUCK_AFTER_MS);
      void client.connect().then(() => { clearTimeout(timer); setEnded('yes'); });
    } else {
      trace.add('page', 'visitor sends the question');
      void send(QUESTION).then(() => setEnded('yes'));
    }
  }, [state.status, connectTest, client, send, trace]);

  const last = turns.at(-1);
  const connectError = state.status === 'error'
    ? failureText(state, { account: 'Test account', host: client.walletHost, messages: builtInFailureMessages.en })
    : null;
  const errorText = failure?.text ?? connectError;

  useEffect(() => {
    if (ended === 'no' || reported.current) {
      return;
    }
    reported.current = true;
    if (ended === 'stuck') {
      trace.add('page', `still connecting after ${STUCK_AFTER_MS / 1000} s`);
    }
    trace.add('page', errorText ? 'an error is shown' : 'no error is shown');
    onDone({
      connection: state.status,
      answer: answerKind(last?.answer ?? ''),
      answerText: last?.answer ?? '',
      errorText,
      code: failure?.code ?? (state.status === 'error' ? failureCodeOf(state) : null),
      stuck: ended === 'stuck',
      trace: trace.events,
    });
  }, [ended, errorText, failure, last, onDone, state, trace]);

  return (
    <VisitorView
      connection={state.status} question={last?.question ?? null} answer={last?.answer ?? ''} error={errorText}
      connectTest={connectTest}
    />
  );
}

interface ViewProps { connection: string; question: string | null; answer: string; error: string | null; connectTest: boolean }

export function VisitorView({ connection, question, answer, error, connectTest }: ViewProps) {
  return (
    <div className="visitor">
      <div className="visitor-head"><b>CloudPulse assistant</b><span>{connection === 'connected' ? 'Connected' : connection === 'connecting' ? 'Connecting...' : 'Not connected'}</span></div>
      <div className="visitor-body">
        {connectTest && !error && connection !== 'connected' && <p className="hint">Connect your AI to ask a question.</p>}
        {connectTest && connection === 'connected' && <p className="answer">Connected. You can ask a question now.</p>}
        {question && <p className="asked">{question}</p>}
        {answer && <p className="answer">{answer}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
