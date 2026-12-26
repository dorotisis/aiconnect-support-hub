import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CASES } from '../src/cases/cases';
import { weigh } from '../src/cases/evidence';
import type { TestRun } from '../src/cases/evidence';
import { engineerReport } from '../src/cases/report';
import { LabRun } from '../src/lab/LabRun';
import type { Behaviour } from '../src/lab/behaviours';
import { chainOf, differences } from '../src/lab/outcome';
import type { Outcome } from '../src/lab/outcome';
import { reviewTools } from '../src/review/reviewTools';

afterEach(cleanup);
const run = (behaviour: Behaviour) => new Promise<Outcome>((resolve) => {
  render(<LabRun behaviour={behaviour} onDone={resolve} />);
});
const asRun = (checkId: string, outcome: Outcome): TestRun => ({ checkId, outcome, at: '' });

// Which causes give the picture each user reported, on the real SDK.
const FITS: Record<string, string[]> = {
  'cut-answer': ['token-limit'],
  'tools-down': ['tool-list-fails'],
  'connected-but-fails': ['signed-out', 'no-credit', 'locked'],
  'connect-hangs': ['no-reply'],
};

describe.each(CASES)('$id', (support) => {
  it('only the listed causes reproduce the report', async () => {
    const outcomes = await Promise.all(support.checks.map((check) => run(check.behaviour)));
    const runs = support.checks.map((check, index) => asRun(check.id, outcomes[index]));
    const same = runs.filter((entry) => differences(support.symptoms, entry.outcome).length === 0).map((entry) => entry.checkId);
    expect(same).toEqual(FITS[support.id]);

    const once = weigh(support, runs);
    expect(once.verdict).toBe(same.length > 1 ? 'ask-user' : 'open');
    const twice = weigh(support, [...runs, ...runs]);
    expect(twice.verdict).toBe(same.length > 1 ? 'ask-user' : 'confirmed');

    for (const entry of runs) {
      const broken = chainOf(entry.outcome).filter((link) => link.state === 'broken').length;
      expect(broken, entry.checkId).toBe(['healthy', 'one-tool-fails'].includes(entry.checkId) ? 0 : 1);
    }
  });
});

describe('the finding', () => {
  it.each(['length', 'contentFilter'] as const)('a text answer cut with %s ends with no error', async (finishReason) => {
    const outcome = await run({ kind: 'cutAnswer', finishReason });
    expect(outcome).toMatchObject({ answer: 'partial', errorText: null, code: null });
  });
});

describe('the report', () => {
  const support = CASES[0];
  it('does not claim a confirmed problem before the tests ran', () => {
    const text = engineerReport(support, [], 'test');
    expect(text).toContain('NOT READY');
    expect(text).toContain('Not reproduced yet.');
    expect(text).not.toContain(support.finding);
    expect(text.match(/not tested/g)).toHaveLength(support.checks.length);
  });
});

describe('the reviewer tools', () => {
  it('read the open case, send nothing and refuse a wrong argument', async () => {
    const request = vi.spyOn(globalThis, 'fetch');
    const tools = reviewTools(() => ({ support: CASES[0], runs: [] }));
    for (const { name } of await tools.listTools()) {
      await tools.callTool(name, { kind: 'user_reply' });
    }
    expect(JSON.parse(await tools.callTool('check_evidence', {}) as string).verdict).toBe('open');
    expect(await tools.callTool('get_draft', { kind: 'x' })).toContain('kind must be');
    expect(request).not.toHaveBeenCalled();
  });
});

it('has no long dashes in the copy', () => {
  expect(JSON.stringify(CASES)).not.toMatch(/[\u2013\u2014]/);
});
it('puts back a wallet that was already in the browser', async () => {
  const own = { isAIWallet: true, request: vi.fn() };
  Object.assign(window, { aiwallet: own });
  await run({ kind: 'healthy' });
  expect((window as unknown as { aiwallet: unknown }).aiwallet).toBe(own);
  expect(own.request).not.toHaveBeenCalled();
  delete (window as unknown as { aiwallet?: unknown }).aiwallet;
});
