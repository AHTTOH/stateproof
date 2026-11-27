// The company's policy while it is being composed, and what the 정보량 미터 reads from it.
// Pure: no React, no storage. The meter uses the same TS mirror of the on-chain rule
// (slotBoundsTs / slotVerdict / offGridBounds) that core's differential tests hold to the circuit.
import { Op, type Condition, type Policy } from '@stateproof/contract';
import {
  MAX_CLAIM_VALUE,
  MAX_CONDITIONS,
  SET_SIZE,
  PolicyInputError,
  buildPolicy,
  dateToDays,
  encodeClaimValue,
  getSchema,
  offGridBounds,
  operatorByName,
  schemaIdBytes,
  schemaRule,
  slotBoundsTs,
  slotVerdict,
  type ClaimDefinition,
  type ConditionInput,
  type OperatorName,
  type PolicyInput,
} from '@stateproof/core';

export interface DraftCondition {
  readonly id: string;
  readonly claim: string;
  readonly op: OperatorName;
  readonly value: string;
  readonly value2: string;
  readonly values: readonly string[];
}

export interface Draft {
  readonly schema: string;
  readonly conditions: readonly DraftCondition[];
  readonly reveal: string | null;
}

let seq = 0;
export const newConditionId = (): string => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

export const blankCondition = (claim: ClaimDefinition): DraftCondition => ({
  id: newConditionId(),
  claim: claim.key,
  op: claim.operators[0],
  value: '',
  value2: '',
  values: [],
});

const toInput = (c: DraftCondition): ConditionInput => {
  const arity = operatorByName(c.op).arity;
  if (arity === 'set') return { claim: c.claim, op: c.op, values: c.values };
  if (arity === 'two') return { claim: c.claim, op: c.op, value: c.value, value2: c.value2 };
  return { claim: c.claim, op: c.op, value: c.value };
};

export const draftInput = (d: Draft): PolicyInput => ({ schema: d.schema, conditions: d.conditions.map(toInput), reveal: d.reveal });

const ignored = (): Condition => ({ claimIndex: 0n, op: Op.ignore, value: 0n, value2: 0n, set: Array<bigint>(SET_SIZE).fill(0n) });

// Best-effort policy without the protected-claim checks, so the meter can show *why* a draft
// would be refused. Conditions with unreadable values are left out.
export const rawPolicy = (d: Draft): Policy => {
  const schema = getSchema(d.schema);
  const conditions: Condition[] = [];
  for (const c of d.conditions.slice(0, MAX_CONDITIONS)) {
    const claim = schema.claims.find((cl) => cl.key === c.claim);
    if (!claim) continue;
    const def = operatorByName(c.op);
    try {
      const base = { ...ignored(), claimIndex: BigInt(claim.slot), op: def.op };
      if (def.arity === 'set') {
        const set = c.values.map((v) => encodeClaimValue(claim, v));
        if (set.length === 0) continue;
        conditions.push({ ...base, set: [...set, ...Array<bigint>(SET_SIZE - set.length).fill(set[0])].slice(0, SET_SIZE) });
      } else if (def.arity === 'two') {
        if (c.value === '' || c.value2 === '') continue;
        conditions.push({ ...base, value: encodeClaimValue(claim, c.value), value2: encodeClaimValue(claim, c.value2) });
      } else {
        if (c.value === '') continue;
        conditions.push({ ...base, value: encodeClaimValue(claim, c.value) });
      }
    } catch {
      // Unreadable value: the builder reports it; the meter ignores it.
    }
  }
  return {
    schemaId: schemaIdBytes(schema),
    conditions: [...conditions, ...Array.from({ length: MAX_CONDITIONS - conditions.length }, ignored)],
    revealSlot: d.reveal === null ? { is_some: false, value: 0n } : { is_some: true, value: BigInt(schema.claims.find((c) => c.key === d.reveal)!.slot) },
  };
};

export interface DraftCheck {
  readonly policy: Policy | null;
  readonly error: PolicyInputError | null;
}

export const checkDraft = (d: Draft): DraftCheck => {
  try {
    return { policy: buildPolicy(draftInput(d)), error: null };
  } catch (e) {
    if (e instanceof PolicyInputError) return { policy: null, error: e };
    throw e;
  }
};

export type MeterVerdict = 'ok' | 'exact' | 'revealed' | 'tooNarrow' | 'offGrid';
export type MeterState = 'idle' | 'ok' | 'warn' | 'blocked';

export interface MeterReading {
  readonly claim: ClaimDefinition;
  readonly constrained: boolean;
  readonly lo: bigint;
  readonly hi: bigint;
  readonly verdict: MeterVerdict;
  readonly state: MeterState;
  readonly minWidth: bigint;
  readonly step: bigint;
  // Display window for the track, in claim units.
  readonly domainLo: bigint;
  readonly domainHi: bigint;
  // Spacing of the track's tick marks, in claim units.
  readonly tick: bigint;
  // 0 = the request says nothing about the value, 1 = it pins one value.
  readonly narrowing: number;
  // Narrowing at which the chain refuses (width == minWidth).
  readonly limit: number;
}

const SALARY_DOMAIN_HI = 15_000n;
const DATE_DOMAIN_LO = '1985-01-01';
const YEAR_DAYS = 365n;

const domainFor = (claim: ClaimDefinition, today: string): { lo: bigint; hi: bigint; tick: bigint } => {
  if (claim.type === 'date') return { lo: dateToDays(DATE_DOMAIN_LO), hi: dateToDays(today), tick: YEAR_DAYS };
  const step = BigInt(claim.sensitive?.step ?? 1);
  return { lo: 0n, hi: SALARY_DOMAIN_HI, tick: step };
};

const clamp = (v: bigint, lo: bigint, hi: bigint): bigint => (v < lo ? lo : v > hi ? hi : v);

// One reading per protected claim of the draft's schema.
export const meterReadings = (d: Draft, today: string): MeterReading[] => {
  const schema = getSchema(d.schema);
  const rule = schemaRule(schema);
  const policy = rawPolicy(d);
  const offGrid = new Set(offGridBounds(policy, rule).map((o) => o.slot));
  return schema.claims
    .filter((c) => c.sensitive !== undefined)
    .map((claim) => {
      const slot = claim.slot;
      const r = rule.slots[slot];
      const constrained = policy.conditions.some((c) => Number(c.claimIndex) === slot && c.op !== Op.ignore);
      const b = slotBoundsTs(policy.conditions, BigInt(slot));
      const revealed = policy.revealSlot.is_some && Number(policy.revealSlot.value) === slot;
      const base = slotVerdict(policy, rule, slot);
      const verdict: MeterVerdict = base !== 'ok' ? base : offGrid.has(slot) ? 'offGrid' : 'ok';
      const domain = domainFor(claim, today);
      const span = domain.hi - domain.lo;
      const lo = clamp(b.lo, domain.lo, domain.hi);
      const hi = b.hi === MAX_CLAIM_VALUE ? domain.hi : clamp(b.hi, domain.lo, domain.hi);
      const width = b.exact || b.hi < b.lo ? 0n : hi - lo;
      const narrowing = !constrained && !revealed ? 0 : Math.min(1, Math.max(0, 1 - Number(width) / Number(span)));
      const limit = Math.min(1, Math.max(0, 1 - Number(r.minWidth) / Number(span)));
      const tight = verdict === 'ok' && constrained && b.hi !== MAX_CLAIM_VALUE && b.hi - b.lo < r.minWidth * 2n;
      const state: MeterState = verdict !== 'ok' ? 'blocked' : !constrained ? 'idle' : tight ? 'warn' : 'ok';
      return {
        claim,
        constrained: constrained || revealed,
        lo: b.lo,
        hi: b.hi,
        verdict,
        state,
        minWidth: r.minWidth,
        step: r.step,
        domainLo: domain.lo,
        domainHi: domain.hi,
        tick: domain.tick,
        narrowing,
        limit,
      };
    });
};

export const draftBlocked = (readings: readonly MeterReading[]): boolean => readings.some((r) => r.state === 'blocked');
