import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { I18nProvider, useI18n } from './i18n';
import { LaceProvider } from './LaceContext';

// Each product page loads with its own chunk; the contract runtime never reaches the landing page.
const named = <K extends string>(load: () => Promise<Record<K, () => ReactNode>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const StartPage = named(() => import('../pages/StartPage'), 'StartPage');
const DemoPage = named(() => import('../pages/DemoPage'), 'DemoPage');
const WalletPage = named(() => import('../pages/WalletPage'), 'WalletPage');
const AnswerPage = named(() => import('../pages/AnswerPage'), 'AnswerPage');
const CompanyPage = named(() => import('../pages/CompanyPage'), 'CompanyPage');
const CompanyNewPage = named(() => import('../pages/CompanyNewPage'), 'CompanyNewPage');
const CompanyRequestPage = named(() => import('../pages/CompanyRequestPage'), 'CompanyRequestPage');
const IssuerPage = named(() => import('../pages/IssuerPage'), 'IssuerPage');
const ReceiptPage = named(() => import('../pages/ReceiptPage'), 'ReceiptPage');
// The JobProof story page carries three.js, GSAP and Lenis; none of it loads on the app routes.
const Landing = lazy(() => import('../landing/Landing'));

const ChunkLoading = () => {
  const { t } = useI18n();
  return (
    <p className="muted" role="status">
      {t('common.loading')}
    </p>
  );
};

const page = (node: ReactNode) => <Suspense fallback={<ChunkLoading />}>{node}</Suspense>;

// v1 links keep working: they land on the matching v2 screen, fragment included.
const Moved = ({ to }: { readonly to: (id: string) => string }) => {
  const { requestId = '' } = useParams();
  const { hash } = useLocation();
  return <Navigate to={`${to(requestId)}${hash}`} replace />;
};

const NotFound = () => {
  const { t } = useI18n();
  return (
    <>
      <h1 className="page-title">{t('notFound.title')}</h1>
      <div className="row">
        <Link className="btn btn-primary" to="/start">
          {t('nav.start')}
        </Link>
        <Link className="btn" to="/">
          {t('common.toLanding')}
        </Link>
      </div>
    </>
  );
};

export const App = () => (
  <I18nProvider>
    <LaceProvider>
      <BrowserRouter>
        <Routes>
          <Route
            index
            element={
              <Suspense fallback={<div style={{ minHeight: '100vh', background: '#000' }} />}>
                <Landing />
              </Suspense>
            }
          />
          <Route element={<AppLayout />}>
            {/* The old home page is gone; /app (linked from the landing) opens the role chooser. */}
            <Route path="app" element={<Navigate to="/start" replace />} />
            <Route path="start" element={page(<StartPage />)} />
            <Route path="demo" element={page(<DemoPage />)} />
            <Route path="me" element={page(<WalletPage />)} />
            <Route path="me/answer/:requestId" element={page(<AnswerPage />)} />
            <Route path="company" element={page(<CompanyPage />)} />
            <Route path="company/new" element={page(<CompanyNewPage />)} />
            <Route path="company/r/:requestId" element={page(<CompanyRequestPage />)} />
            <Route path="issuer" element={page(<IssuerPage />)} />
            <Route path="r/:requestId" element={page(<ReceiptPage />)} />
            <Route path="verifier" element={<Navigate to="/company" replace />} />
            <Route path="holder" element={<Navigate to="/me" replace />} />
            <Route path="request/:requestId" element={<Moved to={(id) => `/r/${id}`} />} />
            <Route path="holder/verify/:requestId" element={<Moved to={(id) => `/me/answer/${id}`} />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </LaceProvider>
  </I18nProvider>
);
