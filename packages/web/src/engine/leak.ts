// "What the chain sees": runs the contract package's leak scanner over everything public
// (ledger state plus the public side of every accepted call) and looks for private values.
// A scan is only trusted with positive controls: values that are public on purpose must be
// found in the same data, and private values must be found in the prover-only data.
import {
  privateCallData,
  publicCallData,
  scanTokens,
  tokensFromCallData,
  tokensFromStateDump,
  type LeakHit,
  type Secret,
} from '@stateproof/contract';
import type { LocalChain } from './chain';

export interface ControlResult {
  readonly name: string;
  readonly where: 'ledger' | 'public' | 'private';
  readonly found: boolean;
}

export interface LeakReport {
  readonly secretsChecked: readonly string[];
  // Private values found in public data. Expected to be empty.
  readonly hits: readonly LeakHit[];
  readonly controls: readonly ControlResult[];
  readonly ledgerTokens: number;
  readonly publicTokens: number;
  readonly callsScanned: number;
}

export interface ControlSpec {
  readonly secret: Secret;
  readonly where: 'ledger' | 'public' | 'private';
}

export const scanChain = (chain: LocalChain, secrets: readonly Secret[], controls: readonly ControlSpec[]): LeakReport => {
  const ledgerTokens = tokensFromStateDump(chain.stateDump());
  const publicTokens = chain.calls.flatMap((call) => tokensFromCallData(publicCallData(call.proofData)));
  const privateTokens = chain.calls.flatMap((call) => tokensFromCallData(privateCallData(call.proofData)));
  const hits = [...scanTokens(ledgerTokens, secrets, 'ledger'), ...scanTokens(publicTokens, secrets, 'public call data')];
  const pool = { ledger: ledgerTokens, public: publicTokens, private: privateTokens } as const;
  return {
    secretsChecked: secrets.map((s) => s.name),
    hits,
    controls: controls.map((c) => ({ name: c.secret.name, where: c.where, found: scanTokens(pool[c.where], [c.secret], c.where).length === 1 })),
    ledgerTokens: ledgerTokens.length,
    publicTokens: publicTokens.length,
    callsScanned: chain.calls.length,
  };
};
