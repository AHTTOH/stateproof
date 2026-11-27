// /issuer: the issuer console. Issue a credential from an applicant's IssuanceRequest (which
// carries only a commitment), rotate the issuer epoch to retire every earlier credential, and
// view the public issuer set.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Ledger } from '@stateproof/contract';
import {
  bytes32ToLabel,
  claimLabel,
  claimUnit,
  claimValueText,
  createIssuanceRequest,
  fromHex32,
  getSchema,
  hexToBigint,
  labelToBytes32,
  schemaByIdBytes,
  schemaTitle,
  type CredentialDocument,
  type IssuanceRequest,
} from '@stateproof/core';
import { useI18n } from '../app/i18n';
import { CircuitReason, CopyBox, Pill, shortHex } from '../components/ui';
import { CircuitRefusal } from '../engine/chain';
import { DEMO_ISSUERS, DEMO_PERSONAS, type DemoIssuer } from '../engine/demoData';
import { issueDocument } from '../engine/issue';
import { demoIssuerKeys } from '../engine/world';
import { useBackend } from '../state/backend';
import { useDemoChainVersion } from '../state/demoChain';
import { addCredential, wallet } from '../state/wallet';

const DAY = 86_400n;

const parseRequest = (text: string, schema: string): IssuanceRequest | 'bad' | 'schema' => {
  try {
    const r = JSON.parse(text) as IssuanceRequest;
    if (typeof r.schema !== 'string' || typeof r.holderCommit !== 'string') return 'bad';
    hexToBigint(r.holderCommit);
    return r.schema === schema ? r : 'schema';
  } catch {
    return 'bad';
  }
};

const defaultSubject = (issuer: DemoIssuer): Record<string, string> => {
  const persona = DEMO_PERSONAS.find((p) => p.credentials.some((c) => c.issuer.id === issuer.id) && (p.role === 'career' || p.role === 'youth'));
  return Object.fromEntries(Object.entries(persona?.subject ?? {}).map(([k, v]) => [k, String(v)]));
};

export const IssuerPage = () => {
  const { t, locale } = useI18n();
  const backend = useBackend();
  const version = useDemoChainVersion();
  const holder = wallet.use();
  const [issuerId, setIssuerId] = useState(DEMO_ISSUERS[0].id);
  const issuer = DEMO_ISSUERS.find((i) => i.id === issuerId)!;
  const schema = getSchema(issuer.schema);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [requestText, setRequestText] = useState('');
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [subject, setSubject] = useState<Record<string, string>>(() => defaultSubject(issuer));
  const [issued, setIssued] = useState<CredentialDocument | null>(null);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [delivered, setDelivered] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotateMsg, setRotateMsg] = useState<{ tone: 'good' | 'bad'; text: string; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);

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

  useEffect(() => {
    setSubject(defaultSubject(issuer));
    setIssued(null);
    setIssueError(null);
    setRequestText('');
    setConfirmRotate(false);
    setRotateMsg(null);
  }, [issuer]);

  const record = ledger && ledger.issuers.member(labelToBytes32(issuer.id)) ? ledger.issuers.lookup(labelToBytes32(issuer.id)) : null;
  const parsed = requestText.trim() === '' ? null : parseRequest(requestText, issuer.schema);
  const subjectComplete = schema.claims.every((c) => c.key === 'birthDate' || (subject[c.key] ?? '') !== '');
  const canIssue = parsed !== null && typeof parsed === 'object' && name.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(birth) && subjectComplete && record !== null && !busy;

  const issuerSet = useMemo(() => {
    if (!ledger) return [];
    return [...ledger.issuers].map(([id, r]) => ({ id: bytes32ToLabel(id), record: r, schema: schemaByIdBytes(r.schemaId) }));
  }, [ledger]);

  const fillFromWallet = () => {
    if (holder.holderSecret === null) return;
    setRequestText(JSON.stringify(createIssuanceRequest(issuer.schema, fromHex32(holder.holderSecret)), null, 2));
    const persona = holder.personaId ? DEMO_PERSONAS.find((p) => p.id === holder.personaId) : null;
    if (persona) {
      setName(persona.legalName);
      setBirth(persona.birthDate);
    }
  };

  const issue = async () => {
    if (!canIssue || typeof parsed !== 'object' || parsed === null || !record) return;
    setBusy(true);
    setIssueError(null);
    setDelivered(false);
    try {
      // Credentials are dated by day: issued at the start of today (UTC), so they can answer
      // requests created earlier today.
      const now = backend.now();
      const issuedAt = now - (now % DAY);
      const values: Record<string, string | number> = {};
      for (const c of schema.claims) {
        const raw = c.key === 'birthDate' ? birth : subject[c.key];
        values[c.key] = c.type === 'integer' ? Number(raw) : raw;
      }
      const doc = await issueDocument(
        {
          issuerId: issuer.id,
          issuerName: issuer.name.en,
          epoch: record.epoch,
          schema: issuer.schema,
          legalName: name.trim(),
          birthDate: birth,
          subject: values,
          holderCommit: hexToBigint(parsed.holderCommit),
          issuedAt,
          validDays: 365,
        },
        demoIssuerKeys(issuer),
      );
      setIssued(doc);
    } catch (e) {
      setIssueError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // Same-browser demo shortcut: offered only when the credential is bound to this wallet's secret.
  const walletMatches =
    issued !== null && holder.holderSecret !== null && createIssuanceRequest(issuer.schema, fromHex32(holder.holderSecret)).holderCommit === issued.binding.holderCommit;

  const rotate = async () => {
    setBusy(true);
    setRotateMsg(null);
    try {
      await backend.rotateEpoch(labelToBytes32(issuer.id), demoIssuerKeys(issuer).secretScalar);
      setRotateMsg({ tone: 'good', text: t('issuer.rotate.done') });
    } catch (e) {
      if (e instanceof CircuitRefusal) setRotateMsg({ tone: 'bad', text: t('issuer.rotate.refused'), reason: e.reason });
      else setRotateMsg({ tone: 'bad', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      setConfirmRotate(false);
    }
  };

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('issuer.eyebrow')}</p>
        <h1 className="page-title">{t('issuer.title')}</h1>
        <p className="lede">{t('issuer.lede')}</p>
      </header>

      <div className="seg" role="group" aria-label={t('issuer.pick')} style={{ marginBottom: 'var(--s-6)' }}>
        {DEMO_ISSUERS.map((i) => (
          <button key={i.id} type="button" aria-pressed={i.id === issuerId} onClick={() => setIssuerId(i.id)}>
            {i.name[locale]}
          </button>
        ))}
      </div>

      <div className="grid-main-side">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>{t('issuer.issue.title')}</h2>
              <Pill tone="info">{schemaTitle(schema, locale)}</Pill>
            </div>
            <div className="stack">
              <label className="field">
                <span>{t('issuer.issue.request')}</span>
                <textarea value={requestText} onChange={(e) => setRequestText(e.target.value)} rows={4} placeholder='{"schema":"career","holderCommit":"0x…"}' />
                <small>{t('issuer.issue.requestHelp')}</small>
              </label>
              <div className="row">
                <button type="button" className="btn btn-sm" onClick={fillFromWallet} disabled={holder.holderSecret === null}>
                  {t('issuer.issue.fromWallet')}
                </button>
                {holder.holderSecret === null && (
                  <span className="xs muted">
                    {t('issuer.issue.noWallet')} <Link to="/me">{t('answer.toWallet')}</Link>
                  </span>
                )}
              </div>
              {parsed === 'bad' && <div className="notice" data-tone="bad">{t('issuer.issue.badRequest')}</div>}
              {parsed === 'schema' && <div className="notice" data-tone="bad">{t('issuer.issue.wrongSchema', { schema: issuer.schema })}</div>}
              <div className="grid-2" style={{ gap: 'var(--s-3)' }}>
                <label className="field">
                  <span>{t('issuer.issue.name')}</span>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
                </label>
                <label className="field">
                  <span>{t('issuer.issue.birth')}</span>
                  <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
                </label>
              </div>
              <p className="xs muted" style={{ margin: 0 }}>
                {t('issuer.issue.subjectNote')}
              </p>
              <div className="grid-2" style={{ gap: 'var(--s-3)' }}>
                {schema.claims
                  .filter((c) => c.key !== 'birthDate')
                  .map((c) => {
                    const unit = claimUnit(c, locale);
                    const label = `${claimLabel(c, locale)}${unit ? ` (${unit})` : ''}`;
                    return (
                      <label key={c.key} className="field">
                        <span>{label}</span>
                        {c.type === 'enum' ? (
                          <select value={subject[c.key] ?? ''} onChange={(e) => setSubject((s) => ({ ...s, [c.key]: e.target.value }))}>
                            <option value="">{t('policy.choose')}</option>
                            {Object.keys(c.codes ?? {}).map((code) => (
                              <option key={code} value={code}>
                                {claimValueText(c, code, locale)}
                              </option>
                            ))}
                          </select>
                        ) : c.type === 'date' ? (
                          <input type="date" value={subject[c.key] ?? ''} onChange={(e) => setSubject((s) => ({ ...s, [c.key]: e.target.value }))} />
                        ) : (
                          <input type="number" min={0} value={subject[c.key] ?? ''} onChange={(e) => setSubject((s) => ({ ...s, [c.key]: e.target.value }))} />
                        )}
                      </label>
                    );
                  })}
              </div>
              <div className="row">
                <button type="button" className="btn btn-primary" disabled={!canIssue} onClick={() => void issue()}>
                  {t('issuer.issue.go', { epoch: record ? String(record.epoch) : '?' })}
                </button>
              </div>
              {issueError && <div className="notice" data-tone="bad">{issueError}</div>}
              {issued && (
                <div className="stack fade-in">
                  <div className="notice" data-tone="good">
                    {t('issuer.issue.done', { from: issued.issuedAt.slice(0, 10), to: issued.expiresAt.slice(0, 10) })}
                  </div>
                  <CopyBox value={JSON.stringify(issued, null, 2)} label={t('issuer.issue.output')} rows={8} />
                  {walletMatches && (
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-sm btn-cobalt"
                        disabled={delivered}
                        onClick={() => {
                          addCredential(issued);
                          setDelivered(true);
                        }}
                      >
                        {delivered ? t('issuer.issue.delivered') : t('issuer.issue.deliver')}
                      </button>
                      {delivered && <Link to="/me">{t('answer.toWallet')}</Link>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="stack sticky-side">
          <section className="card">
            <div className="card-head">
              <h2>{t('issuer.status.title')}</h2>
              {record && (record.active ? <Pill tone="ok">{t('issuer.status.active')}</Pill> : <Pill tone="bad">{t('issuer.status.inactive')}</Pill>)}
            </div>
            {record ? (
              <dl className="kv" style={{ fontSize: 'var(--t-sm)' }}>
                <dt>{t('issuer.status.epoch')}</dt>
                <dd>
                  <strong style={{ fontSize: 'var(--t-xl)' }}>{String(record.epoch)}</strong>
                </dd>
                <dt>{t('issuer.status.slot')}</dt>
                <dd>{String(record.slot)}</dd>
                <dt>{t('issuer.status.key')}</dt>
                <dd className="mono">{shortHex(`0x${record.publicKey.x.toString(16)}`, 10, 6)}</dd>
              </dl>
            ) : (
              <p className="muted">{t('common.loading')}</p>
            )}
          </section>
          <section className="card">
            <h2>{t('issuer.rotate.title')}</h2>
            <p className="small muted">{t('issuer.rotate.body')}</p>
            {!confirmRotate ? (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmRotate(true)} disabled={!record || busy}>
                {t('issuer.rotate.go')}
              </button>
            ) : (
              <div className="stack">
                <div className="notice" data-tone="warn">
                  {t('issuer.rotate.confirm', { from: String(record?.epoch ?? 0n), to: String((record?.epoch ?? 0n) + 1n) })}
                </div>
                <div className="row">
                  <button type="button" className="btn btn-danger" onClick={() => void rotate()} disabled={busy}>
                    {t('issuer.rotate.yes')}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setConfirmRotate(false)}>
                    {t('issuer.rotate.no')}
                  </button>
                </div>
              </div>
            )}
            {rotateMsg && (
              <div className="notice" data-tone={rotateMsg.tone} style={{ marginTop: 'var(--s-3)' }} role="status">
                {rotateMsg.text}
                {rotateMsg.reason && <CircuitReason reason={rotateMsg.reason} />}
              </div>
            )}
          </section>
          <section className="card">
            <h2>{t('issuer.set.title')}</h2>
            <p className="small muted">{t('issuer.set.body')}</p>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('issuer.set.issuer')}</th>
                    <th>{t('issuer.set.schema')}</th>
                    <th>{t('issuer.status.epoch')}</th>
                  </tr>
                </thead>
                <tbody>
                  {issuerSet.map((row) => (
                    <tr key={row.id}>
                      <td>{DEMO_ISSUERS.find((i) => i.id === row.id)?.name[locale] ?? row.id}</td>
                      <td>{schemaTitle(row.schema, locale)}</td>
                      <td>
                        {String(row.record.epoch)} {row.record.active ? '' : `(${t('issuer.status.inactive')})`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="xs muted" style={{ marginBottom: 0 }}>
              {t('issuer.set.note')}
            </p>
          </section>
        </aside>
      </div>
    </>
  );
};
