// Demo-mode world: a fresh in-page chain with both JobProof schemas and the demo issuers
// registered, plus the helpers every screen uses to turn documents into circuit inputs.
import {
  NO_NONCE,
  issuerKeyPairFromScalar,
  issuerWitnessFor,
  pureCircuits,
  type HolderProofInputs,
  type IssuerKeyPair,
  type Ledger,
} from '@stateproof/contract';
import {
  SCHEMAS,
  fromHex32,
  hexToBigint,
  labelToBytes32,
  publicKeyFromJson,
  randomBytes32,
  schemaIdBytes,
  schemaRule,
  toContractCredential,
  toContractSignature,
  getSchema,
  type CredentialDocument,
} from '@stateproof/core';
import { LocalChain, systemClock, type Clock } from './chain';
import { DEMO_ISSUERS, type DemoIssuer } from './demoData';

export const demoIssuerKeys = (issuer: DemoIssuer): IssuerKeyPair => {
  const kp = issuerKeyPairFromScalar(hexToBigint(issuer.secretScalar));
  const published = publicKeyFromJson(issuer.publicKey);
  if (kp.publicKey.x !== published.x || kp.publicKey.y !== published.y) {
    throw new Error(`${issuer.id}: secret scalar does not match the published public key`);
  }
  return kp;
};

// Deploys the contract and registers both schemas and every demo issuer. The admin secret
// is thrown away afterwards: the demo never needs admin rights again.
export const bootstrapDemoChain = (clock: Clock = systemClock): LocalChain => {
  const adminSecret = randomBytes32();
  const chain = LocalChain.deploy(adminSecret, clock);
  for (const schema of SCHEMAS) chain.registerSchema(adminSecret, schemaIdBytes(schema), schemaRule(schema));
  for (const issuer of DEMO_ISSUERS) {
    chain.registerIssuer(adminSecret, labelToBytes32(issuer.id), schemaIdBytes(getSchema(issuer.schema)), publicKeyFromJson(issuer.publicKey), BigInt(issuer.slot));
  }
  return chain;
};

export type IssuerStanding =
  | { readonly kind: 'current'; readonly epoch: bigint }
  | { readonly kind: 'staleEpoch'; readonly credentialEpoch: bigint; readonly issuerEpoch: bigint }
  | { readonly kind: 'deactivated' }
  | { readonly kind: 'unknownIssuer' };

// Where a credential stands against the issuer set on the ledger, without throwing.
export const issuerStanding = (state: Ledger, doc: CredentialDocument): IssuerStanding => {
  const id = labelToBytes32(doc.issuer.id);
  if (!state.issuers.member(id)) return { kind: 'unknownIssuer' };
  const record = state.issuers.lookup(id);
  if (!record.active) return { kind: 'deactivated' };
  const epoch = BigInt(doc.issuer.epoch);
  if (record.epoch !== epoch) return { kind: 'staleEpoch', credentialEpoch: epoch, issuerEpoch: record.epoch };
  return { kind: 'current', epoch };
};

export const issuerKeyOnLedger = (state: Ledger, issuerId: string) => {
  const id = labelToBytes32(issuerId);
  return state.issuers.member(id) ? state.issuers.lookup(id).publicKey : null;
};

// Everything submitProof's witnesses read. Issuer key and Merkle path come from the public
// ledger and are computed here, on the holder's device.
export const holderProofInputs = (
  state: Ledger,
  doc: CredentialDocument,
  holderSecret: Uint8Array,
  requestNonce: Uint8Array = NO_NONCE,
): HolderProofInputs => {
  const credential = toContractCredential(doc);
  return {
    credential,
    signature: toContractSignature(doc),
    holderSecret,
    ...issuerWitnessFor(state, credential),
    requestNonce,
  };
};

// Same as holderProofInputs but keeps an issuer path computed earlier (used by the story to
// show what the circuit says to a credential from a rotated-away epoch).
export const withIssuerPath = (inputs: HolderProofInputs, earlier: HolderProofInputs): HolderProofInputs => ({
  ...inputs,
  issuerPublicKey: earlier.issuerPublicKey,
  issuerPath: earlier.issuerPath,
});

export const pseudonymOf = (requestId: Uint8Array, holderSecret: Uint8Array): Uint8Array => pureCircuits.pseudonymFor(requestId, holderSecret);

export const holderSecretFromHex = (hex: string): Uint8Array => fromHex32(hex);
