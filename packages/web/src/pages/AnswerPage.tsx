// /me/answer/:requestId#c=<company>&n=<nonce>: answer one request with one credential.
// Local pre-check (the TS mirror of the circuit), the history guard, then a dry run of the
// circuit, a real ZK proof in the browser, and the answer recorded on the chain.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { NO_NONCE, Op, pureCircuits, type Ledger, type Request } from '@stateproof/contract';
import {
  claimLabel,
  conditionHoldsTs,
  describeCondition,
  fromHex32,
  hexToBigint,
  schemaByIdBytes,
  schemaRule,
  schemaTitle,
  toContractCredential,
  toHex,
  type CredentialDocument,
} from '@stateproof/core';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';
import { DisclosureSplit } from '../components/DisclosureSplit';
import { ProofProgress, type PhaseDef, type ProofState } from '../components/ProofProgress';
import { CircuitReason, Pill, Pseudonym, SealStamp } from '../components/ui';
import { CircuitRefusal } from '../engine/chain';
import { DEMO_ISSUERS } from '../engine/demoData';
import { holderProofInputs, issuerStanding, pseudonymOf } from '../engine/world';
import { answeredRecord, narrowingWarnings } from '../state/answerHistory';
import { useBackend, type AnswerPhase } from '../state/backend';
import { parseLinkFragment } from '../state/company';
import { useDemoChainVersion } from '../state/demoChain';
import { recordAnswer, wallet } from '../state/wallet';

const PHASES: readonly PhaseDef[] = [
  { id: 'circuit', label: 'answer.phase.circuit' },
  { id: 'proving', label: 'answer.phase.proving' },
  { id: 'recording', label: 'answer.phase.recording' },
];

type Problem = { readonly key: MessageKey; readonly vars?: Record<string, string> };

type Outcome =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly phase: AnswerPhase }
  | { readonly kind: 'done'; readonly pseudonym: string; readonly proveMs: number | null; readonly proofBytes: number | null }
  | { readonly kind: 'refused'; readonly reason: string }
  | { readonly kind: 'error'; readonly message: string };

const REQUEST_ID = /^[0-9a-f]{64}$/i;

export const AnswerPage = () => {
  const { t, locale } = useI18n();
  const { requestId = '' } = useParams();
  const { hash } = useLocation();
  const fragment = useMemo(() => parseLinkFragment(hash), [hash]);
  const verifier = fragment.company ?? t('answer.unknownCompany');
  const state = wallet.use();
  const backend = useBackend();
  const chainVersion = useDemoChainVersion();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [override, setOverride] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });

  const validId = REQUEST_ID.test(requestId);
  useEffect(() => {
    if (!validId) return;
    let alive = true;
    backend.readLedger().then(
      (l) => alive && setLedger(l),
      (e: unknown) => alive && setLoadError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [backend, chainVersion, validId]);

  const idBytes = validId ? fromHex32(requestId) : null;
  const request: Request | null = ledger && idBytes && ledger.requests.member(idBytes) ? ledger.requests.lookup(idBytes) : null;
  const schema = request ? schemaByIdBytes(request.policy.schemaId) : null;
  const candidates = schema ? state.credentials.filter((c) => c.schema === schema.id) : [];
  const doc: CredentialDocument | null = candidates.find((c) => c.proof.s === picked) ?? candidates[0] ?? null;
  const nonce = fragment.nonce ? fromHex32(fragment.nonce) : null;
  const sealed = request?.subjectCommit.is_some ?? false;

  const alreadyAnswered = useMemo(() => {
    if (!ledger || !idBytes || !request || state.holderSecret === null) return null;
    const p = pseudonymOf(idBytes, fromHex32(state.holderSecret));
    return ledger.answers.lookup(idBytes).member(p) ? toHex(p) : null;
  }, [ledger, idBytes, request, state.holderSecret]);

  // The same checks the circuit makes, on this device, before any proof.
  const problems = useMemo<Problem[]>(() => {
    if (!request || !ledger || !doc || !schema) return [];
    const out: Problem[] = [];
    const standing = issuerStanding(ledger, doc);
    if (standing.kind === 'staleEpoch') out.push({ key: 'answer.problem.stale', vars: { from: String(standing.credentialEpoch), to: String(standing.issuerEpoch) } });
    else if (standing.kind !== 'current') out.push({ key: 'answer.problem.issuer' });
    const cred = toContractCredential(doc);
    for (const c of request.policy.conditions) {
      if (c.op !== Op.ignore && !conditionHoldsTs(cred.claims, c)) out.push({ key: 'answer.problem.condition', vars: { condition: describeCondition(schema, c, locale) } });
    }
    if (cred.expiresAt <= request.referenceTime) out.push({ key: 'answer.problem.expired' });
    if (cred.issuedAt > request.referenceTime) out.push({ key: 'answer.problem.issuedAfter' });
    if (request.expiresAt <= backend.now()) out.push({ key: 'answer.problem.requestExpired' });
    if (request.subjectCommit.is_some) {
      if (nonce === null) out.push({ key: 'answer.problem.noNonce' });
      else if (pureCircuits.subjectCommitment(hexToBigint(doc.binding.subjectId), nonce) !== request.subjectCommit.value) out.push({ key: 'answer.problem.notYou' });
    }
    return out;
  }, [request, ledger, doc, schema, locale, nonce, backend]);

  const warnings = useMemo(() => {
    if (!request || !schema) return [];
    return narrowingWarnings(state.history, verifier, schema.id, requestId, request.policy, schemaRule(schema));
  }, [request, schema, state.history, verifier, requestId]);

  const submit = async () => {
    if (!request || !idBytes || !doc || !ledger || state.holderSecret === null || !schema) return;
    setOutcome({ kind: 'running', phase: 'circuit' });
    try {
      const inputs = holderProofInputs(ledger, doc, fromHex32(state.holderSecret), nonce ?? NO_NONCE);
      const r = await backend.answer(idBytes, inputs, (phase) => setOutcome({ kind: 'running', phase }));
      const pseudonym = toHex(r.pseudonym);
      recordAnswer(
        { requestId, verifier, pseudonym, at: new Date().toISOString(), proveMs: r.proveMs, proofBytes: r.proofBytes },
        answeredRecord(verifier, requestId, schema.id, request.policy, schemaRule(schema), new Date()),
      );
      setOutcome({ kind: 'done', pseudonym, proveMs: r.proveMs, proofBytes: r.proofBytes });
    } catch (e) {
      if (e instanceof CircuitRefusal) setOutcome({ kind: 'refused', reason: e.reason });
      else setOutcome({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  if (!validId) {
    return (
      <div className="notice" data-tone="bad">
        {t('answer.badId')}
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="notice" data-tone="bad">
        {loadError}
      </div>
    );
  }
  if (!ledger) return <p className="muted">{t('common.loading')}</p>;
  if (!request || !schema) {
    return (
      <>
        <h1 className="page-title">{t('answer.missing.title')}</h1>
        <div className="notice">{backend.mode === 'demo' ? t('answer.missing.demo') : t('answer.missing.preprod')}</div>
      </>
    );
  }

  const running = outcome.kind === 'running';
  const blockedByGuard = warnings.length > 0 && !override;
  const canProve = state.holderSecret !== null && doc !== null && problems.length === 0 && !blockedByGuard && !running && alreadyAnswered === null;
  const proofState: ProofState | null =
    outcome.kind === 'running'
      ? { kind: 'running', phase: outcome.phase }
      : outcome.kind === 'done' && outcome.proveMs !== null
        ? { kind: 'done', proveMs: outcome.proveMs, proofBytes: outcome.proofBytes }
        : outcome.kind === 'error'
          ? { kind: 'error', message: outcome.message }
          : null;
  const issuerName = doc ? (DEMO_ISSUERS.find((i) => i.id === doc.issuer.id)?.name[locale] ?? doc.issuer.id) : null;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('answer.eyebrow', { company: verifier })}</p>
        <h1 className="page-title">{t('answer.title')}</h1>
        <div className="row">
          <Pill tone="info">{schemaTitle(schema, locale)}</Pill>
          {sealed ? <Pill tone="private">{t('answer.sealed')}</Pill> : <Pill>{t('answer.open')}</Pill>}
        </div>
      </header>

      <div className="grid-main-side">
        <div className="stack">
          {outcome.kind === 'done' || alreadyAnswered !== null ? (
            <section className="card">
              <div className="seal-row">
                <SealStamp />
                <div className="seal-text">
                  <h3>{outcome.kind === 'done' ? t('answer.done.title') : t('answer.already.title')}</h3>
                  <p className="small muted">{t('answer.done.body')}</p>
                  <Pseudonym hex={outcome.kind === 'done' ? outcome.pseudonym : alreadyAnswered!} />
                  <div className="row" style={{ marginTop: 'var(--s-4)' }}>
                    <Link className="btn btn-sm" to={`/r/${requestId}`}>
                      {t('answer.receipt')}
                    </Link>
                    <Link className="btn btn-sm btn-ghost" to="/me">
                      {t('answer.back')}
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {proofState && (
            <ProofProgress
              state={proofState}
              title={backend.mode === 'demo' ? t('proof.titleDemo') : t('proof.titlePreprod')}
              phases={backend.mode === 'demo' ? PHASES : undefined}
              note={backend.mode === 'demo' ? t('proof.labelDemo') : undefined}
            />
          )}
          {outcome.kind === 'refused' && (
            <div className="notice" data-tone="bad" role="alert">
              <strong>{t('answer.refused')}</strong>
              <CircuitReason reason={outcome.reason} />
            </div>
          )}

          <DisclosureSplit policy={request.policy} doc={doc} sealed={sealed} issuerName={issuerName} />

          {schema.id === 'youth-work' && <p className="xs muted">{t('notice.minors')}</p>}
        </div>

        <aside className="stack sticky-side">
          <section className="card">
            <h2>{t('answer.check.title')}</h2>
            {state.holderSecret === null ? (
              <div className="notice">
                {t('answer.noWallet')} <Link to="/me">{t('answer.toWallet')}</Link>
              </div>
            ) : candidates.length === 0 ? (
              <div className="notice">
                {t('answer.noCredential', { schema: schemaTitle(schema, locale) })} <Link to="/me">{t('answer.toWallet')}</Link>
              </div>
            ) : (
              <>
                {candidates.length > 1 && (
                  <label className="field" style={{ marginBottom: 'var(--s-3)' }}>
                    <span>{t('answer.pick')}</span>
                    <select value={doc?.proof.s} onChange={(e) => setPicked(e.target.value)}>
                      {candidates.map((c) => (
                        <option key={c.proof.s} value={c.proof.s}>
                          {t('answer.pickOption', { issued: c.issuedAt.slice(0, 10), epoch: String(c.issuer.epoch) })}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {problems.length === 0 ? (
                  <div className="notice" data-tone="good">
                    {t('answer.check.ok')}
                  </div>
                ) : (
                  <div className="notice" data-tone="bad">
                    <strong>{t('answer.check.bad')}</strong>
                    <ul className="conds" style={{ marginTop: 6 }}>
                      {problems.map((p) => (
                        <li key={p.key + (p.vars?.condition ?? '')} data-ok="false">
                          {t(p.key, p.vars)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            {warnings.length > 0 && (
              <div className="notice" data-tone="warn" style={{ marginTop: 'var(--s-3)' }} role="alert">
                {warnings.map((w) => (
                  <p key={w.slot} style={{ margin: '0 0 var(--s-2)' }}>
                    {schema.claims.find((c) => c.slot === w.slot)?.type === 'date'
                      ? t('answer.guard.date', { company: verifier })
                      : t('answer.guard.value', { company: verifier, label: claimLabel(schema.claims.find((c) => c.slot === w.slot)!, locale) })}
                  </p>
                ))}
                <label className="row small" style={{ gap: 8 }}>
                  <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                  {t('answer.guard.override')}
                </label>
              </div>
            )}
            <div className="stack" style={{ marginTop: 'var(--s-4)' }}>
              <button type="button" className="btn btn-lg btn-primary" disabled={!canProve} onClick={() => void submit()}>
                {running ? t('answer.proving') : t('answer.prove')}
              </button>
              {problems.length > 0 && doc && alreadyAnswered === null && !running && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void submit()}>
                  {t('answer.tryAnyway')}
                </button>
              )}
              <p className="xs muted" style={{ margin: 0 }}>
                {backend.mode === 'demo' ? t('answer.modeDemo') : t('answer.modePreprod')}
              </p>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
};
