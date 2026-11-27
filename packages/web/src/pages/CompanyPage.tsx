// /company: the requests this browser created, with live answer counts from the ledger.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Ledger } from '@stateproof/contract';
import { fromHex32, getSchema, schemaTitle } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import { Pill } from '../components/ui';
import { useBackend } from '../state/backend';
import { companyStore } from '../state/company';
import { useDemoChainVersion } from '../state/demoChain';

export const CompanyPage = () => {
  const { t, locale } = useI18n();
  const { requests, company } = companyStore.use();
  const backend = useBackend();
  const version = useDemoChainVersion();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  useEffect(() => {
    let alive = true;
    backend.readLedger().then(
      (l) => alive && setLedger(l),
      () => alive && setLedger(null),
    );
    return () => {
      alive = false;
    };
  }, [backend, version]);

  const mine = requests.filter((r) => r.mode === backend.mode);
  const now = backend.now();

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('company.eyebrow')}</p>
        <h1 className="page-title">{t('company.list.title', { company })}</h1>
        <p className="lede">{t('company.list.lede')}</p>
        <div className="row" style={{ marginTop: 'var(--s-5)' }}>
          <Link className="btn btn-lg btn-primary" to="/company/new">
            {t('company.list.new')}
          </Link>
        </div>
      </header>
      {mine.length === 0 ? (
        <div className="empty">{t('company.list.empty')}</div>
      ) : (
        <ul className="list">
          {mine.map((r) => {
            const id = fromHex32(r.requestId);
            const onChain = ledger?.requests.member(id) ?? false;
            const req = onChain ? ledger!.requests.lookup(id) : null;
            const count = onChain ? ledger!.answerCounts.lookup(id).read() : null;
            const expired = req !== null && req.expiresAt <= now;
            return (
              <li key={r.requestId} className="list-item">
                <div className="grow">
                  <Link className="item-link" to={`/company/r/${r.requestId}`}>
                    {r.title}
                  </Link>
                  <div className="row xs muted" style={{ gap: 8, marginTop: 4 }}>
                    <span>{schemaTitle(getSchema(r.schema), locale)}</span>
                    <span>{r.sealed ? t('company.list.sealedFor', { name: r.sealed.name }) : t('company.list.open')}</span>
                  </div>
                </div>
                {!onChain && ledger && <Pill tone="warn">{t('company.list.notOnChain')}</Pill>}
                {expired && <Pill>{t('status.expired')}</Pill>}
                {count !== null && <Pill tone={count > 0n ? 'ok' : undefined}>{t('company.list.answers', { n: count.toString() })}</Pill>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};
