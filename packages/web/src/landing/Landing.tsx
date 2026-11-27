// JobProof story landing page. The markup is plain React; everything that moves lives in ./scenes and
// ./webgl, which load after first paint so the page text is readable before three.js arrives.
import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { LOCALES } from '@stateproof/core/locale';
import { useI18n } from '../app/i18n';
import { CONTENT, type Copy } from './content';
import { Split } from './components/Split';
import { PersonArt } from './components/PersonArt';
import { FlowDiagram } from './components/FlowDiagram';
import './landing.css';

/** Scene lengths before the global --scroll-stretch multiplier. */
const LEN = { hero: 450, paper: 900, seal: 1100, question: 650, attacks: 1500, people: 900, hood: 750, cta: 550 } as const;
const len = (vh: number) => ({ '--len': `${vh}vh` }) as CSSProperties;

const Doc = ({ c, className }: { readonly c: Copy['paper']; readonly className: string }) => (
  <article className={`jp-doc ${className}`} aria-label={c.docTitle}>
    <header className="jp-doc-head">
      <span className="jp-doc-title">{c.docTitle}</span>
      <span className="jp-doc-tag">{c.docTag}</span>
    </header>
    <ul className="jp-doc-rows">
      {c.fields.map((f) => (
        <li key={f.label} className="jp-row" data-kind={f.kind}>
          <span className="jp-row-label">{f.label}</span>
          <span className="jp-row-value">{f.value}</span>
          {f.kind === 'need' && <span className="jp-row-need">{c.needTag}</span>}
        </li>
      ))}
    </ul>
  </article>
);

const Nav = ({ c }: { readonly c: Copy['nav'] }) => {
  const { locale, setLocale } = useI18n();
  return (
    <header className="jp-nav">
      <Link to="/" className="jp-brand">
        <span className="jp-brand-mark" aria-hidden="true" />
        {c.brand}
        <span className="jp-brand-sub">{c.brandSub}</span>
      </Link>
      <div className="jp-nav-end">
        <div className="jp-lang" role="group" aria-label={c.lang}>
          {LOCALES.map((l) => (
            <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <Link to="/app" className="jp-nav-app">
          {c.app}
        </Link>
      </div>
    </header>
  );
};

const Hero = ({ c }: { readonly c: Copy['hero'] }) => (
  <section className="jp-scene jp-hero" data-scene="hero" style={len(LEN.hero)}>
    <div className="jp-pin">
      <div className="jp-hero-copy">
        <p className="jp-kicker">{c.kicker}</p>
        <h1 className="jp-display jp-hero-title">
          <Split text={c.title} />
        </h1>
        <p className="jp-display jp-hero-second">
          <Split text={c.second} />
        </p>
      </div>
      <div className="jp-hint" aria-hidden="true">
        <span>{c.scrollHint}</span>
        <i />
      </div>
    </div>
  </section>
);

const Paper = ({ c }: { readonly c: Copy['paper'] }) => (
  <section className="jp-scene jp-paper" data-scene="paper" style={len(LEN.paper)}>
    <div className="jp-pin">
      <h2 className="jp-display jp-paper-title">
        <span className="jp-line jp-l1">
          <Split text={c.title} />
        </span>
        <span className="jp-line jp-l2">
          <Split text={c.second} />
        </span>
      </h2>
      <Doc c={c} className="jp-paper-doc" />
      <div className="jp-company" aria-label={c.company}>
        <div className="jp-company-face" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span className="jp-company-name">{c.company}</span>
      </div>
      <div className="jp-chips" aria-hidden="true">
        {c.fields
          .filter((f) => f.kind === 'leak')
          .map((f) => (
            <span key={f.label} className="jp-chip">
              {f.label}
            </span>
          ))}
      </div>
    </div>
  </section>
);

const Seal = ({ c, paper }: { readonly c: Copy['seal']; readonly paper: Copy['paper'] }) => (
  <section className="jp-scene jp-seal" data-scene="seal" style={len(LEN.seal)}>
    <div className="jp-pin">
      <Doc c={paper} className="jp-ghost" />
      <ul className="jp-seal-caps" aria-hidden="true">
        {c.captions.map((cap) => (
          <li key={cap}>{cap}</li>
        ))}
      </ul>
      <div className="jp-scramble">
        <span className="jp-sr">
          {c.from} → {c.to}
        </span>
        <span className="jp-scr-label" aria-hidden="true">
          {c.from} → {c.to}
        </span>
        <span className="jp-display jp-scr" aria-hidden="true">
          {c.from}
        </span>
      </div>
    </div>
  </section>
);

const Question = ({ c }: { readonly c: Copy['question'] }) => (
  <section className="jp-scene jp-question" data-scene="question" style={len(LEN.question)}>
    <div className="jp-pin">
      <div className="jp-ask">
        <span className="jp-ask-who">{c.asker}</span>
        <p className="jp-display jp-ask-text">
          <span className="jp-sr">{c.ask}</span>
          <span aria-hidden="true">
            {[...c.ask].map((ch, i) => (
              <span key={i} className="jp-type">
                {ch}
              </span>
            ))}
            <i className="jp-caret" />
          </span>
        </p>
        <span className="jp-stamp">
          <b>{c.yes}</b>
        </span>
      </div>
      <div className="jp-split">
        <div className="jp-half jp-sees">
          <h3>{c.seesHead}</h3>
          <ul>
            {c.sees.map((s) => (
              <li key={s.label}>
                <span className="jp-k">{s.label}</span>
                <span className="jp-v">{s.value}</span>
              </li>
            ))}
          </ul>
        </div>
        <i className="jp-split-line" aria-hidden="true" />
        <div className="jp-half jp-kept">
          <h3>{c.keptHead}</h3>
          <ul>
            {c.kept.map((k) => (
              <li key={k}>
                <span className="jp-v">{k}</span>
                <i className="jp-redact" aria-hidden="true" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  </section>
);

const Attacks = ({ c }: { readonly c: Copy['attacks'] }) => (
  <section className="jp-scene jp-attacks" data-scene="attacks" style={len(LEN.attacks)}>
    <div className="jp-pin">
      <h2 className="jp-display jp-atk-title">
        <Split text={c.title} />
      </h2>
      <ol className="jp-atk-list">
        {c.list.map((a, i) => (
          <li key={a.name} className="jp-atk" data-last={i === c.list.length - 1 ? '' : undefined}>
            <div className="jp-atk-copy">
              <p className="jp-display jp-atk-name">{a.name}</p>
              <p className="jp-atk-move">{a.move}</p>
            </div>
            <div className="jp-atk-card" aria-hidden="true">
              {Array.from({ length: 6 }, (_, s) => (
                <div key={s} className="jp-shard" style={{ '--s': s } as CSSProperties}>
                  <div className="jp-card-face">
                    <span className="jp-card-tag">{a.name}</span>
                    <span className="jp-card-move">{a.move}</span>
                    <span className="jp-card-bars">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="jp-atk-verdict">
              <b>{a.verdict}</b>
              <span>{a.reason}</span>
            </p>
          </li>
        ))}
      </ol>
      <p className="jp-atk-climax">{c.climax}</p>
    </div>
  </section>
);

const People = ({ c, marquee }: { readonly c: Copy['people']; readonly marquee: string }) => (
  <section className="jp-scene jp-people" data-scene="people" style={len(LEN.people)}>
    <div className="jp-pin">
      <div className="jp-track">
        <div className="jp-people-intro">
          <h2 className="jp-display">
            <Split text={c.title} />
          </h2>
        </div>
        {c.list.map((p) => (
          <article key={p.id} className="jp-card" data-person={p.id}>
            <div className="jp-card-art">
              <PersonArt id={p.id} />
            </div>
            <div className="jp-card-body">
              <h3>{p.role}</h3>
              <div className="jp-card-cols">
                <div>
                  <span className="jp-card-head">{p.provesHead}</span>
                  <ul className="jp-proves">
                    {p.proves.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="jp-card-head">{p.keepsHead}</span>
                  <ul className="jp-keeps">
                    {p.keeps.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <i className="jp-glare" aria-hidden="true" />
          </article>
        ))}
      </div>
      <div className="jp-marquee" aria-hidden="true">
        <div className="jp-marquee-inner">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i}>{marquee}</span>
          ))}
        </div>
      </div>
    </div>
  </section>
);

const Hood = ({ c }: { readonly c: Copy['hood'] }) => (
  <section className="jp-scene jp-hood" data-scene="hood" style={len(LEN.hood)}>
    <div className="jp-pin">
      <h2 className="jp-display jp-hood-title">
        <Split text={c.title} />
      </h2>
      <div className="jp-flow-wrap">
        <FlowDiagram c={c} />
      </div>
      <ol className="jp-steps">
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </div>
  </section>
);

const Cta = ({ c, app }: { readonly c: Copy['cta']; readonly app: string }) => (
  <section className="jp-scene jp-cta" data-scene="cta" style={len(LEN.cta)}>
    <div className="jp-pin">
      <div className="jp-orb" aria-hidden="true" />
      <div className="jp-cta-copy">
        <h2 className="jp-display jp-cta-title">
          <Split text={c.title} />
        </h2>
        <div className="jp-cta-actions">
          <Link to="/start" className="jp-btn jp-btn-lime">
            {c.start}
          </Link>
          <Link to="/verifier" className="jp-btn jp-btn-ghost">
            {c.company}
          </Link>
        </div>
      </div>
      <footer className="jp-foot">
        <span>{c.engine}</span>
        <span className="jp-foot-links">
          <a href="https://github.com/AHTTOH/stateproof">{c.github}</a>
          <a href="https://midnight.network/">Midnight</a>
          <Link to="/app">{app}</Link>
        </span>
      </footer>
    </div>
  </section>
);

const Landing = () => {
  const { locale } = useI18n();
  const c = CONTENT[locale];
  const root = useRef<HTMLDivElement>(null);

  // Leaving for an app route starts that page at the top, not at this page's scroll depth.
  useEffect(() => () => window.scrollTo(0, 0), []);

  useEffect(() => {
    const prev = document.title;
    document.title = c.meta.title;
    return () => {
      document.title = prev;
    };
  }, [c.meta.title]);

  // The motion engine re-attaches whenever the language (and so the DOM text) changes.
  useEffect(() => {
    const el = root.current;
    if (el === null) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void import('./scenes/engine').then(
      ({ startLanding }) => {
        if (!cancelled) stop = startLanding(el);
      },
      (err: unknown) => {
        // The page stays readable without motion; surface the failure for debugging.
        console.error('JobProof landing motion failed to load', err);
      },
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [locale]);

  return (
    <div className="jp" ref={root} lang={locale}>
      <Nav c={c.nav} />
      <div className="jp-progress" aria-hidden="true">
        <i />
      </div>
      <main key={locale}>
        <Hero c={c.hero} />
        <Paper c={c.paper} />
        <Seal c={c.seal} paper={c.paper} />
        <Question c={c.question} />
        <Attacks c={c.attacks} />
        <People c={c.people} marquee={c.marquee} />
        <Hood c={c.hood} />
        <Cta c={c.cta} app={c.nav.app} />
      </main>
    </div>
  );
};

export default Landing;
