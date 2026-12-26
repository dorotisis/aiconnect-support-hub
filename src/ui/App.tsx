import { useCallback, useRef, useState } from 'react';
import { CASES } from '../cases/cases';
import type { Check, SupportCase } from '../cases/cases';
import { weigh } from '../cases/evidence';
import type { TestRun } from '../cases/evidence';
import { describe, engineerReport } from '../cases/report';
import { LabRun, VisitorView } from '../lab/LabRun';
import { isConnectTest, QUESTION } from '../lab/behaviours';
import { chainOf, differences } from '../lab/outcome';
import type { Outcome } from '../lab/outcome';
import { Reviewer } from '../review/Reviewer';

const VERDICT = { open: 'Reproducing', confirmed: 'Reproduced', 'ask-user': 'Ask the user' };

export function App() {
  const [caseId, setCaseId] = useState(CASES[0].id);
  const [allRuns, setAllRuns] = useState<Record<string, TestRun[]>>({});
  const support = CASES.find((entry) => entry.id === caseId)!;
  const following = CASES[CASES.indexOf(support) + 1];
  const deskTop = useRef<HTMLDivElement>(null);
  const addRun = useCallback((id: string, run: TestRun) => {
    setAllRuns((current) => ({ ...current, [id]: [...(current[id] ?? []), run] }));
  }, []);
  return (
    <>
      <header className="top">
        <b>CloudPulse Repro Desk</b>
        <span>AI Connect SDK {__SDK_VERSION__}</span>
      </header>
      <section className="intro">
        <h1>Find out why an AI chat failed</h1>
        <p>Some websites have an AI chat that runs on the visitor's own AI account, through TensorPass AI Connect. When it breaks, people write to support. This page shows how I handle those messages: I do not guess the cause, I test it.</p>
        <ol>
          <li><b>Read</b> what the user wrote.</li>
          <li><b>Test</b> each possible cause and see which one looks the same.</li>
          <li><b>Check</b> that the proof is good enough.</li>
          <li><b>Write</b> to the engineers and to the user.</li>
        </ol>
        <p className="muted">The users and their messages are invented. The AI Connect code being tested is real.</p>
      </section>
      <div className="layout" ref={deskTop}>
        <nav className="cases" aria-label="Messages from users">
          <h2>Pick a message from a user</h2>
          {CASES.map((entry) => {
            const runs = allRuns[entry.id] ?? [];
            return (
              <button key={entry.id} type="button" aria-current={entry.id === caseId} onClick={() => setCaseId(entry.id)}>
                <b>{entry.title}</b>
                <span>{entry.from}</span>
                <span className="state">{runs.length ? VERDICT[weigh(entry, runs).verdict] : 'New'}</span>
              </button>
            );
          })}
        </nav>
        <CaseDesk
          key={support.id} support={support} runs={allRuns[support.id] ?? []} addRun={addRun}
          onNext={following ? () => { setCaseId(following.id); window.scrollTo({ top: deskTop.current?.offsetTop ?? 0 }); } : undefined}
        />
      </div>
      <footer>
        CloudPulse is a fictional product. This is a demo built with{' '}
        <a href="https://github.com/tensorpass/aiconnect">TensorPass AI Connect</a>. All reports are samples.
      </footer>
    </>
  );
}

interface DeskProps { support: SupportCase; runs: TestRun[]; addRun: (id: string, run: TestRun) => void; onNext?: () => void }

function CaseDesk({ support, runs, addRun, onNext }: DeskProps) {
  const [queue, setQueue] = useState<Check[]>([]);
  const [queued, setQueued] = useState(0);
  const [draftsRead, setDraftsRead] = useState(false);
  const [runNumber, setRunNumber] = useState(0);
  const [shownId, setShownId] = useState<string | null>(runs.at(-1)?.checkId ?? null);
  const [tab, setTab] = useState<DraftTab>('report');
  const testsRef = useRef<HTMLElement>(null);
  const draftsRef = useRef<HTMLElement>(null);
  const active = queue[0];
  const evidence = weigh(support, runs);

  const goTo = (target: HTMLElement | null) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  };
  const start = (checks: Check[]) => {
    setQueue(checks);
    setQueued(checks.length);
    setShownId(checks[0].id);
    setRunNumber((n) => n + 1);
  };
  const finish = useCallback((outcome: Outcome) => {
    if (!active) {
      return;
    }
    addRun(support.id, { checkId: active.id, outcome, at: new Date().toISOString() });
    // Leaves the finished answer on screen for a moment before the next test starts.
    setTimeout(() => {
      setQueue((current) => {
        const rest = current.slice(1);
        if (rest[0]) {
          setShownId(rest[0].id);
        }
        return rest;
      });
      setRunNumber((n) => n + 1);
    }, 700);
  }, [active, addRun, support.id]);

  const shown = support.checks.find((check) => check.id === shownId);
  const lastRun = runs.findLast((run) => run.checkId === shownId);
  const single = evidence.untested.length === 0 && evidence.matching.length === 1 ? evidence.matching[0] : null;
  const repeat = single && !evidence.items[2].done ? support.checks.find((check) => check.id === single) : undefined;

  const testing = queue.length > 0;
  const runFromBar = (checks: Check[]) => { start(checks); goTo(testsRef.current); };
  const openDraft = (next: DraftTab) => { setTab(next); setDraftsRead(true); goTo(draftsRef.current); };
  const next: NextStep = testing
    ? { step: 2, text: queued > 1 ? `Testing ${queued - queue.length + 1} of ${queued}` : 'Testing' }
    : evidence.verdict !== 'open' && draftsRead
      ? { step: 4, text: onNext ? 'This one is done' : 'All steps are done', label: 'Next message', act: onNext }
      : evidence.verdict === 'confirmed'
        ? { step: 4, text: 'The cause is proven', label: 'Read report', act: () => openDraft('report') }
        : evidence.verdict === 'ask-user'
          ? { step: 4, text: 'Ask the user first', label: 'Read reply', act: () => openDraft('reply') }
          : repeat
            ? { step: 3, text: 'One cause fits. Make sure', label: 'Repeat it', act: () => runFromBar([repeat]) }
            : { step: 2, text: `Test ${support.checks.length} possible causes`, label: 'Run tests', act: () => runFromBar(support.checks) };

  return (
    <main>
      <section className="report">
        <h2 className="step">1. What the user wrote</h2>
        <blockquote>{support.words}</blockquote>
        <p className="muted">{support.from}</p>
        <p>The right cause must show the same picture:</p>
        <ul>{support.reportedSymptoms.map((symptom) => <li key={symptom}>{symptom}</li>)}</ul>
      </section>

      <section ref={testsRef}>
        <h2 className="step">2. Test the possible causes</h2>
        <p>Each test breaks one thing on purpose, then asks the chat a question. A cause that looks the same as the user's message is highlighted.</p>
        <ul className="checks">
          {support.checks.map((check) => (
            <CheckRow
              key={check.id} check={check} support={support} runs={runs.filter((run) => run.checkId === check.id)}
              running={active?.id === check.id} busy={testing} shown={check.id === shownId}
              onRun={() => start([check])} onShow={() => setShownId(check.id)}
            />
          ))}
        </ul>
        {shown && (
          <div className="lab">
            <h3>Test: {shown.title}</h3>
            <div className="lab-grid">
              <div>
                <h4>What the user would see</h4>
                {active && active.id === shownId
                  ? <LabRun key={runNumber} behaviour={active.behaviour} onDone={finish} />
                  : lastRun && (
                    <VisitorView
                      connection={lastRun.outcome.connection} question={isConnectTest(shown.behaviour) ? null : QUESTION}
                      answer={lastRun.outcome.answerText} error={lastRun.outcome.errorText} connectTest={isConnectTest(shown.behaviour)}
                    />
                  )}
              </div>
              <div>
                <h4>Where it broke</h4>
                {lastRun ? (
                  <ol className="chain">
                    {chainOf(lastRun.outcome).map((link) => (
                      <li key={link.name} className={link.state}><b>{link.name}</b><span>{link.note}</span></li>
                    ))}
                  </ol>
                ) : <p className="muted">Waiting for the test to end.</p>}
              </div>
              {lastRun && (
                <details>
                  <summary>Technical log ({lastRun.outcome.trace.length} events)</summary>
                  <pre>{lastRun.outcome.trace.map((event) => `${String(event.ms).padStart(5)} ms  ${event.source.padEnd(6)} ${event.text}`).join('\n')}</pre>
                </details>
              )}
            </div>
          </div>
        )}
        <p className="honest"><b>Real:</b> the AI Connect SDK, its connection states, tool loop and error texts. <b>Simulated:</b> the wallet, the model's words and the site's tools.</p>
      </section>

      <section className="evidence">
        <h2 className="step">3. Is the proof good enough?</h2>
        {runs.length > 0 && <p><b>{evidence.verdict === 'confirmed' ? 'Yes, it can go to the engineers.' : evidence.verdict === 'ask-user' ? 'No. Ask the user first.' : 'Not yet.'}</b></p>}
        {evidence.verdict === 'confirmed' && <p>{support.finding}</p>}
        {evidence.verdict === 'ask-user' && <p>{evidence.matching.length} causes look the same in this message. Only the exact error text can tell them apart, and the reply below asks for it.</p>}
        <ul>
          {evidence.items.map((item) => (
            <li key={item.text} className={item.done ? 'done' : ''}><span aria-hidden="true">{item.done ? '✓' : '○'}</span>{item.text}<span className="sr">{item.done ? ' (done)' : ' (not done)'}</span></li>
          ))}
        </ul>
      </section>

      <section className="drafts" ref={draftsRef}>
        <h2 className="step">4. Write it down</h2>
        {runs.length > 0
          ? <Drafts support={support} runs={runs} tab={tab} setTab={setTab} />
          : <p className="muted">The report for engineers, the reply to the user and the help article change appear here after the tests.</p>}
      </section>

      <section>
        <details className="reader">
          <summary>Optional: ask an AI to check my work</summary>
          <p>The assistant runs on your own AI account through AI Connect. It reads the case and the tests, and says what is not proven yet. Everything above works without it.</p>
          <Reviewer support={support} runs={runs} />
        </details>
      </section>

      <NextBar {...next} />
    </main>
  );
}

interface NextStep { step: number; text: string; label?: string; act?: () => void }

/** Always in reach: which of the four steps this is, and the one thing to do next. */
function NextBar({ step, text, label, act }: NextStep) {
  return (
    <div className="next">
      <div className="progress" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}</div>
      <p role="status"><span>Step {step} of 4</span><b>{text}</b></p>
      {act && <button type="button" className="primary" onClick={act}>{label}</button>}
    </div>
  );
}

interface RowProps {
  check: Check; support: SupportCase; runs: TestRun[]; running: boolean; busy: boolean; shown: boolean;
  onRun: () => void; onShow: () => void;
}

function CheckRow({ check, support, runs, running, busy, shown, onRun, onShow }: RowProps) {
  const last = runs.at(-1);
  const found = last ? differences(support.symptoms, last.outcome) : [];
  const fits = last && found.length === 0;
  const result = running ? 'Running' : !last ? 'Not tested'
    : check.control ? (fits ? 'Shows the problem too' : 'Works, as it should')
      : fits ? 'Looks the same' : 'Looks different';
  return (
    <li className={`${fits ? 'fits' : ''} ${shown ? 'shown' : ''}`}>
      <div>
        {last ? <button type="button" className="link" disabled={busy} onClick={onShow}>{check.title}</button> : <b>{check.title}</b>}
        <span className="muted">{check.why}</span>
        {last && !running && <span>{describe(last.outcome)}</span>}
      </div>
      <div className="result">
        <b>{result}{runs.length > 1 ? `, ${runs.length} runs` : ''}</b>
        <button type="button" disabled={busy} onClick={onRun} aria-label={`Run test: ${check.title}`}>{last ? 'Run again' : 'Run'}</button>
      </div>
    </li>
  );
}

type DraftTab = 'report' | 'reply' | 'article';
interface DraftsProps { support: SupportCase; runs: TestRun[]; tab: DraftTab; setTab: (tab: DraftTab) => void }

function Drafts({ support, runs, tab, setTab }: DraftsProps) {
  const [copied, setCopied] = useState('');
  const text = tab === 'report' ? engineerReport(support, runs, navigator.userAgent)
    : tab === 'reply' ? support.reply : `Article: ${support.article.title}\n\n${support.article.change}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied');
    } catch {
      setCopied('Copying is blocked here. Select the text instead.');
    }
  };
  const show = (next: DraftTab) => { setTab(next); setCopied(''); };
  return (
    <>
      <div className="tabs">
        {([['report', 'For engineers'], ['reply', 'Reply to the user'], ['article', 'Help article']] as const).map(([id, name]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => show(id)}>{name}</button>
        ))}
      </div>
      <pre tabIndex={0}>{text}</pre>
      <div className="row"><p className="muted" role="status">{copied || 'Nothing is sent from this page.'}</p><button type="button" className="primary" onClick={copy}>Copy</button></div>
    </>
  );
}
