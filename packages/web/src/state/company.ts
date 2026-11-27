// Requests this browser created as a company. The request itself (policy, answers) is always
// read back from the ledger; only the company's own bookkeeping is stored here: the title,
// and for a sealed request the applicant it is for and the nonce that goes in the private link.
import { persistedStore } from './store';

export interface SealedFor {
  readonly name: string;
  readonly birthDate: string;
  readonly nonce: string;
}

export interface CompanyRequest {
  readonly requestId: string;
  readonly title: string;
  readonly schema: string;
  readonly sealed: SealedFor | null;
  readonly createdAt: string;
  readonly mode: 'demo' | 'preprod';
}

export interface CompanyState {
  // Company label shown to applicants in the request link. Public by design.
  readonly company: string;
  readonly requests: readonly CompanyRequest[];
}

export const DEFAULT_COMPANY = { ko: '잡프루프 데모 채용팀', en: 'JobProof demo hiring team' } as const;

export const companyStore = persistedStore<CompanyState>('jobproof.company.v2', () => ({ company: DEFAULT_COMPANY.ko, requests: [] }));

export const rememberRequest = (r: CompanyRequest): void => {
  companyStore.set((s) => ({ ...s, requests: [r, ...s.requests.filter((x) => x.requestId !== r.requestId)] }));
};

export const setCompanyName = (company: string): void => {
  companyStore.set((s) => ({ ...s, company }));
};

// Private request link. Everything after '#' stays in the browser: it is never sent to a
// server, so the nonce of a sealed request only reaches whoever the company gives the link.
export const answerLink = (origin: string, requestId: string, company: string, nonce: string | null): string => {
  const params = new URLSearchParams({ c: company });
  if (nonce !== null) params.set('n', nonce);
  return `${origin}/me/answer/${requestId}#${params.toString()}`;
};

export interface LinkFragment {
  readonly company: string | null;
  readonly nonce: string | null;
}

export const parseLinkFragment = (hash: string): LinkFragment => {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const nonce = params.get('n');
  return { company: params.get('c'), nonce: nonce !== null && /^[0-9a-f]{64}$/i.test(nonce) ? nonce.toLowerCase() : null };
};
