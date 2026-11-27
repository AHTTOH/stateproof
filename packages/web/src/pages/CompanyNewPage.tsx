// /company/new: compose an open posting or a request sealed to one named applicant.
// The 정보량 미터 reads the draft live and blocks what createRequest would refuse.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { claimLabel, getSchema, minimumAgeCondition, randomBytes32, schemaTitle, sealSubject, toHex, SCHEMAS } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';
import { InfoMeter } from '../components/InfoMeter';
import { PolicyEditor } from '../components/PolicyEditor';
import { CircuitReason, Pill } from '../components/ui';
import { CircuitRefusal } from '../engine/chain';
import { useBackend } from '../state/backend';
import { companyStore, rememberRequest, setCompanyName } from '../state/company';
import { checkDraft, draftBlocked, meterReadings, newConditionId, type Draft } from '../state/policyDraft';

const TODAY = new Date().toISOString().slice(0, 10);
const DAY = 86_400n;

const preset = (schema: string): Draft => {
  if (schema === 'youth-work') {
    const age = minimumAgeCondition(TODAY, 18);
    return {
      schema,
      conditions: [
        { id: newConditionId(), claim: age.claim, op: age.op, value: String(age.value), value2: '', values: [] },
        { id: newConditionId(), claim: 'region', op: 'inSet', value: '', value2: '', values: ['Seoul', 'Gyeonggi'] },
        { id: newConditionId(), claim: 'partTimeMonths', op: 'gte', value: '6', value2: '', values: [] },
      ],
      reveal: null,
    };
  }
  return {
    schema,
    conditions: [
      { id: newConditionId(), claim: 'annualSalary', op: 'gte', value: '5000', value2: '', values: [] },
      { id: newConditionId(), claim: 'jobCategory', op: 'eq', value: 'Engineering', value2: '', values: [] },
      { id: newConditionId(), claim: 'careerMonths', op: 'gte', value: '36', value2: '', values: [] },
    ],
    reveal: null,
  };
};

export const CompanyNewPage = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const backend = useBackend();
  const company = companyStore.use();
  const [draft, setDraft] = useState<Draft>(() => preset('career'));
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'open' | 'sealed'>('open');
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readings = useMemo(() => meterReadings(draft, TODAY), [draft]);
  const check = useMemo(() => checkDraft(draft), [draft]);
  const blocked = draftBlocked(readings);
  const sealedReady = kind === 'open' || (name.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(birth));
  const daysN = Number(days);
  const validDays = Number.isInteger(daysN) && daysN >= 1 && daysN <= 90;
  const canSubmit = check.policy !== null && !blocked && sealedReady && validDays && title.trim() !== '' && !busy;
  const schema = getSchema(draft.schema);

  const submit = async () => {
    if (!check.policy) return;
    setBusy(true);
    setRefusal(null);
    setError(null);
    try {
      const requestId = randomBytes32();
      const seal = kind === 'sealed' ? await sealSubject(name, birth) : null;
      await backend.createRequest(requestId, check.policy, backend.now() + BigInt(daysN) * DAY, seal ? { is_some: true, value: seal.commitment } : { is_some: false, value: 0n });
      const id = toHex(requestId);
      rememberRequest({
        requestId: id,
        title: title.trim(),
        schema: draft.schema,
        sealed: seal ? { name: name.trim(), birthDate: birth, nonce: toHex(seal.nonce) } : null,
        createdAt: new Date().toISOString(),
        mode: backend.mode,
      });
      navigate(`/company/r/${id}`);
    } catch (e) {
      if (e instanceof CircuitRefusal) setRefusal(e.reason);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const errorText = check.error
    ? t(`policyError.${check.error.code}` as MessageKey, {
        label: check.error.claimKey ? claimLabel(schema.claims.find((c) => c.key === check.error!.claimKey)!, locale) : '',
        limit: check.error.limit ?? '',
      })
    : null;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{t('company.eyebrow')}</p>
        <h1 className="page-title">{t('company.new.title')}</h1>
        <p className="lede">{t('company.new.lede')}</p>
      </header>
      <div className="grid-main-side">
        <div className="stack">
          <section className="card">
            <h2>{t('company.new.basics')}</h2>
            <div className="stack">
              <div className="grid-2" style={{ gap: 'var(--s-3)' }}>
                <label className="field">
                  <span>{t('company.new.companyName')}</span>
                  <input type="text" value={company.company} onChange={(e) => setCompanyName(e.target.value)} />
                  <small>{t('company.new.companyHelp')}</small>
                </label>
                <label className="field">
                  <span>{t('company.new.postTitle')}</span>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('company.new.postTitlePh')} />
                </label>
              </div>
              <div className="field">
                <span id="kind-label">{t('company.new.kind')}</span>
                <div className="seg" role="group" aria-labelledby="kind-label">
                  <button type="button" aria-pressed={kind === 'open'} onClick={() => setKind('open')}>
                    {t('company.new.kindOpen')}
                  </button>
                  <button type="button" aria-pressed={kind === 'sealed'} onClick={() => setKind('sealed')}>
                    {t('company.new.kindSealed')}
                  </button>
                </div>
                <small>{kind === 'open' ? t('company.new.kindOpenHelp') : t('company.new.kindSealedHelp')}</small>
              </div>
              {kind === 'sealed' && (
                <div className="grid-2 fade-in" style={{ gap: 'var(--s-3)' }}>
                  <label className="field">
                    <span>{t('company.new.applicantName')}</span>
                    <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="김민지" autoComplete="off" />
                  </label>
                  <label className="field">
                    <span>{t('company.new.applicantBirth')}</span>
                    <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
                  </label>
                  <small className="xs muted" style={{ gridColumn: '1 / -1' }}>
                    {t('company.new.sealNote')}
                  </small>
                </div>
              )}
              <div className="grid-2" style={{ gap: 'var(--s-3)' }}>
                <div className="field">
                  <span id="schema-label">{t('company.new.schema')}</span>
                  <div className="seg" role="group" aria-labelledby="schema-label">
                    {SCHEMAS.map((s) => (
                      <button key={s.id} type="button" aria-pressed={draft.schema === s.id} onClick={() => setDraft(preset(s.id))}>
                        {schemaTitle(s, locale)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="field">
                  <span>{t('company.new.days')}</span>
                  <input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!validDays} />
                </label>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>{t('company.new.conditions')}</h2>
              <Pill tone="info">{t('company.new.public')}</Pill>
            </div>
            <PolicyEditor draft={draft} onChange={setDraft} readings={readings} />
          </section>
        </div>

        <aside className="stack sticky-side">
          <section className="card">
            <div className="card-head">
              <h2>{t('meter.title')}</h2>
            </div>
            <p className="small muted" style={{ marginTop: 0 }}>
              {t('meter.lede')}
            </p>
            <div className="stack">
              {readings.map((r) => (
                <InfoMeter key={r.claim.key} reading={r} />
              ))}
            </div>
          </section>
          <section className="card">
            {errorText && !blocked && (
              <div className="notice" data-tone="warn" style={{ marginBottom: 'var(--s-3)' }}>
                {errorText}
              </div>
            )}
            {blocked && (
              <div className="notice" data-tone="bad" role="alert" style={{ marginBottom: 'var(--s-3)' }}>
                {t('company.new.blocked')}
              </div>
            )}
            {refusal && (
              <div className="notice" data-tone="bad" role="alert" style={{ marginBottom: 'var(--s-3)' }}>
                <strong>{t('company.new.refused')}</strong>
                <CircuitReason reason={refusal} />
              </div>
            )}
            {error && (
              <div className="notice" data-tone="bad" role="alert" style={{ marginBottom: 'var(--s-3)' }}>
                {error}
              </div>
            )}
            <button type="button" className="btn btn-lg btn-primary" style={{ width: '100%' }} disabled={!canSubmit} onClick={() => void submit()}>
              {busy ? t('company.new.creating') : blocked ? t('company.new.submitBlocked') : t('company.new.submit')}
            </button>
            <p className="xs muted" style={{ margin: 'var(--s-3) 0 0' }}>
              {backend.mode === 'demo' ? t('company.new.modeDemo') : t('company.new.modePreprod')}
            </p>
          </section>
        </aside>
      </div>
    </>
  );
};
