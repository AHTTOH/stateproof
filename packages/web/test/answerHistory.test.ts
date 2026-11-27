// Holder-side answer-history guard: two requests from the same company that are each legal
// on chain must not together narrow the birth date below one year without a warning.
import { describe, expect, it } from 'vitest';
import { buildPolicy, getSchema, schemaRule, dateToDays, type PolicyInput } from '@stateproof/core';
import { answeredRecord, narrowingWarnings, protectedBounds } from '../src/state/answerHistory';

const youth = getSchema('youth-work');
const career = getSchema('career');
const youthRule = schemaRule(youth);
const careerRule = schemaRule(career);
const at = new Date('2026-09-30T00:00:00Z');

const policy = (input: Omit<PolicyInput, 'reveal'>) => buildPolicy({ ...input, reveal: null });
const bornOnOrBefore = (date: string) => policy({ schema: 'youth-work', conditions: [{ claim: 'birthDate', op: 'lte', value: date }] });
const bornOnOrAfter = (date: string) => policy({ schema: 'youth-work', conditions: [{ claim: 'birthDate', op: 'gte', value: date }] });

describe('answer-history guard', () => {
  it('records only protected slots the policy constrains', () => {
    const p = policy({
      schema: 'youth-work',
      conditions: [
        { claim: 'birthDate', op: 'lte', value: '2008-09-30' },
        { claim: 'region', op: 'inSet', values: ['Seoul', 'Gyeonggi'] },
      ],
    });
    expect(protectedBounds(p, youthRule)).toEqual([{ slot: 0, lo: '0', hi: dateToDays('2008-09-30').toString() }]);
    const onlyRegion = policy({ schema: 'youth-work', conditions: [{ claim: 'region', op: 'eq', value: 'Seoul' }] });
    expect(protectedBounds(onlyRegion, youthRule)).toEqual([]);
  });

  it('warns when an earlier answer to the same company plus the new request leaves less than a year', () => {
    const first = answeredRecord('편의점 A', 'req-1', 'youth-work', bornOnOrBefore('2006-06-30'), youthRule, at);
    const second = bornOnOrAfter('2006-01-01');
    const warnings = narrowingWarnings([first], '편의점 A', 'youth-work', 'req-2', second, youthRule);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ slot: 0, minWidth: 365n, earlier: ['req-1'], combinedOnly: true });
    expect(warnings[0].hi - warnings[0].lo).toBe(dateToDays('2006-06-30') - dateToDays('2006-01-01'));
  });

  it('does not warn for another company, another schema, or a combination that stays a year wide', () => {
    const first = answeredRecord('편의점 A', 'req-1', 'youth-work', bornOnOrBefore('2006-06-30'), youthRule, at);
    const second = bornOnOrAfter('2006-01-01');
    expect(narrowingWarnings([first], '카페 B', 'youth-work', 'req-2', second, youthRule)).toEqual([]);
    expect(narrowingWarnings([{ ...first, schema: 'career' }], '편의점 A', 'youth-work', 'req-2', second, youthRule)).toEqual([]);
    expect(narrowingWarnings([first], '편의점 A', 'youth-work', 'req-2', bornOnOrAfter('2005-01-01'), youthRule)).toEqual([]);
  });

  it('ignores the request being answered itself', () => {
    const p = bornOnOrBefore('2006-06-30');
    const record = answeredRecord('편의점 A', 'req-1', 'youth-work', p, youthRule, at);
    expect(narrowingWarnings([record], '편의점 A', 'youth-work', 'req-1', bornOnOrAfter('2006-01-01'), youthRule)).toEqual([]);
  });

  it('also checks salary: two legal on-grid ranges that meet in one point are flagged', () => {
    const atLeast = policy({ schema: 'career', conditions: [{ claim: 'annualSalary', op: 'gte', value: 5_000 }] });
    const atMost = policy({ schema: 'career', conditions: [{ claim: 'annualSalary', op: 'lte', value: 5_000 }] });
    const first = answeredRecord('회사 C', 'req-1', 'career', atLeast, careerRule, at);
    const warnings = narrowingWarnings([first], '회사 C', 'career', 'req-2', atMost, careerRule);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ slot: 3, lo: 5_000n, hi: 5_000n, combinedOnly: true });
  });
});
