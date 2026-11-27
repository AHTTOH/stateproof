// Real zero-knowledge proof for a circuit call that ran against the in-page chain.
// The call's proof data (public transcript plus the prover-only witness outputs) becomes the
// zkir preimage; the WASM prover in a Web Worker checks it and produces the proof with the
// same prover keys a Preprod transaction uses. The proof is not submitted anywhere.
import { proofDataIntoSerializedPreimage } from '@midnight-ntwrk/compact-runtime';
import { zkBaseUrl } from '../app/env';
import { workerPreimageProver } from '../providers/workerProving';
import type { CallRecord } from './chain';

export interface ZkProofResult {
  readonly circuit: CallRecord['circuit'];
  readonly proofBytes: number;
  readonly proveMs: number;
}

export const proveCall = async (call: CallRecord): Promise<ZkProofResult> => {
  const d = call.proofData;
  const preimage = proofDataIntoSerializedPreimage(d.input, d.output, d.publicTranscript, d.privateTranscriptOutputs, call.circuit);
  const prover = workerPreimageProver(zkBaseUrl());
  await prover.check(preimage);
  const started = performance.now();
  const proof = await prover.prove(preimage);
  return { circuit: call.circuit, proofBytes: proof.length, proveMs: Math.round(performance.now() - started) };
};
