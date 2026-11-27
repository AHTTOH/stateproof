// /r/:requestId: public receipt. Anyone can read it without a wallet; everything comes from the
// ledger (in demo mode, this browser's simulated chain).
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Ledger } from '@stateproof/contract';
import { buildReceipt, fromHex32, schemaTitle } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import { Pill, Pseudonym, SealStamp, shortHex } from '../components/ui';
import { useBackend } from '../state/backend';
import { useDemoChainVersion } from '../state/demoChain';

const REQUEST_ID = /^[0-9a-f]{64}$/i;

export const ReceiptPage = () => {
  const { t, locale } = useI18n();
  const { requestId = '' } = useParams();
  const backend = useBackend();
  const version = useDemoChainVersion();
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

  if (!valid) return <div className="notice" data-tone="bad">{t('answer.badId')}</div>;
  if (error) return <div className="notice" data-tone="bad">{error}</div>;
  if (!ledger) return <p className="muted">{t('common.loading')}</p>;
  const id = fromHex32(requestId);
  if (!ledger.requests.member(id)) {
    return (
      <>
        <h1 className="page-title">{t('answer.missing.title')}</h1>
        <div className="notice">{backend.mode === 'demo' ? t('answer.missing.demo') : t('answer.missing.preprod')}</div>
      </>
    );
  }
  const r = buildReceipt(id, ledger.requests.lookup(id), ledger.answers.lookup(id), backend.now(), locale);
  const verified = r.answers.length > 0;
  return (
    <>
      <section className="receipt-hero">
        {verified ? <SealStamp /> : null}
        <div style={{ flex: 1, minWidth: '14rem' }}>
          <p className="eyebrow">{t('receipt.eyebrow')}</p>
          <h1>{verified ? t('receipt.verified', { n: String(r.answers.length) }) : t('receipt.none')}</h1>
          <div className="row">
            <Pill tone="info">{schemaTitle(r.policy.schema, locale)}</Pill>
            <Pill tone={r.status === 'open' ? 'info' : undefined}>{r.status === 'open' ? t('status.open') : t('status.expired')}</Pill>
            {r.sealed ? <Pill tone="private">{t('answer.sealed')}</Pill> : <Pill>{t('answer.open')}</Pill>}
          </div>
          <p className="xs muted mono" style={{ marginBottom: 0 }}>
            requestId {shortHex(r.requestId, 14, 8)}
          </p>
        </div>
      </section>
      <div className="grid-2">
        <section className="card">
          <h2>{t('receipt.asked')}</h2>
          <ul className="conds">
            {r.policy.conditions.map((c) => (
              <li key={c} data-ok={verified ? 'true' : undefined}>
                {c}
              </li>
            ))}
          </ul>
          <h3 style={{ marginTop: 'var(--s-6)' }}>{t('receipt.notDisclosed')}</h3>
          <div className="row">
            {r.policy.notDisclosed.map((n) => (
              <Pill key={n} tone="private">
                {n}
              </Pill>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>{t('receipt.answers')}</h2>
          {r.answers.length === 0 ? (
            <div className="empty">{t('company.req.noAnswers')}</div>
          ) : (
            <ul className="list">
              {r.answers.map((a) => (
                <li key={a.pseudonym} className="list-item">
                  <Pseudonym hex={a.pseudonym} />
                  <span className="grow" />
                  {a.revealed && <span className="small">{`${a.revealed.label}: ${a.revealed.value}`}</span>}
                  <Pill tone="ok">VERIFIED</Pill>
                </li>
              ))}
            </ul>
          )}
          <p className="xs muted" style={{ marginBottom: 0 }}>
            {t('receipt.pseudonymNote')}
          </p>
        </section>
      </div>
      <p className="xs muted" style={{ marginTop: 'var(--s-6)' }}>
        {backend.mode === 'demo' ? t('receipt.modeDemo') : t('receipt.modePreprod')} <Link to="/start">{t('receipt.try')}</Link>
      </p>
    </>
  );
};
