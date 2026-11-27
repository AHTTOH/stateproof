import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LOCALES } from '@stateproof/core/locale';
import { NETWORK } from '../app/env';
import { useI18n } from '../app/i18n';
import { chainModeStore, preprodAvailable, useChainMode } from '../state/chainMode';
import { ErrorBoundary } from './ErrorBoundary';

const LanguageSwitch = () => {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="ja-seg" role="group" aria-label={t('lang.label')}>
      {LOCALES.map((l) => (
        <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
};

// Honest label of where calls go, with the switch to Preprod once a v2 contract exists.
const ChainMode = () => {
  const { t } = useI18n();
  const mode = useChainMode();
  const [open, setOpen] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const available = preprodAvailable();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);
  const reset = async () => {
    const { resetDemoChain } = await import('../state/demoChain');
    resetDemoChain();
    setResetDone(true);
  };
  return (
    <div ref={ref}>
      <button type="button" className="ja-chainpill" data-mode={mode} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        {mode === 'demo' ? t('mode.demo.short') : t('mode.preprod.short', { network: NETWORK })}
      </button>
      {open && (
        <div className="ja-modepop" role="dialog" aria-label={t('mode.title')}>
          <h2>{t('mode.title')}</h2>
          <p>{mode === 'demo' ? t('mode.demo.body') : t('mode.preprod.body')}</p>
          <div className="ja-seg" role="group" aria-label={t('mode.title')} style={{ marginBottom: 'var(--s-3)' }}>
            <button type="button" aria-pressed={mode === 'demo'} onClick={() => chainModeStore.set('demo')}>
              {t('mode.demo.short')}
            </button>
            <button type="button" aria-pressed={mode === 'preprod'} disabled={!available} onClick={() => chainModeStore.set('preprod')}>
              Preprod
            </button>
          </div>
          {!available && <p className="xs">{t('mode.preprod.missing')}</p>}
          {mode === 'demo' && (
            <div className="row">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => void reset()}>
                {t('mode.reset')}
              </button>
              {resetDone && <span className="copy-ok">{t('mode.resetDone')}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const AppLayout = () => {
  const { t } = useI18n();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="ja">
      <a className="ja-skip" href="#main">
        {t('nav.skip')}
      </a>
      <header className="ja-top">
        <div className="ja-top-inner" style={{ position: 'relative' }}>
          <Link to="/" className="ja-brand">
            <span className="ja-mark" aria-hidden="true" />
            JobProof
            <small>{t('brand.sub')}</small>
          </Link>
          <nav className="ja-nav" aria-label={t('nav.label')}>
            <NavLink to="/start">{t('nav.start')}</NavLink>
            <NavLink to="/demo">{t('nav.demo')}</NavLink>
            <NavLink to="/me">{t('nav.me')}</NavLink>
            <NavLink to="/company">{t('nav.company')}</NavLink>
            <NavLink to="/issuer">{t('nav.issuer')}</NavLink>
          </nav>
          <div className="ja-top-end">
            <ChainMode />
            <LanguageSwitch />
          </div>
        </div>
      </header>
      <main id="main" className="ja-main">
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="ja-foot">
        <div className="ja-foot-inner">
          <p>{t('footer.disclaimer')}</p>
          <p>
            <a href="https://github.com/AHTTOH/stateproof">GitHub</a> · <a href="https://midnight.network/">Midnight</a>
          </p>
        </div>
      </footer>
    </div>
  );
};
