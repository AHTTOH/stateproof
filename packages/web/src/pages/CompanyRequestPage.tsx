// /company/r/:requestId: one request as the company sees it. Everything shown about answers is
// read from the ledger: pseudonyms, and a revealed value when the request asked for one.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Ledger } from '@stateproof/contract';
import { buildReceipt, fromHex32, type Receipt } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import { CopyButton, Pill, Pseudonym, SealStamp } from '../components/ui';
import { useBackend } from '../state/backend';
import { answerLink, companyStore } from '../state/company';
import { useDemoChainVersion } from '../state/demoChain';

const REQUEST_ID = /^[0-9a-f]{64}$/i;

export const CompanyRequestPage = () => {
  const { t, locale } = useI18n();
  const { requestId = '' } = useParams();
  const backend = useBackend();
  const version = useDemoChainVersion();
  const { requests, company } = companyStore.use();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const valid = REQUEST_ID.test(requestId);
  useEffect(() => {
    if (!valid) return;
    let alive = true;
    backend.readLedger().then(
      (l) => alive && setLedger(l),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [backend, version, valid]);

  const local = requests.find((r) => r.requestId === requestId) ?? null;
  if (!valid) return <div className="notice" data-tone="bad">{t('answer.badId')}</div>;
  if (error) return <div className="notice" data-tone="bad">{error}</div>;
  if (!ledger) return <p className="muted">{t('common.loading')}</p>;
  const id = fromHex32(requestId);
  if (!ledger.requests.member(id)) {
    return (
      <>
        <h1 className="page-title">{t('answer.missing.title')}</h1>
        <div className="notice">{t('answer.missing.demo')}</div>
      </>
    );
  }
  const request = ledger.requests.lookup(id);
  const receipt: Receipt = buildReceipt(id, request, ledger.answers.lookup(id), backend.now(), locale);
  const link = answerLink(window.location.origin, requestId, company, local?.sealed?.nonce ?? null);
  const linkPath = link.slice(window.location.origin.length);
  const count = receipt.answers.length;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('company.eyebrow')}</p>
        <h1 className="page-title">{local?.title ?? t('wallet.requests.untitled')}</h1>
        <div className="row">
          <Pill tone={receipt.status === 'open' ? 'info' : undefined}>{receipt.status === 'open' ? t('status.open') : t('status.expired')}</Pill>
          {receipt.sealed ? (
            <Pill tone="private">{local?.sealed ? t('company.req.sealedFor', { name: local.sealed.name }) : t('answer.sealed')}</Pill>
          ) : (
            <Pill>{t('answer.open')}</Pill>
          )}
          <span className="xs muted">{t('company.req.until', { date: receipt.expiresAt.toLocaleString(locale === 'ko' ? 'ko-KR' : 'en-US') })}</span>
        </div>
      </header>

      <div className="grid-main-side">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>{t('company.req.answers')}</h2>
              <Pill tone={count > 0 ? 'ok' : undefined}>{t('company.list.answers', { n: String(count) })}</Pill>
            </div>
            {count === 0 ? (
              <div className="empty">{t('company.req.noAnswers')}</div>
            ) : (
              <>
                <div className="seal-row" style={{ marginBottom: 'var(--s-4)' }}>
                  <SealStamp size={112} />
                  <p className="small muted" style={{ flex: 1, minWidth: '12rem', margin: 0 }}>
                    {t('company.req.verifiedBody')}
                  </p>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t('company.req.pseudonym')}</th>
                        <th>{t('company.req.result')}</th>
                        <th>{t('company.req.revealed')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receipt.answers.map((a) => (
                        <tr key={a.pseudonym}>
                          <td>
                            <Pseudonym hex={a.pseudonym} />
                          </td>
                          <td>
                            <Pill tone="ok">VERIFIED</Pill>
                          </td>
                          <td>{a.revealed ? `${a.revealed.label}: ${a.revealed.value}` : <span className="muted">{t('company.req.none')}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
          <section className="card">
            <h2>{t('company.req.asked')}</h2>
            <ul className="conds">
              {receipt.policy.conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <p className="small muted" style={{ marginBottom: 0 }}>
              {t('company.req.notDisclosed', { list: receipt.policy.notDisclosed.join(', ') })}
            </p>
          </section>
        </div>
        <aside className="stack sticky-side">
          <section className="card">
            <h2>{t('company.req.link')}</h2>
            <p className="small muted">{receipt.sealed ? t('company.req.linkSealed') : t('company.req.linkOpen')}</p>
            {receipt.sealed && !local?.sealed ? (
              <div className="notice" data-tone="warn">
                {t('company.req.noNonce')}
              </div>
            ) : (
              <div className="stack">
                <div className="linkbox">
                  <input type="text" readOnly value={link} aria-label={t('company.req.link')} onFocus={(e) => e.currentTarget.select()} />
                  <CopyButton text={link} />
                </div>
                <Link className="btn btn-sm btn-ghost" to={linkPath}>
                  {t('company.req.openAsApplicant')}
                </Link>
              </div>
            )}
          </section>
          <section className="card card-tight">
            <p className="small" style={{ margin: '0 0 var(--s-3)' }}>
              {t('company.req.receiptBody')}
            </p>
            <Link className="btn btn-sm" to={`/r/${requestId}`}>
              {t('company.req.receipt')}
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
};
