// One interface, two chains. Demo mode runs the compiled contract against the in-page ledger
// (src/state/demoChain.ts) and generates a real ZK proof in the browser; Preprod mode sends
// the same calls through Lace to a deployed StateProof v2 contract, once one exists.
import { useCallback, useMemo } from 'react';
import {
  createRequest as preprodCreateRequest,
  readLedger as preprodReadLedger,
  rotateIssuerEpoch as preprodRotate,
  submitProof as preprodSubmit,
  type HolderProofInputs,
  type Ledger,
  type Policy,
} from '@stateproof/contract';
import { useLace } from '../app/LaceContext';
import { requireV2ContractAddress } from '../app/env';
import type { SubjectCommit } from '../engine/chain';
import { commitDemoChain, demoChain } from './demoChain';
import { useChainMode, type ChainMode } from './chainMode';

export type AnswerPhase = 'circuit' | 'proving' | 'recording';

export interface AnswerResult {
  readonly pseudonym: Uint8Array;
  readonly proveMs: number | null;
  readonly proofBytes: number | null;
  readonly txHash: string | null;
}

export interface Backend {
  readonly mode: ChainMode;
  readLedger(): Promise<Ledger>;
  // Chain time used as a request's reference time (createRequest accepts at most an hour of lag).
  now(): bigint;
  createRequest(requestId: Uint8Array, policy: Policy, expiresAt: bigint, subjectCommit: SubjectCommit): Promise<{ txHash: string | null }>;
  answer(requestId: Uint8Array, inputs: HolderProofInputs, onPhase: (p: AnswerPhase) => void): Promise<AnswerResult>;
  rotateEpoch(issuerId: Uint8Array, secretScalar: bigint): Promise<{ txHash: string | null }>;
}

const REFERENCE_LAG_SECONDS = 60n;

export const useBackend = (): Backend => {
  const mode = useChainMode();
  const lace = useLace();

  const preprodLedger = useCallback(async (): Promise<Ledger> => {
    const { publicDataProvider } = await import('../providers/midnight');
    return preprodReadLedger(publicDataProvider(), requireV2ContractAddress());
  }, []);

  return useMemo<Backend>(() => {
    if (mode === 'demo') {
      return {
        mode,
        readLedger: async () => demoChain().getLedger(),
        now: () => demoChain().now(),
        createRequest: async (requestId, policy, expiresAt, subjectCommit) => {
          const chain = demoChain();
          const now = chain.now();
          chain.createRequest(requestId, policy, now, expiresAt, subjectCommit);
          commitDemoChain();
          return { txHash: null };
        },
        answer: async (requestId, inputs, onPhase) => {
          const chain = demoChain();
          onPhase('circuit');
          // Dry run first: the verdict and proof data, ledger untouched.
          const { record } = chain.submitProof(requestId, inputs, false);
          onPhase('proving');
          const { proveCall } = await import('../engine/zkProof');
          const zk = await proveCall(record);
          onPhase('recording');
          const { pseudonym } = demoChain().submitProof(requestId, inputs, true);
          commitDemoChain();
          return { pseudonym, proveMs: zk.proveMs, proofBytes: zk.proofBytes, txHash: null };
        },
        rotateEpoch: async (issuerId, secretScalar) => {
          demoChain().rotateIssuerEpoch(secretScalar, issuerId);
          commitDemoChain();
          return { txHash: null };
        },
      };
    }
    return {
      mode,
      readLedger: preprodLedger,
      now: () => BigInt(Math.floor(Date.now() / 1000)) - REFERENCE_LAG_SECONDS,
      createRequest: async (requestId, policy, expiresAt, subjectCommit) => {
        const session = await lace.connect();
        const state = await preprodLedger();
        const rule = state.schemaRules.lookup(policy.schemaId);
        const now = BigInt(Math.floor(Date.now() / 1000)) - REFERENCE_LAG_SECONDS;
        const receipt = await preprodCreateRequest(session.contract, requestId, policy, rule, now, expiresAt, subjectCommit);
        return { txHash: receipt.txHash };
      },
      answer: async (requestId, inputs, onPhase) => {
        const session = await lace.connect();
        onPhase('proving');
        const started = performance.now();
        const receipt = await preprodSubmit(session.providers, session.contract, requestId, inputs);
        return { pseudonym: receipt.pseudonym, proveMs: Math.round(performance.now() - started), proofBytes: null, txHash: receipt.txHash };
      },
      rotateEpoch: async (issuerId, secretScalar) => {
        const session = await lace.connect();
        const receipt = await preprodRotate(session.providers, session.contract, issuerId, secretScalar);
        return { txHash: receipt.txHash };
      },
    };
  }, [mode, lace, preprodLedger]);
};
