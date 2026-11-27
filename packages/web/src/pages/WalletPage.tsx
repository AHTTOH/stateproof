// /me: the applicant's wallet. Device secret, issuance request, credentials, open requests.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  claimLabel,
  claimUnit,
  claimValueText,
  createIssuanceRequest,
  describePolicy,
  fromHex32,
  getSchema,
  schemaByIdBytes,
  schemaTitle,
  toHex,
  withUnit,
  SCHEMAS,
  type CredentialDocument,
} from '@stateproof/core';
import type { Ledger } from '@stateproof/contract';
import { useI18n } from '../app/i18n';
import { CopyBox, Pill, Pseudonym } from '../components/ui';
import { DEMO_ISSUERS, demoPersona } from '../engine/demoData';
import { issuerStanding } from '../engine/world';
import { useBackend } from '../state/backend';
import { companyStore } from '../state/company';
import { useDemoChainVersion } from '../state/demoChain';
import { ImportError, addCredential, adoptPersona, checkImport, createDeviceSecret, forgetWallet, removeCredential, wallet } from '../state/wallet';

const issuerDisplay = (id: string, locale: 'ko' | 'en'): string => DEMO_ISSUERS.find((i) => i.id === id)?.name[locale] ?? id;

const CredentialCard = ({ doc, ledger }: { readonly doc: CredentialDocument; readonly ledger: Ledger | null }) => {
  const { t, locale } = useI18n();
  const schema = getSchema(doc.schema);
  const standing = ledger ? issuerStanding(ledger, doc) : null;
  const stale = standing !== null && standing.kind !== 'current';
  return (
    <article className="cred" data-standing={stale ? 'stale' : 'current'}>
      <div className="cred-head">
        <div>
          <h3>{schemaTitle(schema, locale)}</h3>
          <span className="xs muted">{issuerDisplay(doc.issuer.id, locale)}</span>
        </div>
        {standing === null ? null : standing.kind === 'current' ? (
          <Pill tone="ok">{t('wallet.cred.current', { epoch: String(standing.epoch) })}</Pill>
        ) : standing.kind === 'staleEpoch' ? (
          <Pill tone="bad">{t('wallet.cred.stale')}</Pill>
        ) : (
          <Pill tone="bad">{t('wallet.cred.unknownIssuer')}</Pill>
        )}
      </div>
      <dl className="kv">
        {schema.claims.map((c) => {
          const raw = doc.credentialSubject[c.key];
          const value = c.type === 'enum' ? claimValueText(c, String(raw), locale) : withUnit(String(raw), claimUnit(c, locale), locale);
          return (
            <div key={c.key} style={{ display: 'contents' }}>
              <dt>{claimLabel(c, locale)}</dt>
              <dd>
                {value}
                {c.sensitive && (
                  <>
                    {' '}
                    <Pill tone="private">{t('wallet.cred.protected')}</Pill>
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {stale && standing?.kind === 'staleEpoch' && (
        <p className="xs" style={{ color: 'var(--red-ink)', margin: 'var(--s-3) 0 0' }}>
          {t('wallet.cred.staleBody', { from: String(standing.credentialEpoch), to: String(standing.issuerEpoch) })}
        </p>
      )}
      <div className="cred-foot">
        <span className="xs muted">{t('wallet.cred.valid', { from: doc.issuedAt.slice(0, 10), to: doc.expiresAt.slice(0, 10) })}</span>
        <span className="spacer" />
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => removeCredential(doc.proof.s)}>
          {t('wallet.cred.remove')}
        </button>
      </div>
    </article>
  );
};

export const WalletPage = () => {
  const { t, locale } = useI18n();
  const state = wallet.use();
  const company = companyStore.use();
  const backend = useBackend();
  const chainVersion = useDemoChainVersion();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [schema, setSchema] = useState<string>('career');
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [link, setLink] = useState('');

  useEffect(() => {
    let alive = true;
    backend.readLedger().then(
      (l) => alive && (setLedger(l), setLedgerError(null)),
      (e: unknown) => alive && setLedgerError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [backend, chainVersion]);

  // /me?persona=minji from the start page: adopt the demo person when the wallet is empty.
  const personaParam = params.get('persona');
  useEffect(() => {
    if (personaParam === null) return;
    if (state.holderSecret === null) {
      adoptPersona(personaParam);
      setParams({}, { replace: true });
    }
  }, [personaParam, state.holderSecret, setParams]);
  const askPersona = personaParam !== null && state.holderSecret !== null && state.personaId !== personaParam;

  const issuanceJson = useMemo(() => {
    if (state.holderSecret === null) return '';
    return JSON.stringify(createIssuanceRequest(schema, fromHex32(state.holderSecret)), null, 2);
  }, [schema, state.holderSecret]);

  const doImport = () => {
    if (!ledger) return;
    try {
      const doc = checkImport(state, ledger, importText);
      addCredential(doc);
      setImportText('');
      setImportMsg({ tone: 'good', text: t('wallet.import.ok') });
    } catch (e) {
      const problem = e instanceof ImportError ? e.problem : 'json';
      setImportMsg({ tone: 'bad', text: t(`wallet.import.${problem}` as const) });
    }
  };

  const openLink = () => {
    const m = link.trim().match(/\/me\/answer\/([0-9a-f]{64})(#.*)?$/i);
    if (m) navigate(`/me/answer/${m[1].toLowerCase()}${m[2] ?? ''}`);
    else setImportMsg({ tone: 'bad', text: t('wallet.link.bad') });
  };

  // Open (not sealed, not expired) requests on the demo chain that one of my credentials fits.
  const openRequests = useMemo(() => {
    if (!ledger) return [];
    const now = backend.now();
    const mine = new Set(state.credentials.map((c) => c.schema));
    const out: { id: string; title: string | null; company: string | null; lines: readonly string[]; count: bigint }[] = [];
    for (const [idBytes, req] of ledger.requests) {
      if (req.subjectCommit.is_some || req.expiresAt <= now) continue;
      const s = schemaByIdBytes(req.policy.schemaId);
      if (!mine.has(s.id)) continue;
      const id = toHex(idBytes);
      const known = company.requests.find((r) => r.requestId === id);
      out.push({
        id,
        title: known?.title ?? null,
        company: known ? company.company : null,
        lines: describePolicy(req.policy, locale).conditions,
        count: ledger.answerCounts.lookup(idBytes).read(),
      });
    }
    return out.reverse();
  }, [ledger, backend, state.credentials, company, locale]);

  const answered = new Set(state.answers.map((a) => a.requestId));
  const persona = state.personaId ? demoPersona(state.personaId) : null;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('wallet.eyebrow')}</p>
        <h1 className="page-title">{persona ? t('wallet.titlePersona', { name: persona.name[locale] }) : t('wallet.title')}</h1>
        <p className="lede">{t('wallet.lede')}</p>
      </header>

      {askPersona && (
        <div className="notice" data-tone="info" style={{ marginBottom: 'var(--s-6)' }}>
          <p style={{ margin: '0 0 var(--s-3)' }}>{t('wallet.switchPersona', { name: demoPersona(personaParam!).name[locale] })}</p>
          <div className="row">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => (adoptPersona(personaParam!), setParams({}, { replace: true }))}>
              {t('wallet.switchYes')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setParams({}, { replace: true })}>
              {t('wallet.switchNo')}
            </button>
          </div>
        </div>
      )}
      {ledgerError && (
        <div className="notice" data-tone="bad" style={{ marginBottom: 'var(--s-6)' }}>
          {ledgerError}
        </div>
      )}

      {state.holderSecret === null ? (
        <div className="grid-2">
          <section className="card">
            <h2>{t('wallet.secret.title')}</h2>
            <p className="small muted">{t('wallet.secret.body')}</p>
            <button type="button" className="btn btn-primary" onClick={() => createDeviceSecret()}>
              {t('wallet.secret.create')}
            </button>
          </section>
          <section className="card">
            <h2>{t('wallet.persona.title')}</h2>
            <p className="small muted">{t('wallet.persona.body')}</p>
            <div className="persona-pick">
              {(['minji', 'junho'] as const).map((id) => {
                const p = demoPersona(id);
                return (
                  <button key={id} type="button" className="persona-btn" onClick={() => adoptPersona(id)}>
                    <strong>{p.name[locale]}</strong>
                    <span>{t(`wallet.persona.${id}` as const)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid-main-side">
          <div className="stack">
            <section className="card">
              <div className="card-head">
                <h2>{t('wallet.creds.title')}</h2>
                <Pill tone="private">{t('wallet.creds.local')}</Pill>
              </div>
              {state.credentials.length === 0 ? (
                <div className="empty">{t('wallet.creds.empty')}</div>
              ) : (
                <div className="stack">
                  {state.credentials.map((doc) => (
                    <CredentialCard key={doc.proof.s} doc={doc} ledger={ledger} />
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h2>{t('wallet.requests.title')}</h2>
              <p className="small muted">{t('wallet.requests.body')}</p>
              {openRequests.length === 0 ? (
                <div className="empty">
                  {t('wallet.requests.empty')}{' '}
                  <Link to="/company/new">{t('wallet.requests.make')}</Link>
                </div>
              ) : (
                <ul className="list">
                  {openRequests.map((r) => (
                    <li key={r.id} className="list-item">
                      <div className="grow">
                        <strong>{r.title ?? t('wallet.requests.untitled')}</strong>
                        <ul className="conds" style={{ marginTop: 6 }}>
                          {r.lines.map((l) => (
                            <li key={l}>{l}</li>
                          ))}
                        </ul>
                      </div>
                      {answered.has(r.id) ? (
                        <Pill tone="ok">{t('wallet.requests.answered')}</Pill>
                      ) : (
                        <Link
                          className="btn btn-sm btn-primary"
                          to={`/me/answer/${r.id}${r.company ? `#${new URLSearchParams({ c: r.company }).toString()}` : ''}`}
                        >
                          {t('wallet.requests.answer')}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="field" style={{ marginTop: 'var(--s-4)' }}>
                <span>{t('wallet.link.label')}</span>
                <div className="linkbox">
                  <input type="text" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…/me/answer/…#c=…" />
                  <button type="button" className="btn btn-sm" onClick={openLink} disabled={link.trim() === ''}>
                    {t('wallet.link.open')}
                  </button>
                </div>
              </div>
            </section>

            {state.answers.length > 0 && (
              <section className="card">
                <h2>{t('wallet.history.title')}</h2>
                <p className="small muted">{t('wallet.history.body')}</p>
                <ul className="list">
                  {state.answers.map((a) => (
                    <li key={`${a.requestId}${a.pseudonym}`} className="list-item">
                      <Pseudonym hex={a.pseudonym} />
                      <span className="grow xs muted">{a.verifier}</span>
                      <Link className="btn btn-sm btn-ghost" to={`/r/${a.requestId}`}>
                        {t('wallet.history.receipt')}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="stack sticky-side">
            <section className="card">
              <h2>{t('wallet.issuance.title')}</h2>
              <p className="small muted">{t('wallet.issuance.body')}</p>
              <div className="seg" role="group" aria-label={t('wallet.issuance.schema')} style={{ marginBottom: 'var(--s-3)' }}>
                {SCHEMAS.map((s) => (
                  <button key={s.id} type="button" aria-pressed={schema === s.id} onClick={() => setSchema(s.id)}>
                    {schemaTitle(s, locale)}
                  </button>
                ))}
              </div>
              <CopyBox value={issuanceJson} label={t('wallet.issuance.json')} rows={5} />
              <p className="xs muted">{t('wallet.issuance.next')}</p>
            </section>
            <section className="card">
              <h2>{t('wallet.import.title')}</h2>
              <label className="field">
                <span>{t('wallet.import.label')}</span>
                <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={5} placeholder='{"format":"stateproof-credential/v2", …}' />
              </label>
              <div className="row" style={{ marginTop: 'var(--s-3)' }}>
                <button type="button" className="btn btn-sm btn-primary" disabled={importText.trim() === '' || !ledger} onClick={doImport}>
                  {t('wallet.import.go')}
                </button>
              </div>
              {importMsg && (
                <div className="notice" data-tone={importMsg.tone} style={{ marginTop: 'var(--s-3)' }} role="status">
                  {importMsg.text}
                </div>
              )}
            </section>
            <section className="card card-tight">
              <p className="xs muted" style={{ margin: '0 0 var(--s-2)' }}>
                {t('wallet.secret.held')}
              </p>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => forgetWallet()}>
                {t('wallet.forget')}
              </button>
            </section>
          </aside>
        </div>
      )}
    </>
  );
};
