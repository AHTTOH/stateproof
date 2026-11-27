// "체인이 보는 것": the leak scanner's result after a step, with its positive controls.
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';
import type { LeakReport } from '../engine/leak';

const CONTROL_KEY: Readonly<Record<string, MessageKey>> = {
  issuerKey: 'leak.control.issuerKey',
  threshold: 'leak.control.threshold',
  pseudonym: 'leak.control.pseudonym',
  'minji.salary': 'leak.control.privateSalary',
};

const WHERE_KEY: Readonly<Record<string, MessageKey>> = {
  ledger: 'leak.where.ledger',
  public: 'leak.where.public',
  private: 'leak.where.private',
};

export const LeakPanel = ({ report }: { readonly report: LeakReport }) => {
  const { t } = useI18n();
  const found = report.hits.length;
  return (
    <section className="leak" aria-labelledby="leak-title">
      <div className="leak-head">
        <h3 id="leak-title">{t('leak.title')}</h3>
        <span className="pill" data-tone="info">
          {t('leak.scanner')}
        </span>
      </div>
      <div className="leak-zero" data-bad={found > 0}>
        <b>{found}</b>
        <span>{t('leak.summary', { n: report.secretsChecked.length, calls: report.callsScanned })}</span>
      </div>
      <ul>
        {report.controls.map((c) => (
          <li key={`${c.name}@${c.where}`} data-found={c.found}>
            <span>
              {t(CONTROL_KEY[c.name] ?? 'leak.control.other')} <span className="muted">({t(WHERE_KEY[c.where])})</span>{' '}
              <strong>{c.found ? t('leak.found') : t('leak.notFound')}</strong>
            </span>
          </li>
        ))}
      </ul>
      <details>
        <summary>{t('leak.details')}</summary>
        <p>{t('leak.detailsBody', { ledger: report.ledgerTokens, pub: report.publicTokens })}</p>
        <div className="token-cloud">
          {report.secretsChecked.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      </details>
    </section>
  );
};
