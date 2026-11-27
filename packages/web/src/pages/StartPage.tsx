import { Link } from 'react-router-dom';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';

interface Role {
  readonly id: 'career' | 'youth' | 'company' | 'issuer';
  readonly to: string;
  readonly kicker: MessageKey;
  readonly title: MessageKey;
  readonly body: MessageKey;
  readonly proves: readonly MessageKey[];
  readonly go: MessageKey;
}

const ROLES: readonly Role[] = [
  {
    id: 'career',
    to: '/me?persona=minji',
    kicker: 'start.role.career.kicker',
    title: 'start.role.career.title',
    body: 'start.role.career.body',
    proves: ['start.role.career.p1', 'start.role.career.p2'],
    go: 'start.role.career.go',
  },
  {
    id: 'youth',
    to: '/me?persona=junho',
    kicker: 'start.role.youth.kicker',
    title: 'start.role.youth.title',
    body: 'start.role.youth.body',
    proves: ['start.role.youth.p1', 'start.role.youth.p2', 'start.role.youth.p3'],
    go: 'start.role.youth.go',
  },
  {
    id: 'company',
    to: '/company/new',
    kicker: 'start.role.company.kicker',
    title: 'start.role.company.title',
    body: 'start.role.company.body',
    proves: ['start.role.company.p1', 'start.role.company.p2'],
    go: 'start.role.company.go',
  },
  {
    id: 'issuer',
    to: '/issuer',
    kicker: 'start.role.issuer.kicker',
    title: 'start.role.issuer.title',
    body: 'start.role.issuer.body',
    proves: ['start.role.issuer.p1', 'start.role.issuer.p2'],
    go: 'start.role.issuer.go',
  },
];

export const StartPage = () => {
  const { t } = useI18n();
  return (
    <>
      <section className="start-hero">
        <p className="eyebrow">{t('start.eyebrow')}</p>
        <h1>
          {t('start.title.a')}
          <br />
          <em>{t('start.title.b')}</em>
        </h1>
        <p className="lede">{t('start.lede')}</p>
        <div className="start-cta">
          <Link to="/demo" className="btn btn-primary btn-lg">
            {t('start.cta.story')}
          </Link>
          <Link to="/company/new" className="btn btn-lg btn-ghost">
            {t('start.cta.company')}
          </Link>
        </div>
      </section>

      <h2 className="section-title" id="roles-title">
        {t('start.roles')}
      </h2>
      <div className="role-grid" aria-labelledby="roles-title">
        {ROLES.map((r) => (
          <Link key={r.id} to={r.to} className="role-card" data-role={r.id}>
            <span className="role-kicker">{t(r.kicker)}</span>
            <h2>{t(r.title)}</h2>
            <p>{t(r.body)}</p>
            <ul className="role-proves">
              {r.proves.map((p) => (
                <li key={p}>{t(p)}</li>
              ))}
            </ul>
            <span className="role-go">{t(r.go)}</span>
          </Link>
        ))}
      </div>

      <div className="mode-strip">
        <div className="card card-tight">
          <h3>{t('start.mode.circuit.title')}</h3>
          <p>{t('start.mode.circuit.body')}</p>
        </div>
        <div className="card card-tight">
          <h3>{t('start.mode.proof.title')}</h3>
          <p>{t('start.mode.proof.body')}</p>
        </div>
        <div className="card card-tight">
          <h3>{t('start.mode.chain.title')}</h3>
          <p>{t('start.mode.chain.body')}</p>
        </div>
      </div>
      <p className="xs muted" style={{ marginTop: 'var(--s-6)' }}>
        {t('notice.minors')}
      </p>
    </>
  );
};
