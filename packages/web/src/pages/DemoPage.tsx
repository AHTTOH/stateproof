// /demo: one hiring flow and five attacks, each decided by the compiled StateProof circuit on a
// fresh in-page chain. After every step the leak scanner reads what the chain can see.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { describePolicy, type CredentialDocument } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';
import { DisclosureSplit } from '../components/DisclosureSplit';
import { InfoMeter } from '../components/InfoMeter';
import { LeakPanel } from '../components/LeakPanel';
import { ProofProgress, type ProofState } from '../components/ProofProgress';
import { CircuitReason, Pill, Pseudonym, RefuseMark, SealStamp, shortHex } from '../components/ui';
import { demoIssuer, demoPersona } from '../engine/demoData';
import {
  EXPECTED_OUTCOMES,
  OVERASK_SALARY,
  PROBE_SALARY,
  STEP_IDS,
  STEP_VERDICT,
  Story,
  postingPolicy,
  secondPostingPolicy,
  type StepId,
  type StepResult,
  type StoryAction,
} from '../engine/story';
import { meterReadings, type Draft } from '../state/policyDraft';

const ATTACKS: ReadonlySet<StepId> = new Set(['forge', 'proxy', 'duplicate', 'overask', 'probe', 'rotate']);
const ACTOR_INITIAL: Readonly<Record<StoryAction['actor'], MessageKey>> = {
  minji: 'actor.minji.initial',
  sora: 'actor.sora.initial',
  jihoon: 'actor.jihoon.initial',
  company: 'actor.company.initial',
  issuer: 'actor.issuer.initial',
};
const TODAY = new Date().toISOString().slice(0, 10);

const k = (s: string) => s as MessageKey;

const ActionRow = ({ a, index }: { readonly a: StoryAction; readonly index: number }) => {
  const { t } = useI18n();
  return (
    <li className="action" data-outcome={a.outcome} style={{ animationDelay: `${index * 140}ms` }}>
      <span className="action-who" data-actor={a.actor} aria-hidden="true">
        {t(ACTOR_INITIAL[a.actor])}
      </span>
      <div className="action-text">
        <strong>{t(k(`story.action.${a.id}`))}</strong>
        <span className="circuit">{a.circuit === null ? t('story.onDevice') : t('story.circuit', { circuit: a.circuit })}</span>
        {a.reason !== null && <CircuitReason reason={a.reason} />}
      </div>
      <Pill tone={a.outcome === 'accepted' ? 'ok' : a.outcome === 'refused' ? 'bad' : 'private'}>
        {a.outcome === 'accepted' ? t('verdict.accepted') : a.outcome === 'refused' ? t('verdict.refused') : t('verdict.local')}
      </Pill>
    </li>
  );
};

const salaryDraft = (op: 'eq' | 'gte', value: string): Draft => ({
  schema: 'career',
  conditions: [{ id: 'story', claim: 'annualSalary', op, value, value2: '', values: [] }],
  reveal: null,
});

const PolicyLines = ({ lines }: { readonly lines: readonly string[] }) => (
  <ul className="conds">
    {lines.map((l) => (
      <li key={l}>{l}</li>
    ))}
  </ul>
);

const CredentialClaims = ({ doc }: { readonly doc: CredentialDocument }) => {
  const { t } = useI18n();
  const s = doc.credentialSubject;
  return (
    <dl className="kv">
      <dt>{t('story.claim.salary')}</dt>
      <dd>{t('story.value.salary', { v: Number(s.annualSalary).toLocaleString() })}</dd>
      <dt>{t('story.claim.months')}</dt>
      <dd>{t('story.value.months', { v: String(s.careerMonths) })}</dd>
      <dt>{t('story.claim.status')}</dt>
      <dd>{s.employmentStatus === 'Active' ? t('story.value.active') : t('story.value.left')}</dd>
      <dt>{t('story.claim.epoch')}</dt>
      <dd>{doc.issuer.epoch}</dd>
    </dl>
  );
};

export const DemoPage = () => {
  const { t, locale } = useI18n();
  const [story, setStory] = useState<Story | null>(null);
  const [results, setResults] = useState<Partial<Record<StepId, StepResult>>>({});
  const [viewing, setViewing] = useState<StepId>('issue');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zk, setZk] = useState<ProofState | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const generation = useRef(0);

  // The chain bootstrap runs four circuits; let the page paint first.
  const start = useCallback(() => {
    generation.current++;
    setStory(null);
    setResults({});
    setViewing('issue');
    setZk(null);
    setError(null);
    const timer = window.setTimeout(() => {
      try {
        setStory(new Story());
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => start(), [start]);

  const next = story?.nextStep() ?? null;
  const doneCount = Object.keys(results).length;

  const proveInBrowser = useCallback((result: StepResult) => {
    const call = result.actions.find((a) => a.call !== null)?.call;
    if (!call) return;
    const gen = generation.current;
    setZk({ kind: 'running', phase: 'proving' });
    void import('../engine/zkProof')
      .then(({ proveCall }) => proveCall(call))
      .then(
        (r) => gen === generation.current && setZk({ kind: 'done', proveMs: r.proveMs, proofBytes: r.proofBytes }),
        (e: unknown) => gen === generation.current && setZk({ kind: 'error', message: e instanceof Error ? e.message : String(e) }),
      );
  }, []);

  const run = async (step: StepId) => {
    if (!story) return;
    setRunning(true);
    setError(null);
    try {
      const result = await story.run(step);
      setResults((r) => ({ ...r, [step]: result }));
      if (step === 'prove') proveInBrowser(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  const go = (step: StepId) => {
    setViewing(step);
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const result = results[viewing];
  const isAttack = ATTACKS.has(viewing);
  const canRun = story !== null && next === viewing && !running;
  const viewIndex = STEP_IDS.indexOf(viewing);
  const following = STEP_IDS[viewIndex + 1] ?? null;
  const facts = story?.facts;
  const minji = demoPersona('minji');
  const issuer = demoIssuer('issuer:acelab-hr');
  const posting = useMemo(() => describePolicy(postingPolicy(), locale).conditions, [locale]);
  const second = useMemo(() => describePolicy(secondPostingPolicy(), locale).conditions, [locale]);

  const visual = (): React.ReactNode => {
    if (!result || !facts) return null;
    switch (viewing) {
      case 'issue':
        return (
          <div className="visual">
            <div className="flow3">
              <div className="node" data-side="private">
                <h4>{t('story.issue.node.device')}</h4>
                <dl className="kv">
                  <dt>{t('story.issue.secret')}</dt>
                  <dd className="mono">{t('story.issue.secretHidden')}</dd>
                </dl>
              </div>
              <div className="arrow" aria-hidden="true" />
              <div className="node">
                <h4>{t('story.issue.node.request')}</h4>
                <dl className="kv">
                  <dt>schema</dt>
                  <dd className="mono">{facts.issuanceRequest?.schema}</dd>
                  <dt>holderCommit</dt>
                  <dd className="mono">{shortHex(facts.issuanceRequest?.holderCommit ?? '', 12, 6)}</dd>
                </dl>
              </div>
              <div className="arrow" aria-hidden="true" />
              <div className="node" data-side="issuer">
                <h4>{t('story.issue.node.issuer', { issuer: issuer.name[locale] })}</h4>
                {facts.minjiDoc && <CredentialClaims doc={facts.minjiDoc} />}
              </div>
            </div>
            <p className="xs muted" style={{ margin: 'var(--s-3) 0 0' }}>
              {t('story.issue.note')}
            </p>
          </div>
        );
      case 'post':
        return (
          <div className="visual">
            <div className="row" style={{ marginBottom: 'var(--s-3)' }}>
              <Pill tone="info">{t('story.post.open')}</Pill>
              <span className="mono xs muted">requestId {shortHex(facts.postingId ?? '')}</span>
            </div>
            <PolicyLines lines={posting} />
          </div>
        );
      case 'prove':
        return (
          <div className="stack" style={{ marginTop: 'var(--s-5)' }}>
            <div className="seal-row">
              <SealStamp />
              <div className="seal-text">
                <h3>{t('story.prove.sealTitle')}</h3>
                <p className="small muted">{t('story.prove.sealBody')}</p>
                {facts.pseudonym && <Pseudonym hex={facts.pseudonym} />}
              </div>
            </div>
            {zk && (
              <ProofProgress
                state={zk}
                title={t('proof.titleDemo')}
                note={t('proof.labelDemo')}
              />
            )}
            {facts.minjiDoc && <DisclosureSplit policy={postingPolicy()} doc={facts.minjiDoc} sealed={false} issuerName={issuer.name[locale]} />}
          </div>
        );
      case 'forge':
        return (
          <div className="visual seal-row">
            <RefuseMark label={t('verdict.refused')} />
            <div className="seal-text">
              <p className="small" style={{ marginTop: 0 }}>
                {t('story.forge.file')}
              </p>
              <div className="diff" aria-label={t('story.forge.diffLabel')}>
                {'"annualSalary": '}
                <del>{facts.forgedFrom}</del> <ins>{facts.forgedTo}</ins>
              </div>
            </div>
          </div>
        );
      case 'proxy':
        return (
          <div className="visual">
            <div className="flow3">
              <div className="node">
                <h4>{t('story.proxy.node.company')}</h4>
                <dl className="kv">
                  <dt>{t('story.proxy.name')}</dt>
                  <dd>{minji.legalName}</dd>
                  <dt>{t('story.proxy.birth')}</dt>
                  <dd>{minji.birthDate}</dd>
                </dl>
              </div>
              <div className="arrow" aria-hidden="true" />
              <div className="node" data-side="issuer">
                <h4>{t('story.proxy.node.chain')}</h4>
                <dl className="kv">
                  <dt>subjectCommit</dt>
                  <dd className="mono">{shortHex(facts.sealedCommit ?? '', 12, 6)}</dd>
                </dl>
              </div>
              <div className="arrow" aria-hidden="true" />
              <div className="node" data-side="private">
                <h4>{t('story.proxy.node.link')}</h4>
                <dl className="kv">
                  <dt>#n=</dt>
                  <dd className="mono">{shortHex(facts.sealedNonce ?? '', 10, 4)}</dd>
                </dl>
              </div>
            </div>
            <p className="xs muted" style={{ margin: 'var(--s-3) 0 0' }}>
              {t('story.proxy.note')}
            </p>
          </div>
        );
      case 'duplicate':
        return (
          <div className="visual seal-row">
            <RefuseMark label={t('verdict.refused')} />
            <div className="seal-text">
              <p className="small" style={{ margin: 0 }}>
                {t('story.duplicate.explain')}
              </p>
              {facts.pseudonym && (
                <p style={{ margin: 'var(--s-2) 0 0' }}>
                  <Pseudonym hex={facts.pseudonym} />
                </p>
              )}
            </div>
          </div>
        );
      case 'overask':
        return (
          <div className="stack" style={{ marginTop: 'var(--s-5)' }}>
            <InfoMeter reading={meterReadings(salaryDraft('eq', OVERASK_SALARY.toString()), TODAY)[0]} />
            <p className="xs muted" style={{ margin: 0 }}>
              {t('story.overask.note')}
            </p>
          </div>
        );
      case 'probe':
        return (
          <div className="stack" style={{ marginTop: 'var(--s-5)' }}>
            <InfoMeter reading={meterReadings(salaryDraft('gte', String(PROBE_SALARY)), TODAY)[0]} />
            <p className="xs muted" style={{ margin: 0 }}>
              {t('story.probe.note')}
            </p>
          </div>
        );
      case 'rotate':
        return (
          <div className="visual">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <p className="xs muted" style={{ margin: 0 }}>
                  {t('story.rotate.epoch')}
                </p>
                <div className="epoch-flip">
                  <span className="from">{String(facts.epochBefore)}</span>
                  <span aria-hidden="true">→</span>
                  <span className="to">{String(facts.epochAfter)}</span>
                </div>
              </div>
              {facts.reissuedDoc && (
                <div className="card card-tight" style={{ minWidth: '14rem' }}>
                  <p className="xs muted" style={{ margin: '0 0 6px' }}>
                    {t('story.rotate.reissued')}
                  </p>
                  <CredentialClaims doc={facts.reissuedDoc} />
                </div>
              )}
            </div>
            <p className="small" style={{ margin: 'var(--s-3) 0 0' }}>
              {t('story.rotate.second')}
            </p>
            <PolicyLines lines={second} />
          </div>
        );
    }
  };

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('story.eyebrow')}</p>
        <h1 className="page-title">{t('story.title')}</h1>
        <p className="lede">{t('story.lede')}</p>
      </header>

      <div className="story" ref={stageRef} style={{ scrollMarginTop: '90px' }}>
        <nav className="story-rail" aria-label={t('story.rail')}>
          <ol>
            {STEP_IDS.map((id) => {
              const r = results[id];
              const state = r ? STEP_VERDICT[id] : viewing === id ? 'current' : 'idle';
              const reachable = r !== undefined || id === next;
              return (
                <li key={id}>
                  <button type="button" disabled={!reachable} aria-current={viewing === id ? 'step' : undefined} onClick={() => go(id)}>
                    <span className="story-dot" data-state={state} aria-hidden="true">
                      {r ? (STEP_VERDICT[id] === 'accepted' ? '✓' : '✕') : ''}
                    </span>
                    <span>{t(k(`story.${id}.short`))}</span>
                    {r && <span className="sr-only">{STEP_VERDICT[id] === 'accepted' ? t('verdict.accepted') : t('verdict.refused')}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="rail-progress" aria-hidden="true">
            <i style={{ width: `${(doneCount / STEP_IDS.length) * 100}%` }} />
          </div>
          {zk?.kind === 'running' && viewing !== 'prove' && (
            <p className="xs muted" style={{ margin: 'var(--s-2) 0 0' }}>
              {t('story.proofInBackground')}
            </p>
          )}
        </nav>

        <div className="story-stage">
          <article className="card step-card" data-verdict={result ? STEP_VERDICT[viewing] : undefined} aria-live="polite">
            <p className="step-kind" data-kind={isAttack ? 'attack' : 'flow'}>
              {isAttack ? t('story.kind.attack') : t('story.kind.flow')}
            </p>
            <h2 className="step-title">{t(k(`story.${viewing}.title`))}</h2>
            <p className="step-body">{t(k(`story.${viewing}.body`))}</p>
            <div className="step-actions">
              {!result && (
                <button type="button" className={isAttack ? 'btn btn-lg btn-cobalt' : 'btn btn-lg btn-primary'} disabled={!canRun} onClick={() => void run(viewing)}>
                  {story === null ? t('story.preparing') : running ? t('story.running') : t(k(`story.${viewing}.run`))}
                </button>
              )}
              {result && following && (
                <button
                  type="button"
                  className="btn btn-lg btn-primary"
                  onClick={() => go(following)}
                  disabled={results[following] === undefined && next !== following}
                >
                  {t('story.next', { title: t(k(`story.${following}.short`)) })}
                </button>
              )}
              {result && !following && (
                <>
                  <Link className="btn btn-lg btn-primary" to="/company/new">
                    {t('story.end.company')}
                  </Link>
                  <Link className="btn btn-lg" to="/me?persona=minji">
                    {t('story.end.wallet')}
                  </Link>
                </>
              )}
              {doneCount > 0 && (
                <button type="button" className="btn btn-ghost" onClick={start}>
                  {t('story.restart')}
                </button>
              )}
            </div>
            {error && (
              <div className="notice" data-tone="bad" role="alert" style={{ marginTop: 'var(--s-4)' }}>
                {error}
              </div>
            )}
            {result && (
              <>
                <ul className="action-list">
                  {result.actions.map((a, i) => (
                    <ActionRow key={a.id} a={a} index={i} />
                  ))}
                </ul>
                {result.actions.map((a) => a.outcome).join() !== EXPECTED_OUTCOMES[viewing].join() && (
                  <div className="notice" data-tone="warn" style={{ marginTop: 'var(--s-3)' }}>
                    {t('story.unexpected')}
                  </div>
                )}
                {visual()}
              </>
            )}
          </article>
          {result && <LeakPanel report={result.leak} />}
          <p className="xs muted">{t('story.footnote')}</p>
        </div>
      </div>
    </>
  );
};
