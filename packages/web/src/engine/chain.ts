// In-page StateProof ledger for demo mode. It runs the compiled contract (the same circuit
// code a proof is generated from) against a local contract state, like
// packages/contract/test/simulator.ts. Nothing is broadcast: this is a simulated chain.
//
// A failed `assert` in a circuit throws; the state is only replaced when a call succeeds,
// so a refused call leaves the ledger untouched, as on chain. Private state is cleared after
// every call so no secret stays in the context between calls.
import {
  ContractState,
  CostModel,
  QueryContext,
  createConstructorContext,
  emptyZswapLocalState,
  sampleContractAddress,
  type CircuitContext,
  type ProofData,
  type JubjubPoint,
} from '@midnight-ntwrk/compact-runtime';
import {
  Contract,
  OffGridError,
  gridForPolicy,
  unsafeGridForPolicy,
  adminPrivateState,
  emptyPrivateState,
  holderPrivateState,
  issuerPrivateState,
  ledger,
  witnesses,
  type GridPoint,
  type HolderProofInputs,
  type Ledger,
  type Policy,
  type SchemaRule,
  type StateProofCircuitId,
  type StateProofPrivateState,
} from '@stateproof/contract';

const DUMMY_COIN_PUBLIC_KEY = '0'.repeat(64);

export interface SubjectCommit {
  readonly is_some: boolean;
  readonly value: bigint;
}

export const NO_SUBJECT_COMMIT: SubjectCommit = { is_some: false, value: 0n };

// One accepted circuit call. proofData holds both the public part (what a transaction
// would carry) and the prover-only witness outputs; the latter never leave this page.
export interface CallRecord {
  readonly circuit: StateProofCircuitId;
  readonly proofData: ProofData;
  readonly blockTime: bigint;
}

// A circuit refused the call. `reason` is the circuit's own assert message, verbatim.
export class CircuitRefusal extends Error {
  constructor(
    readonly circuit: StateProofCircuitId,
    readonly reason: string,
  ) {
    super(`${circuit}: ${reason}`);
    this.name = 'CircuitRefusal';
  }
}

const ASSERT_PREFIX = 'failed assert: ';

// Circuit asserts surface as "failed assert: <message>"; anything else is a real error
// (bad input shape, runtime bug) and is rethrown unchanged.
const asRefusal = (circuit: StateProofCircuitId, e: unknown): unknown => {
  const message = e instanceof Error ? e.message : String(e);
  const at = message.indexOf(ASSERT_PREFIX);
  if (at === -1) return e;
  return new CircuitRefusal(circuit, message.slice(at + ASSERT_PREFIX.length).trim());
};

export type Clock = () => bigint;
export const systemClock: Clock = () => BigInt(Math.floor(Date.now() / 1000));

type Ctx = CircuitContext<StateProofPrivateState>;

export class LocalChain {
  private readonly contract = new Contract<StateProofPrivateState>(witnesses);
  private context: Ctx;
  readonly calls: CallRecord[] = [];

  private constructor(
    private readonly contractState: ContractState,
    context: Ctx,
    readonly address: string,
    private readonly clock: Clock,
  ) {
    this.context = context;
  }

  // Deploys a fresh contract whose admin is the holder of `adminSecret`.
  static deploy(adminSecret: Uint8Array, clock: Clock = systemClock): LocalChain {
    const contract = new Contract<StateProofPrivateState>(witnesses);
    const init = contract.initialState(createConstructorContext(adminPrivateState(adminSecret), DUMMY_COIN_PUBLIC_KEY));
    const address = sampleContractAddress();
    const context: Ctx = {
      currentPrivateState: emptyPrivateState(),
      currentZswapLocalState: init.currentZswapLocalState,
      costModel: CostModel.initialCostModel(),
      currentQueryContext: new QueryContext(init.currentContractState.data, address),
    };
    return new LocalChain(init.currentContractState, context, address, clock);
  }

  // Rebuilds a chain from `serialize()` output (ledger state only; no call history, no secrets).
  static restore(bytes: Uint8Array, address: string, clock: Clock = systemClock): LocalChain {
    const contractState = ContractState.deserialize(bytes);
    const context: Ctx = {
      currentPrivateState: emptyPrivateState(),
      currentZswapLocalState: emptyZswapLocalState(DUMMY_COIN_PUBLIC_KEY),
      costModel: CostModel.initialCostModel(),
      currentQueryContext: new QueryContext(contractState.data, address),
    };
    return new LocalChain(contractState, context, address, clock);
  }

  now(): bigint {
    return this.clock();
  }

  getLedger(): Ledger {
    return ledger(this.context.currentQueryContext.state);
  }

  // Printed ledger state: every stored cell, as an indexer would serve it.
  stateDump(): string {
    return String(this.context.currentQueryContext.state);
  }

  serialize(): Uint8Array {
    this.contractState.data = this.context.currentQueryContext.state;
    return this.contractState.serialize();
  }

  private run<T>(
    circuit: StateProofCircuitId,
    privateState: StateProofPrivateState,
    call: (ctx: Ctx) => { context: Ctx; proofData: ProofData; result: T },
    commit = true,
  ): { result: T; record: CallRecord } {
    const blockTime = this.clock();
    const query = this.context.currentQueryContext;
    query.block = { ...query.block, secondsSinceEpoch: blockTime, lastBlockTime: blockTime };
    let out: { context: Ctx; proofData: ProofData; result: T };
    try {
      out = call({ ...this.context, currentPrivateState: privateState });
    } catch (e) {
      throw asRefusal(circuit, e);
    }
    const record: CallRecord = { circuit, proofData: out.proofData, blockTime };
    // A dry run (commit = false) gives the verdict and the proof data without touching the
    // ledger, the way a wallet proves before it submits.
    if (commit) {
      this.context = { ...out.context, currentPrivateState: emptyPrivateState() };
      this.calls.push(record);
    }
    return { result: out.result, record };
  }

  registerSchema(adminSecret: Uint8Array, schemaId: Uint8Array, rule: SchemaRule): CallRecord {
    return this.run('registerSchema', adminPrivateState(adminSecret), (ctx) =>
      this.contract.impureCircuits.registerSchema(ctx, schemaId, rule),
    ).record;
  }

  registerIssuer(adminSecret: Uint8Array, issuerId: Uint8Array, schemaId: Uint8Array, publicKey: JubjubPoint, slot: bigint): CallRecord {
    return this.run('registerIssuer', adminPrivateState(adminSecret), (ctx) =>
      this.contract.impureCircuits.registerIssuer(ctx, issuerId, schemaId, publicKey, slot),
    ).record;
  }

  rotateIssuerEpoch(issuerSecretScalar: bigint, issuerId: Uint8Array): CallRecord {
    return this.run('rotateIssuerEpoch', issuerPrivateState(issuerSecretScalar), (ctx) =>
      this.contract.impureCircuits.rotateIssuerEpoch(ctx, issuerId),
    ).record;
  }

  createRequest(
    requestId: Uint8Array,
    policy: Policy,
    referenceTime: bigint,
    expiresAt: bigint,
    subjectCommit: SubjectCommit = NO_SUBJECT_COMMIT,
  ): CallRecord {
    const grid = this.gridFor(policy);
    return this.run('createRequest', emptyPrivateState(), (ctx) =>
      this.contract.impureCircuits.createRequest(ctx, requestId, policy, grid, referenceTime, expiresAt, subjectCommit),
    ).record;
  }

  // Grid multipliers for the schema's registered rule. Off-grid bounds are rounded down so the
  // circuit, not this helper, gets to refuse them (the policy builder blocks them earlier).
  private gridFor(policy: Policy): GridPoint[] {
    const state = this.getLedger();
    if (!state.schemaRules.member(policy.schemaId)) return policy.conditions.map(() => ({ lo: 0n, hi: 0n }));
    const rule = state.schemaRules.lookup(policy.schemaId);
    try {
      return gridForPolicy(policy, rule);
    } catch (e) {
      if (e instanceof OffGridError) return unsafeGridForPolicy(policy, rule);
      throw e;
    }
  }

  submitProof(requestId: Uint8Array, inputs: HolderProofInputs, commit = true): { pseudonym: Uint8Array; record: CallRecord } {
    const { result, record } = this.run(
      'submitProof',
      holderPrivateState(inputs),
      (ctx) => this.contract.impureCircuits.submitProof(ctx, requestId),
      commit,
    );
    return { pseudonym: result, record };
  }
}
