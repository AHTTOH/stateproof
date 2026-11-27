// Holder-side guard against narrowing a protected value across several requests
// (docs/THREAT-MODEL.md). Each request alone respects the on-chain rule, but a company that
// asks the same applicant "born before X" and then "born after Y" learns the intersection.
// The wallet remembers what it has proved to each verifier label and, before a new proof,
// intersects the new bounds with the earlier ones. Pure module: no storage, no React.
import { Op, type Policy, type SchemaRule } from '@stateproof/contract';
import { slotBoundsTs } from '@stateproof/core';

// Bounds are stored as decimal strings so the record survives JSON.
export interface StoredBounds {
  readonly slot: number;
  readonly lo: string;
  readonly hi: string;
}

export interface AnsweredRequest {
  // Company name carried in the request link (#c=...). Public, chosen by the company.
  readonly verifier: string;
  readonly requestId: string;
  readonly schema: string;
  readonly bounds: readonly StoredBounds[];
  readonly answeredAt: string;
}

export interface NarrowingWarning {
  readonly slot: number;
  readonly lo: bigint;
  readonly hi: bigint;
  readonly minWidth: bigint;
  // Earlier answers to the same verifier that take part in the narrowing.
  readonly earlier: readonly string[];
  // The new request alone would be fine; only the combination is too narrow.
  readonly combinedOnly: boolean;
}

// Bounds this policy puts on each protected slot it constrains.
export const protectedBounds = (policy: Policy, rule: SchemaRule): StoredBounds[] =>
  rule.slots.flatMap((r, slot) => {
    if (!r.sensitive) return [];
    const constrained = policy.conditions.some((c) => Number(c.claimIndex) === slot && c.op !== Op.ignore);
    if (!constrained) return [];
    const b = slotBoundsTs(policy.conditions, BigInt(slot));
    return [{ slot, lo: b.lo.toString(), hi: b.hi.toString() }];
  });

const tooNarrow = (lo: bigint, hi: bigint, minWidth: bigint): boolean => !(hi >= lo && hi >= lo + minWidth);

export const narrowingWarnings = (
  history: readonly AnsweredRequest[],
  verifier: string,
  schema: string,
  requestId: string,
  policy: Policy,
  rule: SchemaRule,
): NarrowingWarning[] => {
  const earlier = history.filter((h) => h.verifier === verifier && h.schema === schema && h.requestId !== requestId);
  return protectedBounds(policy, rule).flatMap((now) => {
    const minWidth = rule.slots[now.slot].minWidth;
    let lo = BigInt(now.lo);
    let hi = BigInt(now.hi);
    const involved: string[] = [];
    for (const h of earlier) {
      const b = h.bounds.find((x) => x.slot === now.slot);
      if (!b) continue;
      const blo = BigInt(b.lo);
      const bhi = BigInt(b.hi);
      if (blo > lo || bhi < hi) involved.push(h.requestId);
      lo = blo > lo ? blo : lo;
      hi = bhi < hi ? bhi : hi;
    }
    if (!tooNarrow(lo, hi, minWidth)) return [];
    return [{ slot: now.slot, lo, hi, minWidth, earlier: involved, combinedOnly: !tooNarrow(BigInt(now.lo), BigInt(now.hi), minWidth) }];
  });
};

export const answeredRecord = (verifier: string, requestId: string, schema: string, policy: Policy, rule: SchemaRule, at: Date): AnsweredRequest => ({
  verifier,
  requestId,
  schema,
  bounds: protectedBounds(policy, rule),
  answeredAt: at.toISOString(),
});
