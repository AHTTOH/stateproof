// The 정보량 미터 must block exactly what the chain refuses and nothing it accepts.
import { describe, expect, it } from 'vitest';
import { pureCircuits } from '@stateproof/contract';
import { getSchema, schemaRule } from '@stateproof/core';
import { checkDraft, draftBlocked, meterReadings, rawPolicy, type Draft, type DraftCondition } from '../src/state/policyDraft';

const TODAY = '2026-09-30';
let n = 0;
const cond = (claim: string, op: DraftCondition['op'], value = '', value2 = '', values: string[] = []): DraftCondition => ({
  id: `t${n++}`,
  claim,
  op,
  value,
  value2,
  values,
});
const career = (conditions: DraftCondition[], reveal: string | null = null): Draft => ({ schema: 'career', conditions, reveal });
const salary = (d: Draft) => meterReadings(d, TODAY).find((r) => r.claim.key === 'annualSalary')!;

describe('정보량 미터', () => {
  it.each([
    ['salary at least 5,000', career([cond('annualSalary', 'gte', '5000')]), 'ok', 'ok'],
    ['salary between 5,000 and 5,500 (legal but tight)', career([cond('annualSalary', 'between', '5000', '5500')]), 'ok', 'warn'],
    ['salary between 5,000 and 5,000', career([cond('annualSalary', 'between', '5000', '5000')]), 'tooNarrow', 'blocked'],
    ['salary at least 5,100 (off grid)', career([cond('annualSalary', 'gte', '5100')]), 'offGrid', 'blocked'],
    ['salary gte and lte the same value', career([cond('annualSalary', 'gte', '5000'), cond('annualSalary', 'lte', '5000')]), 'tooNarrow', 'blocked'],
    ['revealing the salary', career([cond('careerMonths', 'gte', '36')], 'annualSalary'), 'revealed', 'blocked'],
    ['no salary condition', career([cond('careerMonths', 'gte', '36')]), 'ok', 'idle'],
  ] as const)('%s', (_name, draft, verdict, state) => {
    const r = salary(draft);
    expect(r.verdict).toBe(verdict);
    expect(r.state).toBe(state);
  });

  it('agrees with the compiled circuit on every case: blocked exactly when createRequest would refuse', () => {
    const rule = schemaRule(getSchema('career'));
    const drafts = [
      career([cond('annualSalary', 'gte', '5000')]),
      career([cond('annualSalary', 'between', '5000', '5500')]),
      career([cond('annualSalary', 'between', '5000', '5499')]),
      career([cond('annualSalary', 'gte', '5100')]),
      career([cond('annualSalary', 'lte', '9000'), cond('annualSalary', 'gte', '8500')]),
      career([cond('annualSalary', 'lte', '9000'), cond('annualSalary', 'gte', '8600')]),
      career([cond('jobCategory', 'eq', 'Engineering')], 'annualSalary'),
    ];
    for (const d of drafts) {
      const policy = rawPolicy(d);
      const grid = policy.conditions.map((c) => {
        const r = rule.slots[Number(c.claimIndex)];
        return { lo: r.sensitive ? c.value / r.step : 0n, hi: r.sensitive ? c.value2 / r.step : 0n };
      });
      const chainAccepts = pureCircuits.respectsSensitiveSlots(policy, rule) && pureCircuits.boundsOnGrid(policy, rule, grid);
      expect(draftBlocked(meterReadings(d, TODAY)), JSON.stringify(d.conditions)).toBe(!chainAccepts);
      expect(checkDraft(d).policy !== null, JSON.stringify(d.conditions)).toBe(chainAccepts);
    }
  });

  it('narrowing grows as the range shrinks and reaches the limit at the minimum width', () => {
    const wide = salary(career([cond('annualSalary', 'gte', '3000')]));
    const tight = salary(career([cond('annualSalary', 'between', '5000', '5500')]));
    expect(tight.narrowing).toBeGreaterThan(wide.narrowing);
    expect(tight.narrowing).toBeCloseTo(tight.limit, 5);
  });

  it('reads the birth date for "만 18세 이상" as a wide, allowed range', () => {
    const d: Draft = { schema: 'youth-work', conditions: [cond('birthDate', 'lte', '2008-09-30')], reveal: null };
    const r = meterReadings(d, TODAY).find((x) => x.claim.key === 'birthDate')!;
    expect(r.state).toBe('ok');
    expect(checkDraft(d).error).toBeNull();
  });
});
