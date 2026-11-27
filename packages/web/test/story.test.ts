// The /demo story runs the compiled contract on an in-page chain. Each step must produce
// exactly the verdicts the page promises, and the chain must never see a private value.
import { describe, expect, it } from 'vitest';
import { buildPolicy, PolicyInputError } from '@stateproof/core';
import { EXPECTED_OUTCOMES, PROBE_SALARY, STEP_IDS, Story, exactSalaryPolicy, salarySlotVerdict, postingPolicy, type StepResult } from '../src/engine/story';

const runAll = async (): Promise<{ story: Story; results: StepResult[] }> => {
  const story = new Story();
  const results: StepResult[] = [];
  for (const step of STEP_IDS) results.push(await story.run(step));
  return { story, results };
};

describe('demo story', () => {
  it('produces the expected accept/refuse sequence in every step', async () => {
    const { results } = await runAll();
    for (const r of results) expect([r.step, r.actions.map((a) => a.outcome)]).toEqual([r.step, EXPECTED_OUTCOMES[r.step]]);
  });

  it('prints the circuit refusal for each attack', async () => {
    const { results } = await runAll();
    const reason = (step: string, id: string) => results.find((r) => r.step === step)!.actions.find((a) => a.id === id)!.reason;
    expect(reason('forge', 'forge.submit')).toMatch(/Invalid issuer signature/);
    expect(reason('proxy', 'proxy.friend')).toMatch(/different person/);
    expect(reason('duplicate', 'duplicate.submit')).toMatch(/already answered/);
    expect(reason('overask', 'overask.create')).toMatch(/protected value/);
    expect(reason('probe', 'probe.create')).toMatch(/sit on its grid/);
    expect(reason('rotate', 'rotate.old')).toMatch(/not in the current issuer set/);
  });

  it('finds no private value in ledger or public call data after any step, and every positive control fires', async () => {
    const { results } = await runAll();
    for (const r of results) {
      expect(r.leak.hits, r.step).toEqual([]);
      expect(r.leak.controls.every((c) => c.found), `${r.step}: ${JSON.stringify(r.leak.controls)}`).toBe(true);
    }
    const last = results.at(-1)!.leak;
    expect(last.secretsChecked.length).toBeGreaterThanOrEqual(30);
    expect(last.controls.map((c) => `${c.name}@${c.where}`)).toEqual(
      expect.arrayContaining(['issuerKey@ledger', 'threshold@ledger', 'threshold@public', 'pseudonym@ledger', 'minji.salary@private']),
    );
  });

  it('records one answer per holder on the posting and the sealed request', async () => {
    const { story } = await runAll();
    const ledger = story.chain.getLedger();
    const count = (hex: string) => ledger.answerCounts.lookup(Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)))).read();
    expect(count(story.facts.postingId!)).toBe(1n);
    expect(count(story.facts.sealedId!)).toBe(1n);
    expect(count(story.facts.secondPostingId!)).toBe(1n);
    expect(story.facts.epochBefore).toBe(0n);
    expect(story.facts.epochAfter).toBe(1n);
  });

  it('refuses steps out of order', async () => {
    const story = new Story();
    await expect(story.run('prove')).rejects.toThrow(/cannot run now/);
  });

  it('agrees with the TS mirror on the over-asking policy', () => {
    expect(salarySlotVerdict(exactSalaryPolicy())).toBe('exact');
    expect(salarySlotVerdict(postingPolicy())).toBe('ok');
  });

  it('the policy builder refuses the off-grid probe before any transaction', () => {
    const build = () => buildPolicy({ schema: 'career', conditions: [{ claim: 'annualSalary', op: 'gte', value: PROBE_SALARY }], reveal: null });
    expect(build).toThrow(PolicyInputError);
    try {
      build();
    } catch (e) {
      expect((e as PolicyInputError).code).toBe('protectedOffGrid');
    }
  });
});
