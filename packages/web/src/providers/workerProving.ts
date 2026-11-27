// Proving in prover.worker.ts (zkir WASM, off the main thread). Two faces over one worker:
// `workerPreimageProver` proves a serialized preimage directly (demo mode: circuit calls run
// against the in-page chain), `workerProofProvider` is the Midnight.js ProofProvider the Lace
// flow uses. The key location is read by zkir from the preimage itself.
import { createProofProvider, type ProofProvider } from '@midnight-ntwrk/midnight-js-types';
import { WORKER_READY, type ProverRequest, type ProverResponse } from './proverProtocol';

type Pending = { resolve(r: ProverResponse): void; reject(e: Error): void };

// A worker that has not finished loading its WASM by then is treated as failed.
const WORKER_START_TIMEOUT_MS = 60_000;
type RequestBody = ProverRequest extends infer R ? (R extends ProverRequest ? Omit<R, 'id' | 'zkBase'> : never) : never;

export interface PreimageProver {
  check(preimage: Uint8Array): Promise<(bigint | undefined)[]>;
  prove(preimage: Uint8Array, overwriteBindingInput?: bigint): Promise<Uint8Array>;
}

// One worker per artifact origin, shared by every proof on the page.
const provers = new Map<string, PreimageProver>();

export const workerPreimageProver = (zkBase: string): PreimageProver => {
  const existing = provers.get(zkBase);
  if (existing) return existing;
  const created = createWorker(zkBase, () => provers.delete(zkBase));
  provers.set(zkBase, created);
  return created;
};

// onDead drops the cached prover so the next proof starts a fresh worker.
const createWorker = (zkBase: string, onDead: () => void): PreimageProver => {
  const worker = new Worker(new URL('./prover.worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<number, Pending>();
  let nextId = 0;
  let markReady: () => void = () => {};
  let markFailed: (e: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    markReady = resolve;
    markFailed = reject;
  });
  const startTimer = setTimeout(() => {
    markFailed(new Error(`The prover did not start within ${WORKER_START_TIMEOUT_MS / 1000}s. Check the connection and try again.`));
    worker.terminate();
    onDead();
  }, WORKER_START_TIMEOUT_MS);
  worker.onmessage = (event: MessageEvent<ProverResponse | typeof WORKER_READY>) => {
    if (event.data === WORKER_READY) {
      clearTimeout(startTimer);
      markReady();
      return;
    }
    const entry = pending.get(event.data.id);
    if (!entry) return;
    pending.delete(event.data.id);
    entry.resolve(event.data);
  };
  worker.onerror = (event: ErrorEvent) => {
    const error = new Error(`Prover worker crashed: ${event.message}`);
    clearTimeout(startTimer);
    markFailed(error);
    worker.terminate();
    onDead();
    pending.forEach((entry) => entry.reject(error));
    pending.clear();
  };
  const call = async (req: RequestBody): Promise<Extract<ProverResponse, { ok: true }>> => {
    await ready;
    const id = nextId++;
    const response = await new Promise<ProverResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({ ...req, id, zkBase } as ProverRequest);
    });
    if (!response.ok) throw new Error(`Proof generation failed: ${response.error}`);
    return response;
  };
  return {
    check: async (preimage) => {
      const r = await call({ op: 'check', preimage });
      if (!r.checked) throw new Error('Prover returned no check result');
      return r.checked;
    },
    prove: async (preimage, overwriteBindingInput) => {
      const r = await call({ op: 'prove', preimage, overwriteBindingInput });
      if (!r.proof) throw new Error('Prover returned no proof');
      return r.proof;
    },
  };
};

export const workerProofProvider = (zkBase: string): ProofProvider => {
  const prover = workerPreimageProver(zkBase);
  return createProofProvider({
    prove: (preimage, _keyLocation, overwriteBindingInput) => prover.prove(preimage, overwriteBindingInput),
    check: (preimage) => prover.check(preimage),
  });
};
