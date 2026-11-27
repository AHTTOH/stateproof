// Issuer-side helper shared by the story, the issuer console and the demo wallet.
import type { IssuerKeyPair } from '@stateproof/contract';
import { issueCredential, subjectIdFor, type CredentialDocument, type CredentialSubject } from '@stateproof/core';

const DAY_SECONDS = 86_400n;

export const isoFromSeconds = (seconds: bigint): string => new Date(Number(seconds) * 1000).toISOString().replace('.000Z', 'Z');

export interface IssueInput {
  readonly issuerId: string;
  // English display name stored in the document (the UI shows its own localized name).
  readonly issuerName: string;
  readonly epoch: bigint;
  readonly schema: string;
  readonly legalName: string;
  readonly birthDate: string;
  readonly subject: CredentialSubject;
  readonly holderCommit: bigint;
  // Unix seconds. A credential only answers requests whose reference time is at or after this.
  readonly issuedAt: bigint;
  readonly validDays: number;
}

export const issueDocument = async (input: IssueInput, keyPair: IssuerKeyPair): Promise<CredentialDocument> =>
  issueCredential(
    {
      schema: input.schema,
      issuer: { id: input.issuerId, name: input.issuerName, epoch: Number(input.epoch) },
      issuedAt: isoFromSeconds(input.issuedAt),
      expiresAt: isoFromSeconds(input.issuedAt + BigInt(input.validDays) * DAY_SECONDS),
      credentialSubject: input.subject,
      holderCommit: input.holderCommit,
      subjectId: await subjectIdFor(input.legalName, input.birthDate),
    },
    keyPair,
  );
