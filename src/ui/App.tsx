import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CASES } from '../cases/cases';
import type { Check, SupportCase } from '../cases/cases';
import { weigh } from '../cases/evidence';
import type { TestRun } from '../cases/evidence';
import { engineerReport } from '../cases/report';
import { LabRun, VisitorView } from '../lab/LabRun';
import { isConnectTest, QUESTION } from '../lab/behaviours';
import { chainOf, compare, reportedSigns } from '../lab/outcome';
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

function goTo(target: HTMLElement | null, block: ScrollLogicalPosition = 'start') {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block });
}

interface DeskProps { support: SupportCase; runs: TestRun[]; addRun: (id: string, run: TestRun) => void; onNext?: () => void }

function CaseDesk({ support, runs, addRun, onNext }: DeskProps) {
  const [queue, setQueue] = useState<Check[]>([]);
  const [pausing, setPausing] = useState(false);
  const [queued, setQueued] = useState(0);
  const [draftsRead, setDraftsRead] = useState(false);
  const [runNumber, setRunNumber] = useState(0);
  const [shownId, setShownId] = useState<string | null>(null);
  const [tab, setTab] = useState<DraftTab>('report');
  const testsRef = useRef<HTMLElement>(null);
  const draftsRef = useRef<HTMLElement>(null);
  const active = queue[0];
  const evidence = weigh(support, runs);

  const start = (checks: Check[]) => {
    setQueue(checks);
    setQueued(checks.length);
    setShownId(checks[0].id);
    setRunNumber((n) => n + 1);
  };
  const finish = useCallback((outcome: Outcome) => {
    if (active) {
      addRun(support.id, { checkId: active.id, outcome, at: new Date().toISOString() });
      setPausing(true);
    }
  }, [active, addRun, support.id]);

  // Leaves the result on screen long enough to read it, then opens the next test or shows the summary.
  useEffect(() => {
    if (!pausing) {
      return;
    }
    const timer = setTimeout(() => {
      const rest = queue.slice(1);
      const { matching, untested } = weigh(support, runs);
      setPausing(false);
      setQueue(rest);
      setRunNumber((n) => n + 1);
      if (rest[0]) {
        setShownId(rest[0].id);
      } else if (queued > 1) {
        setShownId(untested.length === 0 && matching.length === 1 ? matching[0] : null);
        goTo(testsRef.current);
      }
    }, 1600);
    return () => clearTimeout(timer);
  }, [pausing, queue, queued, runs, support]);

  const single = evidence.untested.length === 0 && evidence.matching.length === 1 ? evidence.matching[0] : null;
  const repeat = single && !evidence.items[2].done ? support.checks.find((check) => check.id === single) : undefined;

  const testing = queue.length > 0;
  const runAll = () => { start(support.checks); goTo(testsRef.current); };
  const openDraft = (next: DraftTab) => { setTab(next); setDraftsRead(true); goTo(draftsRef.current); };
  const causes = support.checks.length - 1;
  const titleOf = (id: string) => support.checks.find((check) => check.id === id)!.title;
  const summary = testing || evidence.untested.length > 0
    ? 'Each test breaks one thing on purpose. Then we compare what happens with what the user wrote.'
    : evidence.matching.length === 1
      ? <>Only 1 of {causes} causes matches the message: <b>{titleOf(evidence.matching[0])}</b>.</>
      : <>{evidence.matching.length} of {causes} causes match the message, so we cannot tell yet which one it is.</>;
  const next: NextStep = testing
    ? { step: 2, text: queued > 1 ? `Testing ${queued - queue.length + 1} of ${queued}` : 'Testing' }
    : evidence.verdict !== 'open' && draftsRead
      ? { step: 4, text: onNext ? 'This one is done' : 'All steps are done', label: 'Next message', act: onNext }
      : evidence.verdict === 'confirmed'
        ? { step: 4, text: 'The cause is proven', label: 'Read report', act: () => openDraft('report') }
        : evidence.verdict === 'ask-user'
          ? { step: 4, text: 'Ask the user first', label: 'Read reply', act: () => openDraft('reply') }
          : repeat
            ? { step: 3, text: 'One cause matches', label: 'Repeat it', act: () => start([repeat]) }
            : { step: 2, text: 'Test the possible causes', label: 'Run tests', act: () => runAll() };

  return (
    <main>
      <section className="report">
        <h2 className="step">1. What the user wrote</h2>
        <blockquote>{support.words}</blockquote>
        <p className="muted">{support.from}</p>
        <div className="signs"><span>What we look for:</span>{reportedSigns(support.symptoms).map((sign) => <b key={sign}>{sign}</b>)}</div>
      </section>

      <section ref={testsRef}>
        <h2 className="step">2. Test the possible causes</h2>
        <p role="status">{summary}</p>
        <ul className="checks">
          {support.checks.map((check) => (
            <CheckCard
              key={check.id} check={check} support={support} runs={runs.filter((run) => run.checkId === check.id)}
              running={active?.id === check.id} busy={testing} inRow={testing && queued > 1} open={check.id === shownId}
              onRun={() => start([check])} onToggle={() => setShownId(check.id === shownId ? null : check.id)}
            >
              {active?.id === check.id && <LabRun key={runNumber} behaviour={active.behaviour} onDone={finish} />}
            </CheckCard>
          ))}
        </ul>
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

interface CardProps {
  check: Check; support: SupportCase; runs: TestRun[]; running: boolean; busy: boolean; inRow: boolean; open: boolean;
  onRun: () => void; onToggle: () => void; children: ReactNode;
}

/** How long a card takes to open or close. Keep it equal to --card in app.css. */
const CARD_MS = 450;

/** One possible cause. Closed, it shows which signs match the message. Open, it shows the chat and where it broke. */
function CheckCard({ check, support, runs, running, busy, inRow, open, onRun, onToggle, children }: CardProps) {
  const card = useRef<HTMLLIElement>(null);
  const last = runs.at(-1)?.outcome;
  const signs = last ? compare(support.symptoms, last) : [];
  const match = last !== undefined && signs.every((sign) => sign.same);
  const verdict = running && !last ? 'Testing' : !last ? 'Not tested' : match ? 'Match' : check.control ? 'Works' : 'No match';
  // While all tests run in a row, only the chat is on screen. The explanation unfolds at the end.
  const details = last !== undefined && !inRow;
  const times = runs.length > 1 ? `, ${runs.length} times` : '';
  useEffect(() => {
    if (!running) {
      return;
    }
    // Cards open, close and grow with the result, so the final position is known only after that.
    const timer = setTimeout(() => goTo(card.current, 'nearest'), CARD_MS);
    return () => clearTimeout(timer);
  }, [running, runs.length]);
  return (
    <li ref={card} className={`${match ? 'match' : ''} ${open ? 'open' : ''}`}>
      <button type="button" className="card-head" aria-expanded={open} disabled={busy} onClick={onToggle}>
        <span className="card-title"><b>{check.title}</b><span>{check.why}</span></span>
        <span className="verdict" key={verdict}>{verdict}{times}</span>
        <span className={`fold ${last ? 'unfolded' : ''}`}>
          <span className="signs">
            {signs.map((sign) => (
              <b key={sign.reported} className={check.control ? '' : sign.same ? 'same' : 'other'}>
                {!check.control && <><i aria-hidden="true">{sign.same ? '✓' : '✕'}</i><span className="sr">{sign.same ? 'Same: ' : 'Different: '}</span></>}
                {sign.observed}
              </b>
            ))}
          </span>
        </span>
      </button>
      <div className={`fold ${open ? 'unfolded' : ''}`}>
        <div className="card-body">
          <div className="lab-grid">
            <div>
              <h3>What the user would see</h3>
              {children ? <div className="live">{children}</div> : (last
                ? (
                  <VisitorView
                    connection={last.connection} question={isConnectTest(check.behaviour) ? null : QUESTION}
                    answer={last.answerText} error={last.errorText} connectTest={isConnectTest(check.behaviour)}
                  />
                ) : <p className="muted">Run the test to see the chat.</p>)}
            </div>
            <div className={`fold ${details ? 'unfolded' : ''}`}>
              <div>
                <h3>Where it broke</h3>
                <ol className="chain">
                  {last && chainOf(last).map((link) => (
                    <li key={link.name} className={link.state}><b>{link.name}</b><span>{link.note}</span></li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
          <div className={`fold ${details || !busy ? 'unfolded' : ''}`}>
            <div className="card-foot">
              {details && (
                <details>
                  <summary>Technical log</summary>
                  <pre>{last?.trace.map((event) => `${String(event.ms).padStart(5)} ms  ${event.source.padEnd(6)} ${event.text}`).join('\n')}</pre>
                </details>
              )}
              <button type="button" className="again" disabled={busy} onClick={onRun}>{last ? 'Run this test again' : 'Run this test'}</button>
            </div>
          </div>
        </div>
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
