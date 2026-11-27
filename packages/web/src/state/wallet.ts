// Applicant wallet, kept in this browser only. The device secret never leaves it: the issuer
// receives only its commitment, and the proof uses it as a private witness.
import type { Ledger } from '@stateproof/contract';
import {
  CREDENTIAL_FORMAT,
  createHolderSecret,
  fromHex32,
  hexToBigint,
  holderCommitOf,
  toHex,
  verifyCredentialDocument,
  type CredentialDocument,
} from '@stateproof/core';
import { demoPersona } from '../engine/demoData';
import { issuerKeyOnLedger } from '../engine/world';
import type { AnsweredRequest } from './answerHistory';
import { persistedStore } from './store';

export interface AnswerLog {
  readonly requestId: string;
  readonly verifier: string;
  readonly pseudonym: string;
  readonly at: string;
  readonly proveMs: number | null;
  readonly proofBytes: number | null;
}

export interface WalletState {
  readonly holderSecret: string | null;
  readonly personaId: string | null;
  readonly credentials: readonly CredentialDocument[];
  readonly history: readonly AnsweredRequest[];
  readonly answers: readonly AnswerLog[];
}

const empty = (): WalletState => ({ holderSecret: null, personaId: null, credentials: [], history: [], answers: [] });

export const wallet = persistedStore<WalletState>('jobproof.wallet.v2', empty);

export const createDeviceSecret = (): WalletState =>
  wallet.set({ ...empty(), holderSecret: toHex(createHolderSecret()) });

export const adoptPersona = (personaId: string): WalletState => {
  const persona = demoPersona(personaId);
  return wallet.set({ ...empty(), holderSecret: persona.holderSecret, personaId: persona.id, credentials: persona.credentials });
};

export const forgetWallet = (): WalletState => wallet.set(empty());

export type ImportProblem = 'json' | 'format' | 'noSecret' | 'binding' | 'unknownIssuer' | 'signature' | 'duplicate';

export class ImportError extends Error {
  constructor(readonly problem: ImportProblem, detail: string) {
    super(detail);
    this.name = 'ImportError';
  }
}

// Checks a credential document before it enters the wallet: bound to this device's secret,
// signed by an issuer the ledger knows. Throws ImportError with a reason the UI explains.
export const checkImport = (state: WalletState, ledger: Ledger, json: string): CredentialDocument => {
  let doc: CredentialDocument;
  try {
    doc = JSON.parse(json) as CredentialDocument;
  } catch (e) {
    throw new ImportError('json', e instanceof Error ? e.message : String(e));
  }
  if (doc?.format !== CREDENTIAL_FORMAT) throw new ImportError('format', `format ${String(doc?.format)}`);
  if (state.holderSecret === null) throw new ImportError('noSecret', 'no device secret');
  if (hexToBigint(doc.binding.holderCommit) !== holderCommitOf(fromHex32(state.holderSecret))) {
    throw new ImportError('binding', 'holder commitment differs');
  }
  const key = issuerKeyOnLedger(ledger, doc.issuer.id);
  if (key === null) throw new ImportError('unknownIssuer', doc.issuer.id);
  if (!verifyCredentialDocument(doc, key)) throw new ImportError('signature', 'signature does not verify');
  if (state.credentials.some((c) => c.proof.s === doc.proof.s)) throw new ImportError('duplicate', 'already in wallet');
  return doc;
};

export const addCredential = (doc: CredentialDocument): WalletState => wallet.set((w) => ({ ...w, credentials: [doc, ...w.credentials] }));

export const removeCredential = (proofS: string): WalletState =>
  wallet.set((w) => ({ ...w, credentials: w.credentials.filter((c) => c.proof.s !== proofS) }));

export const recordAnswer = (log: AnswerLog, history: AnsweredRequest): WalletState =>
  wallet.set((w) => ({ ...w, answers: [log, ...w.answers], history: [history, ...w.history] }));
