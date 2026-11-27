// The /demo story: one hiring flow and five attacks, each run against the compiled contract
// on a fresh in-page chain. Every accept/refuse below is the circuit's own verdict; the
// refusal text is the circuit's assert message, kept verbatim.
import { Op, type Condition, type HolderProofInputs, type Policy } from '@stateproof/contract';
import {
  buildPolicy,
  createHolderSecret,
  createIssuanceRequest,
  getSchema,
  hexToBigint,
  labelToBytes32,
  publicKeyFromJson,
  randomBytes32,
  schemaIdBytes,
  schemaRule,
  sealSubject,
  slotVerdict,
  toHex,
  SET_SIZE,
  MAX_CONDITIONS,
  type CredentialDocument,
  type IssuanceRequest,
  type SlotVerdict,
} from '@stateproof/core';
import type { Secret } from '@stateproof/contract';
import { CircuitRefusal, systemClock, type CallRecord, type Clock, type LocalChain } from './chain';
import { demoIssuer, demoPersona, type DemoPersona } from './demoData';
import { issueDocument } from './issue';
import { scanChain, type ControlSpec, type LeakReport } from './leak';
import { bootstrapDemoChain, demoIssuerKeys, holderProofInputs, withIssuerPath } from './world';

export const STEP_IDS = ['issue', 'post', 'prove', 'forge', 'proxy', 'duplicate', 'overask', 'probe', 'rotate'] as const;
export type StepId = (typeof STEP_IDS)[number];

export type Actor = 'minji' | 'sora' | 'jihoon' | 'company' | 'issuer';
export type Outcome = 'accepted' | 'refused' | 'local';

export interface StoryAction {
  // Stable id; the UI names the action with messages key `story.action.<id>`.
  readonly id: string;
  readonly actor: Actor;
  readonly outcome: Outcome;
  // Circuit that decided, or null for work that happens only on a device (key generation, signing).
  readonly circuit: CallRecord['circuit'] | null;
  // Refusal: the circuit's assert message, verbatim.
  readonly reason: string | null;
  // Accepted circuit call, for real proof generation.
  readonly call: CallRecord | null;
}

export interface StepResult {
  readonly step: StepId;
  readonly actions: readonly StoryAction[];
  readonly leak: LeakReport;
}

// What each step must produce. The web tests hold the engine to exactly this.
export const EXPECTED_OUTCOMES: Readonly<Record<StepId, readonly Outcome[]>> = {
  issue: ['local', 'local', 'local'],
  post: ['accepted'],
  prove: ['accepted'],
  forge: ['local', 'refused'],
  proxy: ['accepted', 'refused', 'accepted'],
  duplicate: ['refused'],
  overask: ['refused'],
  probe: ['refused'],
  rotate: ['accepted', 'local', 'accepted', 'refused', 'accepted'],
};

// Headline outcome shown on each step's card.
export const STEP_VERDICT: Readonly<Record<StepId, 'accepted' | 'refused'>> = {
  issue: 'accepted',
  post: 'accepted',
  prove: 'accepted',
  forge: 'refused',
  proxy: 'refused',
  duplicate: 'refused',
  overask: 'refused',
  probe: 'refused',
  rotate: 'refused',
};

interface Holder {
  readonly persona: DemoPersona;
  readonly secret: Uint8Array;
  doc: CredentialDocument | null;
  inputs: HolderProofInputs | null;
}

const DAY = 86_400n;
const CAREER = 'career';
export const POSTING_SALARY = 5_000;
export const POSTING_MONTHS = 36;
export const OVERASK_SALARY = 5_400n;
// An off-grid threshold: the first question of a binary search on the salary.
export const PROBE_SALARY = 5_100;

// "직전 연봉 5,000만원 이상, 개발 직무, 개발 경력 36개월 이상".
export const postingPolicy = (): Policy =>
  buildPolicy({
    schema: CAREER,
    conditions: [
      { claim: 'annualSalary', op: 'gte', value: POSTING_SALARY },
      { claim: 'jobCategory', op: 'eq', value: 'Engineering' },
      { claim: 'careerMonths', op: 'gte', value: POSTING_MONTHS },
    ],
    reveal: null,
  });

// "직전 연봉 5,000만원 이상, 개발 경력 36개월 이상" (no employment status: fits someone who left).
export const secondPostingPolicy = (): Policy =>
  buildPolicy({
    schema: CAREER,
    conditions: [
      { claim: 'annualSalary', op: 'gte', value: POSTING_SALARY },
      { claim: 'careerMonths', op: 'gte', value: POSTING_MONTHS },
    ],
    reveal: null,
  });

const ignored = (): Condition => ({ claimIndex: 0n, op: Op.ignore, value: 0n, value2: 0n, set: Array<bigint>(SET_SIZE).fill(0n) });

// The over-asking request is built by hand: the policy builder refuses it before any
// transaction exists, and the story wants the chain's own answer.
export const exactSalaryPolicy = (): Policy => {
  const salarySlot = BigInt(getSchema(CAREER).claims.find((c) => c.key === 'annualSalary')!.slot);
  const conditions = [{ ...ignored(), claimIndex: salarySlot, op: Op.eq, value: OVERASK_SALARY }];
  return {
    schemaId: schemaIdBytes(getSchema(CAREER)),
    conditions: [...conditions, ...Array.from({ length: MAX_CONDITIONS - conditions.length }, ignored)],
    revealSlot: { is_some: false, value: 0n },
  };
};

// "직전 연봉 5,100만원 이상": a legal range, but off the 500만원 grid. Built by hand for the same
// reason as exactSalaryPolicy (the builder refuses it with protectedOffGrid).
export const probePolicy = (): Policy => {
  const salarySlot = BigInt(getSchema(CAREER).claims.find((c) => c.key === 'annualSalary')!.slot);
  const conditions = [{ ...ignored(), claimIndex: salarySlot, op: Op.gte, value: BigInt(PROBE_SALARY) }];
  return {
    schemaId: schemaIdBytes(getSchema(CAREER)),
    conditions: [...conditions, ...Array.from({ length: MAX_CONDITIONS - conditions.length }, ignored)],
    revealSlot: { is_some: false, value: 0n },
  };
};

export const salarySlotVerdict = (policy: Policy): SlotVerdict => {
  const schema = getSchema(CAREER);
  return slotVerdict(policy, schemaRule(schema), schema.claims.find((c) => c.key === 'annualSalary')!.slot);
};

// Public values shown on each step's panels.
export interface StoryFacts {
  issuanceRequest: IssuanceRequest | null;
  minjiCommit: string | null;
  minjiDoc: CredentialDocument | null;
  postingId: string | null;
  pseudonym: string | null;
  forgedFrom: number | null;
  forgedTo: number | null;
  sealedId: string | null;
  sealedCommit: string | null;
  sealedNonce: string | null;
  proxyPseudonym: string | null;
  secondPostingId: string | null;
  epochBefore: bigint | null;
  epochAfter: bigint | null;
  reissuedDoc: CredentialDocument | null;
}

export class Story {
  readonly chain: LocalChain;
  readonly facts: StoryFacts = {
    issuanceRequest: null,
    minjiCommit: null,
    minjiDoc: null,
    postingId: null,
    pseudonym: null,
    forgedFrom: null,
    forgedTo: null,
    sealedId: null,
    sealedCommit: null,
    sealedNonce: null,
    proxyPseudonym: null,
    secondPostingId: null,
    epochBefore: null,
    epochAfter: null,
    reissuedDoc: null,
  };
  private readonly issuer = demoIssuer('issuer:acelab-hr');
  private readonly issuerKeys = demoIssuerKeys(this.issuer);
  private readonly holders: Record<'minji' | 'sora' | 'jihoon', Holder>;
  private readonly secrets: Secret[] = [];
  private postingId: Uint8Array | null = null;
  private sealed: { id: Uint8Array; nonce: Uint8Array } | null = null;
  readonly done: StepId[] = [];

  constructor(private readonly clock: Clock = systemClock) {
    this.chain = bootstrapDemoChain(clock);
    const holder = (id: string): Holder => ({ persona: demoPersona(id), secret: createHolderSecret(), doc: null, inputs: null });
    this.holders = { minji: holder('minji'), sora: holder('sora'), jihoon: holder('jihoon') };
  }

  nextStep(): StepId | null {
    return STEP_IDS[this.done.length] ?? null;
  }

  private issuerEpoch(): bigint {
    return this.chain.getLedger().issuers.lookup(labelToBytes32(this.issuer.id)).epoch;
  }

  private async issueTo(h: Holder, subject: DemoPersona['subject'], issuedAt: bigint): Promise<CredentialDocument> {
    const request = createIssuanceRequest(CAREER, h.secret);
    return issueDocument(
      {
        issuerId: this.issuer.id,
        issuerName: this.issuer.name.en,
        epoch: this.issuerEpoch(),
        schema: CAREER,
        legalName: h.persona.legalName,
        birthDate: h.persona.birthDate,
        subject,
        holderCommit: hexToBigint(request.holderCommit),
        issuedAt,
        validDays: 365,
      },
      this.issuerKeys,
    );
  }

  private rememberSecrets(label: string, h: Holder, doc: CredentialDocument, inputs: HolderProofInputs): void {
    const c = inputs.credential;
    const schema = getSchema(CAREER);
    const slot = (key: string) => schema.claims.find((cl) => cl.key === key)!.slot;
    this.secrets.push(
      { name: `${label}.salary`, value: c.claims[slot('annualSalary')] },
      { name: `${label}.careerMonths`, value: c.claims[slot('careerMonths')] },
      { name: `${label}.holderSecret`, value: h.secret },
      { name: `${label}.holderCommit`, value: c.holderCommit },
      { name: `${label}.subjectId`, value: c.subjectId },
      { name: `${label}.salt`, value: c.salt },
      { name: `${label}.issuedAt`, value: c.issuedAt },
      { name: `${label}.expiresAt`, value: c.expiresAt },
      { name: `${label}.signature.s`, value: inputs.signature.s },
      { name: `${label}.signature.r.x`, value: inputs.signature.r.x },
    );
    void doc;
  }

  private controls(): ControlSpec[] {
    const key = publicKeyFromJson(this.issuer.publicKey);
    const out: ControlSpec[] = [{ secret: { name: 'issuerKey', value: key.x }, where: 'ledger' }];
    if (this.postingId !== null) {
      out.push({ secret: { name: 'threshold', value: BigInt(POSTING_SALARY) }, where: 'ledger' });
      out.push({ secret: { name: 'threshold', value: BigInt(POSTING_SALARY) }, where: 'public' });
    }
    if (this.facts.pseudonym !== null) {
      out.push({ secret: { name: 'pseudonym', value: hexBytes(this.facts.pseudonym) }, where: 'ledger' });
      out.push({ secret: { name: 'minji.salary', value: this.holders.minji.inputs!.credential.claims[3] }, where: 'private' });
    }
    return out;
  }

  // Runs one circuit call and records its verdict instead of throwing on refusal.
  private attempt(id: string, actor: Actor, circuit: CallRecord['circuit'], fn: () => CallRecord): StoryAction {
    try {
      const call = fn();
      return { id, actor, outcome: 'accepted', circuit, reason: null, call };
    } catch (e) {
      if (e instanceof CircuitRefusal) return { id, actor, outcome: 'refused', circuit, reason: e.reason, call: null };
      throw e;
    }
  }

  private local(id: string, actor: Actor): StoryAction {
    return { id, actor, outcome: 'local', circuit: null, reason: null, call: null };
  }

  async run(step: StepId): Promise<StepResult> {
    if (this.nextStep() !== step) throw new Error(`Story step ${step} cannot run now (next is ${String(this.nextStep())})`);
    const actions = await this.steps[step]();
    this.done.push(step);
    return { step, actions, leak: scanChain(this.chain, this.secrets, this.controls()) };
  }

  private readonly steps: Record<StepId, () => Promise<StoryAction[]>> = {
    // 1. The secret is made on the applicant's device; the issuer only ever sees its commitment.
    issue: async () => {
      const minji = this.holders.minji;
      const request = createIssuanceRequest(CAREER, minji.secret);
      this.facts.issuanceRequest = request;
      this.facts.minjiCommit = request.holderCommit;
      const doc = await this.issueTo(minji, minji.persona.subject, this.clock() - DAY);
      minji.doc = doc;
      minji.inputs = holderProofInputs(this.chain.getLedger(), doc, minji.secret);
      this.facts.minjiDoc = doc;
      this.rememberSecrets('minji', minji, doc, minji.inputs);
      return [this.local('issue.secret', 'minji'), this.local('issue.request', 'minji'), this.local('issue.sign', 'issuer')];
    },
    // 2. An open posting: many applicants, one answer each.
    post: async () => {
      const id = randomBytes32();
      const now = this.clock();
      const action = this.attempt('post.create', 'company', 'createRequest', () => this.chain.createRequest(id, postingPolicy(), now, now + 7n * DAY));
      if (action.outcome === 'accepted') {
        this.postingId = id;
        this.facts.postingId = toHex(id);
      }
      return [action];
    },
    // 3. Minji proves the posting's conditions. The chain stores only her per-posting pseudonym.
    prove: async () => {
      const minji = this.holders.minji;
      const id = this.requirePosting();
      let pseudonym: Uint8Array | null = null;
      const action = this.attempt('prove.submit', 'minji', 'submitProof', () => {
        const out = this.chain.submitProof(id, minji.inputs!);
        pseudonym = out.pseudonym;
        return out.record;
      });
      if (pseudonym !== null) this.facts.pseudonym = toHex(pseudonym);
      return [action];
    },
    // 4. Jihoon (4,200만원) edits his credential file to 6,200만원. The issuer's signature no longer matches.
    forge: async () => {
      const jihoon = this.holders.jihoon;
      const doc = await this.issueTo(jihoon, jihoon.persona.subject, this.clock() - DAY);
      const inputs = holderProofInputs(this.chain.getLedger(), doc, jihoon.secret);
      jihoon.doc = doc;
      jihoon.inputs = inputs;
      const real = Number(doc.credentialSubject.annualSalary);
      const forgedValue = 6_200;
      this.facts.forgedFrom = real;
      this.facts.forgedTo = forgedValue;
      const claims = [...inputs.credential.claims];
      claims[3] = BigInt(forgedValue);
      const forged: HolderProofInputs = { ...inputs, credential: { ...inputs.credential, claims } };
      const id = this.requirePosting();
      return [
        this.local('forge.edit', 'jihoon'),
        this.attempt('forge.submit', 'jihoon', 'submitProof', () => this.chain.submitProof(id, forged).record),
      ];
    },
    // 5. A request sealed to one named applicant. A qualified friend with the link is refused.
    proxy: async () => {
      const minji = this.holders.minji;
      const sora = this.holders.sora;
      const seal = await sealSubject(minji.persona.legalName, minji.persona.birthDate);
      const id = randomBytes32();
      const now = this.clock();
      const create = this.attempt('proxy.create', 'company', 'createRequest', () =>
        this.chain.createRequest(id, postingPolicy(), now, now + 7n * DAY, { is_some: true, value: seal.commitment }),
      );
      this.sealed = { id, nonce: seal.nonce };
      this.facts.sealedId = toHex(id);
      this.facts.sealedCommit = `0x${seal.commitment.toString(16)}`;
      this.facts.sealedNonce = toHex(seal.nonce);
      this.secrets.push({ name: 'sealed.nonce', value: seal.nonce });
      const soraDoc = await this.issueTo(sora, sora.persona.subject, this.clock() - DAY);
      sora.doc = soraDoc;
      sora.inputs = holderProofInputs(this.chain.getLedger(), soraDoc, sora.secret, seal.nonce);
      this.rememberSecrets('sora', sora, soraDoc, sora.inputs);
      const friend = this.attempt('proxy.friend', 'sora', 'submitProof', () => this.chain.submitProof(id, sora.inputs!).record);
      let pseudonym: Uint8Array | null = null;
      const self = this.attempt('proxy.self', 'minji', 'submitProof', () => {
        const out = this.chain.submitProof(id, { ...minji.inputs!, requestNonce: seal.nonce });
        pseudonym = out.pseudonym;
        return out.record;
      });
      if (pseudonym !== null) this.facts.proxyPseudonym = toHex(pseudonym);
      return [create, friend, self];
    },
    // 6. Minji tries to answer the same posting twice.
    duplicate: async () => {
      const id = this.requirePosting();
      return [this.attempt('duplicate.submit', 'minji', 'submitProof', () => this.chain.submitProof(id, this.holders.minji.inputs!).record)];
    },
    // 7. The company asks for the exact salary. The chain refuses to even create the request.
    overask: async () => {
      const now = this.clock();
      return [this.attempt('overask.create', 'company', 'createRequest', () => this.chain.createRequest(randomBytes32(), exactSalaryPolicy(), now, now + 7n * DAY))];
    },
    // 8. Repeated questions: thresholds must sit on the 500만원 grid, so shifting them by 100만원
    //    to binary-search the salary is refused on chain.
    probe: async () => {
      const now = this.clock();
      return [this.attempt('probe.create', 'company', 'createRequest', () => this.chain.createRequest(randomBytes32(), probePolicy(), now, now + 7n * DAY))];
    },
    // 9. Minji leaves the company. The issuer rotates its epoch; the old "재직 중" credential dies
    //    and only the re-issued, true one works.
    rotate: async () => {
      const minji = this.holders.minji;
      const before = minji.inputs!;
      this.facts.epochBefore = this.issuerEpoch();
      const rotate = this.attempt('rotate.epoch', 'issuer', 'rotateIssuerEpoch', () =>
        this.chain.rotateIssuerEpoch(this.issuerKeys.secretScalar, labelToBytes32(this.issuer.id)),
      );
      this.facts.epochAfter = this.issuerEpoch();
      const reissued = await this.issueTo(minji, { ...minji.persona.subject, employmentStatus: 'Left' }, this.clock() - 5n);
      this.facts.reissuedDoc = reissued;
      const reissue = this.local('rotate.reissue', 'issuer');
      const id = randomBytes32();
      const now = this.clock();
      const create = this.attempt('rotate.create', 'company', 'createRequest', () => this.chain.createRequest(id, secondPostingPolicy(), now, now + 7n * DAY));
      this.facts.secondPostingId = toHex(id);
      // The old credential with the issuer path it had before the rotation.
      const old = this.attempt('rotate.old', 'minji', 'submitProof', () => this.chain.submitProof(id, withIssuerPath(before, before)).record);
      const freshInputs = holderProofInputs(this.chain.getLedger(), reissued, minji.secret);
      this.rememberSecrets('minji.reissued', minji, reissued, freshInputs);
      const fresh = this.attempt('rotate.fresh', 'minji', 'submitProof', () => this.chain.submitProof(id, freshInputs).record);
      return [rotate, reissue, create, old, fresh];
    },
  };

  private requirePosting(): Uint8Array {
    if (this.postingId === null) throw new Error('The posting was not created');
    return this.postingId;
  }
}

const hexBytes = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
